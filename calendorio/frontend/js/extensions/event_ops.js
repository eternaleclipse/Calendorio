/**
 * event_ops extension
 *
 * Keyboard shortcuts for event CRUD operations:
 * create, edit, delete, duplicate, copy-to-date, move-to-date, group, ungroup.
 */

import { el } from '../util/dom.js';
import { formatDateByFormat, parseDateByFormat, toLocalISO, addDays } from '../util/date.js';
import { getDateFormat } from '../util/date-format.js';
import { resolveTime, snapToGrid, computeBreakSegments } from '../util/time-calc.js';
import { LOCAL_CALENDAR_ID } from '../consts.js';
import { resolveCalendarDuration } from '../util/calendar-resolvers.js';
import { pickAfterDelete } from '../util/after-delete.js';
import { eventToCombo } from '../keyboard.js';
import { openModal } from '../components/modal.js';
import { createColorPicker } from '../components/color-picker.js';
import { createDatePicker } from '../components/date-picker.js';
import { createSegmentedPicker } from '../components/segmented-picker.js';

function openMassEditDialog(calendar) {
  const ids = [...calendar.getMultiSelectedIds()];
  const count = ids.length;
  const calendars = calendar.getState('calendars') || [];

  const { modal, body, close } = openModal({
    title: `Mass Edit (${count} events)`,
    className: 'mass-edit-modal',
  });

  // ── Shift time (segmented: ±HH:MM) ──
  let shiftSignValue = 1;
  let shiftHours = 0;
  let shiftMinutes = 0;
  const pad = (n, w) => String(n).padStart(w, '0');

  const shiftPicker = createSegmentedPicker({
    segments: [
      {
        width: 1, sep: null,
        get: () => shiftSignValue > 0 ? '+' : '-',
        adjust: () => { shiftSignValue *= -1; },
        setDigits: null,
        onChar: (ch) => {
          if (ch === '+' || ch === '-') { shiftSignValue = ch === '+' ? 1 : -1; return true; }
          return false;
        },
      },
      {
        width: 2, sep: ' ',
        get: () => pad(shiftHours, 2),
        adjust: (d) => { shiftHours = Math.max(0, Math.min(99, shiftHours + d)); },
        setDigits: (n) => { shiftHours = Math.min(99, n); },
      },
      {
        width: 2, sep: ':',
        get: () => pad(shiftMinutes, 2),
        adjust: (d) => { shiftMinutes = Math.max(0, Math.min(59, shiftMinutes + d)); },
        setDigits: (n) => { shiftMinutes = Math.min(59, n); },
      },
    ],
    initialFocus: 1,
  });

  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Shift time' }),
    shiftPicker,
  ]));

  // ── Rename ──
  const renameInput = el('input', {
    type: 'text', placeholder: '(no change)', value: '',
    autocomplete: 'off',
  });
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Rename' }),
    renameInput,
  ]));

  // ── Move to calendar ──
  const calSelect = el('select', {}, [
    el('option', { value: '', textContent: '(no change)' }),
    ...calendars.map(c => el('option', { value: c.id, textContent: c.name || c.path || c.id })),
  ]);
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Move to calendar' }),
    calSelect,
  ]));

  // ── Toggle flags ──
  const flagDefs = [
    { key: 'all_day', label: 'All-day' },
    { key: 'is_break', label: 'Break' },
    { key: 'uncertain', label: 'Uncertain' },
    { key: 'background', label: 'Background' },
  ];
  const flagSelects = {};
  const flagsRow = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Toggle flags' }),
  ]);
  for (const { key, label } of flagDefs) {
    const sel = el('select', {}, [
      el('option', { value: '', textContent: 'No change' }),
      el('option', { value: 'true', textContent: 'Set ON' }),
      el('option', { value: 'false', textContent: 'Set OFF' }),
    ]);
    flagSelects[key] = sel;
    flagsRow.appendChild(el('div', { class: 'form-group-row' }, [
      el('span', { textContent: label, style: { minWidth: '80px' } }),
      sel,
    ]));
  }
  body.appendChild(flagsRow);

  // ── Flag toggle shortcuts (Alt+A, Alt+B, Alt+U, Alt+T cycle the tri-state selects) ──
  const flagShortcutMap = {
    'event.toggle-allday': 'all_day',
    'event.toggle-break': 'is_break',
    'event.toggle-uncertain': 'uncertain',
    'event.toggle-background': 'background',
  };
  function handleFlagShortcut(e) {
    const combo = eventToCombo(e);
    if (!combo) return;
    for (const [actionId, flagKey] of Object.entries(flagShortcutMap)) {
      if (calendar.getShortcuts(actionId).includes(combo)) {
        const sel = flagSelects[flagKey];
        if (!sel) return;
        e.preventDefault();
        e.stopPropagation();
        // Cycle: '' → 'true' → 'false' → ''
        const cycle = { '': 'true', 'true': 'false', 'false': '' };
        sel.value = cycle[sel.value] ?? '';
        return true;
      }
    }
  }
  modal.addEventListener('keydown', handleFlagShortcut, true);

  // ── Override color ──
  let selectedColor = undefined; // undefined = no change
  const colorGroup = el('div', { class: 'form-group' });
  colorGroup.appendChild(el('label', { textContent: 'Override color' }));
  const noChangeBtn = el('button', {
    class: 'btn btn-sm active', textContent: 'No change', type: 'button',
    onClick: () => { selectedColor = undefined; noChangeBtn.classList.add('active'); clearBtn.classList.remove('active'); },
  });
  const clearBtn = el('button', {
    class: 'btn btn-sm', textContent: 'Clear (inherit)', type: 'button',
    onClick: () => { selectedColor = null; clearBtn.classList.add('active'); noChangeBtn.classList.remove('active'); },
  });
  colorGroup.appendChild(el('div', { class: 'form-group-row', style: { marginBottom: '6px' } }, [noChangeBtn, clearBtn]));
  const picker = createColorPicker({
    currentColor: null,
    allowInherit: false,
    onChange: (color) => {
      selectedColor = color;
      noChangeBtn.classList.remove('active');
      clearBtn.classList.remove('active');
    },
  });
  colorGroup.appendChild(picker);
  body.appendChild(colorGroup);

  // ── Actions ──
  modal.appendChild(el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
    el('button', { class: 'btn btn-danger', textContent: `Delete All (${count})`, onClick: handleDeleteAll }),
    el('button', { class: 'btn btn-primary', textContent: 'Apply', onClick: handleApply }),
  ]));

  async function handleApply() {
    const shiftTotal = (shiftHours * 60 + shiftMinutes) * shiftSignValue;
    const newTitle = renameInput.value.trim() || null;
    const targetCalendar = calSelect.value || null;
    const flags = {};
    for (const { key } of flagDefs) {
      const val = flagSelects[key].value;
      if (val === 'true') flags[key] = true;
      else if (val === 'false') flags[key] = false;
    }

    // Check if anything to do
    if (shiftTotal === 0 && !newTitle && !targetCalendar && Object.keys(flags).length === 0 && selectedColor === undefined) {
      close();
      return;
    }

    close();
    await calendar.forEachSelected(async (event) => {
      const changes = {};

      if (shiftTotal !== 0) {
        const resolved = resolveTime(event);
        changes.start = toLocalISO(new Date(resolved.start.getTime() + shiftTotal * 60000));
        changes.end = toLocalISO(new Date(resolved.end.getTime() + shiftTotal * 60000));
      }
      if (newTitle) changes.title = newTitle;
      if (targetCalendar) changes.calendar_id = targetCalendar;
      if (selectedColor !== undefined) changes.color = selectedColor;
      Object.assign(changes, flags);

      if (Object.keys(changes).length > 0) {
        await calendar.updateEvent(event.id, changes);
      }
    }, `Mass edit ${count} events`);
    await calendar.reloadData();
  }

  async function handleDeleteAll() {
    if (!confirm(`Permanently delete ${count} events?`)) return;
    close();
    const mode = calendar.getSettings('after_delete_select');
    const sorted = calendar.getVisibleEventsSorted();
    const primary = calendar.getSelectedEvent();
    const ids = new Set([...calendar.getMultiSelectedIds()]);
    await calendar.forEachSelected(async (event) => {
      await calendar.deleteEvent(event.id);
    }, `Delete ${count} events`);
    const pick = pickAfterDelete(sorted, ids, primary, mode);
    calendar.selectEvent(pick?.id || null, { recurrenceDate: pick?._recurrenceDate || null });
    await calendar.reloadData();
  }
}


