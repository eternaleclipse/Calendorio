/**
 * Shared modal manager.
 *
 * Handles overlay show/hide, Escape key, overlay-click-to-close,
 * and cleanup. Dialogs use this instead of duplicating the pattern.
 */

import { el, clearChildren, makeDraggable } from '../util/dom.js';
import { bus } from '../util/event-bus.js';
import { eventToCombo, getShortcuts } from '../keyboard.js';
import { createModalKeys } from './modal-keys.js';
import { registerModalDefaults } from './modal-behaviors.js';
import { createLogger } from '../util/logger.js';

const logModal = createLogger('modal');

/**
 * Open a modal dialog.
 *
 * @param {Object} opts
 * @param {string} opts.title - modal heading text
 * @param {boolean} [opts.draggable=true] - make title a drag handle
 * @param {string} [opts.className] - extra class on the modal div
 * @param {Object} [opts.style] - extra inline styles on the modal div
 * @param {function} [opts.onBeforeClose] - return false to prevent close (e.g. discard confirm)
 * @param {function} [opts.onClose] - called after the modal is closed
 * @param {boolean} [opts.enterSubmits=true] - Enter clicks .btn-primary (skips textarea/select/button/search)
 * @param {Object} [opts.searchable] - adds a filter input at the top of body
 * @param {string} [opts.searchable.placeholder] - placeholder text for the search input
 * @param {function} [opts.searchable.onFilter] - called with the trimmed lowercase query
 * @param {string} [opts.toggleAction] - keyboard action ID (e.g. 'ui.settings') whose combos close the modal
 * @param {Array<{label: string, render: function(HTMLElement):void}>} [opts.tabs] - tab configuration; if provided, body contains tab bar + panels
 * @returns {{ modal: HTMLElement, body: HTMLElement, close: function, tryClose: function, searchInput: HTMLElement|null, keys: ReturnType<createModalKeys> }}
 */
export function openModal(opts = {}) {
  const previousFocus = document.activeElement;
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.remove('hidden');
  clearChildren(overlay);

  const modal = el('div', { class: ['modal', opts.className].filter(Boolean).join(' ') });
  if (opts.style) Object.assign(modal.style, opts.style);

  // Title bar (drag handle)
  const titleEl = el('h2', { textContent: opts.title || '' });
  const grip = el('span', { class: 'modal-drag-grip' });
  const titleBar = el('div', { class: 'modal-titlebar' }, [titleEl, grip]);
  modal.appendChild(titleBar);
  if (opts.draggable !== false) {
    makeDraggable(modal, titleBar);
  }

  // Scrollable content body (content goes here, actions go directly in modal)
  const body = el('div', { class: 'modal-body' });
  modal.appendChild(body);

  overlay.appendChild(modal);
  logModal.at(3, `opened: "${opts.title || '(untitled)'}"`);

  // ── Searchable filter input ──
  let searchInput = null;
  if (opts.searchable) {
    searchInput = el('input', {
      type: 'text',
      class: 'searchable-list-input',
      placeholder: opts.searchable.placeholder || 'Filter…',
      autocomplete: 'off',
    });
    searchInput.addEventListener('input', () => {
      opts.searchable.onFilter?.(searchInput.value.trim().toLowerCase());
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && searchInput.value) {
        searchInput.value = '';
        opts.searchable.onFilter?.('');
        e.stopPropagation();
      }
    });
    body.appendChild(searchInput);
  }

  // ── Tabs ──
  let tabBar = null;
  if (opts.tabs && opts.tabs.length > 1) {
    tabBar = el('div', { class: 'modal-tabs' });
    const panels = [];
    for (let i = 0; i < opts.tabs.length; i++) {
      const tab = opts.tabs[i];
      const panel = el('div', { class: 'modal-tab-panel' });
      const btn = el('button', { class: 'modal-tab-btn', textContent: tab.label });
      if (i === 0) {
        btn.classList.add('active');
        panel.classList.add('active');
      }
      btn.addEventListener('click', () => {
        tabBar.querySelectorAll('.modal-tab-btn').forEach(b => b.classList.remove('active'));
        panels.forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        panel.classList.add('active');
      });
      tabBar.appendChild(btn);
      panels.push(panel);
      tab.render(panel);
    }
    body.appendChild(tabBar);
    for (const panel of panels) body.appendChild(panel);
  } else if (opts.tabs && opts.tabs.length === 1) {
    // Single tab: no tab bar, just render content directly into body
    opts.tabs[0].render(body);
  }

  function close() {
    logModal.at(3, `closed: "${opts.title || '(untitled)'}"`);
    overlay.classList.add('hidden');
    clearChildren(overlay);
    document.removeEventListener('keydown', onKeyDown);
    if (onToggleKeyDown) document.removeEventListener('keydown', onToggleKeyDown, true);
    overlay.removeEventListener('mousedown', onOverlayMouseDown);
    overlay.removeEventListener('click', onOverlayClick);
    bus.emit('popup:closed', { element: modal, title: opts.title || '' });
    opts.onClose?.();
    previousFocus?.focus();
  }

  function tryClose() {
    if (opts.onBeforeClose && opts.onBeforeClose() === false) return;
    close();
  }

  // ── Key handler registry ──
  const keys = createModalKeys();
  registerModalDefaults(keys);
  const keyCtx = { modal, body, searchInput, tabBar, tryClose, opts };
  const onKeyDown = (e) => keys.dispatch(e, keyCtx);
  document.addEventListener('keydown', onKeyDown);

  // Notify extensions — keys is available for them to extend
  bus.emit('popup:created', { element: modal, title: opts.title || '', keys });

  // ── Toggle action (capture phase — fires before keyboard.js) ──
  let onToggleKeyDown = null;
  if (opts.toggleAction) {
    onToggleKeyDown = (e) => {
      const combo = eventToCombo(e);
      if (getShortcuts(opts.toggleAction).includes(combo)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        tryClose();
      }
    };
    document.addEventListener('keydown', onToggleKeyDown, true);
  }

  // Track whether mousedown started inside the modal to prevent
  // false-positive "click outside" when user drags text out of the modal.
  let mouseDownInsideModal = false;

  function onOverlayMouseDown(e) {
    mouseDownInsideModal = modal.contains(e.target);
  }

  function onOverlayClick(e) {
    if (e.target === overlay && !mouseDownInsideModal) tryClose();
    mouseDownInsideModal = false;
  }

  overlay.addEventListener('mousedown', onOverlayMouseDown);
  overlay.addEventListener('click', onOverlayClick);

  return { modal, body, close, tryClose, searchInput, keys };
}
