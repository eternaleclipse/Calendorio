import { el, clearChildren } from '../util/dom.js';
import { toLocalISO } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { openModal } from './modal.js';
import { showContextMenu } from './context-menu.js';
import { createColorPicker } from './color-picker.js';
import { createTimePicker } from './time-picker.js';
import { buildRecurrenceUI } from './recurrence-ui.js';
import { LOCAL_CALENDAR_ID, DEFINED_BY } from '../consts.js';
import { get, getSettings } from '../state.js';
import { resolveCalendarDuration } from '../util/calendar-resolvers.js';
import { deleteEvent, addEvent, updateEvent } from '../storage.js';
import { bus } from '../util/event-bus.js';
import { selectEvent } from '../core/selection.js';
import { getShortcuts, formatCombo } from '../keyboard.js';
import { showErrorToast } from '../util/toast.js';

/**
 * Show the event create/edit dialog.
 *
 * @param {Object|null} event - existing event to edit, or null for new
 * @param {Object} defaults - { start, end, all_day } defaults for new events
 * @param {Function} onDone - called after save/delete to refresh the view
 */
export function showEventDialog(event, defaults = {}, onDone) {
  const isNew = !event;
  const calendars = get('calendars');
  const formData = buildFormData(event, defaults, calendars);

  const { modal, body, close, tryClose } = openModal({
    title: isNew ? 'New Event' : 'Edit Event',
    onBeforeClose() {
      if (hasChanges()) {
        if (!confirm('Discard unsaved changes?')) return false;
      }
    },
  });

  // ── Hamburger menu (edit mode only) ──
  if (!isNew) {
    const hamburgerBtn = el('button', {
      class: 'btn btn-icon',
      title: 'More options',
      textContent: '\u22EE', // ⋮
      style: { fontSize: '18px', lineHeight: '1', padding: '2px 8px' },
    });
    modal.querySelector('.modal-titlebar')?.appendChild(hamburgerBtn);
    hamburgerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      syncFormDataFromInputs(modal, formData);
      const items = buildHamburgerItems(event, modal, formData, close, onDone);
      const rect = hamburgerBtn.getBoundingClientRect();
      showContextMenu(rect.left, rect.bottom + 4, items);
    });
  }

  // ── Build all field sections ──
  // The fieldOrder array near the end controls the visual order of fields.
  // To reorder the dialog in the future, just rearrange entries there.

  // 1. Title
  const titleGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Title' }),
    el('input', { type: 'text', id: 'evt-title', value: formData.title, placeholder: 'Event title', dir: 'auto' }),
  ]);

  // 2. Time fields (start/end/duration based on defined-by)
  const timeRow = el('div', { class: 'form-row', id: 'evt-time-row' });
  buildTimeFields(timeRow, formData.defined_by, formData, isNew ? formData._touched : null);

  // 3. Defined-by radio selector
  const radioGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Define by' }),
    el('div', { class: 'radio-group' }, [
      makeRadio('defined-by', 'start-end', 'Start + End', formData.defined_by.includes('start') && formData.defined_by.includes('end')),
      makeRadio('defined-by', 'start-duration', 'Start + Duration', formData.defined_by.includes('start') && formData.defined_by.includes('duration')),
      makeRadio('defined-by', 'end-duration', 'End + Duration', formData.defined_by.includes('end') && formData.defined_by.includes('duration')),
    ]),
  ]);

  // 4. Description
  const descGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Description' }),
    el('textarea', { id: 'evt-desc', placeholder: 'Notes...', textContent: formData.description, dir: 'auto' }),
  ]);

  // 5. Toggle fields
  const { group: togglesGroup, inAlldayRowCheck, breakCheck } = buildTogglesSection(formData);

  // 6. Calendar selector
  let calendarGroup = null;
  if (calendars.length > 0) {
    calendarGroup = el('div', { class: 'form-group' }, [
      el('label', { textContent: 'Calendar' }),
      el('select', { id: 'evt-calendar' },
        calendars.map(c => el('option', { value: c.id, textContent: c.path || c.name }))
      ),
    ]);
    calendarGroup.querySelector('select').value = formData.calendar_id || LOCAL_CALENDAR_ID;
  }

  // 7. Color picker
  let currentCalendar = calendars.find(c => c.id === formData.calendar_id);
  const colorFormGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Color' }),
  ]);
  function rebuildColorPicker() {
    const oldPicker = colorFormGroup.querySelector('.color-picker');
    if (oldPicker) oldPicker.remove();
    colorFormGroup.appendChild(createColorPicker({
      currentColor: formData.color,
      allowInherit: true,
      groupColor: currentCalendar?.default_color || null,
      onChange: (c) => {
        formData.color = c;
        if (isNew) formData._touched?.add('color');
      },
    }));
  }
  rebuildColorPicker();

  // 8. Recurrence
  const recurrenceGroup = buildRecurrenceUI(formData);

  // ── Append fields in order ──
  // To reorder the dialog, rearrange entries in this array.
  // Extensions contribute fields via eventDialog:buildFields (see below).
  const coreFields = [
    { id: 'title',       element: titleGroup },
    { id: 'time',        element: timeRow },
    { id: 'defined-by',  element: radioGroup },
    { id: 'description', element: descGroup },
    { id: 'calendar',    element: calendarGroup },
    { id: 'toggles',     element: togglesGroup },
    { id: 'color',       element: colorFormGroup },
    { id: 'recurrence',  element: recurrenceGroup },
  ];

  // Let extensions contribute fields: { id, after, element }
  const extFields = [];
  bus.emit('eventDialog:buildFields', { event, formData, isNew, fields: extFields });
  const allFields = insertExtensionFields(coreFields, extFields);
  for (const { element } of allFields) if (element) body.appendChild(element);

  // ── Wire event handlers ──

  // Radio changes → rebuild time fields
  for (const radio of modal.querySelectorAll('input[name="defined-by"]')) {
    radio.addEventListener('change', () => {
      if (isNew) formData._touched?.add('time');
      syncFormDataFromInputs(modal, formData);
      buildTimeFields(timeRow, getDefinedBy(modal), formData, isNew ? formData._touched : null);
    });
  }

  // All-day toggle → show/hide time-related fields
  const allDayCheckbox = modal.querySelector('#evt-allday');
  function updateAllDayVisibility() {
    const isAllDay = allDayCheckbox.checked;
    timeRow.style.display = isAllDay ? 'none' : '';
    radioGroup.style.display = isAllDay ? 'none' : '';
    inAlldayRowCheck.style.display = isAllDay ? 'none' : '';
    breakCheck.style.display = isAllDay ? 'none' : '';
  }
  allDayCheckbox.addEventListener('change', updateAllDayVisibility);
  updateAllDayVisibility();

  // Calendar change → update inheritable defaults
  if (isNew) {
    const calendarSelectEl = modal.querySelector('#evt-calendar');
    calendarSelectEl?.addEventListener('change', () => {
      const newCalendarId = calendarSelectEl.value;
      formData.calendar_id = newCalendarId;
      formData._touched?.add('calendar_id');
      currentCalendar = calendars.find(c => c.id === newCalendarId);

      if (!formData._touched?.has('color')) {
        formData.color = null;
        rebuildColorPicker();
      }

      if (!formData._touched?.has('time') && !formData._touched?.has('duration')) {
        const newDur = resolveCalendarDuration(newCalendarId);
        formData.duration_minutes = newDur;
        if (formData.start) {
          formData.end = toLocalISO(new Date(new Date(formData.start).getTime() + newDur * 60000));
        }
        syncFormDataFromInputs(modal, formData);
        buildTimeFields(timeRow, getDefinedBy(modal), formData);
      }

      if (!formData._touched?.has('reminders')) {
        formData.reminders = null;
        bus.emit('eventDialog:calendarChanged', { modal, formData, calendarId: newCalendarId });
      }
    });
  }

  // ── Actions ──
  modal.appendChild(buildActions(isNew, event, modal, formData, close, onDone));

  // Focus title
  requestAnimationFrame(() => modal.querySelector('#evt-title')?.focus());

  // ── Extension hook: dialog opened ──
  // Fires before change detection so the snapshot captures post-extension state.
  bus.emit('eventDialog:opened', { event, modal, formData, isNew });

  // ── Change detection ──
  syncFormDataFromInputs(modal, formData);
  syncRecurrenceFromInputs(modal, formData);
  const initialSnapshot = snapshotForm(modal, formData);

  function hasChanges() {
    syncFormDataFromInputs(modal, formData);
    syncRecurrenceFromInputs(modal, formData);
    return initialSnapshot !== snapshotForm(modal, formData);
  }
}

