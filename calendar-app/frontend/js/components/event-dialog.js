import { el, clearChildren } from '../util/dom.js';
import { toLocalISO } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { openModal } from './modal.js';
import { createColorPicker } from './color-picker.js';
import { createTimePicker } from './time-picker.js';
import { state } from '../state.js';
import { storage } from '../storage.js';

/**
 * Show the event create/edit dialog.
 *
 * @param {Object|null} event - existing event to edit, or null for new
 * @param {Object} defaults - { start, end, all_day } defaults for new events
 * @param {Function} onDone - called after save/delete to refresh the view
 */
export function showEventDialog(event, defaults = {}, onDone) {
  const isNew = !event;
  const groups = state.get('groups');
  const formData = buildFormData(event, defaults, groups);

  const { modal, close, tryClose } = openModal({
    title: isNew ? 'New Event' : 'Edit Event',
    onBeforeClose() {
      if (hasChanges()) {
        if (!confirm('Discard unsaved changes?')) return false;
      }
    },
  });

  // ── Title input ──
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Title' }),
    el('input', { type: 'text', id: 'evt-title', value: formData.title, placeholder: 'Event title' }),
  ]));

  // ── All-day toggle ──
  modal.appendChild(buildCheckbox('evt-allday', 'All-day event', formData.all_day));

  // ── Break event toggle ──
  const breakCheck = buildCheckbox('evt-break', 'Break event', formData.is_break);
  breakCheck.appendChild(el('span', {
    style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginLeft: '6px' },
    textContent: '(splits overlapping duration-defined events)',
  }));
  modal.appendChild(breakCheck);

  // ── Recurrence ──
  modal.appendChild(buildRecurrenceUI(formData));

  // ── 2-of-3 radio selector ──
  const radioGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Define by' }),
    el('div', { class: 'radio-group' }, [
      makeRadio('defined-by', 'start-end', 'Start + End', formData.defined_by.includes('start') && formData.defined_by.includes('end')),
      makeRadio('defined-by', 'start-duration', 'Start + Duration', formData.defined_by.includes('start') && formData.defined_by.includes('duration')),
      makeRadio('defined-by', 'end-duration', 'End + Duration', formData.defined_by.includes('end') && formData.defined_by.includes('duration')),
    ]),
  ]);
  modal.appendChild(radioGroup);

  // ── Time inputs ──
  const timeRow = el('div', { class: 'form-row', id: 'evt-time-row' });
  buildTimeFields(timeRow, formData.defined_by, formData);
  modal.appendChild(timeRow);

  // Wire radio changes
  for (const radio of modal.querySelectorAll('input[name="defined-by"]')) {
    radio.addEventListener('change', () => {
      syncFormDataFromInputs(modal, formData);
      buildTimeFields(timeRow, getDefinedBy(modal), formData);
    });
  }

  // ── Group selector ──
  if (groups.length > 0) {
    const groupSelect = el('div', { class: 'form-group' }, [
      el('label', { textContent: 'Calendar group' }),
      el('select', { id: 'evt-group' },
        [el('option', { value: '', textContent: '(none)' })].concat(
          groups.map(g => el('option', { value: g.id, textContent: g.path || g.name }))
        ),
      ),
    ]);
    groupSelect.querySelector('select').value = formData.group_id || '';
    modal.appendChild(groupSelect);
  }

  // ── Color picker ──
  const currentGroup = groups.find(g => g.id === formData.group_id);
  const colorGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Color' }),
  ]);
  colorGroup.appendChild(createColorPicker({
    currentColor: formData.color,
    allowInherit: true,
    groupColor: currentGroup?.default_color || null,
    onChange: (c) => { formData.color = c; },
  }));
  modal.appendChild(colorGroup);

  // ── Description ──
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Description' }),
    el('textarea', { id: 'evt-desc', placeholder: 'Notes...', textContent: formData.description }),
  ]));

  // ── Modifiers ──
  modal.appendChild(buildModifiersSection(formData));

  // ── Actions ──
  modal.appendChild(buildActions(isNew, event, modal, formData, close, onDone));

  // Focus title
  requestAnimationFrame(() => modal.querySelector('#evt-title')?.focus());

  // Enter key submits (except from textarea, select, or button)
  modal.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    modal.querySelector('.btn-primary')?.click();
  });

  // ── Change detection ──
  // Sync first so the initial snapshot uses the same code path as hasChanges()
  syncFormDataFromInputs(modal, formData);
  const initialSnapshot = snapshotForm(modal, formData);

  function hasChanges() {
    syncFormDataFromInputs(modal, formData);
    return initialSnapshot !== snapshotForm(modal, formData);
  }
}

// ── Helpers ──

