import { el, clearChildren } from '../util/dom.js';
import { DEFAULT_COLOR } from '../util/color.js';
import { createNavigableList } from './navigable-list.js';
import { showCalendarDialog } from './calendar-dialog.js';
import { get, set, getSettings, subscribe } from '../state.js';
import { addCalendar, updateCalendar, toggleCalendarVisibility, load, moveCalendar, sortCalendarsAlpha, reorderCalendarDrop } from '../storage.js';
import { bus } from '../util/event-bus.js';
import { showErrorToast } from '../util/toast.js';

// ── Pure tree helpers (no closure state needed) ──────────────────────────────

function buildTree(calendars) {
  const roots = [];
  const childMap = new Map();

  for (const c of calendars) {
    if (!childMap.has(c.id)) childMap.set(c.id, []);
  }
  for (const c of calendars) {
    if (c.parent_id && childMap.has(c.parent_id)) {
      childMap.get(c.parent_id).push(c);
    } else {
      roots.push(c);
    }
  }

  roots.sort((a, b) => a.sort_order - b.sort_order);
  for (const [, children] of childMap) {
    children.sort((a, b) => a.sort_order - b.sort_order);
  }

  function toNode(c) {
    return { calendar: c, children: (childMap.get(c.id) || []).map(toNode) };
  }
  return roots.map(toNode);
}

function matchesTree(node, q) {
  if (node.calendar.name.toLowerCase().includes(q)) return true;
  if (node.calendar.path && node.calendar.path.toLowerCase().includes(q)) return true;
  return node.children.some(child => matchesTree(child, q));
}

function highlightName(text, q) {
  if (!q) return document.createTextNode(text);
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx === -1) return document.createTextNode(text);
  const frag = document.createDocumentFragment();
  if (idx > 0) frag.appendChild(document.createTextNode(text.slice(0, idx)));
  frag.appendChild(el('mark', {}, [text.slice(idx, idx + q.length)]));
  if (idx + q.length < text.length) frag.appendChild(document.createTextNode(text.slice(idx + q.length)));
  return frag;
}

// ── Calendar panel component ─────────────────────────────────────────────────

/**
 * Render the calendar panel (sidebar) with calendar tree and visibility toggles.
 *
 * @param {HTMLElement} container - #calendar-panel
 * @param {Function} onCalendarsChanged - called after add/edit/delete/toggle
 * @returns {{ update }}
 */
