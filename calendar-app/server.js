/**
 * Minimal HTTP server for running Calendorio in a browser.
 *
 * Replicates the window.storageBackend interface (normally provided by
 * Electron's preload.js) via REST endpoints, so the same frontend code
 * works in both Electron and browser environments.
 *
 * Usage:
 *   node server.js [--port <n>] [--ip <addr>] [--headless] [--help]
 *
 * ES module.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initConfig, saveConfig, resolveDataDir, expandTilde } from './utils/config.js';
import { initializeDataDir } from './utils/initialize.js';
import { readFile, writeFileAtomic } from './utils/file-ops.js';
import { startWatching, onFileChanged } from './utils/watcher.js';
import { getExtensionUrls } from './utils/extensions-loader.js';
import { notify } from './utils/platform-notify.js';
import { initLog, appendLog } from './utils/log-ops.js';
import { execFile } from 'child_process';
import { APP_VERSION } from './utils/consts.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// ── CLI ──────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Calendorio v${APP_VERSION} — browser mode server`);
  console.log('');
  console.log('Usage: node server.js [options]');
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

// ── Startup (same as preload.js) ─────────────────────────────────────────────

const config = initConfig();
const dataDir = resolveDataDir(config);
initializeDataDir(dataDir);
initLog(dataDir);

// ── File watching + SSE clients ──────────────────────────────────────────────

const sseClients = new Set();

startWatching(dataDir);
onFileChanged((relativePath) => {
  const data = JSON.stringify({ file: relativePath });
  for (const res of sseClients) {
    res.write(`data: ${data}\n\n`);
  }
});

// ── MIME types ───────────────────────────────────────────────────────────────

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.mjs':  'text/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.ico':  'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// ── Path security ────────────────────────────────────────────────────────────

/**
 * Resolve a relative path against a base and verify it stays within bounds.
 * Returns the resolved absolute path, or null if it escapes the base.
 */
function safePath(base, relative) {
  if (!relative) return null;
  const resolved = path.resolve(base, relative);
  if (resolved === base || resolved.startsWith(base + path.sep)) return resolved;
  return null;
}

// ── Request body helper ──────────────────────────────────────────────────────

/** Max request body size (10 MB). */
const MAX_BODY_BYTES = 10 * 1024 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Request body too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

// ── Extension URL transformation ─────────────────────────────────────────────

/**
 * Transform file:// extension URLs into HTTP-servable paths.
 * Built-in extensions under frontend/js/extensions/ → /js/extensions/name.js
 * User extensions → /api/user-ext/<encoded-path>
 */
function transformExtensionUrls(extUrls) {
  const frontendDir = path.join(__dirname, 'frontend');
  const userExtDir = resolveUserExtDir();
  return extUrls.map(({ entry, url }) => {
    // file:// URL → absolute path
    let absPath;
    try {
      absPath = fileURLToPath(url);
    } catch {
      absPath = url;
    }

    // Built-in: under frontend/ directory → relative web path
    if (absPath.startsWith(frontendDir)) {
      const rel = absPath.slice(frontendDir.length).replace(/\\/g, '/');
      return { entry, url: rel };
    }

    // User extension: encode as path relative to user extensions directory
    const relToExt = path.relative(userExtDir, absPath).replace(/\\/g, '/');
    return { entry, url: `/api/user-ext/${encodeURIComponent(relToExt)}` };
  });
}

/**
 * Resolve the user extensions directory to an absolute path.
 * Mirrors the logic in extensions-loader.js discoverUserExtensions().
 */
function resolveUserExtDir() {
  let raw = '';
  try {
    const settings = readFile(dataDir, 'settings.json');
    if (settings) raw = expandTilde(JSON.parse(settings).user_extensions_dir || '');
  } catch { /* ignore */ }

  if (!raw) return path.join(path.dirname(dataDir), 'extensions');
  if (!path.isAbsolute(raw)) return path.resolve(path.dirname(dataDir), raw);
  return raw;
}

// ── API handler ──────────────────────────────────────────────────────────────