// ── Helpers ──

function buildFormData(event, defaults, calendars) {
  if (!event) {
    const calendarId = defaults.calendar_id !== undefined
      ? defaults.calendar_id
      : (calendars.find(c => c.id === LOCAL_CALENDAR_ID)?.id ?? calendars[0]?.id ?? null);

    let startDate, endDate, definedBy, durationMinutes;
    if (defaults.all_day) {
      // All-day event defaults: start=00:00, end=23:59, defined by start+end
      startDate = defaults.start ? new Date(defaults.start) : new Date();
      startDate.setHours(0, 0, 0, 0);
      endDate = defaults.end ? new Date(defaults.end) : new Date(startDate);
      endDate.setHours(23, 59, 59, 999);
      definedBy = defaults.defined_by || DEFINED_BY.START_END; // all-day always defaults to start+end
      durationMinutes = defaults.duration_minutes || Math.round((endDate - startDate) / 60000);
    } else {
      startDate = defaults.start ? new Date(defaults.start) : new Date();
      // Resolve duration from explicit default → calendar default → 60
      durationMinutes = defaults.duration_minutes || resolveCalendarDuration(calendarId);
      const settingsDefinedBy = DEFINED_BY[getSettings('default_defined_by')];
      definedBy = defaults.defined_by || settingsDefinedBy;
      endDate = defaults.end ? new Date(defaults.end) : new Date(startDate.getTime() + durationMinutes * 60000);
    }

    // Track which inheritable fields the caller explicitly set (vs. resolved
    // from the calendar).  The dialog uses this to decide whether a calendar change
    // should overwrite the value.
    const _touched = new Set();
    if (defaults.duration_minutes != null) _touched.add('duration');
    if (defaults.color !== undefined)      _touched.add('color');
    if (defaults.reminders !== undefined)  _touched.add('reminders');
    if (defaults.defined_by != null)       _touched.add('time');
    if (defaults.end != null && !defaults.all_day) _touched.add('time');

    return {
      title: defaults.title || '',
      calendar_id: calendarId,
      start: toLocalISO(startDate),
      end: toLocalISO(endDate),
      duration_minutes: durationMinutes,
      defined_by: definedBy,
      all_day: defaults.all_day || false,
      is_break: defaults.is_break || false,
      color: defaults.color !== undefined ? defaults.color : null,
      description: defaults.description || '',
      reminders: defaults.reminders !== undefined ? defaults.reminders : null,
      recurrence: defaults.recurrence ? { ...defaults.recurrence } : null,
      uncertain: defaults.uncertain || false,
      background: defaults.background || false,
      start_tz: defaults.start_tz || null,
      end_tz: defaults.end_tz || null,
      in_allday_row: defaults.in_allday_row || false,
      location: defaults.location || '',
      web_link: defaults.web_link || '',
      extra_data: defaults.extra_data || null,
      _touched,
    };
  }
  const resolved = resolveTime(event);
  return {
    title: event.title,
    calendar_id: event.calendar_id,
    start: toLocalISO(resolved.start),
    end: toLocalISO(resolved.end),
    duration_minutes: resolved.duration_minutes,
    defined_by: [...event.defined_by],
    all_day: event.all_day,
    is_break: event.is_break || false,
    color: event.color,
    description: event.description || '',
    recurrence: event.recurrence ? { ...event.recurrence } : null,
    uncertain: event.extra_data?.event_modifiers?.uncertain || false,
    background: event.extra_data?.event_modifiers?.background || false,
    start_tz: event.start_tz || null,
    end_tz: event.end_tz || null,
    in_allday_row: event.in_allday_row || false,
    location: event.location || '',
    web_link: event.web_link || '',
    reminders: event.reminders ?? null,
  };
}

