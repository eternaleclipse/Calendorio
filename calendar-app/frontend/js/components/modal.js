/**
 * Shared modal manager.
 *
 * Handles overlay show/hide, Escape key, overlay-click-to-close,
 * and cleanup. Dialogs use this instead of duplicating the pattern.
 */

import { el, clearChildren, makeDraggable } from '../util/dom.js';
import { bus } from '../util/event-bus.js';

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

  // Notify extensions a popup was created
  bus.emit('popup:created', { element: modal, title: opts.title || '' });

  function close() {
    overlay.classList.add('hidden');
    clearChildren(overlay);
    document.removeEventListener('keydown', onKeyDown);
    overlay.removeEventListener('mousedown', onOverlayMouseDown);
    overlay.removeEventListener('click', onOverlayClick);
    bus.emit('popup:closed', { element: modal, title: opts.title || '' });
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

  return { modal, body, close, tryClose };
}
