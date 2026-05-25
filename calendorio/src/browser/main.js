/**
 * Minimal HTTP server for running Calendorio in a browser.
 *
 * Replicates the window.storageBackend interface (normally provided by
 * Electron's preload.js) via REST endpoints, so the same frontend code
 * works in both Electron and browser environments.
 *
 * Usage:
 *   node browser/main.js [--port <n>] [--ip <addr>] [--headless] [--help]
 *
 * ES module.
 */

import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFile } from 'child_process';
import { initRuntime } from '../utils/initialize.js';
import { startWatching, onFileChanged } from '../utils/watcher.js';
import { appendLog, formatLine } from '../utils/log-ops.js';
import { APP_VERSION } from '../utils/consts.js';
import { createAPIHandler } from './api.js';
import { serveStatic } from './http-helpers.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.dirname(__dirname);

// Browser-launch command per supported platform.
// Windows: `start` is a cmd.exe builtin, not a binary — must invoke via
// cmd.exe; the empty string is the window-title arg (otherwise the URL would
// be parsed as the title).
const OPEN_URL_CMD = {
  linux: { cmd: 'xdg-open', prefix: [] },
  win32: { cmd: 'cmd.exe',  prefix: ['/c', 'start', ''] },
};

// ── CLI ──────────────────────────────────────────────────────────────────────

function parseCLI() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Calendorio v${APP_VERSION} — browser mode server`);
    console.log('');
    console.log('Usage: node browser/main.js [options]');
    console.log('');
    console.log('Options:');
    console.log('  --port <n>   Port to listen on (default: 3000, or PORT env var)');
    console.log('  --ip <addr>  IP to bind to (default: 127.0.0.1)');
    console.log('  --headless   Don\'t open the browser on startup');
    console.log('  --help, -h   Show this help message');
    process.exit(0);
  }

  const portFlagIdx = args.indexOf('--port');
  const port = portFlagIdx !== -1 && args[portFlagIdx + 1]
    ? parseInt(args[portFlagIdx + 1], 10)
    : parseInt(process.env.PORT || '3000', 10);

  const ipFlagIdx = args.indexOf('--ip');
  const host = ipFlagIdx !== -1 && args[ipFlagIdx + 1]
    ? args[ipFlagIdx + 1]
    : '127.0.0.1';

  const headless = args.includes('--headless');

  return { port, host, headless };
}

// ── File watching + SSE clients ─────────────────────────────────────────────

/**
 * Start the file watcher and create an SSE (Server-Sent Events) broadcaster.
 *
 * SSE is the browser-mode equivalent of preload.js's onFileChanged callback:
 * the watcher detects data-file changes, and we push a `data: {file}` line
 * over each long-lived /api/events connection so the frontend can re-sync.
 *
 * @returns {Set} sseClients — shared with the /api/events handler so it can
 *                register new clients on the fly.
 */
function setupWatcher(dataDir) {
  const sseClients = new Set();

  startWatching(dataDir);
  onFileChanged((relativePath) => {
    const data = JSON.stringify({ file: relativePath });
    for (const res of sseClients) {
      res.write(`data: ${data}\n\n`);
    }
  });

  return sseClients;
}

// ── Server ──────────────────────────────────────────────────────────────────

function startServer({ handleAPI, frontendDir, dataDir, port, host, headless }) {
  const serverOrigin = `http://${host}:${port}`;

  const server = http.createServer(async (req, res) => {
    // Access log: one line per request once the response finishes.
    const startMs = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - startMs;
      appendLog(formatLine('INFO', 'http', `${req.method} ${req.url} ${res.statusCode} ${ms}ms`));
    });

    // CORS: only allow requests from our own origin
    res.setHeader('Access-Control-Allow-Origin', serverOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url, serverOrigin);

    try {
      if (url.pathname.startsWith('/api/')) {
        await handleAPI(req, res, url);
      } else {
        serveStatic(req, res, url, frontendDir);
      }
    } catch (err) {
      if (!res.headersSent) {
        if (err.message === 'Request body too large') {
          appendLog(formatLine('WARN', 'http', `${req.method} ${req.url} 413 body too large`));
          res.writeHead(413);
          res.end('Payload too large');
        } else {
          console.error('Server error:', err);
          res.writeHead(500);
          res.end('Internal server error');
        }
      }
    }
  });

  server.listen(port, host, () => {
    const url = `http://${host}:${port}`;
    console.log(`Calendorio v${APP_VERSION} — browser mode`);
    console.log(`  Server:    ${url}`);
    console.log(`  Data dir:  ${dataDir}`);

    if (!headless) {
      const spec = OPEN_URL_CMD[process.platform];
      if (spec) {
        execFile(spec.cmd, [...spec.prefix, url], (err) => {
          if (err) console.warn(`Could not open browser: ${err.message}`);
        });
      } else {
        console.warn(`Auto-open not supported on ${process.platform}; open the URL manually.`);
      }
    }
  });
}

// ── Main ────────────────────────────────────────────────────────────────────

function main() {
  const { port, host, headless } = parseCLI();

  const { config, dataDir } = initRuntime();

  const sseClients = setupWatcher(dataDir);
  const handleAPI = createAPIHandler({ config, sseClients });
  const frontendDir = path.join(rootDir, 'frontend');

  startServer({ handleAPI, frontendDir, dataDir, port, host, headless });
}

main();
