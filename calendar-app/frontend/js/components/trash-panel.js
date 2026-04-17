/**
 * Trash panel -- shows soft-deleted events and groups with restore/purge actions.
 */

import { el, clearChildren } from '../util/dom.js';
import { getContrastColor } from '../util/color.js';
import { openModal } from './modal.js';
import { state } from '../state.js';
import { storage } from '../storage.js';

/**
 * Show the trash dialog.
 * @param {Function} onDone - called after restore/delete to refresh
 */
export function showTrashDialog(onDone) {
  let filterQuery = '';

  const { modal, body, close } = openModal({
    title: 'Trash',
    style: { width: '500px', maxHeight: '85vh' },
    onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        e.stopPropagation();
        searchInput.focus();
        return false;
      }
      // Enter with nothing focused → close
      if (e.key === 'Enter' && !['BUTTON', 'INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        e.preventDefault();
        close();
        return false;
      }
    },
  });

  // Search / filter input
  const searchInput = el('input', {
    type: 'text',
    class: 'searchable-list-input',
    placeholder: 'Filter trash… (Ctrl+F)',
    autocomplete: 'off',
  });
  searchInput.addEventListener('input', () => {
    filterQuery = searchInput.value.trim().toLowerCase();
    renderTrashItems();
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && filterQuery) {
      searchInput.value = '';
      filterQuery = '';
      renderTrashItems();
      e.stopPropagation();
    }
  });
  body.appendChild(searchInput);

  const contentEl = el('div', { class: 'trash-content' });
  body.appendChild(contentEl);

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

    const allDeletedEvents = state.get('deletedEvents') || [];
    const allDeletedGroups = state.get('deletedGroups') || [];

    const q = filterQuery;
    const deletedEvents = q
      ? allDeletedEvents.filter(e => (e.title || '').toLowerCase().includes(q) || (e.description || '').toLowerCase().includes(q))
      : allDeletedEvents;
    const deletedGroups = q
      ? allDeletedGroups.filter(g => g.name.toLowerCase().includes(q))
      : allDeletedGroups;

    if (allDeletedEvents.length === 0 && allDeletedGroups.length === 0) {
      contentEl.appendChild(el('div', {
        class: 'trash-empty',
        textContent: 'Trash is empty.',
      }));
      return;
    }

    if (deletedEvents.length === 0 && deletedGroups.length === 0) {
      contentEl.appendChild(el('div', {
        class: 'trash-empty',
        textContent: 'No matching items.',
      }));
      return;
    }

    // Deleted groups
    if (deletedGroups.length > 0) {
      contentEl.appendChild(el('div', { class: 'trash-section-header', textContent: 'Groups' }));
      for (const group of deletedGroups) {
        contentEl.appendChild(renderGroupItem(group));
      }
    }

    // Deleted events
    if (deletedEvents.length > 0) {
      contentEl.appendChild(el('div', { class: 'trash-section-header', textContent: 'Events' }));
      // Sort by deletion date, newest first
      const sorted = [...deletedEvents].sort((a, b) =>
        new Date(b.deleted_at || 0) - new Date(a.deleted_at || 0)
      );
      for (const event of sorted) {
        contentEl.appendChild(renderEventItem(event));
      }
    }
  }

  function renderEventItem(event) {
    const color = state.resolveEventColor(event);
    const deletedAt = event.deleted_at
      ? formatDeleteDate(new Date(event.deleted_at))
      : 'unknown';

    const row = el('div', { class: 'trash-item' }, [
      el('div', {
        class: 'trash-item-dot',
        style: { backgroundColor: color },
      }),
      el('div', { class: 'trash-item-info' }, [
        el('div', { class: 'trash-item-title', textContent: event.title || '(no title)' }),
        el('div', { class: 'trash-item-meta', textContent: `Deleted ${deletedAt}` }),
      ]),
      el('button', {
        class: 'btn',
        textContent: 'Restore',
        style: { fontSize: 'var(--font-size-sm)', padding: '2px 8px' },
        onClick: () => handleRestoreEvent(event.id),
      }),
      el('button', {
        class: 'btn btn-danger',
        textContent: '\u00d7',
        title: 'Permanently delete',
        style: { fontSize: 'var(--font-size-sm)', padding: '2px 6px' },
        onClick: () => handlePermanentDeleteEvent(event.id),
      }),
    ]);
    return row;
  }

  function renderGroupItem(group) {
    const deletedAt = group.deleted_at
      ? formatDeleteDate(new Date(group.deleted_at))
      : 'unknown';

    const row = el('div', { class: 'trash-item' }, [
      el('div', {
        class: 'trash-item-dot',
        style: { backgroundColor: group.default_color || '#888' },
      }),
      el('div', { class: 'trash-item-info' }, [
        el('div', { class: 'trash-item-title', textContent: group.name }),
        el('div', { class: 'trash-item-meta', textContent: `Group \u2022 Deleted ${deletedAt}` }),
      ]),
      el('button', {
        class: 'btn',
        textContent: 'Restore',
        style: { fontSize: 'var(--font-size-sm)', padding: '2px 8px' },
        onClick: () => handleRestoreGroup(group.id),
      }),
      el('button', {
        class: 'btn btn-danger',
        textContent: '\u00d7',
        title: 'Permanently delete',
        style: { fontSize: 'var(--font-size-sm)', padding: '2px 6px' },
        onClick: () => handlePermanentDeleteGroup(group.id),
      }),
    ]);
    return row;
  }

  async function handleRestoreEvent(id) {
    try {
      await storage.restoreEvent(id);
      await refresh();
    } catch (err) { console.error('Failed to restore event:', err); }
  }

  async function handlePermanentDeleteEvent(id) {
    try {
      await storage.permanentlyDeleteEvent(id);
      await refresh();
    } catch (err) { console.error('Failed to permanently delete event:', err); }
  }

  async function handleRestoreGroup(id) {
    try {
      await storage.restoreGroup(id);
      await refresh();
    } catch (err) { console.error('Failed to restore group:', err); }
  }

  async function handlePermanentDeleteGroup(id) {
    try {
      // Need a permanentlyDeleteGroup in storage -- do it inline
      const deletedGroups = state.get('deletedGroups').filter(g => g.id !== id);
      state.set('deletedGroups', deletedGroups);
      // Save: load current deleted groups from disk, filter, save
      const data = await storage.load();
      const filtered = data.deletedGroups.filter(g => g.id !== id);
      // Access the internal save -- we need to add this to the API
      // For now, write directly through storage load/save cycle
      await storage.saveDeletedGroups(filtered);
      await refresh();
    } catch (err) { console.error('Failed to permanently delete group:', err); }
  }

  async function handleEmptyTrash() {
    if (!confirm('Permanently delete all items in trash? This cannot be undone.')) return;
    try {
      await storage.saveDeletedEvents([]);
      await storage.saveDeletedGroups([]);
      await refresh();
    } catch (err) { console.error('Failed to empty trash:', err); }
  }

  async function refresh() {
    const data = await storage.load();
    state.batchSet({
      events: data.events,
      groups: data.groups,
      deletedEvents: data.deletedEvents,
      deletedGroups: data.deletedGroups,
    });
    renderTrashItems();
    onDone?.();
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
