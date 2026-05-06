/**
 * Undo / Redo extension.
 *
 * Hard undo (Ctrl+Z / Ctrl+Y):
 *   Tracks data-mutating operations (create/update/delete events,
 *   delete/edit/toggle-visibility/reorder calendars).
 *   Shows a toast describing what was undone and how many steps remain.
 *   If the action to undo is older than `undo_age_prompt_minutes` (default 2),
 *   prompts the user for confirmation before undoing.
 *
 * Soft undo (Ctrl+U):
 *   Also tracks view navigation (currentDate, currentView, selectedEventId).
 *   Pressing Ctrl+U undoes the most recent change — data or navigation.
 *
 * CSS: injects styles for the undo/redo header buttons.
 *
 * Header buttons:
 *   Injects ↩ (undo) and ↪ (redo) buttons into the header bar.
 *
 * Settings keys consumed (from state.get('settings')):
 *   undo_persist        boolean  — persist undo stack across restarts (future)
 *   undo_age_prompt_minutes  number  — minutes before prompting (default 2)
 *   max_undo_stack           number  — maximum undo stack size (default 1000)
 */

export const css_code = `
.undo-btn,
.redo-btn {
  font-size: 16px;
  opacity: 0.7;
  transition: opacity 0.15s;
}

.undo-btn:hover,
.redo-btn:hover { opacity: 1; }

.undo-btn:disabled,
.redo-btn:disabled { opacity: 0.25; cursor: not-allowed; }
`;

import { el } from '../util/dom.js';

// Sentinel to skip recording while undo/redo is performing its own operations
let skipRecording = false;

