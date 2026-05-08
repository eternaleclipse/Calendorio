/**
 * Trash extension — soft-deleted events and calendars with restore/purge.
 *
 * Registers the ui.trash action and listens to the trash:open bus event
 * (emitted by the sidebar's trash button).
 */

export const css_files = ['trash.css'];
export const css_code = `
.calendar-panel-footer {
  padding: 8px 16px;
  border-top: 1px solid var(--color-border);
}

.trash-btn {
  width: 100%;
  text-align: center;
  font-size: var(--font-size-sm) !important;
  color: var(--color-text-muted) !important;
}
`;

import { el, clearChildren } from '../util/dom.js';
import { openModal } from '../components/modal.js';
import { createNavigableList } from '../components/navigable-list.js';
import { get, set, batchSet } from '../state.js';
import { resolveEventColor } from '../util/calendar-resolvers.js';
import { restoreEvent, permanentlyDeleteEvent, restoreCalendar, load, saveDeletedCalendars, saveDeletedEvents } from '../storage.js';

export const dependencies = ['undo'];

export function activate(calendar) {
  calendar.registerAction('ui.trash', {
    name: 'Open trash', category: 'UI',
    zone: ['global'],
    defaults: [],
    handler: () => showTrashDialog(calendar),
  });

  // Own the sidebar trash button
  const sidebar = document.getElementById('calendar-panel');
  if (sidebar) {
    const footer = el('div', { class: 'calendar-panel-footer' });
    const btn = el('button', {
      class: 'btn trash-btn',
      onClick: () => showTrashDialog(calendar),
    });

    function updateCount() {
      const count = (get('deletedEvents') || []).length + (get('deletedCalendars') || []).length;
      btn.textContent = `Trash${count > 0 ? ` (${count})` : ''}`;
    }

    updateCount();
    calendar.subscribe('deletedEvents', updateCount);
    calendar.subscribe('deletedCalendars', updateCount);

    footer.appendChild(btn);
    sidebar.appendChild(footer);
  }
}

