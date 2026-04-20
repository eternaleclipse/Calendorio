/**
 * Right-click context menu for calendar events and time slots.
 */

import { el } from '../util/dom.js';
import { setContextMenuOpenFn } from '../keyboard.js';
import { createNavigableList } from './navigable-list.js';
import { getSettings } from '../state.js';

let activeMenu = null;
let menuItems = [];   // flat list of { el, action } for actionable items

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

  const navList = createNavigableList({
    focusClass: 'focused',
    wrap: getSettings('menu_wrap_navigation', false),
    onSelect(idx) {
      const action = menuItems[idx].action;
      closeContextMenu();
      action();
    },
    onCancel() {
      closeContextMenu();
    },
  });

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
    row.addEventListener('mouseenter', () => navList.setFocusedIndex(idx));
    menuItems.push({ el: row, action: item.action });
    menu.appendChild(row);
  }

  navList.setItems(menuItems.map(m => m.el));

  // Position: ensure it fits in viewport
  document.body.appendChild(menu);
  const rect = menu.getBoundingClientRect();
  const maxX = window.innerWidth - rect.width - 4;
  const maxY = window.innerHeight - rect.height - 4;
  menu.style.left = `${Math.min(x, maxX)}px`;
  menu.style.top = `${Math.min(y, maxY)}px`;

  activeMenu = menu;

  // Auto-focus first item when opened via keyboard
  if (opts.fromKeyboard && menuItems.length > 0) {
    navList.setFocusedIndex(0);
  }

  function onDocClick(e) {
    if (!menu.contains(e.target)) closeContextMenu();
  }
  // Defer click listeners to avoid the same click closing the menu.
  requestAnimationFrame(() => {
    document.addEventListener('click', onDocClick);
    document.addEventListener('contextmenu', onDocClick);
  });

  menu._cleanup = () => {
    navList.destroy();
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('contextmenu', onDocClick);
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
  }
}