export function activate(calendar) {
  // Allow other extensions to temporarily suppress undo recording
  calendar.on('undo:pause', () => { skipRecording = true; });
  calendar.on('undo:resume', () => { skipRecording = false; });

  function getMaxUndo() {
    return calendar.getSettings('max_undo_stack');
  }
  /** @type {Array<UndoEntry>} */
  const undoStack = [];
  /** @type {Array<UndoEntry>} */
  const redoStack = [];

  // Soft undo also tracks navigation
  const softStack = [];

  // ── Undo group batching ──
  // When an undo group is active, individual event mutations are collected
  // into a single compound undo/redo entry.

  let activeGroup = null; // { description, timestamp, undos: [], redos: [] }

  calendar.on('undoGroup:begin', ({ description }) => {
    activeGroup = { description, timestamp: Date.now(), undos: [], redos: [], deletedIds: [] };
  });

  calendar.on('undoGroup:end', () => {
    if (!activeGroup) return;
    const { description, timestamp, undos, redos, deletedIds } = activeGroup;
    activeGroup = null;
    if (undos.length === 0) return;
    pushUndo({
      description,
      timestamp,
      undo: async () => { for (const fn of undos) await fn(); },
      redo: async () => { for (const fn of redos) await fn(); },
      selectAfterUndo: deletedIds.length > 0 ? deletedIds : undefined,
    });
    redoStack.length = 0;
  });

  // ── Capture "before" state for updates/deletes ──

  let pendingUpdate = null; // { id, before } — captured by event:willUpdate
  let pendingDelete = null; // { event }      — captured by event:willDelete

  calendar.on('event:willUpdate', ({ id, before }) => {
    if (skipRecording) return;
    pendingUpdate = { id, before };
  });

  calendar.on('event:willDelete', ({ event }) => {
    if (skipRecording) return;
    pendingDelete = { event };
  });

  // ── Build undo stack entries on completed mutations ──

  calendar.on('event:created', ({ event }) => {
    if (skipRecording) return;
    if (activeGroup) {
      activeGroup.undos.push(() => calendar.deleteEvent(event.id));
      activeGroup.redos.push(() => calendar.addEvent(event));
      return;
    }
    pushUndo({
      description: `Create "${event.title || '(no title)'}"`,
      timestamp: Date.now(),
      undo: async () => calendar.deleteEvent(event.id),
      redo: async () => calendar.addEvent(event),
    });
    redoStack.length = 0;
  });

  calendar.on('event:updated', ({ event, before }) => {
    if (skipRecording) return;
    const capturedBefore = pendingUpdate?.id === event.id ? pendingUpdate.before : before;
    pendingUpdate = null;
    if (!capturedBefore) return;
    if (activeGroup) {
      activeGroup.undos.push(() => calendar.updateEvent(event.id, capturedBefore));
      activeGroup.redos.push(() => calendar.updateEvent(event.id, event));
      return;
    }
    pushUndo({
      description: `Edit "${event.title || '(no title)'}"`,
      timestamp: Date.now(),
      undo: async () => calendar.updateEvent(event.id, capturedBefore),
      redo: async () => calendar.updateEvent(event.id, event),
    });
    redoStack.length = 0;
  });

  calendar.on('event:deleted', ({ eventId, event }) => {
    if (skipRecording) return;
    const capturedEvent = pendingDelete?.event?.id === eventId ? pendingDelete.event : event;
    pendingDelete = null;
    if (!capturedEvent) return;
    if (activeGroup) {
      activeGroup.undos.push(() => calendar.restoreEvent(eventId));
      activeGroup.redos.push(() => calendar.deleteEvent(eventId));
      activeGroup.deletedIds.push(eventId);
      return;
    }
    pushUndo({
      description: `Delete "${capturedEvent.title || '(no title)'}"`,
      timestamp: Date.now(),
      undo: async () => calendar.restoreEvent(eventId),
      redo: async () => calendar.deleteEvent(eventId),
      selectAfterUndo: eventId,
    });
    redoStack.length = 0;
  });

  calendar.on('event:restored', ({ event }) => {
    if (skipRecording) return;
    pushUndo({
      description: `Restore "${event.title || '(no title)'}"`,
      timestamp: Date.now(),
      undo: async () => calendar.deleteEvent(event.id),
      redo: async () => calendar.restoreEvent(event.id),
    });
    redoStack.length = 0;
  });

  // ── Calendar mutation tracking ──

  let pendingCalUpdate = null;
  let pendingCalDelete = null;

  calendar.on('calendar:willUpdate', ({ id, before }) => {
    if (skipRecording) return;
    pendingCalUpdate = { id, before };
  });

  calendar.on('calendar:updated', ({ calendar: cal, before }) => {
    if (skipRecording) return;
    const capturedBefore = pendingCalUpdate?.id === cal.id ? pendingCalUpdate.before : before;
    pendingCalUpdate = null;
    if (!capturedBefore) return;
    pushUndo({
      description: `Edit calendar "${capturedBefore.name}"`,
      timestamp: Date.now(),
      undo: async () => calendar.updateCalendar(cal.id, capturedBefore),
      redo: async () => calendar.updateCalendar(cal.id, { ...cal }),
    });
    redoStack.length = 0;
  });

  calendar.on('calendar:willDelete', ({ calendar: cal }) => {
    if (skipRecording) return;
    if (!pendingCalDelete) {
      // First willDelete in this batch — snapshot event associations before orphaning
      const events = calendar.getState('events') || [];
      pendingCalDelete = {
        calendars: [],
        eventAssociations: events
          .filter(e => e.calendar_id)
          .map(e => ({ eventId: e.id, calendarId: e.calendar_id })),
      };
    }
    pendingCalDelete.calendars.push({ ...cal });
  });

  calendar.on('calendar:deleted', () => {
    if (skipRecording || !pendingCalDelete) return;
    const batch = pendingCalDelete;
    pendingCalDelete = null;
    // Remaining calendar:deleted events in this batch see null and skip

    const deletedIds = new Set(batch.calendars.map(c => c.id));
    const orphanedEvents = batch.eventAssociations.filter(a => deletedIds.has(a.calendarId));
    const root = batch.calendars[0];
    const desc = batch.calendars.length > 1
      ? `Delete calendar "${root.name}" (+${batch.calendars.length - 1} sub-calendars)`
      : `Delete calendar "${root.name}"`;

    pushUndo({
      description: desc,
      timestamp: Date.now(),
      undo: async () => {
        for (const cal of batch.calendars) await calendar.restoreCalendar(cal.id);
        for (const { eventId, calendarId } of orphanedEvents) {
          await calendar.updateEvent(eventId, { calendar_id: calendarId });
        }
      },
      redo: async () => {
        await calendar.deleteCalendar(root.id);
      },
    });
    redoStack.length = 0;
  });

  calendar.on('calendar:visibilityChanged', ({ id, visible, descendants, before }) => {
    if (skipRecording) return;
    const cal = (calendar.getState('calendars') || []).find(c => c.id === id);
    const calName = cal?.name || id;
    const wasVisible = Object.entries(before).filter(([, v]) => v).map(([k]) => k);
    const wasHidden = Object.entries(before).filter(([, v]) => !v).map(([k]) => k);
    pushUndo({
      description: `${visible ? 'Show' : 'Hide'} calendar "${calName}"`,
      timestamp: Date.now(),
      undo: async () => calendar.applyCalendarVisibilitySnapshot(wasVisible, wasHidden),
      redo: async () => calendar.applyCalendarVisibilitySnapshot(
        visible ? descendants : [],
        visible ? [] : descendants,
      ),
    });
    redoStack.length = 0;
  });

  calendar.on('calendar:reordered', ({ description, before, after }) => {
    if (skipRecording) return;
    pushUndo({
      description,
      timestamp: Date.now(),
      undo: async () => calendar.applyCalendarSortOrder(before),
      redo: async () => calendar.applyCalendarSortOrder(after),
    });
    redoStack.length = 0;
  });

  // ── Soft undo: also track navigation ──

  let lastDate = null;
  let lastView = null;
  let lastSelected = null;

  calendar.subscribe('currentDate', (date) => {
    if (skipRecording || !lastDate) { lastDate = date; return; }
    const prevDate = lastDate;
    const prevView = calendar.getState('currentView');
    lastDate = date;
    softStack.push({
      description: `Navigate to ${date.toDateString()}`,
      timestamp: Date.now(),
      undo: () => {
        calendar.emit('navigate', { date: prevDate, view: prevView });
      },
    });
    if (softStack.length > getMaxUndo()) softStack.shift();
  });

  calendar.subscribe('currentView', (view) => {
    if (skipRecording || !lastView) { lastView = view; return; }
    const prevView = lastView;
    const prevDate = calendar.getState('currentDate');
    lastView = view;
    softStack.push({
      description: `Switch to ${view} view`,
      timestamp: Date.now(),
      undo: () => {
        calendar.emit('navigate', { date: prevDate, view: prevView });
      },
    });
    if (softStack.length > getMaxUndo()) softStack.shift();
  });

  calendar.subscribe('selectedEventId', (id) => {
    if (skipRecording || id === lastSelected) return;
    const prevId = lastSelected;
    lastSelected = id;
    if (prevId === undefined) return; // initial load
    softStack.push({
      description: 'Deselect event',
      timestamp: Date.now(),
      undo: () => { calendar.selectEvent(prevId); },
    });
    if (softStack.length > getMaxUndo()) softStack.shift();
  });

  // ── Actions ──

  calendar.registerAction('undo.undo', {
    name: 'Undo', category: 'Edit',
    description: 'Undo the last data-changing action',
    zone: ['global'],
    defaults: ['Ctrl+z'],
    handler: () => performUndo(),
  });

  calendar.registerAction('undo.redo', {
    name: 'Redo', category: 'Edit',
    description: 'Redo the last undone action',
    zone: ['global'],
    defaults: ['Ctrl+y', 'Ctrl+Shift+z'],
    handler: () => performRedo(),
  });

  calendar.registerAction('undo.soft', {
    name: 'Soft undo', category: 'Edit',
    description: 'Undo the last action including navigation',
    zone: ['global'],
    defaults: ['Ctrl+u'],
    handler: () => performSoftUndo(),
  });

  // ── Header buttons ──

  const undoCombo = calendar.getShortcuts('undo.undo')[0] || '';
  const redoCombo = calendar.getShortcuts('undo.redo')[0] || '';
  const undoBtn = el('button', {
    class: 'btn btn-icon undo-btn',
    title: undoCombo ? `Undo (${undoCombo})` : 'Undo',
    textContent: '\u21A9', // ↩
  });
  const redoBtn = el('button', {
    class: 'btn btn-icon redo-btn',
    title: redoCombo ? `Redo (${redoCombo})` : 'Redo',
    textContent: '\u21AA', // ↪
  });
  undoBtn.addEventListener('click', performUndo);
  redoBtn.addEventListener('click', performRedo);

  calendar.addHeaderWidget({ element: undoBtn });
  calendar.addHeaderWidget({ element: redoBtn });

  updateButtons();

  // ── Implementation ──

  function pushUndo(entry) {
    entry.view = entry.view ?? calendar.getState('currentView');
    entry.navigateDate = entry.navigateDate ?? calendar.getState('currentDate');
    undoStack.push(entry);
    if (undoStack.length > getMaxUndo()) undoStack.shift();
    updateButtons();
  }

  function updateButtons() {
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;
    if (redoBtn) redoBtn.disabled = redoStack.length === 0;
  }

  async function performUndo() {
    if (undoStack.length === 0) {
      calendar.showToast('Nothing to undo', { type: 'info', duration: 2000 });
      return;
    }

    const entry = undoStack[undoStack.length - 1];
    const ageMinutes = (Date.now() - entry.timestamp) / 60000;
    const promptAge = calendar.getSettings('undo_age_prompt_minutes');

    if (ageMinutes > promptAge) {
      const timestamp = new Date(entry.timestamp).toLocaleString();
      const confirmed = window.confirm(
        `Are you sure you want to undo "${entry.description}"?\n` +
        `That was done ${Math.round(ageMinutes)} minutes ago, at ${timestamp}.`
      );
      if (!confirmed) return;
    }

    undoStack.pop();
    redoStack.push(entry);

    skipRecording = true;
    try {
      await entry.undo();
    } finally {
      skipRecording = false;
    }

    calendar.emit('data:reload');
    // Restore the view and date where the change was made
    if (entry.view && entry.view !== calendar.getState('currentView')) {
      calendar.emit('viewChange', { view: entry.view });
    }
    if (entry.navigateDate) {
      calendar.emit('navigate', { date: new Date(entry.navigateDate) });
    }
    if (entry.selectAfterUndo) {
      const ids = Array.isArray(entry.selectAfterUndo) ? entry.selectAfterUndo : [entry.selectAfterUndo];
      calendar.selectEvents(ids);
    }
    calendar.showToast(
      `Undid "${entry.description}" (${undoStack.length} undo${undoStack.length !== 1 ? 's' : ''} left)`,
      { type: 'info', duration: 3000 }
    );
    updateButtons();
  }

  async function performRedo() {
    if (redoStack.length === 0) {
      calendar.showToast('Nothing to redo', { type: 'info', duration: 2000 });
      return;
    }

    const entry = redoStack.pop();
    undoStack.push(entry);

    skipRecording = true;
    try {
      await entry.redo();
    } finally {
      skipRecording = false;
    }

    calendar.emit('data:reload');
    calendar.showToast(
      `Redid "${entry.description}" (${redoStack.length} redo${redoStack.length !== 1 ? 's' : ''} left)`,
      { type: 'info', duration: 3000 }
    );
    updateButtons();
  }

  function performSoftUndo() {
    // Prefer data changes, fall back to navigation
    const dataEntry = undoStack[undoStack.length - 1];
    const navEntry = softStack[softStack.length - 1];

    if (dataEntry && (!navEntry || dataEntry.timestamp >= navEntry.timestamp)) {
      performUndo();
      return;
    }

    if (navEntry) {
      softStack.pop();
      skipRecording = true;
      try {
        navEntry.undo();
      } finally {
        skipRecording = false;
      }
      calendar.showToast(`Soft-undid: ${navEntry.description}`, { type: 'info', duration: 2000 });
    } else {
      calendar.showToast('Nothing to soft-undo', { type: 'info', duration: 2000 });
    }
  }
}

/**
 * @typedef {Object} UndoEntry
 * @property {string} description
 * @property {number} timestamp
 * @property {function(): Promise<void>} undo
 * @property {function(): Promise<void>} [redo]
 */
