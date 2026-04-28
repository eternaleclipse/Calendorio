/**
 * Calendar edit dialog.
 *
 * Extracted from calendar-panel.js to keep each file focused.
 */

import { el } from '../util/dom.js';
import { DEFAULT_COLOR } from '../util/color.js';
import { openModal } from './modal.js';
import { createColorPicker } from './color-picker.js';
import { get } from '../state.js';
import { resolveCalendarDuration } from '../util/calendar-resolvers.js';
import { updateCalendar, deleteCalendar } from '../storage.js';
import { showErrorToast } from '../util/toast.js';

/**
 * Show the calendar edit dialog.
 *
 * @param {Object} calendar - the calendar to edit
 * @param {Function} onDone - called after save/delete to refresh the panel
 */
export function showCalendarDialog(calendar, onDone) {
  let selectedColor = calendar.default_color || DEFAULT_COLOR;
  const calendars = get('calendars');

  const { modal, body, close } = openModal({ title: 'Edit Calendar' });

  // Name
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Name' }),
    el('input', { type: 'text', id: 'cal-name', value: calendar.name }),
  ]));

  // Parent calendar
  const otherCalendars = calendars.filter(c => c.id !== calendar.id);
  if (otherCalendars.length > 0) {
    const parentSelect = el('div', { class: 'form-group' }, [
      el('label', { textContent: 'Parent calendar' }),
      el('select', { id: 'cal-parent' },
        [el('option', { value: '', textContent: '(none - top level)' })].concat(
          otherCalendars.map(c => el('option', { value: c.id, textContent: c.path || c.name }))
        ),
      ),
    ]);
    parentSelect.querySelector('select').value = calendar.parent_id || '';
    body.appendChild(parentSelect);
  }

  // Default color
  const colorFormGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Default color' }),
  ]);
  colorFormGroup.appendChild(createColorPicker({
    currentColor: selectedColor,
    allowInherit: false,
    groupColor: null,
    onChange: (c) => { selectedColor = c; },
  }));
  body.appendChild(colorFormGroup);

  // Default duration (resolve from parent hierarchy if not set on this calendar)
  const defDur = calendar.default_duration_minutes ?? resolveCalendarDuration(calendar.parent_id);
  const defH = Math.floor(defDur / 60);
  const defM = defDur % 60;
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Default event duration' }),
    el('div', { class: 'duration-picker' }, [
      el('input', { type: 'number', id: 'cal-dur-h', value: String(defH), min: '0', style: { width: '60px' } }),
      el('span', { textContent: 'h', style: { color: 'var(--color-text-muted)', margin: '0 4px' } }),
      el('input', { type: 'number', id: 'cal-dur-m', value: String(defM), min: '0', max: '59', style: { width: '60px' } }),
      el('span', { textContent: 'm', style: { color: 'var(--color-text-muted)', marginLeft: '4px' } }),
    ]),
  ]));

  // Actions
  const actions = el('div', { class: 'modal-actions' });
  actions.appendChild(el('button', { class: 'btn btn-danger', textContent: 'Delete', onClick: handleDelete }));
  actions.appendChild(el('button', { class: 'btn', textContent: 'Cancel', onClick: close }));
  actions.appendChild(el('button', { class: 'btn btn-primary', textContent: 'Save', onClick: handleSave }));
  modal.appendChild(actions);

  requestAnimationFrame(() => modal.querySelector('#cal-name')?.focus());

  async function handleSave() {
    const name = modal.querySelector('#cal-name').value.trim();
    if (!name) return;
    const durH = parseInt(modal.querySelector('#cal-dur-h').value) || 0;
    const durM = parseInt(modal.querySelector('#cal-dur-m').value) || 0;
    const changes = {
      name,
      default_color: selectedColor,
      parent_id: modal.querySelector('#cal-parent')?.value || null,
      default_duration_minutes: durH * 60 + durM,
    };
    try {
      await updateCalendar(calendar.id, changes);
      close();
      onDone?.();
    } catch (err) {
      showErrorToast('Failed to update calendar', err);
    }
  }

  async function handleDelete() {
    try {
      await deleteCalendar(calendar.id);
      close();
      onDone?.();
    } catch (err) {
      showErrorToast('Failed to delete calendar', err);
    }
  }
}