function copyEventToDate(calendar, event) {
  const resolved = resolveTime(event);

  const { modal, body, close } = openModal({ title: 'Copy to Another Date' });

  let selectedDate = new Date(resolved.start);
  const picker = createDatePicker({
    value: resolved.start,
    onChange: (date) => { selectedDate = date; },
  });
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Target date' }),
    picker,
  ]));

  modal.appendChild(el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
    el('button', { class: 'btn btn-primary', textContent: 'Copy', onClick: handleCopy }),
  ]));

  requestAnimationFrame(() => picker.focus());

  picker.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); modal.querySelector('.btn-primary')?.click(); }
  });

  function handleCopy() {
    const parsed = selectedDate;

    const originalMidnight = new Date(resolved.start);
    originalMidnight.setHours(0, 0, 0, 0);
    const targetMidnight = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    const dayOffsetMs = targetMidnight - originalMidnight;

    const newStart = new Date(resolved.start.getTime() + dayOffsetMs);
    const newEnd = new Date(resolved.end.getTime() + dayOffsetMs);

    const suffix = calendar.getSettings('duplicate_suffix_copy') !== false ? ` ${calendar.getSettings('duplicate_suffix_text')}` : '';
    const { id, created_at, updated_at, deleted_at, group_event_id, ...rest } = event;
    const defaults = {
      ...rest,
      title: (event.title || '') + suffix,
      start: newStart,
      end: newEnd,
      recurrence: null,
    };

    close();
    calendar.showEventDialog(null, defaults, () => calendar.reloadData());
  }
}