function buildCheckbox(id, label, checked) {
  const row = el('div', { class: 'form-check' }, [
    el('input', { type: 'checkbox', id }),
    el('label', { for: id, textContent: label }),
  ]);
  row.querySelector('input').checked = checked;
  return row;
}

function buildCheckboxWithHint(id, label, checked, actionId, hint) {
  const row = buildCheckbox(id, label, checked);
  if (hint) row.title = hint;
  if (actionId) {
    const shortcuts = getShortcuts(actionId);
    if (shortcuts.length > 0) {
      row.appendChild(el('span', {
        style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginLeft: '6px', opacity: '0.6' },
        textContent: shortcuts.map(formatCombo).join(', '),
      }));
    }
  }
  return row;
}

function buildTogglesSection(formData) {
  const group = el('div', {
    class: 'form-group',
    style: { borderTop: '1px solid var(--color-border)', paddingTop: '12px', marginTop: '8px' },
  });

  group.appendChild(buildCheckboxWithHint('evt-allday', 'All-day event', formData.all_day, 'event.toggle-allday', 'Event spans full day(s) \u2014 no specific start/end time'));

  const inAlldayRowCheck = buildCheckbox('evt-in-allday-row', 'Show in all-day area', formData.in_allday_row);
  inAlldayRowCheck.title = 'Display this timed event in the all-day area';
  group.appendChild(inAlldayRowCheck);

  const breakCheck = buildCheckboxWithHint('evt-break', 'Break event', formData.is_break, 'event.toggle-break', 'Splits overlapping duration-defined events into segments');
  group.appendChild(breakCheck);

  group.appendChild(buildCheckboxWithHint('evt-uncertain', 'Uncertain / Maybe', formData.uncertain, 'event.toggle-uncertain', 'Wobbly edges \u2014 marks event as tentative'));
  group.appendChild(buildCheckboxWithHint('evt-background', 'Background / Theme', formData.background, 'event.toggle-background', 'Transparent overlay \u2014 decorative event behind others'));

  return { group, inAlldayRowCheck, breakCheck };
}