async function handleAPI(req, res, url) {
  const route = url.pathname.slice(4); // strip '/api'

  // GET /api/platform
  if (req.method === 'GET' && route === '/platform') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(process.platform);
    return;
  }

  // GET /api/data-dir
  if (req.method === 'GET' && route === '/data-dir') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(dataDir);
    return;
  }

  // GET /api/config
  if (req.method === 'GET' && route === '/config') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(config));
    return;
  }

  // PUT /api/config
  if (req.method === 'PUT' && route === '/config') {
    const body = await readBody(req);
    const newConfig = JSON.parse(body);
    Object.assign(config, newConfig);
    saveConfig(config);
    res.writeHead(200);
    res.end();
    return;
  }

  // GET /api/timezone
  if (req.method === 'GET' && route === '/timezone') {
    const tz = (config.default_timezone && config.default_timezone !== 'auto')
      ? config.default_timezone
      : Intl.DateTimeFormat().resolvedOptions().timeZone;
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(tz);
    return;
  }

  // GET /api/file?path=<relative>
  if (req.method === 'GET' && route === '/file') {
    const relPath = url.searchParams.get('path');
    if (!relPath || !safePath(dataDir, relPath)) {
      res.writeHead(403);
      res.end('Forbidden: path outside data directory');
      return;
    }
    const content = readFile(dataDir, relPath);
    if (content === null) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(content);
    return;
  }

  // PUT /api/file?path=<relative>
  if (req.method === 'PUT' && route === '/file') {
    const relPath = url.searchParams.get('path');
    if (!relPath || !safePath(dataDir, relPath)) {
      res.writeHead(403);
      res.end('Forbidden: path outside data directory');
      return;
    }
    const body = await readBody(req);
    await writeFileAtomic(dataDir, relPath, body);
    res.writeHead(200);
    res.end();
    return;
  }

  // GET /api/extensions
  if (req.method === 'GET' && route === '/extensions') {
    const userExtDir = resolveUserExtDir();
    const rawUrls = getExtensionUrls(dataDir, __dirname, userExtDir);
    const httpUrls = transformExtensionUrls(rawUrls);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(httpUrls));
    return;
  }

  // GET /api/user-ext/<encoded-path>  — serve a user extension file
  if (req.method === 'GET' && route.startsWith('/user-ext/')) {
    const reqPath = decodeURIComponent(route.slice('/user-ext/'.length));
    const userExtDir = resolveUserExtDir();
    const resolved = safePath(userExtDir, reqPath);
    if (!resolved || !resolved.endsWith('.js') || !fs.existsSync(resolved)) {
      res.writeHead(403);
      res.end('Forbidden: path outside user extensions directory');
      return;
    }
    const content = fs.readFileSync(resolved, 'utf-8');
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    res.end(content);
    return;
  }

  // POST /api/notify
  if (req.method === 'POST' && route === '/notify') {
    const body = JSON.parse(await readBody(req));
    notify(body.title, body.body, body.options || {});
    res.writeHead(200);
    res.end();
    return;
  }

  // POST /api/log
  if (req.method === 'POST' && route === '/log') {
    const line = await readBody(req);
    appendLog(line);
    res.writeHead(200);
    res.end();
    return;
  }

  // GET /api/events — SSE stream for file change notifications
  if (req.method === 'GET' && route === '/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });
    res.write(':ok\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  res.writeHead(404);
  res.end('Not found');
}

// ── Static file handler ──────────────────────────────────────────────────────

function serveStatic(req, res, url) {
  let filePath = url.pathname;
  if (filePath === '/') filePath = '/index.html';

  // Strip leading slash — path.resolve treats absolute paths specially
  const relPath = filePath.replace(/^\/+/, '');
  const absPath = safePath(path.join(__dirname, 'frontend'), relPath);
  if (!absPath) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(absPath);
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(absPath);
  res.writeHead(200, { 'Content-Type': mime });
  res.end(content);
}

// ── Server ───────────────────────────────────────────────────────────────────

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
      serveStatic(req, res, url);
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
  console.log(`Calendorio v${APP_VERSION} — browser mode`);
  console.log(`  Server:    ${url}`);
  console.log(`  Data dir:  ${dataDir}`);

  if (!headless) {
    const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open';
    execFile(cmd, [url], (err) => {
      if (err) console.warn(`Could not open browser: ${err.message}`);
    });
  }
});
