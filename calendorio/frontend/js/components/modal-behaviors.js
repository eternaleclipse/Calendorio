/**
 * Default modal keyboard behaviors.
 *
 * Each behavior is a handler function registered via the modal key registry.
 * Handlers return false to pass through (let the next handler try);
 * any other return value means "consumed."
 *
 * Prerequisites (tabBar exists? focus on a header?) are checked inside
 * each handler, not at registration time.
 */

import { isEditableTarget } from './modal-keys.js';
import { resetModalPosition } from '../util/dom.js';
import { eventToCombo, getShortcuts } from '../keyboard.js';

// ── Helpers ──────────────────────────────────────────────────────────────────

function focusableElements(modal) {
  return modal.querySelectorAll(
    'input, select, textarea, button, [tabindex]:not([tabindex="-1"])'
  );
}

// ── Behaviors ────────────────────────────────────────────────────────────────

function escapeClose(e, { tryClose }) {
  tryClose();
}

function enterSubmit(e, { modal, searchInput, opts }) {
  if (opts.enterSubmits === false) return false;
  const tag = e.target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return false;
  if (e.target === searchInput) return false;
  modal.querySelector('.btn-primary')?.click();
}

function searchFocus(e, { searchInput }) {
  if (!searchInput) return false;
  searchInput.focus();
}

function tabSwitch(e, { tabBar }) {
  if (!tabBar) return false;
  if (isEditableTarget(document.activeElement)) return false;
  const btns = [...tabBar.querySelectorAll('.modal-tab-btn')];
  const activeIdx = btns.findIndex(b => b.classList.contains('active'));
  const direction = e.key === 'ArrowRight' ? 1 : -1;
  const next = (activeIdx + direction + btns.length) % btns.length;
  btns[next]?.click();
}

function sectionHeaderNav(e, { modal }) {
  const headers = [...modal.querySelectorAll('.modal-section-header')];
  const idx = headers.indexOf(document.activeElement);
  if (idx < 0) return false;
  const direction = (e.key === 'ArrowDown' || e.key === 'PageDown') ? 1 : -1;
  const target = Math.max(0, Math.min(idx + direction, headers.length - 1));
  headers[target]?.focus();
  headers[target]?.scrollIntoView({ block: 'nearest' });
}

function pageNav(e, { modal }) {
  const headers = [...modal.querySelectorAll('.modal-section-header')];
  if (headers.length === 0) return false;
  if (document.activeElement?.tagName === 'SELECT') return false;

  const onHeader = headers.indexOf(document.activeElement);
  const parentSection = document.activeElement?.closest?.('.modal-section');
  const sections = [...modal.querySelectorAll('.modal-section')];
  const inSectionIdx = sections.indexOf(parentSection);

  let target;
  if (e.key === 'PageDown') {
    target = onHeader >= 0
      ? Math.min(onHeader + 1, headers.length - 1)
      : (inSectionIdx >= 0 ? Math.min(inSectionIdx + 1, headers.length - 1) : 0);
  } else {
    target = onHeader >= 0
      ? Math.max(onHeader - 1, 0)
      : (inSectionIdx >= 0 ? inSectionIdx : 0);
  }
  headers[target]?.focus();
  headers[target]?.scrollIntoView({ block: 'nearest' });
}

function resetPosition(e, { modal }) {
  const combo = eventToCombo(e);
  if (!combo || !getShortcuts('ui.reset-popup-position').includes(combo)) return false;
  resetModalPosition(modal);
}

function trapFocus(e, { modal }) {
  const focusable = focusableElements(modal);
  if (focusable.length === 0) return false;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey) {
    if (document.activeElement === first || !modal.contains(document.activeElement)) {
      last.focus();
      return true;
    }
  } else {
    if (document.activeElement === last || !modal.contains(document.activeElement)) {
      first.focus();
      return true;
    }
  }
  return false; // not at boundary — let browser handle native Tab
}

// ── Registration ─────────────────────────────────────────────────────────────

/**
 * Register all default modal keyboard behaviors.
 * @param {ReturnType<import('./modal-keys.js').createModalKeys>} keys
 */
export function registerModalDefaults(keys) {
  keys.on('Escape', escapeClose);
  keys.on('Enter', enterSubmit);
  keys.on('Ctrl+f', searchFocus);
  keys.on('Meta+f', searchFocus);
  keys.on('ArrowLeft', tabSwitch);
  keys.on('ArrowRight', tabSwitch);
  keys.on('ArrowDown', sectionHeaderNav);
  keys.on('ArrowUp', sectionHeaderNav);
  keys.on('PageDown', pageNav);
  keys.on('PageUp', pageNav);
  keys.on('*', resetPosition);
  keys.on('Tab', trapFocus);
  keys.on('Shift+Tab', trapFocus);
}