function buildTimezoneSelect(id, currentValue) {
  const offsetMins = -new Date().getTimezoneOffset();
  const sign = offsetMins >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMins);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const offsetStr = m > 0 ? `${sign}${h}:${String(m).padStart(2, '0')}` : `${sign}${h}`;
  const defaultLabel = `(default, UTC${offsetStr})`;

  let tzNames = [];
  try { tzNames = Intl.supportedValuesOf('timeZone'); } catch { /* not supported */ }

  const select = el('select', { id, style: { width: '100%', fontSize: 'var(--font-size-sm)', marginTop: '4px' } },
    [el('option', { value: '', textContent: defaultLabel })].concat(
      tzNames.map(tz => el('option', { value: tz, textContent: tz }))
    )
  );
  select.value = currentValue || '';
  return select;
}

function buildTimeFields(container, db, formData, touched) {
  clearChildren(container);
  const showTz = getSettings('show_timezone_selector');
  if (db.includes('start')) {
    const startPicker = createTimePicker({
      value: formData.start,
      id: 'evt-start',
      onChange: (val) => { formData.start = val; touched?.add('time'); },
    });
    const group = el('div', { class: 'form-group' }, [el('label', { textContent: 'Start' })]);
    group.appendChild(startPicker);
    if (showTz) group.appendChild(buildTimezoneSelect('evt-start-tz', formData.start_tz));
    container.appendChild(group);
  }
  if (db.includes('end')) {
    const endPicker = createTimePicker({
      value: formData.end,
      id: 'evt-end',
      onChange: (val) => { formData.end = val; touched?.add('time'); },
    });
    const group = el('div', { class: 'form-group' }, [el('label', { textContent: 'End' })]);
    group.appendChild(endPicker);
    if (showTz) group.appendChild(buildTimezoneSelect('evt-end-tz', formData.end_tz));
    container.appendChild(group);
  }
  if (db.includes('duration')) {
    const totalMin = Math.round(formData.duration_minutes || 0);
    const hrs = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    const durH = el('input', { type: 'number', id: 'evt-dur-h', value: String(hrs), min: '0', style: { width: '60px' } });
    const durM = el('input', { type: 'number', id: 'evt-dur-m', value: String(mins), min: '0', style: { width: '60px' } });
    const markDurationTouched = () => { touched?.add('duration'); };
    durH.addEventListener('input', markDurationTouched);
    durM.addEventListener('input', markDurationTouched);
    durM.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        touched?.add('duration');
        const cur = parseInt(durM.value) || 0;
        if (cur >= 59) {
          durM.value = '0';
          durH.value = String((parseInt(durH.value) || 0) + 1);
        } else {
          durM.value = String(cur + 1);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        touched?.add('duration');
        const cur = parseInt(durM.value) || 0;
        if (cur <= 0) {
          const h = parseInt(durH.value) || 0;
          if (h > 0) {
            durM.value = '59';
            durH.value = String(h - 1);
          }
        } else {
          durM.value = String(cur - 1);
        }
      }
    });
    container.appendChild(el('div', { class: 'form-group' }, [
      el('label', { textContent: 'Duration' }),
      el('div', { class: 'duration-picker' }, [
        durH,
        el('span', { textContent: 'h', style: { color: 'var(--color-text-muted)', margin: '0 4px' } }),
        durM,
        el('span', { textContent: 'm', style: { color: 'var(--color-text-muted)', marginLeft: '4px' } }),
      ]),
    ]));
  }
}


