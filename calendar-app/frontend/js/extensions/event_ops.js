/**
 * event_ops extension
 *
 * Keyboard shortcuts for event CRUD operations:
 * create, edit, delete, duplicate, copy-to-date, group, ungroup.
 */

import { el } from '../util/dom.js';
import { getDateFormat, formatDateByFormat, parseDateByFormat, toLocalISO, addDays } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { eventToCombo } from '../keyboard.js';
import { openModal } from '../components/modal.js';
import { createColorPicker } from '../components/color-picker.js';
import { createDatePicker } from '../components/date-picker.js';

function openMassEditDialog(calendar) {
  const ids = [...calendar.getMultiSelectedIds()];
  const count = ids.length;
  const calendars = calendar.getState('calendars') || [];

  const { modal, body, close } = openModal({
    title: `Mass Edit (${count} events)`,
    className: 'mass-edit-modal',
  });

  // ── Shift time (segmented: ±HH:MM) ──
  let shiftSignValue = 1; // +1 or -1
  let shiftHours = 0;
  let shiftMinutes = 0;

  const signEl = el('span', { class: 'tp-segment', textContent: '+' });
  const hourEl = el('span', { class: 'tp-segment', textContent: '00' });
  const minEl = el('span', { class: 'tp-segment', textContent: '00' });
  const shiftSegments = [signEl, hourEl, minEl];
  let shiftFocus = 1; // default focus on hours

  const shiftPicker = el('div', { class: 'time-picker', tabIndex: 0 }, [
    signEl, el('span', { class: 'tp-sep', textContent: ' ' }),
    hourEl, el('span', { class: 'tp-sep', textContent: ':' }), minEl,
  ]);

  function updateShiftFocus() {
    shiftSegments.forEach((s, i) => s.classList.toggle('tp-focused', i === shiftFocus));
  }
  function updateShiftDisplay() {
    signEl.textContent = shiftSignValue > 0 ? '+' : '-';
    hourEl.textContent = String(shiftHours).padStart(2, '0');
    minEl.textContent = String(shiftMinutes).padStart(2, '0');
  }
  updateShiftFocus();

  shiftSegments.forEach((seg, i) => seg.addEventListener('mousedown', (e) => {
    e.preventDefault(); shiftFocus = i; shiftPicker.focus(); updateShiftFocus();
  }));

  shiftPicker.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); shiftFocus = Math.max(0, shiftFocus - 1); updateShiftFocus(); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); shiftFocus = Math.min(2, shiftFocus + 1); updateShiftFocus(); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); e.stopPropagation();
      const dir = e.key === 'ArrowUp' ? 1 : -1;
      if (shiftFocus === 0) shiftSignValue *= -1;
      else if (shiftFocus === 1) shiftHours = Math.max(0, Math.min(99, shiftHours + dir));
      else shiftMinutes = Math.max(0, Math.min(59, shiftMinutes + dir * (e.shiftKey ? 5 : 1)));
      updateShiftDisplay();
      return;
    }
    if (/^\d$/.test(e.key) && shiftFocus > 0) {
      e.preventDefault();
      const digit = parseInt(e.key);
      if (shiftFocus === 1) shiftHours = Math.min(99, shiftHours * 10 + digit);
      else shiftMinutes = Math.min(59, shiftMinutes * 10 + digit);
      updateShiftDisplay();
      return;
    }
    if ((e.key === '+' || e.key === '-') && shiftFocus === 0) {
      e.preventDefault();
      shiftSignValue = e.key === '+' ? 1 : -1;
      updateShiftDisplay();
    }
  });
  shiftPicker.addEventListener('focus', updateShiftFocus);
  shiftPicker.addEventListener('blur', () => shiftSegments.forEach(s => s.classList.remove('tp-focused')));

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
    flagsRow.appendChild(el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px' } }, [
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
  colorGroup.appendChild(el('div', { style: { display: 'flex', gap: '4px', marginBottom: '6px' } }, [noChangeBtn, clearBtn]));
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
    await calendar.forEachSelected(async (event) => {
      await calendar.deleteEvent(event.id);
    }, `Delete ${count} events`);
    calendar.selectEvent(null);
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

    const suffix = calendar.getSettings('duplicate_suffix_copy', true) !== false ? ` ${calendar.getSettings('duplicate_suffix_text', '(copy)')}` : '';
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

export function activate(calendar) {
  function createEventOnDay(day) {
    const now = new Date();
    const start = new Date(day);
    const snap = calendar.getSettings('event_creation_snap_minutes', 15);
    start.setHours(now.getHours(), Math.round(now.getMinutes() / snap) * snap, 0, 0);
    calendar.showEventDialog(null, { start }, () => calendar.reloadData());
  }

  calendar.registerAction('event.create', {
    name: 'Create event on current day', category: 'Event Actions',
    description: 'Open create dialog on the current navigated day',
    defaults: ['Space', 'c', 'n'],
    handler: () => createEventOnDay(calendar.getState('currentDate')),
  });

  calendar.registerAction('event.create-today', {
    name: 'Create event today', category: 'Event Actions',
    description: 'Open create dialog at today\'s date',
    defaults: ['Shift+Space', 'Shift+c', 'Shift+n'],
    handler: () => createEventOnDay(new Date()),
  });

  calendar.registerAction('event.create-tomorrow', {
    name: 'Create event tomorrow', category: 'Event Actions',
    description: 'Open create dialog at tomorrow\'s date',
    defaults: [],
    handler: () => createEventOnDay(addDays(new Date(), 1)),
  });

  calendar.registerAction('event.edit', {
    name: 'Edit selected event', category: 'Event Actions',
    defaults: ['Enter', 'e'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (event) calendar.showEventDialog(event, {}, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.delete', {
    name: 'Delete selected event', category: 'Event Actions',
    defaults: ['Delete', 'Backspace'],
    handler: async () => {
      const ids = [...calendar.getMultiSelectedIds()];
      if (ids.length === 0) return;
      if (calendar.getSettings('confirm_delete', false)) {
        const msg = ids.length === 1
          ? `Delete "${calendar.getSelectedEvent()?.title || '(no title)'}"?`
          : `Delete ${ids.length} events?`;
        if (!confirm(msg)) return;
      }
      const sorted = calendar.getVisibleEventsSorted();
      const nextEvent = sorted.find(e => !ids.includes(e.id));
      await calendar.forEachSelected(async (event) => {
        await calendar.deleteEvent(event.id);
      }, `Delete ${ids.length} events`);
      await calendar.reloadData();
      calendar.selectEvent(nextEvent?.id || null, { recurrenceDate: nextEvent?._recurrenceDate || null });
    },
  });

  calendar.registerAction('event.duplicate', {
    name: 'Duplicate selected event', category: 'Event Actions',
    defaults: ['Ctrl+d'],
    handler: async () => {
      const ids = [...calendar.getMultiSelectedIds()];
      if (ids.length === 0) return;
      const suffix = calendar.getSettings('duplicate_suffix_copy', true) !== false ? ` ${calendar.getSettings('duplicate_suffix_text', '(copy)')}` : '';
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
    name: 'Copy event to another date', category: 'Event Actions',
    description: 'Copy the selected event to a different date and open the edit dialog',
    defaults: ['Ctrl+Shift+d'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      copyEventToDate(calendar, event);
    },
  });


  calendar.registerAction('event.group', {
    name: 'Group selected events', category: 'Event Actions',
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
        console.error('Group failed:', err);
      }
    },
  });

  calendar.registerAction('event.ungroup', {
    name: 'Ungroup selected events', category: 'Event Actions',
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
        console.error('Ungroup failed:', err);
      }
    },
  });

  calendar.registerAction('event.mass-edit', {
    name: 'Mass edit selected events', category: 'Event Actions',
    description: 'Open bulk edit dialog for all multi-selected events',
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
