/**
 * Recurrence UI builder for the event dialog.
 *
 * Extracted from event-dialog.js to keep each file focused.
 */

import { el, clearChildren } from '../util/dom.js';
import { createDatePicker } from './date-picker.js';

/**
 * Build the recurrence section of the event dialog.
 *
 * @param {Object} formData - the dialog's mutable form data (has .recurrence)
 * @returns {HTMLElement}
 */
export function buildRecurrenceUI(formData) {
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

  typeSelect.addEventListener('change', () => buildDetails(detailBox, typeSelect, rule));
  buildDetails(detailBox, typeSelect, rule);

  return container;
}

function buildDetails(detailBox, typeSelect, rule) {
  clearChildren(detailBox);
  const type = typeSelect.value;
  if (!type) return;

  // Interval
  const unitLabel = { daily: 'day(s)', weekly: 'week(s)', monthly: 'month(s)', yearly: 'year(s)' };
  detailBox.appendChild(el('div', { class: 'recurrence-row' }, [
    el('span', { textContent: 'Every ' }),
    el('input', {
      type: 'number', id: 'evt-recur-interval',
      value: String(rule.interval || 1), min: '1',
      style: { width: '50px' },
    }),
    el('span', { textContent: ` ${unitLabel[type]}` }),
  ]));

  // Days of week (weekly only)
  if (type === 'weekly') {
    buildWeeklyDays(detailBox, rule);
  }

  // End condition
  buildEndCondition(detailBox, rule);

  // Starting index — shown only for forked recurrences (starting_index !== 1)
  // This lets users adjust the %d numbering after a "split from here forward"
  const startIdx = rule.starting_index ?? 1;
  if (startIdx !== 1) {
    detailBox.appendChild(el('div', { class: 'recurrence-row', style: { marginTop: '8px' } }, [
      el('span', { textContent: 'Occurrence numbering starts at: ' }),
      el('input', {
        type: 'number', id: 'evt-recur-starting-index',
        value: String(startIdx), min: '1',
        style: { width: '60px' },
      }),
    ]));
  }
}

function buildWeeklyDays(detailBox, rule) {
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

function buildEndCondition(detailBox, rule) {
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

  endSelect.addEventListener('change', () => buildEndDetail(endDetailBox, endSelect, rule));
  buildEndDetail(endDetailBox, endSelect, rule);
}

function buildEndDetail(endDetailBox, endSelect, rule) {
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
    const endDateVal = rule.end_date ? new Date(rule.end_date + 'T00:00:00') : new Date();
    endDetailBox.appendChild(el('div', { class: 'recurrence-row' }, [
      el('span', { textContent: 'End date: ' }),
      createDatePicker({ value: endDateVal, id: 'evt-recur-end-date', onChange: () => {} }),
    ]));
  }
}
