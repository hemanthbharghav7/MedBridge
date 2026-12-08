import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function isPortInUse(port) {
  return new Promise((resolve) => {
    const tester = net
      .createServer()
      .once('error', (err) => resolve(err.code === 'EADDRINUSE'))
      .once('listening', () => tester.close(() => resolve(false)))
      .listen(port, '127.0.0.1');
  });
}

function launchProcess(label, args) {
  const child = spawn(process.execPath, args, {
    cwd: rootDir,
    stdio: ['inherit', 'pipe', 'pipe'],
    env: process.env,
  });

  const prefixStream = (stream, target) => {
    let buffer = '';
    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim()) {
          target.write(`[${label}] ${line}\n`);
        }
      }
    });
    stream.on('end', () => {
      if (buffer.trim()) {
        target.write(`[${label}] ${buffer}\n`);
      }
    });
  };

  prefixStream(child.stdout, process.stdout);
  prefixStream(child.stderr, process.stderr);
  return child;
}

const apiPortBusy = await isPortInUse(4000);
if (apiPortBusy) {
  console.error(
    '[API] Port 4000 is already in use by an older server process.\n' +
      '      Stop the old Node process on port 4000 first (or run: Get-NetTCPConnection -LocalPort 4000 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }), then re-run `npm run dev`.',
  );
  process.exit(1);
}

const apiProc = launchProcess('API', ['--watch', 'server/src/index.js']);
const webProc = launchProcess('WEB', ['node_modules/vite/bin/vite.js']);

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  apiProc.kill();
  webProc.kill();
  process.exit(code);
}

apiProc.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[API] exited with code ${code ?? 1}`);
    shutdown(code ?? 1);
  }
});

webProc.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[WEB] exited with code ${code ?? 1}`);
    shutdown(code ?? 1);
  }
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
