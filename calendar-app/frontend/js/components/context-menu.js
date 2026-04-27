/**
 * Right-click context menu for calendar events and time slots.
 *
 * Item formats:
 *   { label, action, danger? }  — actionable item
 *   { label, children: [...] }  — sub-menu parent (opens child menu on hover / ArrowRight)
 *   'separator'                 — horizontal divider
 */

import { el } from '../util/dom.js';
import { setContextMenuOpenFn } from '../keyboard.js';
import { createNavigableList } from './navigable-list.js';
import { getSettings } from '../state.js';

let activeMenu = null;
let menuItems = [];   // flat list of { el, action?, childrenItems? } for actionable items

// Register the open-check with keyboard so it can yield when menu is open
setContextMenuOpenFn(() => activeMenu !== null);

/**
 * Show a context menu at the given position.
 *
 * @param {number} x - clientX
 * @param {number} y - clientY
 * @param {Array<{label: string, action?: Function, danger?: boolean, children?: Array} | 'separator'>} items
 * @param {Object} [opts]
 * @param {boolean} [opts.fromKeyboard] - if true, auto-focus the first item
 */
export function showContextMenu(x, y, items, opts = {}) {
  closeContextMenu();

  const menu = el('div', { class: 'context-menu' });
  menuItems = [];

  // ── Sub-menu state ──
  let activeSubMenu = null;   // DOM element of open sub-menu
  let activeSubParentIdx = -1; // index in menuItems of the parent that opened it
  let subMenuItems = [];      // flat { el, action } list for the sub-menu
  let parentFocusIdx = -1;    // remembered parent focus when entering sub-menu
  let inSubMenu = false;
  let hoverTimer = null;
  let closeTimer = null;

  const navList = createNavigableList({
    // Context menus are focus-less — activeElement stays on the triggering
    // element (e.g. search input), never inside the menu. We use document.body
    // as scope so every caller follows the same API (scope is always truthy).
    scope: document.body,
    focusClass: 'focused',
    wrap: getSettings('menu_wrap_navigation', false),
    onSelect(idx) {
      if (inSubMenu) {
        const item = subMenuItems[idx];
        if (item?.action) {
          closeContextMenu();
          item.action();
        }
      } else {
        const item = menuItems[idx];
        if (item?.childrenItems) {
          openSubMenu(idx);
        } else if (item?.action) {
          closeContextMenu();
          item.action();
        }
      }
    },
    onCancel() {
      if (inSubMenu) {
        closeSubMenu();
      } else {
        closeContextMenu();
      }
    },
  });

  // ── Build menu items ──

  for (const item of items) {
    if (item === 'separator') {
      menu.appendChild(el('div', { class: 'context-menu-separator' }));
      continue;
    }

    const hasChildren = Array.isArray(item.children) && item.children.length > 0;

    const row = el('div', {
      class: ['context-menu-item', item.danger ? 'danger' : '', hasChildren ? 'has-children' : ''].filter(Boolean).join(' '),
    });
    row.textContent = item.label;
    if (hasChildren) {
      row.appendChild(el('span', { class: 'submenu-arrow', textContent: '\u25B8' }));
    }

    const idx = menuItems.length;

    if (hasChildren) {
      menuItems.push({ el: row, childrenItems: item.children });
      row.addEventListener('click', () => openSubMenu(idx));
      row.addEventListener('mouseenter', () => {
        navList.setFocusedIndex(idx);
        clearTimeout(closeTimer);
        hoverTimer = setTimeout(() => openSubMenu(idx), 150);
      });
      row.addEventListener('mouseleave', () => {
        clearTimeout(hoverTimer);
        closeTimer = setTimeout(() => {
          if (activeSubParentIdx === idx) closeSubMenu();
        }, 200);
      });
    } else {
      menuItems.push({ el: row, action: item.action });
      row.addEventListener('click', () => {
        closeContextMenu();
        item.action();
      });
      row.addEventListener('mouseenter', () => {
        if (!inSubMenu) navList.setFocusedIndex(idx);
        // Close any open sub-menu when hovering a non-parent item
        if (activeSubMenu) {
          clearTimeout(hoverTimer);
          closeSubMenu();
        }
      });
    }

    menu.appendChild(row);
  }

  navList.setItems(menuItems.map(m => m.el));

  // ── ArrowRight / ArrowLeft for sub-menu navigation ──

  function onSubMenuKey(e) {
    if (e.key === 'ArrowRight') {
      if (!inSubMenu) {
        const idx = navList.getFocusedIndex();
        if (idx >= 0 && menuItems[idx]?.childrenItems) {
          e.preventDefault();
          e.stopImmediatePropagation();
          openSubMenu(idx);
        }
      }
    } else if (e.key === 'ArrowLeft') {
      if (inSubMenu) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeSubMenu();
      }
    }
  }
  document.addEventListener('keydown', onSubMenuKey, true);

  // ── Sub-menu open / close ──

  function openSubMenu(parentIdx) {
    if (activeSubParentIdx === parentIdx && activeSubMenu) return; // already open
    closeSubMenu();

    const parentItem = menuItems[parentIdx];
    if (!parentItem?.childrenItems) return;

    // Build sub-menu DOM
    const sub = el('div', { class: 'context-menu context-submenu' });
    subMenuItems = [];

    for (const child of parentItem.childrenItems) {
      if (child === 'separator') {
        sub.appendChild(el('div', { class: 'context-menu-separator' }));
        continue;
      }
      const childRow = el('div', {
        class: ['context-menu-item', child.danger ? 'danger' : ''].filter(Boolean).join(' '),
        textContent: child.label,
      });
      const childIdx = subMenuItems.length;
      childRow.addEventListener('click', () => {
        closeContextMenu();
        child.action();
      });
      childRow.addEventListener('mouseenter', () => {
        clearTimeout(closeTimer);
        if (inSubMenu) navList.setFocusedIndex(childIdx);
      });
      subMenuItems.push({ el: childRow, action: child.action });
      sub.appendChild(childRow);
    }

    // Keep sub-menu open when mouse is over it
    sub.addEventListener('mouseenter', () => clearTimeout(closeTimer));
    sub.addEventListener('mouseleave', () => {
      closeTimer = setTimeout(() => closeSubMenu(), 200);
    });

    // Position sub-menu next to parent row
    document.body.appendChild(sub);
    const parentRect = parentItem.el.getBoundingClientRect();
    const subRect = sub.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();

    let subX = menuRect.right - 2;
    let subY = parentRect.top;

    // Flip left if overflows right
    if (subX + subRect.width > window.innerWidth - 4) {
      subX = menuRect.left - subRect.width + 2;
    }
    // Shift up if overflows bottom
    if (subY + subRect.height > window.innerHeight - 4) {
      subY = window.innerHeight - subRect.height - 4;
    }

    sub.style.left = `${Math.max(0, subX)}px`;
    sub.style.top = `${Math.max(0, subY)}px`;

    activeSubMenu = sub;
    activeSubParentIdx = parentIdx;

    // Swap NavigableList to sub-menu items
    parentFocusIdx = parentIdx;
    inSubMenu = true;
    navList.setItems(subMenuItems.map(m => m.el));
    navList.setFocusedIndex(0);
  }

  function closeSubMenu() {
    clearTimeout(hoverTimer);
    clearTimeout(closeTimer);
    if (!activeSubMenu) return;

    activeSubMenu.remove();
    activeSubMenu = null;
    activeSubParentIdx = -1;
    subMenuItems = [];
    inSubMenu = false;

    // Restore NavigableList to parent items
    navList.setItems(menuItems.map(m => m.el));
    navList.setFocusedIndex(parentFocusIdx);
  }

  // ── Position parent menu ──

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
    if (!menu.contains(e.target) && !activeSubMenu?.contains(e.target)) closeContextMenu();
  }
  // Defer click listeners to avoid the same click closing the menu.
  requestAnimationFrame(() => {
    document.addEventListener('click', onDocClick);
    document.addEventListener('contextmenu', onDocClick);
  });

  menu._cleanup = () => {
    clearTimeout(hoverTimer);
    clearTimeout(closeTimer);
    if (activeSubMenu) { activeSubMenu.remove(); activeSubMenu = null; }
    navList.destroy();
    document.removeEventListener('keydown', onSubMenuKey, true);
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
