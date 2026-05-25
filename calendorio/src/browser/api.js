/**
 * REST API handler for browser mode.
 *
 * Exports a factory that creates the handleAPI function. `config` and
 * `sseClients` are received via closure; `dataDir` is derived (once, at
 * factory creation) from `config`. `rootDir` is a module-level constant.
 *
 * ES module.
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { saveConfig, resolveDataDir } from '../utils/config.js';
import { readFileAtomic, writeFileAtomic } from '../utils/file-ops.js';
import { getExtensionUrls, resolveUserExtDir } from '../utils/extensions-loader.js';
import { notify } from '../utils/platform-notify.js';
import { appendLog } from '../utils/log-ops.js';
import { safePath, readBody, serveFile, tryParseJSON, tryDecode } from './http-helpers.js';
import { pathToUrlSegment } from '../utils/path-url.js';
import { debugMode } from '../utils/debug.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.dirname(__dirname);

/** SSE keepalive interval — `:` comment lines keep idle sockets warm
 *  against proxies/load balancers that drop long-lived idle connections. */
const KEEPALIVE_MS = 30_000;

/**
 * Convert one file:// extension URL into an HTTP-servable path.
 * Built-in extensions (under frontendDir) → relative-to-frontend path.
 * User extensions (under userExtDir) → /api/user-ext/<encoded-path>.
 */
function transformFileUrl(fileUrl, frontendDir, userExtDir) {
  if (!fileUrl) return null;
  let absPath;
  try {
    absPath = fileURLToPath(fileUrl);
  } catch {
    absPath = fileUrl;
  }

  if (absPath === frontendDir || absPath.startsWith(frontendDir + path.sep)) {
    return pathToUrlSegment(absPath.slice(frontendDir.length));
  }

  const relToExt = pathToUrlSegment(path.relative(userExtDir, absPath));
  return `/api/user-ext/${encodeURIComponent(relToExt)}`;
}

/**
 * Transform a list of file:// extension URLs into HTTP-servable paths.
 */
function transformExtensionUrls(extUrls, frontendDir, userExtDir) {
  return extUrls.map(({ entry, url, cssUrl }) => ({
    entry,
    url: transformFileUrl(url, frontendDir, userExtDir),
    cssUrl: transformFileUrl(cssUrl, frontendDir, userExtDir),
  }));
}

/**
 * Create the API request handler.
 *
 * @param {object} params
 * @param {object} params.config    - app config object (mutated by PUT /api/config)
 * @param {Set} params.sseClients   - set of active SSE response objects
 * @returns {Function} async (req, res, url) handler
 */
export function createAPIHandler({ config, sseClients }) {
  const dataDir = resolveDataDir(config);

  return async function handleAPI(req, res, url) {
    const route = url.pathname.slice(4); // strip '/api'

    // GET /api/platform
    if (req.method === 'GET' && route === '/platform') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(process.platform);
      return;
    }

    // GET /api/debug-mode
    if (req.method === 'GET' && route === '/debug-mode') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(debugMode ? '1' : '0');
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
      const newConfig = tryParseJSON(await readBody(req));
      if (newConfig === undefined) {
        res.writeHead(400);
        res.end('Invalid JSON');
        return;
      }
      Object.assign(config, newConfig);
      saveConfig(config);
      res.writeHead(200);
      res.end();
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
      const content = readFileAtomic(dataDir, relPath);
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
      writeFileAtomic(dataDir, relPath, body);
      res.writeHead(200);
      res.end();
      return;
    }

    // GET /api/extensions
    if (req.method === 'GET' && route === '/extensions') {
      const rawUrls = getExtensionUrls(dataDir, rootDir);
      const frontendDir = path.join(rootDir, 'frontend');
      const userExtDir = resolveUserExtDir(dataDir);
      const httpUrls = transformExtensionUrls(rawUrls, frontendDir, userExtDir);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(httpUrls));
      return;
    }

    // GET /api/user-ext/<encoded-path>  — serve a user extension file
    if (req.method === 'GET' && route.startsWith('/user-ext/')) {
      const reqPath = tryDecode(route.slice('/user-ext/'.length));
      if (reqPath === undefined) {
        res.writeHead(400);
        res.end('Invalid URL encoding');
        return;
      }
      serveFile(res, resolveUserExtDir(dataDir), reqPath, { allowedExtensions: ['.js', '.css'] });
      return;
    }

    // POST /api/notify
    if (req.method === 'POST' && route === '/notify') {
      const body = tryParseJSON(await readBody(req));
      if (body === undefined) {
        res.writeHead(400);
        res.end('Invalid JSON');
        return;
      }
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

    // GET /api/events — SSE (Server-Sent Events) stream for file-change
    // notifications. Browser-mode equivalent of preload.js's onFileChanged
    // callback: the client opens this once, the server keeps the connection
    // alive and writes a `data: {file}` line whenever a data file changes.
    if (req.method === 'GET' && route === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });
      res.write(':ok\n\n');
      sseClients.add(res);

      // `:` is an SSE comment — ignored by EventSource, keeps the socket warm.
      // Cleanup is event-driven (the handler returns before the connection
      // ends), so we listen on both 'close' and 'error' with idempotent
      // cleanup — clearInterval and Set.delete are both no-ops if re-run.
      const keepalive = setInterval(() => res.write(':\n\n'), KEEPALIVE_MS);
      const cleanup = () => {
        clearInterval(keepalive);
        sseClients.delete(res);
      };
      req.on('close', cleanup);
      res.on('error', cleanup);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  };
}
