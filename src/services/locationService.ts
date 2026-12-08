export interface LocationSuggestion {
  id: string;
  formatted: string;
  city: string;
  state: string;
  pinCode: string;
  latitude: number;
  longitude: number;
}

export interface PinScope {
  pinCode: string;
  latitude: number;
  longitude: number;
}

const GEOAPIFY_KEY = (import.meta.env.VITE_GEOAPIFY_API_KEY as string | undefined)?.trim() || '';

interface GeoapifyRawResult {
  place_id?: string;
  formatted?: string;
  city?: string;
  town?: string;
  village?: string;
  suburb?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
  country_code?: string;
  lat?: number;
  lon?: number;
}

export function isLocationLookupConfigured(): boolean {
  return Boolean(GEOAPIFY_KEY);
}

function mapResult(item: GeoapifyRawResult, idx: number, fallbackPin = ''): LocationSuggestion {
  const city =
    item.city ||
    item.town ||
    item.village ||
    item.state_district ||
    item.county ||
    item.suburb ||
    '';

  const pinCode =
    (item.postcode || '').replace(/\D/g, '').slice(0, 6) || fallbackPin;

  return {
    id: item.place_id || `${item.lat}-${item.lon}-${idx}`,
    formatted: item.formatted || [city, item.state, pinCode].filter(Boolean).join(', '),
    city,
    state: item.state || '',
    pinCode,
    latitude: item.lat as number,
    longitude: item.lon as number,
  };
}

/**
 * Fast lookup by 6-digit Indian PIN code (postcode + countrycode:in)
 * to auto-fill City, State, and base coordinates.
 */
export async function lookupByPinCode(
  pinCode: string,
  signal?: AbortSignal,
): Promise<LocationSuggestion | null> {
  const cleanPin = pinCode.trim();
  if (!GEOAPIFY_KEY || !/^[1-9]\d{5}$/.test(cleanPin)) {
    return null;
  }

  const url = new URL('https://api.geoapify.com/v1/geocode/search');
  url.searchParams.set('postcode', cleanPin);
  url.searchParams.set('country', 'India');
  url.searchParams.set('filter', 'countrycode:in');
  url.searchParams.set('lang', 'en');
  url.searchParams.set('limit', '1');
  url.searchParams.set('format', 'json');
  url.searchParams.set('apiKey', GEOAPIFY_KEY);

  const response = await fetch(url.toString(), { signal });
  if (!response.ok) {
    throw new Error(`PIN code lookup failed (${response.status})`);
  }

  const data = (await response.json()) as { results?: GeoapifyRawResult[] };
  if (!Array.isArray(data.results) || data.results.length === 0) {
    return null;
  }

  const first = data.results.find(
    (item) => typeof item.lat === 'number' && typeof item.lon === 'number',
  );
  return first ? mapResult(first, 0, cleanPin) : null;
}

/**
 * Searches healthcare facility locations across India (countrycode:in).
 * When a PIN code has been resolved (pinScope), results near that PIN code
 * are prioritized via proximity bias rather than hard-restricted, so users
 * can always fall back to searching directly if the PIN code didn't match.
 */
export async function searchFacilityLocations(
  query: string,
  pinScope?: PinScope | null,
  signal?: AbortSignal,
): Promise<LocationSuggestion[]> {
  const trimmed = query.trim();
  if (!GEOAPIFY_KEY || trimmed.length < 3) {
    return [];
  }

  const url = new URL('https://api.geoapify.com/v1/geocode/autocomplete');
  url.searchParams.set('text', trimmed);
  url.searchParams.set('filter', 'countrycode:in');
  url.searchParams.set('lang', 'en');
  url.searchParams.set('limit', '6');
  url.searchParams.set('format', 'json');
  url.searchParams.set('apiKey', GEOAPIFY_KEY);

  if (pinScope) {
    url.searchParams.set(
      'bias',
      `proximity:${pinScope.longitude},${pinScope.latitude}`,
    );
  }

  const response = await fetch(url.toString(), { signal });
  if (!response.ok) {
    throw new Error(`Location lookup failed (${response.status})`);
  }

  const data = (await response.json()) as { results?: GeoapifyRawResult[] };
  if (!Array.isArray(data.results)) {
    return [];
  }

  const mapped = data.results
    .filter((item) => typeof item.lat === 'number' && typeof item.lon === 'number')
    .map((item, idx) => mapResult(item, idx));

  if (!pinScope) return mapped;

  return mapped.sort((a, b) => {
    const aExact = a.pinCode === pinScope.pinCode ? 0 : 1;
    const bExact = b.pinCode === pinScope.pinCode ? 0 : 1;
    return aExact - bExact;
  });
}

/**
 * Reverse geocodes browser GPS coordinates via Geoapify to auto-fill
 * PIN Code, City, State, and formatted address.
 */
export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number,
): Promise<LocationSuggestion | null> {
  if (!GEOAPIFY_KEY) {
    return null;
  }

  const url = new URL('https://api.geoapify.com/v1/geocode/reverse');
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('lang', 'en');
  url.searchParams.set('format', 'json');
  url.searchParams.set('apiKey', GEOAPIFY_KEY);

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`Reverse geocoding failed (${response.status})`);
  }

  const data = (await response.json()) as { results?: GeoapifyRawResult[] };
  if (!Array.isArray(data.results) || data.results.length === 0) {
    return null;
  }

  const first = data.results.find(
    (item) => typeof item.lat === 'number' && typeof item.lon === 'number',
  );
  return first ? mapResult(first, 0) : null;
}