function buildActions(isNew, event, modal, formData, close, onDone) {
  const actions = el('div', { class: 'modal-actions' });

  if (!isNew) {
    actions.appendChild(el('button', {
      class: 'btn btn-danger', textContent: 'Delete',
      onClick: async () => {
        try {
          await deleteEvent(event.id);
          close();
          onDone?.();
        } catch (err) { showErrorToast('Failed to delete event', err); }
      },
    }));
  }

  actions.appendChild(el('button', {
    class: 'btn', textContent: 'Cancel',
    onClick: () => close(),
  }));
  actions.appendChild(el('button', {
    class: 'btn btn-primary', textContent: isNew ? 'Create' : 'Save',
    onClick: async () => {
      syncFormDataFromInputs(modal, formData);
      const changes = collectFormValues(modal, formData);
      // ── Extension hook: before save ──
      const savingPayload = { event, changes, modal, formData, isNew, cancelled: false };
      bus.emit('eventDialog:saving', savingPayload);
      if (savingPayload.cancelled) return;
      const error = validateFormValues(changes);
      if (error) {
        showValidationError(modal, error);
        return;
      }
      try {
        if (isNew) {
          const newEvent = await addEvent(changes);
          close();
          await onDone?.();
          if (newEvent?.id) selectEvent(newEvent.id);
        } else {
          await updateEvent(event.id, changes);
          close();
          onDone?.();
        }
      } catch (err) { showErrorToast('Failed to save event', err); }
    },
  }));

  return actions;
}

function buildHamburgerItems(event, modal, formData, close, onDone) {
  const s = getSettings(); const suffix = s?.duplicate_suffix_copy !== false ? ` ${s?.duplicate_suffix_text ?? '(copy)'}` : '';

  const items = [
    {
      label: 'Copy (current edits)',
      action: async () => {
        const copyData = collectFormValues(modal, formData);
        copyData.title = (copyData.title || event.title) + suffix;
        try {
          await addEvent(copyData);
          close();
          onDone?.();
        } catch (err) { showErrorToast('Failed to copy event', err); }
      },
    },
    {
      label: 'Duplicate (saved)',
      action: async () => {
        const { id, created_at, updated_at, deleted_at, ...rest } = event;
        try {
          await addEvent({ ...rest, title: event.title + suffix });
          close();
          onDone?.();
        } catch (err) { showErrorToast('Failed to duplicate event', err); }
      },
    },
  ];

  // Let extensions add items (e.g. templates: copy to tomorrow, copy to another date)
  const extensionItems = [];
  bus.emit('eventDialog:hamburger', {
    event,
    items: extensionItems,
    closeDialog: () => { close(); onDone?.(); },
  });
  if (extensionItems.length > 0) {
    items.push('separator');
    items.push(...extensionItems);
  }

  return items;
}

