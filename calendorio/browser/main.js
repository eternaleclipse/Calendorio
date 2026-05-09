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
import { initConfig, saveConfig, resolveDataDir } from '../utils/config.js';
import { initializeDataDir } from '../utils/initialize.js';
import { startWatching, onFileChanged } from '../utils/watcher.js';
import { initLog } from '../utils/log-ops.js';
import { APP_VERSION } from '../utils/consts.js';
import { createAPIHandler } from './api.js';
import { serveStatic } from './http-helpers.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.dirname(__dirname);

// ── CLI ──────────────────────────────────────────────────────────────────────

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
  console.log('  --debug      Start with log level set to debug (session only)');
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
const debugMode = args.includes('--debug');

// ── Startup ─────────────────────────────────────────────────────────────────

const config = initConfig();
const dataDir = resolveDataDir(config);
initializeDataDir(dataDir);
initLog(dataDir);

// ── File watching + SSE clients ─────────────────────────────────────────────

const sseClients = new Set();

startWatching(dataDir);
onFileChanged((relativePath) => {
  const data = JSON.stringify({ file: relativePath });
  for (const res of sseClients) {
    res.write(`data: ${data}\n\n`);
  }
});

// ── Request handling ────────────────────────────────────────────────────────

const handleAPI = createAPIHandler({ config, saveConfig, dataDir, sseClients, appDir: rootDir, debugMode });
const frontendDir = path.join(rootDir, 'frontend');

// ── Server ──────────────────────────────────────────────────────────────────

const serverOrigin = `http://${host}:${port}`;

const server = http.createServer(async (req, res) => {
  // CORS: only allow requests from our own origin
  res.setHeader('Access-Control-Allow-Origin', serverOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname.startsWith('/api/')) {
      await handleAPI(req, res, url);
    } else {
      serveStatic(req, res, url, frontendDir);
    }
  } catch (err) {
    if (!res.headersSent) {
      if (err.message === 'Request body too large') {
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
  if (debugMode) console.log('Debug mode enabled — log level set to debug');
  console.log(`Calendorio v${APP_VERSION} — browser mode`);
  console.log(`  Server:    ${url}`);
  console.log(`  Data dir:  ${dataDir}`);

  if (!headless) {
    const cmd = process.platform === 'win32' ? 'start' : 'xdg-open';
    execFile(cmd, [url], (err) => {
      if (err) console.warn(`Could not open browser: ${err.message}`);
    });
  }
});
