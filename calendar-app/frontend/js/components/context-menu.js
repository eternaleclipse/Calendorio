/**
 * Right-click context menu for calendar events and time slots.
 */

import { el } from '../util/dom.js';
import { setContextMenuOpenFn } from '../keyboard.js';

let activeMenu = null;
let menuItems = [];   // flat list of actionable item elements
let focusedIdx = -1;

// Register the open-check with keyboard so it can yield when menu is open
setContextMenuOpenFn(() => activeMenu !== null);

/**
 * Show a context menu at the given position.
 *
 * @param {number} x - clientX
 * @param {number} y - clientY
 * @param {Array<{label: string, action: Function, danger?: boolean} | 'separator'>} items
 * @param {Object} [opts]
 * @param {boolean} [opts.fromKeyboard] - if true, auto-focus the first item
 */
export function showContextMenu(x, y, items, opts = {}) {
  closeContextMenu();

  const menu = el('div', { class: 'context-menu' });
  menuItems = [];
  focusedIdx = -1;

  for (const item of items) {
    if (item === 'separator') {
      menu.appendChild(el('div', { class: 'context-menu-separator' }));
      continue;
    }
    const row = el('div', {
      class: ['context-menu-item', item.danger ? 'danger' : ''].filter(Boolean).join(' '),
      textContent: item.label,
    });
    const idx = menuItems.length;
    row.addEventListener('click', () => {
      closeContextMenu();
      item.action();
    });
    row.addEventListener('mouseenter', () => setFocus(idx));
    menuItems.push({ el: row, action: item.action });
    menu.appendChild(row);
  }

  // Position: ensure it fits in viewport
  document.body.appendChild(menu);
  const rect = menu.getBoundingClientRect();
  const maxX = window.innerWidth - rect.width - 4;
  const maxY = window.innerHeight - rect.height - 4;
  menu.style.left = `${Math.min(x, maxX)}px`;
  menu.style.top = `${Math.min(y, maxY)}px`;

  activeMenu = menu;

  function setFocus(idx) {
    if (focusedIdx >= 0 && focusedIdx < menuItems.length) {
      menuItems[focusedIdx].el.classList.remove('focused');
    }
    focusedIdx = idx;
    if (focusedIdx >= 0 && focusedIdx < menuItems.length) {
      menuItems[focusedIdx].el.classList.add('focused');
    }
  }

  function onDocClick(e) {
    if (!menu.contains(e.target)) closeContextMenu();
  }
  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeContextMenu();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setFocus(Math.min(focusedIdx + 1, menuItems.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setFocus(Math.max(focusedIdx - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (focusedIdx >= 0 && focusedIdx < menuItems.length) {
        const action = menuItems[focusedIdx].action;
        closeContextMenu();
        action();
      }
    }
  }
  // Defer click listeners to avoid the same click closing the menu.
  // Keydown uses capture phase so it fires before keyboard.js can interfere.
  requestAnimationFrame(() => {
    document.addEventListener('click', onDocClick);
    document.addEventListener('contextmenu', onDocClick);
  });
  document.addEventListener('keydown', onKeyDown, true);

  // Auto-focus first item when opened via keyboard
  if (opts.fromKeyboard && menuItems.length > 0) {
    setFocus(0);
  }

  menu._cleanup = () => {
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('contextmenu', onDocClick);
    document.removeEventListener('keydown', onKeyDown, true);
  };
}

export function isContextMenuOpen() {
  return activeMenu !== null;
}

export function closeContextMenu() {
  if (activeMenu) {
    activeMenu._cleanup?.();
    activeMenu.remove();
    activeMenu = null;
    menuItems = [];
    focusedIdx = -1;
  }
}
