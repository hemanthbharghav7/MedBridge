const MEDICINES_CSV_URL =
  'https://raw.githubusercontent.com/Pjanhavi24/indian_medicines_api/refs/heads/main/medicine_names.csv';

let cachedNames: string[] | null = null;
let loadPromise: Promise<string[]> | null = null;

/**
 * Extracts column index 1 ("name") from a single CSV line, respecting quoted commas.
 * Manufacturer, pack size, and composition columns are intentionally ignored.
 */
function extractSecondColumn(line: string): string {
  const firstComma = line.indexOf(',');
  if (firstComma === -1) return '';

  let pos = firstComma + 1;
  if (pos >= line.length) return '';

  if (line[pos] === '"') {
    pos += 1;
    let end = pos;
    while (end < line.length) {
      if (line[end] === '"') {
        if (line[end + 1] === '"') {
          end += 2;
          continue;
        }
        break;
      }
      end += 1;
    }
    return line.slice(pos, end).replace(/""/g, '"').trim();
  }

  const secondComma = line.indexOf(',', pos);
  const raw = secondComma === -1 ? line.slice(pos) : line.slice(pos, secondComma);
  return raw.trim();
}

/**
 * Streams and caches deduplicated medicine names (including mg/strength)
 * from the Indian medicines CSV without loading unused manufacturer columns.
 */
export async function loadMedicineNames(): Promise<string[]> {
  if (cachedNames) return cachedNames;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const response = await fetch(MEDICINES_CSV_URL);
    if (!response.ok) {
      throw new Error(`Failed to fetch medicine list (${response.status})`);
    }

    const seen = new Set<string>();
    const names: string[] = [];
    let isHeader = true;

    const processChunkLines = (lines: string[]) => {
      for (const rawLine of lines) {
        const line = rawLine.replace(/\r$/, '');
        if (!line) continue;
        if (isHeader) {
          isHeader = false;
          continue;
        }
        const name = extractSecondColumn(line);
        if (name && !seen.has(name)) {
          seen.add(name);
          names.push(name);
        }
      }
    };

    if (response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let leftover = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = leftover + decoder.decode(value, { stream: true });
        const parts = text.split('\n');
        leftover = parts.pop() || '';
        processChunkLines(parts);
      }

      const tail = leftover + decoder.decode();
      if (tail) {
        processChunkLines([tail]);
      }
    } else {
      const fullText = await response.text();
      processChunkLines(fullText.split('\n'));
    }

    cachedNames = names;
    return names;
  })().catch((err) => {
    loadPromise = null;
    throw err;
  });

  return loadPromise;
}

/**
 * Fast prefix-prioritized search across loaded medicine names.
 */
export function searchMedicineNames(
  names: string[],
  query: string,
  limit = 10,
): string[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const prefixMatches: string[] = [];
  const containsMatches: string[] = [];

  for (let i = 0; i < names.length; i += 1) {
    const name = names[i];
    const lower = name.toLowerCase();
    if (lower.startsWith(q)) {
      prefixMatches.push(name);
      if (prefixMatches.length >= limit) break;
    } else if (containsMatches.length < limit && lower.includes(q)) {
      containsMatches.push(name);
    }
  }

  return [...prefixMatches, ...containsMatches].slice(0, limit);
}
