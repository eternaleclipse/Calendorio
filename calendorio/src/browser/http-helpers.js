/**
 * HTTP infrastructure helpers for the browser mode server.
 * ES module.
 */

import fs from 'fs';
import path from 'path';

// ── MIME types ───────────────────────────────────────────────────────────────

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
};

export const MIME_TYPE_DEFAULT = 'application/octet-stream';

// ── Path security ────────────────────────────────────────────────────────────

/**
 * Resolve a relative path against a base and verify it stays within bounds.
 * Returns the resolved absolute path, or null if it escapes the base.
 *
 * Defense-in-depth — Node's path.resolve already throws on null bytes and
 * normalises `..`, and the containment check below would reject any escape.
 * The explicit rejects make the security intent obvious and survive a future
 * Node behavioural change.
 */
export function safePath(base, relative) {
  if (!relative) {
    return null;
  }
  if (relative.includes('\0') || relative.includes('..')) {
    return null;
  }
  const resolved = path.resolve(base, relative);
  if (resolved === base || resolved.startsWith(base + path.sep)) {
    return resolved;
  }
  return null;
}

// ── Request body helper ──────────────────────────────────────────────────────

/** Max request body size (10 MB). */
const MAX_BODY_BYTES = 10 * 1024 * 1024;

export function readBody(req) {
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

// ── Safe parsers ─────────────────────────────────────────────────────────────

/**
 * Parse JSON. Returns the parsed value, or undefined on parse failure.
 * Used by request handlers to convert "invalid JSON" into a 400 response.
 * `undefined` is the sentinel: JSON has no `undefined` literal, so there is
 * no ambiguity with a legitimately-parsed value.
 */
export function tryParseJSON(s) {
  try { return JSON.parse(s); }
  catch { return undefined; }
}

/**
 * Decode a URI component. Returns the decoded string, or undefined on a
 * malformed %-sequence. Used by request handlers to convert "invalid URL
 * encoding" into a 400 response.
 */
export function tryDecode(s) {
  try { return decodeURIComponent(s); }
  catch { return undefined; }
}

// ── File serving ─────────────────────────────────────────────────────────────

/**
 * Serve a file from disk over HTTP with safety checks and MIME detection.
 *
 * - Containment: `relPath` must resolve inside `base` (via safePath).
 * - Extension whitelist (optional): if `allowedExtensions` is given, the
 *   resolved file extension must be in the list (otherwise 403).
 * - Existence: 404 if file doesn't exist or is a directory.
 * - Content-Type: from MIME_TYPES by extension, or `mimeOverride`, or default.
 *
 * @param {http.ServerResponse} res
 * @param {string} base - absolute base directory
 * @param {string} relPath - path relative to base
 * @param {{ allowedExtensions?: string[], mimeOverride?: string }} [options]
 */
export function serveFile(res, base, relPath, options = {}) {
  const { allowedExtensions, mimeOverride } = options;

  const abs = safePath(base, relPath);
  if (!abs) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(abs);
  if (allowedExtensions && !allowedExtensions.includes(ext)) {
    res.writeHead(403);
    res.end('Forbidden: file type not allowed');
    return;
  }

  const stat = fs.statSync(abs, { throwIfNoEntry: false });
  if (!stat?.isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const mime = mimeOverride || MIME_TYPES[ext] || MIME_TYPE_DEFAULT;
  const content = fs.readFileSync(abs);
  res.writeHead(200, { 'Content-Type': mime });
  res.end(content);
}

/** Serve the frontend static tree. Delegates to serveFile. */
export function serveStatic(req, res, url, frontendDir) {
  let filePath = url.pathname;
  if (filePath === '/') filePath = '/index.html';

  // Strip leading slash — path.resolve treats absolute paths specially
  const relPath = filePath.replace(/^\/+/, '');
  serveFile(res, frontendDir, relPath);
}
