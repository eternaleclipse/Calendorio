/**
 * Validates the CSS boundary between core and extensions.
 *
 * Core CSS files should not define classes that are only used by extensions.
 * Extension-specific CSS belongs in css_code/css_files exports, not in core.
 *
 * When this test fails, move the flagged CSS class from the core CSS file
 * into the extension's css_code or a css_files stylesheet.
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(process.cwd(), 'frontend');
const CORE_CSS_DIR = path.join(ROOT, 'css');
const CORE_JS_DIRS = ['core', 'components', 'util'].map(d => path.join(ROOT, 'js', d));
const CORE_JS_FILES = ['app.js', 'state.js', 'storage.js', 'keyboard.js', 'consts.js', 'http-backend.js']
  .map(f => path.join(ROOT, 'js', f));
const EXT_DIR = path.join(ROOT, 'js', 'extensions');

// Classes that are infrastructure / shared primitives — used by extensions
// through core-provided components (modals, forms, buttons), not because
// extensions own the CSS. Keep this list minimal and intentional.
const INFRASTRUCTURE_CLASSES = new Set([
  // Layout utilities
  'hidden', 'active', 'open', 'collapsed', 'focused',
  // Buttons
  'btn', 'btn-primary', 'btn-danger', 'btn-icon',
  // Modal framework
  'modal', 'modal-overlay', 'modal-body', 'modal-titlebar', 'modal-drag-grip',
  'modal-tabs', 'modal-tab-btn', 'modal-tab-panel',
  'modal-section', 'modal-section-header', 'modal-section-chevron', 'modal-section-content',
  'modal-section-divider', 'modal-actions',
  'extensions-list', 'extension-row', 'extension-status', 'extensions-empty',
  // Forms
  'form-group', 'form-row', 'form-group-row', 'form-group-disabled', 'derived',
  'form-check', 'radio-group', 'duration-picker',
  // Toast
  'toast', 'toast-visible', 'toast-info', 'toast-success', 'toast-warn', 'toast-error',
  // Prompt dialog (shared component used by multiple extensions)
  'prompt-overlay', 'prompt-dialog', 'prompt-hint', 'prompt-input',
  'prompt-message', 'prompt-remember', 'prompt-actions',
  // Selection (core renders these, extensions trigger selection via API)
  'selected', 'multi-selected', 'selected-primary', 'event-focus',
  'event-grouped', 'group-selected', 'group-hover',
  // Searchable list (reusable component)
  'searchable-list', 'searchable-list-input', 'searchable-list-items', 'searchable-list-empty',
  // Event block (core renders, extensions read/decorate)
  'event-block', 'event-block-title', 'event-block-time',
  'event-compact', 'event-micro', 'break-event', 'all-day',
  'event-segment', 'segment-first', 'segment-last',
  'resize-handle-top', 'resize-handle-bottom',
  // Calendar/grid (core view infrastructure)
  'day-column', 'day-header', 'all-day-cell', 'all-day-row',
  'month-day-cell', 'month-week-row',
  // Header widget container (core provides, extensions fill)
  'header-widget-group',
]);

/** Recursively collect all .css files under a directory. */
function collectFiles(dir, ext) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectFiles(full, ext));
    else if (entry.name.endsWith(ext)) results.push(full);
  }
  return results;
}

/** Extract CSS class names from a CSS file's content. */
function extractCSSClasses(content) {
  const classes = new Set();
  // Match class selectors: .class-name (possibly chained like .a.b or .a .b)
  for (const match of content.matchAll(/\.([a-zA-Z_][\w-]*)/g)) {
    classes.add(match[1]);
  }
  return classes;
}

/** Check if a JS source references a CSS class name. */
function jsReferencesClass(content, className) {
  return content.includes(className);
}

describe('CSS boundary: core CSS should not contain extension-only classes', () => {
  // Collect all core JS source code
  const coreJsSources = [];
  for (const dir of CORE_JS_DIRS) {
    if (fs.existsSync(dir)) {
      for (const f of collectFiles(dir, '.js')) {
        coreJsSources.push(fs.readFileSync(f, 'utf-8'));
      }
    }
  }
  for (const f of CORE_JS_FILES) {
    if (fs.existsSync(f)) coreJsSources.push(fs.readFileSync(f, 'utf-8'));
  }
  // Also include the HTML file — it references some classes directly
  const htmlPath = path.join(ROOT, 'index.html');
  if (fs.existsSync(htmlPath)) coreJsSources.push(fs.readFileSync(htmlPath, 'utf-8'));

  const coreJsAll = coreJsSources.join('\n');

  // Collect all extension JS source code
  const extJsSources = collectFiles(EXT_DIR, '.js')
    .map(f => fs.readFileSync(f, 'utf-8'));
  const extJsAll = extJsSources.join('\n');

  // Collect all core CSS files and their classes
  const coreCssFiles = collectFiles(CORE_CSS_DIR, '.css');

  for (const cssFile of coreCssFiles) {
    const relPath = path.relative(ROOT, cssFile);
    const content = fs.readFileSync(cssFile, 'utf-8');
    const classes = extractCSSClasses(content);

    for (const cls of classes) {
      if (INFRASTRUCTURE_CLASSES.has(cls)) continue;

      // Only flag classes that exist in extension JS but not in core JS
      const inCore = jsReferencesClass(coreJsAll, cls);
      const inExt = jsReferencesClass(extJsAll, cls);

      if (!inCore && inExt) {
        it(`${relPath}: class ".${cls}" is only used by extensions — move to css_code/css_files`, () => {
          expect.unreachable(
            `CSS class ".${cls}" in ${relPath} is not referenced by any core JS file, ` +
            `only by extension(s). Move it to the extension's css_code export or a css_files stylesheet.`
          );
        });
      }
    }
  }

  // At least one assertion so the suite doesn't silently pass with 0 tests
  it('core CSS was scanned', () => {
    expect(coreCssFiles.length).toBeGreaterThan(0);
  });
});