// ── Form data sync ──

function getDefinedBy(modal) {
  const val = modal.querySelector('input[name="defined-by"]:checked')?.value;
  const map = {
    'start-end': ['start', 'end'],
    'start-duration': ['start', 'duration'],
    'end-duration': ['end', 'duration'],
  };
  return map[val] || ['start', 'end'];
}

function syncFormDataFromInputs(modal, formData) {
  const startPicker = modal.querySelector('#evt-start');
  const endPicker = modal.querySelector('#evt-end');
  const durH = modal.querySelector('#evt-dur-h');
  const durM = modal.querySelector('#evt-dur-m');
  if (startPicker?.getValue) formData.start = startPicker.getValue();
  if (endPicker?.getValue) formData.end = endPicker.getValue();
  if (durH && durM) {
    formData.duration_minutes = (parseInt(durH.value) || 0) * 60 + (parseInt(durM.value) || 0);
  }
  const startTzEl = modal.querySelector('#evt-start-tz');
  const endTzEl = modal.querySelector('#evt-end-tz');
  if (startTzEl) formData.start_tz = startTzEl.value || null;
  if (endTzEl) formData.end_tz = endTzEl.value || null;
}

function syncRecurrenceFromInputs(modal, formData) {
  const type = modal.querySelector('#evt-recur-type')?.value;
  if (!type) { formData.recurrence = null; return; }

  const rec = {
    type,
    interval: parseInt(modal.querySelector('#evt-recur-interval')?.value) || 1,
    end_type: modal.querySelector('#evt-recur-end-type')?.value || 'never',
    exceptions: formData.recurrence?.exceptions || [],
  };

  if (type === 'weekly') {
    const dayBtns = modal.querySelectorAll('.recurrence-day-btn.active');
    rec.days_of_week = Array.from(dayBtns).map(b => parseInt(b.dataset.day));
  }
  if (rec.end_type === 'count') {
    rec.end_count = parseInt(modal.querySelector('#evt-recur-count')?.value) || 10;
  } else if (rec.end_type === 'date') {
    rec.end_date = modal.querySelector('#evt-recur-end-date')?.getValue?.() || null;
  }

  // Preserve starting_index for forked recurrences (editable when shown)
  const startIdxInput = modal.querySelector('#evt-recur-starting-index');
  if (startIdxInput) {
    rec.starting_index = Math.max(1, parseInt(startIdxInput.value) || 1);
  } else {
    // Preserve existing starting_index from formData (not shown = not editable = keep as-is)
    const existing = formData.recurrence?.starting_index;
    if (existing != null && existing !== 1) rec.starting_index = existing;
  }

  formData.recurrence = rec;
}

function collectFormValues(modal, formData) {
  syncRecurrenceFromInputs(modal, formData);
  const db = getDefinedBy(modal);
  let start = formData.start || null;
  let end = formData.end || null;
  const duration_minutes = formData.duration_minutes || null;

  // Normalize the derived field so stored data is always self-consistent
  if (start && db.includes('start') && db.includes('duration') && duration_minutes) {
    end = toLocalISO(new Date(new Date(start).getTime() + duration_minutes * 60000));
  } else if (end && db.includes('end') && db.includes('duration') && duration_minutes) {
    start = toLocalISO(new Date(new Date(end).getTime() - duration_minutes * 60000));
  }

  // Modifiers live in extra_data.event_modifiers (not top-level)
  const uncertain = modal.querySelector('#evt-uncertain')?.checked || false;
  const background = modal.querySelector('#evt-background')?.checked || false;

  const result = {
    title: modal.querySelector('#evt-title').value,
    all_day: modal.querySelector('#evt-allday').checked,
    is_break: modal.querySelector('#evt-break').checked,
    in_allday_row: modal.querySelector('#evt-in-allday-row')?.checked || false,
    defined_by: db,
    start,
    end,
    duration_minutes,
    calendar_id: modal.querySelector('#evt-calendar')?.value || LOCAL_CALENDAR_ID,
    color: formData.color,
    description: modal.querySelector('#evt-desc').value,
    recurrence: formData.recurrence,
    reminders: formData.reminders !== undefined ? formData.reminders : null,
    start_tz: formData.start_tz || null,
    end_tz: formData.end_tz || null,
  };
  result.extra_data = { ...(formData.extra_data || {}), event_modifiers: { uncertain, background } };
  return result;
}