function moveEventToDate(calendar, event) {
  const resolved = resolveTime(event);

  const { modal, body, close } = openModal({ title: 'Move to Another Date' });

  let selectedDate = new Date(resolved.start);
  const picker = createDatePicker({
    value: resolved.start,
    onChange: (date) => { selectedDate = date; },
  });
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Target date' }),
    picker,
  ]));

  modal.appendChild(el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
    el('button', { class: 'btn btn-primary', textContent: 'Move', onClick: handleMove }),
  ]));

  requestAnimationFrame(() => picker.focus());

  picker.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); modal.querySelector('.btn-primary')?.click(); }
  });

  async function handleMove() {
    const originalMidnight = new Date(resolved.start);
    originalMidnight.setHours(0, 0, 0, 0);
    const targetMidnight = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
    const dayOffsetMs = targetMidnight - originalMidnight;
    if (dayOffsetMs === 0) { close(); return; }

    const changes = {
      start: toLocalISO(new Date(resolved.start.getTime() + dayOffsetMs)),
      end: toLocalISO(new Date(resolved.end.getTime() + dayOffsetMs)),
    };

    close();
    await calendar.updateEvent(event.id, changes);
    await calendar.reloadData();
  }
}

export function activate(calendar) {
  function createEventOnDay(day) {
    const now = new Date();
    const start = new Date(day);
    const snap = calendar.getSettings('event_creation_snap_minutes');
    start.setHours(now.getHours(), Math.round(now.getMinutes() / snap) * snap, 0, 0);
    calendar.showEventDialog(null, { start }, () => calendar.reloadData());
  }

  function getResolvedBreaks() {
    return calendar.getVisibleEventsSorted()
      .filter(e => e.is_break && !e.all_day)
      .map(e => { const r = resolveTime(e); return { start: r.start, end: r.end }; });
  }

  function getVisualEnd(event) {
    const resolved = resolveTime(event);
    if (event.is_break) return resolved.end;
    if (!event.defined_by.includes('duration') || event.defined_by.includes('end')) return resolved.end;
    const breaks = getResolvedBreaks();
    const segs = computeBreakSegments(resolved.start, resolved.duration_minutes * 60000, breaks);
    return segs ? segs[segs.length - 1].segEnd : resolved.end;
  }

  function getVisualStart(event) {
    const resolved = resolveTime(event);
    if (event.is_break) return resolved.start;
    if (!event.defined_by.includes('duration') || event.defined_by.includes('start')) return resolved.start;
    const breaks = getResolvedBreaks();
    const segs = computeBreakSegments(resolved.end, resolved.duration_minutes * 60000, breaks, 'backward');
    return segs ? segs[0].segStart : resolved.start;
  }

  calendar.registerAction('event.create', {
    name: 'Create event on selected day', category: 'Event Actions',
    description: 'Open create dialog on the current navigated day',
    zone: ['mainView'],
    defaults: ['Space', 'c', 'n'],
    handler: () => createEventOnDay(calendar.getState('currentDate')),
  });

  calendar.registerAction('event.create-today', {
    name: 'Create event today', category: 'Event Actions',
    description: 'Open create dialog at today\'s date',
    zone: ['mainView'],
    defaults: ['Shift+Space', 'Shift+c', 'Shift+n'],
    handler: () => createEventOnDay(new Date()),
  });

  calendar.registerAction('event.create-tomorrow', {
    name: 'Create event tomorrow', category: 'Event Actions',
    description: 'Open create dialog at tomorrow\'s date',
    zone: ['mainView'],
    defaults: [],
    handler: () => createEventOnDay(addDays(new Date(), 1)),
  });

  calendar.registerAction('event.create-after', {
    name: 'Create event after selected', category: 'Event Actions',
    description: 'Create a new event starting at the end of the selected event',
    zone: ['mainView'],
    defaults: ['p'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      const end = getVisualEnd(event);
      calendar.showEventDialog(null, { start: end }, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.create-before', {
    name: 'Create event before selected', category: 'Event Actions',
    description: 'Create a new event ending at the start of the selected event',
    zone: ['mainView'],
    defaults: ['Shift+p'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      const start = getVisualStart(event);
      const duration = resolveCalendarDuration(LOCAL_CALENDAR_ID);
      const newStart = new Date(start.getTime() - duration * 60000);
      calendar.showEventDialog(null, { start: newStart, end: start }, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.create-after-to-now', {
    name: 'Create event from selected end to now', category: 'Event Actions',
    description: 'Create a new event starting at the selected event\'s end, ending at current time',
    zone: ['mainView'],
    defaults: ['Ctrl+p'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      const end = getVisualEnd(event);
      const snap = calendar.getSettings('create_to_now_snap_minutes');
      const now = snapToGrid(new Date(), snap);
      if (now <= end) {
        calendar.showToast('Cannot create: current time is before the selected event ends', { type: 'error' });
        return;
      }
      const duration_minutes = (now - end) / 60000;
      calendar.showEventDialog(null, { start: end, end: now, duration_minutes }, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.create-before-from-now', {
    name: 'Create event from now to selected start', category: 'Event Actions',
    description: 'Create a new event starting at current time, ending at the selected event\'s start',
    zone: ['mainView'],
    defaults: [],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      const start = getVisualStart(event);
      const snap = calendar.getSettings('create_to_now_snap_minutes');
      const now = snapToGrid(new Date(), snap);
      if (now >= start) {
        calendar.showToast('Cannot create: current time is after the selected event starts', { type: 'error' });
        return;
      }
      const duration_minutes = (start - now) / 60000;
      calendar.showEventDialog(null, { start: now, end: start, duration_minutes }, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.edit', {
    name: 'Edit selected event', category: 'Event Actions',
    zone: ['mainView', 'storageArea'],
    defaults: ['Enter', 'e'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (event) calendar.showEventDialog(event, {}, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.delete', {
    name: 'Delete selected event', category: 'Event Actions',
    zone: ['mainView', 'storageArea'],
    defaults: ['Delete', 'Backspace'],
    handler: async () => {
      const ids = [...calendar.getMultiSelectedIds()];
      if (ids.length === 0) return;
      if (calendar.getSettings('confirm_delete')) {
        const msg = ids.length === 1
          ? `Delete "${calendar.getSelectedEvent()?.title || '(no title)'}"?`
          : `Delete ${ids.length} events?`;
        if (!confirm(msg)) return;
      }
      const mode = calendar.getSettings('after_delete_select');
      const sorted = calendar.getVisibleEventsSorted();
      const primary = calendar.getSelectedEvent();
      const idSet = new Set(ids);
      await calendar.forEachSelected(async (event) => {
        await calendar.deleteEvent(event.id);
      }, `Delete ${ids.length} events`);
      await calendar.reloadData();
      const pick = pickAfterDelete(sorted, idSet, primary, mode);
      calendar.selectEvent(pick?.id || null, { recurrenceDate: pick?._recurrenceDate || null });
    },
  });

  calendar.registerAction('event.duplicate', {
    name: 'Duplicate selected event', category: 'Event Actions',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+d'],
    handler: async () => {
      const ids = [...calendar.getMultiSelectedIds()];
      if (ids.length === 0) return;
      const suffix = calendar.getSettings('duplicate_suffix_copy') !== false ? ` ${calendar.getSettings('duplicate_suffix_text')}` : '';
      let lastDup = null;
      await calendar.forEachSelected(async (event) => {
        const { id, created_at, updated_at, deleted_at, ...rest } = event;
        lastDup = await calendar.addEvent({ ...rest, title: (event.title || '') + suffix });
      }, `Duplicate ${ids.length} events`);
      await calendar.reloadData();
      if (lastDup) calendar.selectEvent(lastDup.id);
    },
  });

  calendar.registerAction('event.copy-to-date', {
    name: 'Copy selected event to another date', category: 'Event Actions',
    description: 'Copy the selected event to a different date and open the edit dialog',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+Shift+d'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      copyEventToDate(calendar, event);
    },
  });

  calendar.registerAction('event.move-to-date', {
    name: 'Move selected event to another date', category: 'Event Actions',
    description: 'Move the selected event to a different date',
    zone: ['mainView', 'storageArea'],
    defaults: [],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      moveEventToDate(calendar, event);
    },
  });


  calendar.registerAction('event.group', {
    name: 'Group selected events', category: 'Event Actions',
    zone: ['mainView'],
    defaults: ['g'],
    handler: async () => {
      const ids = [...calendar.getMultiSelectedIds()];
      if (ids.length < 2) return;
      const groupEventId = crypto.randomUUID();
      calendar.beginUndoGroup(`Group ${ids.length} events`);
      try {
        for (const id of ids) {
          await calendar.updateEvent(id, { group_event_id: groupEventId });
        }
        calendar.endUndoGroup();
        await calendar.reloadData();
      } catch (err) {
        calendar.endUndoGroup();
        calendar.showErrorToast('Failed to group events', err);
      }
    },
  });

  calendar.registerAction('event.ungroup', {
    name: 'Ungroup selected events', category: 'Event Actions',
    zone: ['mainView'],
    defaults: ['Ctrl+Shift+g'],
    handler: async () => {
      const events = calendar.getState('events');
      const multiSelectedIds = calendar.getMultiSelectedIds();
      const selectedEvents = events.filter(e => multiSelectedIds.has(e.id));
      const groupIds = new Set(selectedEvents.map(e => e.group_event_id).filter(Boolean));
      if (groupIds.size === 0) return;
      const toUngroup = events.filter(e => e.group_event_id && groupIds.has(e.group_event_id));
      calendar.beginUndoGroup(`Ungroup ${toUngroup.length} events`);
      try {
        for (const event of toUngroup) {
          await calendar.updateEvent(event.id, { group_event_id: null });
        }
        calendar.endUndoGroup();
        await calendar.reloadData();
      } catch (err) {
        calendar.endUndoGroup();
        calendar.showErrorToast('Failed to ungroup events', err);
      }
    },
  });

  calendar.registerAction('event.mass-edit', {
    name: 'Mass edit selected events', category: 'Event Actions',
    description: 'Open bulk edit dialog for all multi-selected events',
    zone: ['mainView', 'storageArea'],
    defaults: [],
    handler: () => {
      const ids = calendar.getMultiSelectedIds();
      if (ids.size < 2) {
        calendar.showToast('Select multiple events first', { type: 'info', duration: 2000 });
        return;
      }
      openMassEditDialog(calendar);
    },
  });
}
