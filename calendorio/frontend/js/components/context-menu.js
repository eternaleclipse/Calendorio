/**
 * Right-click context menu for calendar events and time slots.
 *
 * Item formats:
 *   { label, action, danger? }  — actionable item
 *   { label, children: [...] }  — sub-menu parent (opens child menu on hover / ArrowRight)
 *   'separator'                 — horizontal divider
 *
 * Sub-menus can be nested to any depth — a child item can itself have
 * a `children` array, producing a sub-sub-menu and so on.
 */

import { el } from '../util/dom.js';
import { setContextMenuOpenFn } from '../keyboard.js';
import { createNavigableList } from './navigable-list.js';
import { getSettings } from '../state.js';

let activeMenu = null;

// Register the open-check with keyboard so it can yield when menu is open
setContextMenuOpenFn(() => activeMenu !== null);

/**
 * Build menu-item objects from a list of item definitions.
 *
 * Handles separators, danger class, and the `has-children` arrow indicator
 * at every level. Returns `[{ el, action?, childrenItems? }]`.
 */
function buildMenuLevel(container, itemDefs) {
  const items = [];

  for (const item of itemDefs) {
    if (item === 'separator') {
      container.appendChild(el('div', { class: 'context-menu-separator' }));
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

    if (hasChildren) {
      items.push({ el: row, childrenItems: item.children });
    } else {
      items.push({ el: row, action: item.action });
    }

    container.appendChild(row);
  }

  return items;
}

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

  // ── Sub-menu stack ──
  // Each entry: { element, items, parentFocusIdx }
  // subStack[0] is the first sub-menu, [1] is sub-sub, etc.
  // The root level lives in `menu` / `menuItems`.
  const subStack = [];
  let hoverTimer = null;
  let closeTimer = null;

  function getCurrentItems() {
    return subStack.length === 0 ? menuItems : subStack[subStack.length - 1].items;
  }

  const navList = createNavigableList({
    scope: document.body,
    focusClass: 'focused',
    wrap: getSettings('menu_wrap_navigation'),
    onSelect(idx) {
      const item = getCurrentItems()[idx];
      if (item?.childrenItems) {
        openSubAt(subStack.length, idx);
      } else if (item?.action) {
        closeContextMenu();
        item.action();
      }
    },
    onCancel() {
      if (subStack.length > 0) {
        closeTopSub();
      } else {
        closeContextMenu();
      }
    },
  });

  // ── Build root menu items ──

  const menuItems = buildMenuLevel(menu, items);

  function attachHandlers(levelItems, depth) {
    for (let i = 0; i < levelItems.length; i++) {
      const item = levelItems[i];

      if (item.childrenItems) {
        item.el.addEventListener('click', () => openSubAt(depth, i));
        item.el.addEventListener('mouseenter', () => {
          if (subStack.length === depth) navList.setFocusedIndex(i);
          clearTimeout(closeTimer);
          clearTimeout(hoverTimer);
          hoverTimer = setTimeout(() => openSubAt(depth, i), 150);
        });
        item.el.addEventListener('mouseleave', () => {
          clearTimeout(hoverTimer);
          closeTimer = setTimeout(() => {
            while (subStack.length > depth) closeTopSub();
          }, 200);
        });
      } else {
        item.el.addEventListener('click', () => {
          closeContextMenu();
          item.action?.();
        });
        item.el.addEventListener('mouseenter', () => {
          // Close deeper sub-menus when hovering a leaf item
          clearTimeout(hoverTimer);
          if (subStack.length > depth) {
            while (subStack.length > depth) closeTopSub();
          }
          navList.setFocusedIndex(i);
        });
      }
    }
  }

  attachHandlers(menuItems, 0);
  navList.setItems(menuItems.map(m => m.el));

  // ── ArrowRight / ArrowLeft for sub-menu navigation ──

  function onSubMenuKey(e) {
    if (e.key === 'ArrowRight') {
      const currentItems = getCurrentItems();
      const idx = navList.getFocusedIndex();
      if (idx >= 0 && currentItems[idx]?.childrenItems) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openSubAt(subStack.length, idx);
      }
    } else if (e.key === 'ArrowLeft') {
      if (subStack.length > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeTopSub();
      }
    }
  }
  document.addEventListener('keydown', onSubMenuKey, true);

  // ── Sub-menu open / close ──

  function openSubAt(depth, parentIdx) {
    // Get the items at the requested depth
    const parentItems = depth === 0 ? menuItems : subStack[depth - 1].items;
    const parentItem = parentItems[parentIdx];
    if (!parentItem?.childrenItems) return;

    // If this exact sub-menu is already open at this depth, do nothing
    if (subStack.length > depth && subStack[depth]._parentIdx === parentIdx) return;

    // Close everything deeper than the requested depth
    while (subStack.length > depth) closeTopSub();

    // Build sub-menu DOM
    const sub = el('div', { class: 'context-menu context-submenu' });
    const subItems = buildMenuLevel(sub, parentItem.childrenItems);
    attachHandlers(subItems, depth + 1);

    // Keep sub-menu open when mouse is over it
    sub.addEventListener('mouseenter', () => clearTimeout(closeTimer));
    sub.addEventListener('mouseleave', () => {
      closeTimer = setTimeout(() => {
        while (subStack.length > depth) closeTopSub();
      }, 200);
    });

    // Position sub-menu next to parent row
    document.body.appendChild(sub);
    const parentRect = parentItem.el.getBoundingClientRect();
    const parentMenu = depth === 0 ? menu : subStack[depth - 1].element;
    const menuRect = parentMenu.getBoundingClientRect();
    const subRect = sub.getBoundingClientRect();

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

    // Push onto stack
    const prevFocusIdx = navList.getFocusedIndex();
    subStack.push({ element: sub, items: subItems, parentFocusIdx: prevFocusIdx, _parentIdx: parentIdx });

    // Switch NavigableList to sub-menu items
    navList.setItems(subItems.map(m => m.el));
    navList.setFocusedIndex(0);
  }

  function closeTopSub() {
    clearTimeout(hoverTimer);
    clearTimeout(closeTimer);
    if (subStack.length === 0) return;

    const top = subStack.pop();
    top.element.remove();

    // Restore NavigableList to the new top level
    const newItems = subStack.length === 0 ? menuItems : subStack[subStack.length - 1].items;
    navList.setItems(newItems.map(m => m.el));
    navList.setFocusedIndex(top.parentFocusIdx);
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
    if (!menu.contains(e.target) && !subStack.some(s => s.element.contains(e.target))) {
      closeContextMenu();
    }
  }
  // Defer click listeners to avoid the same click closing the menu.
  requestAnimationFrame(() => {
    document.addEventListener('click', onDocClick);
    document.addEventListener('contextmenu', onDocClick);
  });

  menu._cleanup = () => {
    clearTimeout(hoverTimer);
    clearTimeout(closeTimer);
    while (subStack.length > 0) { subStack.pop().element.remove(); }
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
  }
}