/**
 * Validate form values before saving.
 * Returns null if valid, or an error message string.
 */
function validateFormValues(values) {
  if (!values.all_day) {
    const db = values.defined_by;
    if (db.includes('start') && !values.start) return 'Start time is required.';
    if (db.includes('end') && !values.end) return 'End time is required.';
    if (db.includes('duration') && (!values.duration_minutes || values.duration_minutes < 0)) {
      return 'Duration must be a positive number.';
    }
    // Check start < end when both are defined
    if (values.start && values.end) {
      const s = new Date(values.start);
      const e = new Date(values.end);
      if (s >= e) return 'End time must be after start time.';
    }
  }
  if (values.recurrence) {
    const r = values.recurrence;
    if (r.interval < 1) return 'Recurrence interval must be at least 1.';
    if (r.end_type === 'count' && (!r.end_count || r.end_count < 1)) {
      return 'Recurrence count must be at least 1.';
    }
    if (r.end_type === 'date' && !r.end_date) {
      return 'Recurrence end date is required.';
    }
  }
  return null;
}

function snapshotForm(modal, formData) {
  return JSON.stringify({
    title: modal.querySelector('#evt-title')?.value ?? '',
    start: formData.start,
    end: formData.end,
    duration_minutes: formData.duration_minutes,
    defined_by: getDefinedBy(modal),
    all_day: modal.querySelector('#evt-allday')?.checked ?? false,
    is_break: modal.querySelector('#evt-break')?.checked ?? false,
    in_allday_row: modal.querySelector('#evt-in-allday-row')?.checked ?? false,
    color: formData.color,
    description: modal.querySelector('#evt-desc')?.value ?? '',
    calendar_id: modal.querySelector('#evt-calendar')?.value || LOCAL_CALENDAR_ID,
    location: formData.location ?? '',
    web_link: formData.web_link ?? '',
    uncertain: modal.querySelector('#evt-uncertain')?.checked ?? false,
    background: modal.querySelector('#evt-background')?.checked ?? false,
    recurrence: formData.recurrence,
    reminders: formData.reminders ?? null,
    start_tz: formData.start_tz,
    end_tz: formData.end_tz,
  });
}

function insertExtensionFields(coreFields, extFields) {
  const result = [...coreFields];
  for (const ext of extFields) {
    let idx = result.findIndex(f => f.id === ext.after);
    if (idx === -1) { result.push(ext); continue; }
    idx++;
    while (idx < result.length && result[idx].after === ext.after) idx++;
    result.splice(idx, 0, ext);
  }
  return result;
}

function makeRadio(name, value, label, checked) {
  const input = el('input', { type: 'radio', name, value });
  if (checked) input.checked = true;
  return el('label', {}, [input, ` ${label}`]);
}

function showValidationError(modal, message) {
  // Remove any existing error
  modal.querySelector('.validation-error')?.remove();
  const errorEl = el('div', {
    class: 'validation-error',
    textContent: message,
    style: {
      color: 'var(--color-danger)',
      fontSize: 'var(--font-size-sm)',
      padding: '6px 0',
      marginTop: '-8px',
    },
  });
  // Insert before the actions bar
  const actions = modal.querySelector('.modal-actions');
  modal.insertBefore(errorEl, actions);
  setTimeout(() => errorEl.remove(), getSettings('validation_error_timeout_ms'));
}
