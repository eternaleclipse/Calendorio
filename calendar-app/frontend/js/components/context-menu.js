/**
 * Right-click context menu for calendar events and time slots.
 */

import { el } from '../util/dom.js';
import { keyboard } from '../keyboard.js';

let activeMenu = null;
let menuItems = [];   // flat list of actionable item elements
let focusedIdx = -1;

// Register the open-check with keyboard so it can yield when menu is open
keyboard.setContextMenuOpenFn(() => activeMenu !== null);

/**
 * Show a context menu at the given position.
 *
 * @param {number} x - clientX
 * @param {number} y - clientY
 * @param {Array<{label: string, action: Function, danger?: boolean} | 'separator'>} items
 */
export function showContextMenu(x, y, items) {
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
      closeContextMenu();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocus(Math.min(focusedIdx + 1, menuItems.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocus(Math.max(focusedIdx - 1, 0));
    } else if (e.key === 'Enter') {
      if (focusedIdx >= 0 && focusedIdx < menuItems.length) {
        e.preventDefault();
        closeContextMenu();
        menuItems[focusedIdx].action();
      }
    }
  }
  // Defer to avoid the same click closing it
  requestAnimationFrame(() => {
    document.addEventListener('click', onDocClick);
    document.addEventListener('contextmenu', onDocClick);
    document.addEventListener('keydown', onKeyDown);
  });

  menu._cleanup = () => {
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('contextmenu', onDocClick);
    document.removeEventListener('keydown', onKeyDown);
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