function buildFormData(event, defaults, groups) {
  if (!event) {
    const startDate = defaults.start || new Date();
    const endDate = defaults.end || new Date(startDate.getTime() + 60 * 60000);
    return {
      title: '',
      group_id: groups.length > 0 ? groups[0].id : null,
      start: toLocalISO(startDate),
      end: toLocalISO(endDate),
      duration_minutes: 60,
      defined_by: ['start', 'duration'],
      all_day: defaults.all_day || false,
      is_break: false,
      color: null,
      description: '',
      recurrence: null,
      uncertain: false,
      background: false,
    };
  }
  const resolved = resolveTime(event);
  return {
    title: event.title,
    group_id: event.group_id,
    start: toLocalISO(resolved.start),
    end: toLocalISO(resolved.end),
    duration_minutes: resolved.duration_minutes,
    defined_by: [...event.defined_by],
    all_day: event.all_day,
    is_break: event.is_break || false,
    color: event.color,
    description: event.description || '',
    recurrence: event.recurrence ? { ...event.recurrence } : null,
    uncertain: event.uncertain || false,
    background: event.background || false,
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

function buildTimeFields(container, db, formData) {
  clearChildren(container);
  if (db.includes('start')) {
    const startPicker = createTimePicker({
      value: formData.start,
      id: 'evt-start',
      onChange: (val) => { formData.start = val; },
    });
    const group = el('div', { class: 'form-group' }, [el('label', { textContent: 'Start' })]);
    group.appendChild(startPicker);
    container.appendChild(group);
  }
  if (db.includes('end')) {
    const endPicker = createTimePicker({
      value: formData.end,
      id: 'evt-end',
      onChange: (val) => { formData.end = val; },
    });
    const group = el('div', { class: 'form-group' }, [el('label', { textContent: 'End' })]);
    group.appendChild(endPicker);
    container.appendChild(group);
  }
  if (db.includes('duration')) {
    const totalMin = Math.round(formData.duration_minutes || 0);
    const hrs = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    container.appendChild(el('div', { class: 'form-group' }, [
      el('label', { textContent: 'Duration' }),
      el('div', { class: 'duration-picker' }, [
        el('input', { type: 'number', id: 'evt-dur-h', value: String(hrs), min: '0', style: { width: '60px' } }),
        el('span', { textContent: 'h', style: { color: 'var(--color-text-muted)', margin: '0 4px' } }),
        el('input', { type: 'number', id: 'evt-dur-m', value: String(mins), min: '0', max: '59', style: { width: '60px' } }),
        el('span', { textContent: 'm', style: { color: 'var(--color-text-muted)', marginLeft: '4px' } }),
      ]),
    ]));
  }
}

function buildRecurrenceUI(formData) {
  const container = el('div', { class: 'form-group recurrence-group' });
  container.appendChild(el('label', { textContent: 'Repeat' }));

  const rule = formData.recurrence || {};
  const typeSelect = el('select', { id: 'evt-recur-type' }, [
    el('option', { value: '', textContent: 'None' }),
    el('option', { value: 'daily', textContent: 'Daily' }),
    el('option', { value: 'weekly', textContent: 'Weekly' }),
    el('option', { value: 'monthly', textContent: 'Monthly' }),
    el('option', { value: 'yearly', textContent: 'Yearly' }),
  ]);
  typeSelect.value = rule.type || '';
  container.appendChild(typeSelect);

  const detailBox = el('div', { class: 'recurrence-details', id: 'recur-details' });
  container.appendChild(detailBox);

  function buildDetails() {
    clearChildren(detailBox);
    const type = typeSelect.value;
    if (!type) return;

    // Interval
    detailBox.appendChild(el('div', { class: 'recurrence-row' }, [
      el('span', { textContent: 'Every ' }),
      el('input', {
        type: 'number', id: 'evt-recur-interval',
        value: String(rule.interval || 1), min: '1',
        style: { width: '50px' },
      }),
      el('span', { textContent: ` ${type === 'daily' ? 'day(s)' : type === 'weekly' ? 'week(s)' : type === 'monthly' ? 'month(s)' : 'year(s)'}` }),
    ]));

    // Days of week (weekly only)
    if (type === 'weekly') {
      const daysRow = el('div', { class: 'recurrence-row recurrence-days' });
      const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const selectedDays = rule.days_of_week || [];
      for (let i = 0; i < 7; i++) {
        const btn = el('button', {
          class: `btn recurrence-day-btn${selectedDays.includes(i) ? ' active' : ''}`,
          textContent: dayNames[i],
          dataset: { day: String(i) },
          type: 'button',
        });
        btn.addEventListener('click', () => btn.classList.toggle('active'));
        daysRow.appendChild(btn);
      }
      detailBox.appendChild(daysRow);
    }

    // End condition
    const endSelect = el('select', { id: 'evt-recur-end-type' }, [
      el('option', { value: 'never', textContent: 'Never' }),
      el('option', { value: 'count', textContent: 'After N occurrences' }),
      el('option', { value: 'date', textContent: 'On date' }),
    ]);
    endSelect.value = rule.end_type || 'never';
    detailBox.appendChild(el('div', { class: 'recurrence-row' }, [
      el('span', { textContent: 'Ends: ' }),
      endSelect,
    ]));

    const endDetailBox = el('div', { id: 'recur-end-detail' });
    detailBox.appendChild(endDetailBox);

    function buildEndDetail() {
      clearChildren(endDetailBox);
      const endType = endSelect.value;
      if (endType === 'count') {
        endDetailBox.appendChild(el('div', { class: 'recurrence-row' }, [
          el('span', { textContent: 'Occurrences: ' }),
          el('input', {
            type: 'number', id: 'evt-recur-count',
            value: String(rule.end_count || 10), min: '1',
            style: { width: '60px' },
          }),
        ]));
      } else if (endType === 'date') {
        endDetailBox.appendChild(el('div', { class: 'recurrence-row' }, [
          el('span', { textContent: 'End date: ' }),
          el('input', {
            type: 'date', id: 'evt-recur-end-date',
            value: rule.end_date || '',
            style: { width: '160px' },
          }),
        ]));
      }
    }
    endSelect.addEventListener('change', buildEndDetail);
    buildEndDetail();
  }

  typeSelect.addEventListener('change', buildDetails);
  buildDetails();

  return container;
}

function buildModifiersSection(formData) {
  const group = el('div', { class: 'form-group', style: { borderTop: '1px solid var(--color-border)', paddingTop: '12px', marginTop: '8px' } });
  group.appendChild(el('label', { textContent: 'Modifiers', style: { marginBottom: '8px' } }));

  const uncertainCheck = buildCheckbox('evt-uncertain', 'Uncertain / Maybe', formData.uncertain);
  uncertainCheck.appendChild(el('span', {
    style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginLeft: '6px' },
    textContent: '(wobbly edges)',
  }));
  group.appendChild(uncertainCheck);

  const bgCheck = buildCheckbox('evt-background', 'Background / Theme', formData.background);
  bgCheck.appendChild(el('span', {
    style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginLeft: '6px' },
    textContent: '(transparent overlay)',
  }));
  group.appendChild(bgCheck);

  return group;
}

