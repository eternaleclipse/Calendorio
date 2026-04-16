/**
 * Settings dialog -- UI for editing settings.json.
 */

import { el } from '../util/dom.js';
import { openModal } from './modal.js';
import { state } from '../state.js';
import { storage } from '../storage.js';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * Show the settings dialog.
 * @param {Function} onDone - called after saving to refresh the view
 */
export function showSettingsDialog(onDone) {
  const settings = { ...state.get('settings') };

  const { modal, close } = openModal({
    title: 'Settings',
    style: { width: '420px' },
  });

  // Week start day
  const weekStartSelect = el('select', { id: 'set-week-start' },
    WEEKDAYS.map((name, i) => el('option', { value: String(i), textContent: name }))
  );
  weekStartSelect.value = String(settings.week_start_day || 0);
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Week starts on' }),
    weekStartSelect,
  ]));

  // Time format
  const timeFormatSelect = el('select', { id: 'set-time-format' }, [
    el('option', { value: '24h', textContent: '24-hour (14:00)' }),
    el('option', { value: '12h', textContent: '12-hour (2:00 PM)' }),
  ]);
  timeFormatSelect.value = settings.time_format || '24h';
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Time format' }),
    timeFormatSelect,
  ]));

  // Default view
  const defaultViewSelect = el('select', { id: 'set-default-view' }, [
    el('option', { value: 'day', textContent: 'Day' }),
    el('option', { value: 'nday', textContent: 'N-Day' }),
    el('option', { value: 'week', textContent: 'Week' }),
    el('option', { value: 'month', textContent: 'Month' }),
  ]);
  defaultViewSelect.value = settings.default_view || 'week';
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Default view' }),
    defaultViewSelect,
  ]));

  // Day start hour
  const dayStartInput = el('input', {
    type: 'number', id: 'set-day-start',
    value: String(settings.day_start_hour ?? 7),
    min: '0', max: '23',
    style: { width: '80px' },
  });
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Day starts at (hour)' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      dayStartInput,
      el('span', { textContent: ':00', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // N-day count
  const ndayInput = el('input', {
    type: 'number', id: 'set-nday-count',
    value: String(settings.nday_count || 3),
    min: '1', max: '14',
    style: { width: '80px' },
  });
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'N-day view columns' }),
    ndayInput,
  ]));

  // Quick edit step
  const stepInput = el('input', {
    type: 'number', id: 'set-quick-step',
    value: String(settings.quick_edit_step_minutes || 15),
    min: '1', max: '60',
    style: { width: '80px' },
  });
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Quick edit step (minutes)' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      stepInput,
      el('span', { textContent: 'min', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Free scroll
  const freeScrollCheck = el('input', {
    type: 'checkbox',
    id: 'set-free-scroll',
  });
  freeScrollCheck.checked = settings.free_scroll || false;
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      freeScrollCheck,
      el('span', { textContent: 'Free-scroll (extend grid past midnight)' }),
    ]),
  ]));

  // RTL day order
  const rtlDayCheck = el('input', {
    type: 'checkbox',
    id: 'set-rtl-day-order',
  });
  rtlDayCheck.checked = settings.rtl_day_order || false;
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      rtlDayCheck,
      el('span', { textContent: 'RTL day order (earliest day on right)' }),
    ]),
  ]));

  // Save last view
  const saveLastViewCheck = el('input', {
    type: 'checkbox',
    id: 'set-save-last-view',
  });
  saveLastViewCheck.checked = settings.save_last_view || false;
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      saveLastViewCheck,
      el('span', { textContent: 'Restore last view and date on startup' }),
    ]),
  ]));

  // Break event display
  const breakDisplaySelect = el('select', { id: 'set-break-display' }, [
    el('option', { value: 'title', textContent: 'Show event title on all segments' }),
    el('option', { value: 'time', textContent: 'Show only time range per segment (no title)' }),
  ]);
  breakDisplaySelect.value = settings.break_display || 'title';
  modal.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Break event display' }),
    breakDisplaySelect,
  ]));

  // Actions
  modal.appendChild(el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
    el('button', { class: 'btn btn-primary', textContent: 'Save', onClick: handleSave }),
  ]));

  async function handleSave() {
    const updated = {
      ...state.get('settings'),
      week_start_day: parseInt(weekStartSelect.value),
      time_format: timeFormatSelect.value,
      default_view: defaultViewSelect.value,
      day_start_hour: Math.max(0, Math.min(23, parseInt(dayStartInput.value) || 7)),
      nday_count: Math.max(1, Math.min(14, parseInt(ndayInput.value) || 3)),
      quick_edit_step_minutes: Math.max(1, Math.min(60, parseInt(stepInput.value) || 15)),
      free_scroll: freeScrollCheck.checked,
      rtl_day_order: rtlDayCheck.checked,
      save_last_view: saveLastViewCheck.checked,
      break_display: breakDisplaySelect.value,
    };

    try {
      await storage.saveSettings(updated);
      state.set('settings', updated);
      state.set('ndayCount', updated.nday_count);
      close();
      onDone?.();
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  }
}
