/**
 * Cordova before_build hook.
 *
 * Populates www/ with frontend assets before `cordova prepare` copies
 * them into the platform. Gradle patches run in after_prepare.js instead,
 * since prepare regenerates gradle.properties.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORDOVA_DIR = path.dirname(__dirname);             // cordova/
const PROJECT_DIR = path.dirname(CORDOVA_DIR);           // calendorio/
const FRONTEND_DIR = path.join(PROJECT_DIR, 'frontend');
const WWW_DIR = path.join(CORDOVA_DIR, 'www');

// ── Helpers ─────────────────────────────────────────────────────────────────

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// ── Step 1: Copy frontend assets ────────────────────────────────────────────

console.log('[before_build] Copying frontend assets to www/');

// Clear www/ except node_modules (shouldn't exist, but safety)
if (fs.existsSync(WWW_DIR)) {
  fs.rmSync(WWW_DIR, { recursive: true });
}
fs.mkdirSync(WWW_DIR, { recursive: true });

copyDirSync(path.join(FRONTEND_DIR, 'css'), path.join(WWW_DIR, 'css'));
copyDirSync(path.join(FRONTEND_DIR, 'js'), path.join(WWW_DIR, 'js'));

// ── Step 2: Copy cordova-backend.js ─────────────────────────────────────────

console.log('[before_build] Copying cordova-backend.js');
fs.copyFileSync(
  path.join(CORDOVA_DIR, 'src', 'cordova-backend.js'),
  path.join(WWW_DIR, 'js', 'cordova-backend.js')
);

// ── Step 3: Generate extension manifest ─────────────────────────────────────

console.log('[before_build] Generating extension manifest');
const manifestJSON = execFileSync(
  'node',
  [path.join(CORDOVA_DIR, 'build-extension-manifest.mjs')],
  { cwd: PROJECT_DIR, encoding: 'utf-8' }
);

// ── Step 4: Write index.html ────────────────────────────────────────────────

console.log('[before_build] Writing index.html');
const indexHTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self' data: 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: content:;">
  <title>Calendorio</title>
  <link rel="stylesheet" href="css/main.css">
  <script src="cordova.js"><\/script>
</head>
<body>
  <div id="app">
    <header id="header-bar"></header>
    <div id="main-layout">
      <aside id="calendar-panel" class="sidebar"></aside>
      <main id="calendar-container"></main>
      <aside id="right-panel" class="right-panel collapsed"></aside>
    </div>
  </div>
  <div id="modal-overlay" class="modal-overlay hidden"></div>
  <script id="ext-manifest" type="application/json">${manifestJSON.trim()}<\/script>
  <script type="module" src="js/cordova-backend.js"><\/script>
  <script type="module" src="js/http-backend.js"><\/script>
  <script type="module" src="js/app.js"><\/script>
</body>
</html>
`;

fs.writeFileSync(path.join(WWW_DIR, 'index.html'), indexHTML);

console.log('[before_build] Done.');
