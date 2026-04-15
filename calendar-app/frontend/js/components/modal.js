/**
 * Shared modal manager.
 *
 * Handles overlay show/hide, Escape key, overlay-click-to-close,
 * and cleanup. Dialogs use this instead of duplicating the pattern.
 */

import { el, clearChildren, makeDraggable } from '../util/dom.js';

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
 * @returns {{ modal: HTMLElement, close: function }}
 */
export function openModal(opts = {}) {
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.remove('hidden');
  clearChildren(overlay);

  const modal = el('div', { class: ['modal', opts.className].filter(Boolean).join(' ') });
  if (opts.style) Object.assign(modal.style, opts.style);

  // Title
  const titleEl = el('h2', { textContent: opts.title || '' });
  modal.appendChild(titleEl);
  if (opts.draggable !== false) {
    makeDraggable(modal, titleEl);
  }

  overlay.appendChild(modal);

  function close() {
    overlay.classList.add('hidden');
    clearChildren(overlay);
    document.removeEventListener('keydown', onKeyDown);
    opts.onClose?.();
  }

  function tryClose() {
    if (opts.onBeforeClose && opts.onBeforeClose() === false) return;
    close();
  }

  function onKeyDown(e) {
    // Let caller handle keys first (e.g. shortcut capture)
    if (opts.onKeyDown?.(e) === false) return;
    if (e.key === 'Escape') tryClose();
  }

  document.addEventListener('keydown', onKeyDown);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) tryClose();
  });

  return { modal, close, tryClose };
}