function buildActions(isNew, event, modal, formData, close, onDone) {
  const actions = el('div', { class: 'modal-actions' });

  if (!isNew) {
    actions.appendChild(el('button', {
      class: 'btn btn-danger', textContent: 'Delete',
      onClick: async () => {
        try {
          await storage.deleteEvent(event.id);
          close();
          onDone?.();
        } catch (err) { console.error('Failed to delete event:', err); }
      },
    }));
    actions.appendChild(el('button', {
      class: 'btn', textContent: 'Copy',
      onClick: async () => {
        syncFormDataFromInputs(modal, formData);
        const copyData = collectFormValues(modal, formData);
        copyData.title = (copyData.title || event.title) + ' (copy)';
        try {
          await storage.addEvent(copyData);
          close();
          onDone?.();
        } catch (err) { console.error('Failed to copy event:', err); }
      },
    }));
  }

  actions.appendChild(el('button', {
    class: 'btn', textContent: 'Cancel',
    onClick: () => close(), // close already goes through tryClose via modal manager
  }));
  actions.appendChild(el('button', {
    class: 'btn btn-primary', textContent: isNew ? 'Create' : 'Save',
    onClick: async () => {
      syncFormDataFromInputs(modal, formData);
      const changes = collectFormValues(modal, formData);
      const error = validateFormValues(changes);
      if (error) {
        showValidationError(modal, error);
        return;
      }
      try {
        if (isNew) {
          await storage.addEvent(changes);
        } else {
          await storage.updateEvent(event.id, changes);
        }
        close();
        onDone?.();
      } catch (err) { console.error('Failed to save event:', err); }
    },
  }));

  return actions;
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
    rec.end_date = modal.querySelector('#evt-recur-end-date')?.value || null;
  }

  formData.recurrence = rec;
}

function collectFormValues(modal, formData) {
  syncRecurrenceFromInputs(modal, formData);
  return {
    title: modal.querySelector('#evt-title').value,
    all_day: modal.querySelector('#evt-allday').checked,
    is_break: modal.querySelector('#evt-break').checked,
    defined_by: getDefinedBy(modal),
    start: formData.start || null,
    end: formData.end || null,
    duration_minutes: formData.duration_minutes || null,
    group_id: modal.querySelector('#evt-group')?.value || null,
    color: formData.color,
    description: modal.querySelector('#evt-desc').value,
    recurrence: formData.recurrence,
    uncertain: modal.querySelector('#evt-uncertain')?.checked || false,
    background: modal.querySelector('#evt-background')?.checked || false,
  };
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
    color: formData.color,
    description: modal.querySelector('#evt-desc')?.value ?? '',
    group_id: modal.querySelector('#evt-group')?.value || null,
  });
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
  // Auto-dismiss after 4 seconds
  setTimeout(() => errorEl.remove(), 4000);
}
