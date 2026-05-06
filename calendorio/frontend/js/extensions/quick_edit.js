/**
 * quick_edit extension
 *
 * Keyboard shortcuts for moving, extending, and shrinking events by a
 * configurable step size (default 15 min) or a fixed 5-minute step.
 */

import { resolveTime } from '../util/time-calc.js';
import { addDays, toLocalISO } from '../util/date.js';

function getStep(calendar) {
  return calendar.getSettings('quick_edit_step_minutes');
}

const MOVE_MODES = new Set(['move-later', 'move-earlier', 'move-next-day', 'move-prev-day', 'move-next-period', 'move-prev-period']);

/** Add N months to a date, clamping day-of-month (e.g. Jan 31 + 1 month → Feb 28). */
function addMonths(date, n) {
  const d = new Date(date);
  const targetMonth = d.getMonth() + n;
  const dayOfMonth = d.getDate();
  d.setMonth(targetMonth, 1); // set to 1st to avoid overflow
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dayOfMonth, lastDay));
  return d;
}

function computeChanges(event, mode, minutes, calendar) {
  const resolved = resolveTime(event);
  switch (mode) {
    case 'move-later': {
      const newStart = new Date(resolved.start.getTime() + minutes * 60000);
      const newEnd = new Date(resolved.end.getTime() + minutes * 60000);
      return { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
    }
    case 'move-earlier': {
      const newStart = new Date(resolved.start.getTime() - minutes * 60000);
      const newEnd = new Date(resolved.end.getTime() - minutes * 60000);
      return { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
    }
    case 'extend-end': {
      const newEnd = new Date(resolved.end.getTime() + minutes * 60000);
      return { end: toLocalISO(newEnd), duration_minutes: resolved.duration_minutes + minutes };
    }
    case 'shrink-end': {
      const dur = Math.max(resolved.duration_minutes - minutes, 0);
      const newEnd = new Date(resolved.start.getTime() + dur * 60000);
      return { end: toLocalISO(newEnd), duration_minutes: dur };
    }
    case 'extend-start': {
      const newStart = new Date(resolved.start.getTime() - minutes * 60000);
      return { start: toLocalISO(newStart), duration_minutes: resolved.duration_minutes + minutes };
    }
    case 'shrink-start': {
      const dur = Math.max(resolved.duration_minutes - minutes, 0);
      const newStart = new Date(resolved.end.getTime() - dur * 60000);
      return { start: toLocalISO(newStart), duration_minutes: dur };
    }
    case 'move-next-day': {
      const newStart = addDays(resolved.start, 1);
      const newEnd = addDays(resolved.end, 1);
      return { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
    }
    case 'move-prev-day': {
      const newStart = addDays(resolved.start, -1);
      const newEnd = addDays(resolved.end, -1);
      return { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
    }
    case 'move-next-period':
    case 'move-prev-period': {
      const dir = mode === 'move-next-period' ? 1 : -1;
      const setting = calendar?.getSettings('quick_edit_shift_move');
      const view = calendar?.getState('currentView') ?? 'week';
      if (setting === 'view' && view === 'month') {
        const newStart = addMonths(resolved.start, dir);
        const newEnd = addMonths(resolved.end, dir);
        return { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
      }
      const days = setting === 'view'
        ? (view === 'nday' ? (calendar?.getState('ndayCount') ?? 5) : view === 'day' ? 1 : 7)
        : 7;
      const newStart = addDays(resolved.start, days * dir);
      const newEnd = addDays(resolved.end, days * dir);
      return { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
    }
  }
  return {};
}

async function quickEdit(calendar, mode, minutes) {
  const handledIds = new Set();
  const moveGroup = MOVE_MODES.has(mode);

  await calendar.forEachSelected(async (event) => {
    if (event.all_day && !MOVE_MODES.has(mode)) return;
    handledIds.add(event.id);
    const changes = computeChanges(event, mode, minutes, calendar);
    await calendar.updateEvent(event.id, changes);

    // Duration-preserving moves also move group siblings (like drag does)
    if (moveGroup && event.group_event_id) {
      const allEvents = calendar.getState('events');
      const siblings = allEvents.filter(
        e => e.group_event_id === event.group_event_id && !handledIds.has(e.id)
      );
      for (const sib of siblings) {
        handledIds.add(sib.id);
        const sibChanges = computeChanges(sib, mode, minutes, calendar);
        await calendar.updateEvent(sib.id, sibChanges);
      }
    }
  }, 'Quick edit');
  await calendar.reloadData();
}

export function activate(calendar) {
  const qe = (mode, min) => () => quickEdit(calendar, mode, min);

  // Configurable step
  calendar.registerAction('event.move-later', {
    name: 'Move event later', category: 'Quick Edit',
    description: 'Move by configurable step (default 15 min)',
    zone: ['mainView', 'storageArea'],
    defaults: ['Shift+ArrowDown', 'Shift+j'],
    handler: () => quickEdit(calendar, 'move-later', getStep(calendar)),
  });
  calendar.registerAction('event.move-earlier', {
    name: 'Move event earlier', category: 'Quick Edit',
    description: 'Move by configurable step (default 15 min)',
    zone: ['mainView', 'storageArea'],
    defaults: ['Shift+ArrowUp', 'Shift+k'],
    handler: () => quickEdit(calendar, 'move-earlier', getStep(calendar)),
  });
  calendar.registerAction('event.extend-end', {
    name: 'Extend end time', category: 'Quick Edit',
    description: 'Extend by configurable step',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+ArrowDown'],
    handler: () => quickEdit(calendar, 'extend-end', getStep(calendar)),
  });
  calendar.registerAction('event.shrink-end', {
    name: 'Shrink end time', category: 'Quick Edit',
    description: 'Shrink by configurable step',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+ArrowUp'],
    handler: () => quickEdit(calendar, 'shrink-end', getStep(calendar)),
  });
  calendar.registerAction('event.extend-start', {
    name: 'Extend start time', category: 'Quick Edit',
    description: 'Extend by configurable step',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+Shift+ArrowUp'],
    handler: () => quickEdit(calendar, 'extend-start', getStep(calendar)),
  });
  calendar.registerAction('event.shrink-start', {
    name: 'Shrink start time', category: 'Quick Edit',
    description: 'Shrink by configurable step',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+Shift+ArrowDown'],
    handler: () => quickEdit(calendar, 'shrink-start', getStep(calendar)),
  });
  calendar.registerAction('event.move-next-day', {
    name: 'Move event to next day', category: 'Quick Edit',
    zone: ['mainView', 'storageArea'],
    defaults: ['Shift+ArrowRight', 'Shift+l'],
    handler: qe('move-next-day', 0),
  });
  calendar.registerAction('event.move-prev-day', {
    name: 'Move event to previous day', category: 'Quick Edit',
    zone: ['mainView', 'storageArea'],
    defaults: ['Shift+ArrowLeft', 'Shift+h'],
    handler: qe('move-prev-day', 0),
  });
  calendar.registerAction('event.move-next-period', {
    name: 'Move event forward by period', category: 'Quick Edit',
    description: 'Move by one week or one view unit (configurable)',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+Shift+ArrowRight', 'Ctrl+Shift+l'],
    handler: () => quickEdit(calendar, 'move-next-period', 0),
  });
  calendar.registerAction('event.move-prev-period', {
    name: 'Move event back by period', category: 'Quick Edit',
    description: 'Move by one week or one view unit (configurable)',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+Shift+ArrowLeft', 'Ctrl+Shift+h'],
    handler: () => quickEdit(calendar, 'move-prev-period', 0),
  });

  // Fixed 5-minute variants
  calendar.registerAction('event.move-later-5', {
    name: 'Move event later (5 min)', category: 'Quick Edit (Fine)',
    zone: ['mainView', 'storageArea'],
    defaults: [],
    handler: qe('move-later', 5),
  });
  calendar.registerAction('event.move-earlier-5', {
    name: 'Move event earlier (5 min)', category: 'Quick Edit (Fine)',
    zone: ['mainView', 'storageArea'],
    defaults: [],
    handler: qe('move-earlier', 5),
  });
  calendar.registerAction('event.extend-end-5', {
    name: 'Extend end time (5 min)', category: 'Quick Edit (Fine)',
    zone: ['mainView', 'storageArea'],
    defaults: [],
    handler: qe('extend-end', 5),
  });
  calendar.registerAction('event.shrink-end-5', {
    name: 'Shrink end time (5 min)', category: 'Quick Edit (Fine)',
    zone: ['mainView', 'storageArea'],
    defaults: [],
    handler: qe('shrink-end', 5),
  });
  calendar.registerAction('event.extend-start-5', {
    name: 'Extend start time (5 min)', category: 'Quick Edit (Fine)',
    zone: ['mainView', 'storageArea'],
    defaults: [],
    handler: qe('extend-start', 5),
  });
  calendar.registerAction('event.shrink-start-5', {
    name: 'Shrink start time (5 min)', category: 'Quick Edit (Fine)',
    zone: ['mainView', 'storageArea'],
    defaults: [],
    handler: qe('shrink-start', 5),
  });
}