export function createCalendarPanel(container, onCalendarsChanged) {
  const wrapper = el('div', { class: 'calendar-panel-wrapper' });
  container.appendChild(wrapper);

  let searchQuery = '';
  let navList = null;
  let focusedCalId = null;
  let searchInput = null;
  let listWrapper = null;

  // ── Keyboard: Shift+Arrow = reorder highlighted calendar ──────────────────
  wrapper.addEventListener('keydown', (e) => {
    if (!navList || searchQuery) return;
    const idx = navList.getFocusedIndex();
    if (idx < 0) return;
    if (e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const items = listWrapper?.querySelectorAll('.calendar-item');
      const item = items?.[idx];
      if (!item) return;
      const calId = item.dataset.calendarId;
      if (calId) {
        focusedCalId = calId;
        handleMoveCalendar(calId, e.key === 'ArrowUp' ? -1 : 1);
      }
    }
  }, true);

  // ── Keyboard: Space = toggle visibility of highlighted calendar ───────────
  wrapper.addEventListener('keydown', (e) => {
    if (!navList) return;
    const idx = navList.getFocusedIndex();
    // Space on highlighted calendar → toggle visibility
    if (e.key === ' ' && idx >= 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const items = listWrapper?.querySelectorAll('.calendar-item');
      const item = items?.[idx];
      if (!item) return;
      const calId = item.dataset.calendarId;
      if (calId) {
        focusedCalId = calId;
        const calendars = get('calendars');
        handleToggleVisibility(calendars.find(c => c.id === calId));
      }
      return;
    }
    // Typing → redirect to search input if needed
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const active = document.activeElement;
      if (idx >= 0 && active === searchInput) {
        navList.clearFocus();
      } else if (active?.classList?.contains('calendar-item')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        navList.clearFocus();
        searchInput.focus();
        searchInput.value += e.key;
        searchQuery = searchInput.value.trim().toLowerCase();
        renderList();
      }
    }
  }, true);

  // ── Bus: focus calendar filter / list from keyboard action ────────────────
  bus.on('calendar:focus-filter', () => {
    searchInput?.focus();
    navList?.clearFocus();
  });

  bus.on('calendar:focus-list', () => {
    searchInput?.focus();
    const items = listWrapper?.querySelectorAll('.calendar-item');
    if (items?.length > 0) navList?.setFocusedIndex(0);
  });

  bus.on('calendar:toggle-focus', () => {
    if (navList?.getFocusedIndex() >= 0) {
      navList.clearFocus();
      if (wrapper.contains(document.activeElement)) document.activeElement.blur();
    } else {
      searchInput?.focus();
      const items = listWrapper?.querySelectorAll('.calendar-item');
      if (items?.length > 0) navList?.setFocusedIndex(0);
    }
  });

  bus.on('calendar:move', ({ direction }) => {
    const idx = navList?.getFocusedIndex();
    if (idx == null || idx < 0) return;
    const items = listWrapper?.querySelectorAll('.calendar-item');
    const item = items?.[idx];
    if (!item) return;
    const calId = item.dataset.calendarId;
    if (calId) {
      focusedCalId = calId;
      handleMoveCalendar(calId, direction);
    }
  });

  bus.on('calendar:sort-alpha', async () => {
    try {
      await sortCalendarsAlpha(getSettings('calendar_sort_case_sensitive'));
      await refresh();
    } catch (err) {
      showErrorToast('Failed to sort calendars', err);
    }
  });

  async function handleMoveCalendar(calId, direction) {
    try {
      await moveCalendar(calId, direction);
      await refresh();
    } catch (err) {
      showErrorToast('Failed to move calendar', err);
    }
  }

  let suppressItemFocus = false;

  // ── Drag state ───────────────────────────────────────────────────────────
  let draggedCalId = null;

  function handleDragStart(e, calId) {
    draggedCalId = calId;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', calId);
    e.currentTarget.classList.add('calendar-dragging');
  }

  function handleDragEnd(e) {
    draggedCalId = null;
    e.currentTarget.classList.remove('calendar-dragging');
    for (const el of listWrapper?.querySelectorAll('.calendar-drag-over-top, .calendar-drag-over-bottom') ?? []) {
      el.classList.remove('calendar-drag-over-top', 'calendar-drag-over-bottom');
    }
  }

  function handleDragOver(e) {
    const item = e.currentTarget;
    if (!draggedCalId || item.dataset.calendarId === draggedCalId) return;
    if ((item.dataset.parentId ?? '') !== (listWrapper?.querySelector(`[data-calendar-id="${draggedCalId}"]`)?.dataset.parentId ?? '')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    for (const el of listWrapper?.querySelectorAll('.calendar-drag-over-top, .calendar-drag-over-bottom') ?? []) {
      el.classList.remove('calendar-drag-over-top', 'calendar-drag-over-bottom');
    }
    const rect = item.getBoundingClientRect();
    const half = (e.clientY - rect.top) < rect.height / 2;
    item.classList.add(half ? 'calendar-drag-over-top' : 'calendar-drag-over-bottom');
  }

  function handleDragLeave(e) {
    e.currentTarget.classList.remove('calendar-drag-over-top', 'calendar-drag-over-bottom');
  }

  async function handleDrop(e) {
    e.preventDefault();
    const targetItem = e.currentTarget;
    const targetId = targetItem.dataset.calendarId;
    const sourceId = draggedCalId;
    for (const el of listWrapper?.querySelectorAll('.calendar-drag-over-top, .calendar-drag-over-bottom') ?? []) {
      el.classList.remove('calendar-drag-over-top', 'calendar-drag-over-bottom');
    }
    if (!sourceId || !targetId || sourceId === targetId) return;
    const rect = targetItem.getBoundingClientRect();
    const position = (e.clientY - rect.top) < rect.height / 2 ? 'before' : 'after';
    focusedCalId = sourceId;
    try {
      await reorderCalendarDrop(sourceId, targetId, position);
      await refresh();
    } catch (err) {
      showErrorToast('Failed to reorder calendar', err);
    }
  }

  function render() {
    const hadFocus = wrapper.contains(document.activeElement);
    const hadInputFocus = document.activeElement === searchInput;
    const prevIdx = navList?.getFocusedIndex() ?? -1;
    const hadCalTarget = !!focusedCalId;
    navList?.destroy();
    navList = null;
    clearChildren(wrapper);

    const header = el('div', { class: 'calendar-panel-header' }, [
      el('h3', { textContent: 'Calendars' }),
      el('div', { style: { display: 'flex', gap: '4px' } }, [
        el('button', {
          class: 'btn btn-icon',
          textContent: 'Abc',
          title: 'Sort calendars alphabetically',
          onClick: () => bus.emit('calendar:sort-alpha'),
        }),
        el('button', {
          class: 'btn btn-icon',
          textContent: '+',
          title: 'Add calendar',
          onClick: handleAddCalendar,
        }),
      ]),
    ]);
    wrapper.appendChild(header);

    const calendars = get('calendars');
    searchInput = el('input', {
      type: 'text',
      class: 'searchable-list-input',
      placeholder: 'Filter calendars...',
      autocomplete: 'off',
      value: searchQuery,
      style: { margin: '4px 16px 0' },
    });
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      navList?.clearFocus();
      renderList();
    });
    wrapper.appendChild(searchInput);

    listWrapper = el('div', { class: 'calendar-list-wrapper' });
    wrapper.appendChild(listWrapper);

    navList = createNavigableList({
      scope: wrapper,
      focusClass: 'calendar-item-focused',
      keyTarget: wrapper,
      capture: true,
      scrollIntoView: true,
      boundaryExit: true,
      wrap: getSettings('menu_wrap_navigation'),
      onSelect(idx) {
        const items = listWrapper.querySelectorAll('.calendar-item');
        const item = items[idx];
        if (!item) return;
        const calId = item.dataset.calendarId;
        if (calId) {
          focusedCalId = calId;
          showCalendarDialog(calendars.find(c => c.id === calId), refresh);
        }
      },
      onCancel() {
        if (searchQuery) {
          searchInput.value = '';
          searchQuery = '';
          navList?.clearFocus();
          renderList();
        } else if (navList?.getFocusedIndex() >= 0) {
          navList.clearFocus();
          searchInput.focus();
        } else {
          searchInput.blur();
        }
      },
      onFocusChange(idx) {
        if (suppressItemFocus) return;
        const items = listWrapper?.querySelectorAll('.calendar-item');
        if (idx >= 0 && items?.[idx]) items[idx].focus();
      },
    });

    renderList();

    if (hadCalTarget) {
      // renderList() set focus by calendar ID; onFocusChange moved DOM focus
    } else if (hadInputFocus) {
      suppressItemFocus = true;
      searchInput.focus();
      if (prevIdx >= 0) navList.setFocusedIndex(prevIdx);
      suppressItemFocus = false;
    } else if (hadFocus && prevIdx >= 0) {
      navList.setFocusedIndex(prevIdx);
    }

    function renderList() {
      clearChildren(listWrapper);
      const tree = buildTree(calendars);
      const list = el('ul', { class: 'calendar-list' });
      let visibleCount = 0;
      renderTreeItems(list, tree, 0, (node) => {
        if (!searchQuery) return true;
        return matchesTree(node, searchQuery);
      }, () => { visibleCount++; });
      listWrapper.appendChild(list);

      if (searchQuery && visibleCount === 0) {
        listWrapper.appendChild(el('div', { class: 'searchable-list-empty', textContent: 'No matching calendars' }));
      }

      if (navList) {
        const items = listWrapper.querySelectorAll('.calendar-item');
        items.forEach((item, i) => item.addEventListener('mouseenter', () => {
          suppressItemFocus = true;
          navList.setFocusedIndex(i);
          suppressItemFocus = false;
        }));
        navList.setItems(items);
        if (focusedCalId) {
          const targetIdx = [...items].findIndex(it => it.dataset.calendarId === focusedCalId);
          if (targetIdx >= 0) navList.setFocusedIndex(targetIdx);
          focusedCalId = null;
        }
      }
    }

  }

  function renderTreeItems(list, nodes, depth, filterFn, onVisible) {
    for (const node of nodes) {
      if (filterFn && !filterFn(node)) continue;
      const cal = node.calendar;

      const nameSpan = el('span', { class: 'calendar-name', onClick: () => showCalendarDialog(cal, refresh) });
      nameSpan.appendChild(highlightName(cal.name, searchQuery));

      const item = el('li', {
        class: ['calendar-item', `depth-${depth}`, !cal.visible ? 'hidden-calendar' : ''].filter(Boolean).join(' '),
        tabIndex: -1,
        draggable: 'true',
        dataset: { calendarId: cal.id, parentId: cal.parent_id ?? '' },
      }, [
        el('div', {
          class: 'calendar-color-dot',
          draggable: 'false',
          style: { backgroundColor: cal.default_color, cursor: 'pointer' },
          title: 'Change color',
          onClick: (e) => { e.stopPropagation(); handleChangeColor(cal, e.target); },
        }),
        el('div', { class: 'calendar-item-info' }, [
          nameSpan,
          el('div', { class: 'calendar-item-hints' }, [
            el('span', { textContent: '\u21b5 edit' }),
            el('span', { textContent: '\u2423 toggle' }),
            el('span', { textContent: 'Shift+\u2191\u2193 reorder' }),
          ]),
        ]),
        el('button', {
          class: 'calendar-edit-btn',
          draggable: 'false',
          textContent: '\u2699',
          title: 'Edit calendar',
          onClick: (e) => { e.stopPropagation(); showCalendarDialog(cal, refresh); },
        }),
        el('button', {
          class: 'calendar-visibility-btn',
          draggable: 'false',
          textContent: cal.visible ? '\u{1F441}' : '\u{1F441}\u{200D}\u{1F5E8}',
          title: cal.visible ? 'Hide' : 'Show',
          onClick: () => handleToggleVisibility(cal),
        }),
      ]);
      item.addEventListener('dragstart', (e) => handleDragStart(e, cal.id));
      item.addEventListener('dragend', handleDragEnd);
      item.addEventListener('dragover', handleDragOver);
      item.addEventListener('dragleave', handleDragLeave);
      item.addEventListener('drop', handleDrop);
      list.appendChild(item);
      if (onVisible) onVisible();

      if (node.children.length > 0) {
        renderTreeItems(list, node.children, depth + 1, filterFn, onVisible);
      }
    }
  }

  function handleAddCalendar() {
    const list = container.querySelector('.calendar-list') || container;
    const existing = container.querySelector('.calendar-inline-input');
    if (existing) { existing.querySelector('input')?.focus(); return; }

    const row = el('li', { class: 'calendar-item calendar-inline-input' }, [
      el('div', { class: 'calendar-color-dot', style: { backgroundColor: DEFAULT_COLOR } }),
    ]);
    const input = el('input', {
      type: 'text',
      placeholder: 'Calendar name...',
      style: { flex: '1', padding: '2px 6px', background: 'var(--color-bg)', color: 'var(--color-text)', border: '1px solid var(--color-accent)', borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-sm)', outline: 'none' },
    });
    row.appendChild(input);
    list.appendChild(row);
    input.focus();

    async function submit() {
      const name = input.value.trim();
      cleanup();
      if (!name) return;
      try {
        await addCalendar({ name });
        await refresh();
      } catch (err) {
        showErrorToast('Failed to add calendar', err);
      }
    }

    function cleanup() {
      input.removeEventListener('keydown', onKey);
      input.removeEventListener('blur', onBlur);
      row.remove();
    }

    function onKey(e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      if (e.key === 'Escape') { cleanup(); }
    }

    let blurSubmit = true;
    function onBlur() {
      setTimeout(() => { if (blurSubmit) submit(); }, 100);
    }

    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', onBlur);
  }

  bus.on('calendar:add', handleAddCalendar);

  function handleChangeColor(cal, dotEl) {
    const picker = el('input', {
      type: 'color',
      value: cal.default_color || DEFAULT_COLOR,
      style: { position: 'absolute', opacity: '0', pointerEvents: 'none' },
    });
    container.appendChild(picker);
    picker.addEventListener('input', () => {
      dotEl.style.backgroundColor = picker.value;
    });
    picker.addEventListener('change', async () => {
      try {
        await updateCalendar(cal.id, { default_color: picker.value });
        await refresh();
      } catch (err) {
        showErrorToast('Failed to update calendar', err);
      }
      picker.remove();
    });
    picker.addEventListener('blur', () => {
      setTimeout(() => picker.remove(), 200);
    });
    picker.click();
  }

  async function handleToggleVisibility(cal) {
    try {
      await toggleCalendarVisibility(cal.id, !cal.visible);
      await refresh();
    } catch (err) {
      showErrorToast('Failed to toggle visibility', err);
    }
  }

  async function refresh() {
    const data = await load();
    set('calendars', data.calendars);
    // render() is triggered by the subscription below
    onCalendarsChanged?.();
  }

  // Re-render whenever calendar data changes (from any source: sidebar toggle,
  // view switcher restoring visibility, undo, external file change, etc.)
  subscribe('calendars', render);

  render();

  return { update: render };
}
