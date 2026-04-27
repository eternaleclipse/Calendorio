/**
 * Shared modal manager.
 *
 * Handles overlay show/hide, Escape key, overlay-click-to-close,
 * and cleanup. Dialogs use this instead of duplicating the pattern.
 */

import { el, clearChildren, makeDraggable, resetModalPosition } from '../util/dom.js';
import { bus } from '../util/event-bus.js';
import { eventToCombo, getShortcuts } from '../keyboard.js';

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
 * @param {function} [opts.onKeyDown] - extra keydown handler (called before Escape check)
 * @param {boolean} [opts.enterSubmits=true] - Enter clicks .btn-primary (skips textarea/select/button/search)
 * @param {Object} [opts.searchable] - adds a filter input at the top of body
 * @param {string} [opts.searchable.placeholder] - placeholder text for the search input
 * @param {function} [opts.searchable.onFilter] - called with the trimmed lowercase query
 * @param {string} [opts.toggleAction] - keyboard action ID (e.g. 'ui.settings') whose combos close the modal
 * @param {Array<{label: string, render: function(HTMLElement):void}>} [opts.tabs] - tab configuration; if provided, body contains tab bar + panels
 * @returns {{ modal: HTMLElement, body: HTMLElement, close: function, tryClose: function, searchInput: HTMLElement|null }}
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

  // Notify extensions a popup was created
  bus.emit('popup:created', { element: modal, title: opts.title || '' });

  function close() {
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

  function onKeyDown(e) {
    // Let caller handle keys first (e.g. shortcut capture)
    if (opts.onKeyDown?.(e) === false) return;
    // Tab switching via ArrowLeft/Right (only when tabs exist and not in input)
    if (tabBar && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        const btns = [...tabBar.querySelectorAll('.modal-tab-btn')];
        const activeIdx = btns.findIndex(b => b.classList.contains('active'));
        const next = e.key === 'ArrowRight'
          ? (activeIdx + 1) % btns.length
          : (activeIdx - 1 + btns.length) % btns.length;
        btns[next]?.click();
      }
    }
    // ArrowDown/Up on a section header jumps to adjacent headers
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const headers = [...modal.querySelectorAll('.modal-section-header')];
      const onHeader = headers.indexOf(document.activeElement);
      if (onHeader >= 0) {
        e.preventDefault();
        const target = e.key === 'ArrowDown'
          ? Math.min(onHeader + 1, headers.length - 1)
          : Math.max(onHeader - 1, 0);
        headers[target]?.focus();
        headers[target]?.scrollIntoView({ block: 'nearest' });
      }
      // When not on a header, arrows pass through (inputs, selects, etc.)
    }
    // PageUp/PageDown jumps between section headers
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      const headers = [...modal.querySelectorAll('.modal-section-header')];
      if (headers.length > 0) {
        const tag = document.activeElement?.tagName;
        if (tag !== 'SELECT') {
          e.preventDefault();
          const onHeader = headers.indexOf(document.activeElement);
          // Find which section contains focus
          const parentSection = document.activeElement?.closest?.('.modal-section');
          const sections = [...modal.querySelectorAll('.modal-section')];
          const inSectionIdx = sections.indexOf(parentSection);

          let target;
          if (e.key === 'PageDown') {
            if (onHeader >= 0) {
              // On a header → go to next header
              target = Math.min(onHeader + 1, headers.length - 1);
            } else {
              // Inside a section → go to the NEXT section's header
              target = inSectionIdx >= 0 ? Math.min(inSectionIdx + 1, headers.length - 1) : 0;
            }
          } else {
            if (onHeader >= 0) {
              // On a header → go to previous header
              target = Math.max(onHeader - 1, 0);
            } else {
              // Inside a section → go to THIS section's header
              target = inSectionIdx >= 0 ? inSectionIdx : 0;
            }
          }
          headers[target]?.focus();
          headers[target]?.scrollIntoView({ block: 'nearest' });
        }
      }
    }
    // Reset popup position (respects user-remapped shortcut)
    const combo = eventToCombo(e);
    if (combo && getShortcuts('ui.reset-popup-position').includes(combo)) {
      e.preventDefault();
      e.stopPropagation();
      resetModalPosition(modal);
      return;
    }
    // Ctrl+F → focus search
    if (searchInput && (e.ctrlKey || e.metaKey) && e.key === 'f') {
      e.preventDefault();
      e.stopPropagation();
      searchInput.focus();
      return;
    }
    // Enter → submit (click .btn-primary)
    if (opts.enterSubmits !== false && e.key === 'Enter') {
      const tag = e.target.tagName;
      if (tag !== 'TEXTAREA' && tag !== 'SELECT' && tag !== 'BUTTON' && e.target !== searchInput) {
        e.preventDefault();
        modal.querySelector('.btn-primary')?.click();
        return;
      }
    }
    if (e.key === 'Escape') tryClose();
    // Tab trapping — keep focus within the modal
    if (e.key === 'Tab') {
      const focusable = modal.querySelectorAll(
        'input, select, textarea, button, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !modal.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last || !modal.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  }

  document.addEventListener('keydown', onKeyDown);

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

  return { modal, body, close, tryClose, searchInput };
}
