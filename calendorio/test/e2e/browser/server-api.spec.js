/**
 * Server API tests — replaces the old manual_server_smoke.sh.
 * Tests all REST endpoints using fetch() against the running server.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, stopServer } from './helpers/server.js';

let server;

before(async () => {
  server = await startServer();
});

after(() => {
  stopServer(server);
});

describe('Static files', () => {
  it('GET / returns 200', async () => {
    const res = await fetch(`${server.baseUrl}/`);
    assert.equal(res.status, 200);
  });

  it('GET /js/app.js returns 200', async () => {
    const res = await fetch(`${server.baseUrl}/js/app.js`);
    assert.equal(res.status, 200);
  });

  it('GET /css/main.css returns 200', async () => {
    const res = await fetch(`${server.baseUrl}/css/main.css`);
    assert.equal(res.status, 200);
  });

  it('GET /js/http-backend.js returns 200', async () => {
    const res = await fetch(`${server.baseUrl}/js/http-backend.js`);
    assert.equal(res.status, 200);
  });
});

describe('API endpoints', () => {
  it('GET /api/platform returns process.platform', async () => {
    const res = await fetch(`${server.baseUrl}/api/platform`);
    const text = await res.text();
    assert.equal(text, process.platform);
  });

  it('GET /api/config returns JSON with data_dir', async () => {
    const res = await fetch(`${server.baseUrl}/api/config`);
    const json = await res.json();
    assert.ok(json.data_dir);
  });

  it('GET /api/file returns settings.json', async () => {
    const res = await fetch(`${server.baseUrl}/api/file?path=settings.json`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.ok('week_start_day' in json || 'version' in json);
  });

  it('GET /api/extensions returns array with undo', async () => {
    const res = await fetch(`${server.baseUrl}/api/extensions`);
    const json = await res.json();
    assert.ok(Array.isArray(json));
    assert.ok(json.some(e => e.entry === 'undo'));
  });

  it('GET extension file returns 200', async () => {
    const res = await fetch(`${server.baseUrl}/js/extensions/undo/main.js`);
    assert.equal(res.status, 200);
  });
});

describe('Security', () => {
  it('path traversal via /api/file is blocked (403)', async () => {
    const res = await fetch(`${server.baseUrl}/api/file?path=../../etc/passwd`);
    assert.equal(res.status, 403);
  });

  it('path traversal via /api/file with encoded dots is blocked', async () => {
    const res = await fetch(`${server.baseUrl}/api/file?path=..%2F..%2Fetc%2Fpasswd`);
    assert.equal(res.status, 403);
  });
});

describe('SSE endpoint', () => {
  it('GET /api/events sends :ok keepalive', async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    try {
      const res = await fetch(`${server.baseUrl}/api/events`, { signal: controller.signal });
      const reader = res.body.getReader();
      const { value } = await reader.read();
      const text = new TextDecoder().decode(value);
      assert.ok(text.includes(':ok'), `Expected :ok in SSE stream, got: ${text}`);
    } catch (e) {
      if (e.name !== 'AbortError') throw e;
    } finally {
      clearTimeout(timeoutId);
      controller.abort();
    }
  });
});

describe('Logging', () => {
  it('POST /api/log returns 200', async () => {
    const res = await fetch(`${server.baseUrl}/api/log`, {
      method: 'POST',
      body: 'e2e test log line',
    });
    assert.equal(res.status, 200);
  });
});