function showTrashDialog(calendar) {
  let filterQuery = '';
  let navList;

  const { modal, body, close, keys } = openModal({
    title: 'Trash',
    style: { width: '500px', maxHeight: '85vh' },
    searchable: {
      placeholder: 'Filter trash\u2026 (Ctrl+F)',
      onFilter(q) { filterQuery = q; renderTrashItems(); },
    },
    onClose() { navList.destroy(); },
  });

  const contentEl = el('div', { class: 'trash-content' });
  body.appendChild(contentEl);

  navList = createNavigableList({
    scope: body,
    focusClass: 'trash-item-focused',
    scrollIntoView: true,
    boundaryExit: true,
    wrap: calendar.getSettings('menu_wrap_navigation'),
    onSelect(idx) {
      const rows = contentEl.querySelectorAll('.trash-item');
      rows[idx]?._onRestore?.();
    },
  });

  keys.on('Delete', (e) => {
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const rows = contentEl.querySelectorAll('.trash-item');
    rows[idx]?._onDelete?.();
  });
  keys.on('Backspace', (e) => {
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const rows = contentEl.querySelectorAll('.trash-item');
    rows[idx]?._onDelete?.();
  });

  const actions = el('div', { class: 'modal-actions' }, [
    el('button', {
      class: 'btn btn-danger',
      textContent: 'Empty Trash',
      onClick: handleEmptyTrash,
    }),
    el('button', { class: 'btn btn-primary', textContent: 'Done', onClick: close }),
  ]);
  modal.appendChild(actions);

  renderTrashItems();

  function renderTrashItems() {
    clearChildren(contentEl);

    const allDeletedEvents = get('deletedEvents') || [];
    const allDeletedCalendars = get('deletedCalendars') || [];

    const q = filterQuery;
    const deletedEvents = q
      ? allDeletedEvents.filter(e => (e.title || '').toLowerCase().includes(q) || (e.description || '').toLowerCase().includes(q))
      : allDeletedEvents;
    const deletedCalendars = q
      ? allDeletedCalendars.filter(c => c.name.toLowerCase().includes(q))
      : allDeletedCalendars;

    if (allDeletedEvents.length === 0 && allDeletedCalendars.length === 0) {
      contentEl.appendChild(el('div', {
        class: 'trash-empty',
        textContent: 'Trash is empty.',
      }));
      navList.setItems([]);
      return;
    }

    if (deletedEvents.length === 0 && deletedCalendars.length === 0) {
      contentEl.appendChild(el('div', {
        class: 'trash-empty',
        textContent: 'No matching items.',
      }));
      navList.setItems([]);
      return;
    }

    if (deletedCalendars.length > 0) {
      contentEl.appendChild(el('div', { class: 'trash-section-header', textContent: 'Calendars' }));
      for (const cal of deletedCalendars) {
        contentEl.appendChild(renderCalendarItem(cal));
      }
    }

    if (deletedEvents.length > 0) {
      contentEl.appendChild(el('div', { class: 'trash-section-header', textContent: 'Events' }));
      const sorted = [...deletedEvents].sort((a, b) =>
        new Date(b.deleted_at || 0) - new Date(a.deleted_at || 0)
      );
      for (const event of sorted) {
        contentEl.appendChild(renderEventItem(event));
      }
    }

    navList.setItems(contentEl.querySelectorAll('.trash-item'));
  }

  function renderEventItem(event) {
    const color = resolveEventColor(event);
    const deletedAt = event.deleted_at
      ? formatDeleteDate(new Date(event.deleted_at))
      : 'unknown';

    const row = el('div', { class: 'trash-item' }, [
      el('div', { class: 'trash-item-dot', style: { backgroundColor: color } }),
      el('div', { class: 'trash-item-info' }, [
        el('div', { class: 'trash-item-title', textContent: event.title || '(no title)' }),
        el('div', { class: 'trash-item-meta', textContent: `Deleted ${deletedAt}` }),
      ]),
      el('div', { class: 'trash-item-hints' }, [
        el('span', { textContent: '\u21b5 restore' }),
        el('span', { textContent: 'Del \u00d7' }),
      ]),
      el('button', {
        class: 'btn', textContent: 'Restore',
        style: { fontSize: 'var(--font-size-sm)', padding: '2px 8px' },
        onClick: () => handleRestoreEvent(event.id),
      }),
      el('button', {
        class: 'btn btn-danger', textContent: '\u00d7', title: 'Permanently delete',
        style: { fontSize: 'var(--font-size-sm)', padding: '2px 6px' },
        onClick: () => handlePermanentDeleteEvent(event.id),
      }),
    ]);
    row._onRestore = () => handleRestoreEvent(event.id);
    row._onDelete = () => handlePermanentDeleteEvent(event.id);
    return row;
  }

  function renderCalendarItem(cal) {
    const deletedAt = cal.deleted_at
      ? formatDeleteDate(new Date(cal.deleted_at))
      : 'unknown';

    const row = el('div', { class: 'trash-item' }, [
      el('div', { class: 'trash-item-dot', style: { backgroundColor: cal.default_color || '#888' } }),
      el('div', { class: 'trash-item-info' }, [
        el('div', { class: 'trash-item-title', textContent: cal.name }),
        el('div', { class: 'trash-item-meta', textContent: `Calendar \u2022 Deleted ${deletedAt}` }),
      ]),
      el('div', { class: 'trash-item-hints' }, [
        el('span', { textContent: '\u21b5 restore' }),
        el('span', { textContent: 'Del \u00d7' }),
      ]),
      el('button', {
        class: 'btn', textContent: 'Restore',
        style: { fontSize: 'var(--font-size-sm)', padding: '2px 8px' },
        onClick: () => handleRestoreCalendar(cal.id),
      }),
      el('button', {
        class: 'btn btn-danger', textContent: '\u00d7', title: 'Permanently delete',
        style: { fontSize: 'var(--font-size-sm)', padding: '2px 6px' },
        onClick: () => handlePermanentDeleteCalendar(cal.id),
      }),
    ]);
    row._onRestore = () => handleRestoreCalendar(cal.id);
    row._onDelete = () => handlePermanentDeleteCalendar(cal.id);
    return row;
  }

  async function handleRestoreEvent(id) {
    try {
      await restoreEvent(id);
      await refresh();
    } catch (err) { calendar.showErrorToast('Failed to restore event', err); }
  }

  async function handlePermanentDeleteEvent(id) {
    try {
      await permanentlyDeleteEvent(id);
      await refresh();
    } catch (err) { calendar.showErrorToast('Failed to delete event', err); }
  }

  async function handleRestoreCalendar(id) {
    try {
      await restoreCalendar(id);
      await refresh();
    } catch (err) { calendar.showErrorToast('Failed to restore calendar', err); }
  }

  async function handlePermanentDeleteCalendar(id) {
    try {
      const filtered = get('deletedCalendars').filter(c => c.id !== id);
      set('deletedCalendars', filtered);
      await saveDeletedCalendars(filtered);
      await refresh();
    } catch (err) { calendar.showErrorToast('Failed to delete calendar', err); }
  }

  async function handleEmptyTrash() {
    if (!confirm('Permanently delete all items in trash? This cannot be undone.')) return;
    try {
      await saveDeletedEvents([]);
      await saveDeletedCalendars([]);
      await refresh();
      if (calendar.getSettings('auto_close_trash_after_empty')) close();
    } catch (err) { calendar.showErrorToast('Failed to empty trash', err); }
  }

  async function refresh() {
    const data = await load();
    batchSet({
      events: data.events,
      calendars: data.calendars,
      deletedEvents: data.deletedEvents,
      deletedCalendars: data.deletedCalendars,
    });
    renderTrashItems();
  }
}

function formatDeleteDate(date) {
  const now = new Date();
  const diff = now - date;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}
