/**
 * Right-click context menu for calendar events and time slots.
 */

import { el } from '../util/dom.js';

let activeMenu = null;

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

  for (const item of items) {
    if (item === 'separator') {
      menu.appendChild(el('div', { class: 'context-menu-separator' }));
      continue;
    }
    const row = el('div', {
      class: ['context-menu-item', item.danger ? 'danger' : ''].filter(Boolean).join(' '),
      textContent: item.label,
      onClick: () => {
        closeContextMenu();
        item.action();
      },
    });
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

  // Close on click outside or Escape
  function onDocClick(e) {
    if (!menu.contains(e.target)) closeContextMenu();
  }
  function onKeyDown(e) {
    if (e.key === 'Escape') closeContextMenu();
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
  }
}
