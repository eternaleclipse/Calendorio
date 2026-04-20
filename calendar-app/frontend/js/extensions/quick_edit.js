/**
 * quick_edit extension
 *
 * Keyboard shortcuts for moving, extending, and shrinking events by a
 * configurable step size (default 15 min) or a fixed 5-minute step.
 */

import { resolveTime } from '../util/time-calc.js';
import { addDays, toLocalISO } from '../util/date.js';

function getStep(calendar) {
  return calendar.getState('settings')?.quick_edit_step_minutes ?? 15;
}

async function quickEdit(calendar, mode, minutes) {
  await calendar.forEachSelected(async (event) => {
    // All-day events don't have time — only day-level moves are valid
    if (event.all_day && mode !== 'move-next-day' && mode !== 'move-prev-day') return;

    const resolved = resolveTime(event);
    let changes = {};

    switch (mode) {
      case 'move-later': {
        const newStart = new Date(resolved.start.getTime() + minutes * 60000);
        const newEnd = new Date(resolved.end.getTime() + minutes * 60000);
        changes = { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
        break;
      }
      case 'move-earlier': {
        const newStart = new Date(resolved.start.getTime() - minutes * 60000);
        const newEnd = new Date(resolved.end.getTime() - minutes * 60000);
        changes = { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
        break;
      }
      case 'extend-end': {
        const newEnd = new Date(resolved.end.getTime() + minutes * 60000);
        changes = { end: toLocalISO(newEnd), duration_minutes: resolved.duration_minutes + minutes };
        break;
      }
      case 'shrink-end': {
        const dur = Math.max(resolved.duration_minutes - minutes, 0);
        const newEnd = new Date(resolved.start.getTime() + dur * 60000);
        changes = { end: toLocalISO(newEnd), duration_minutes: dur };
        break;
      }
      case 'extend-start': {
        const newStart = new Date(resolved.start.getTime() - minutes * 60000);
        changes = { start: toLocalISO(newStart), duration_minutes: resolved.duration_minutes + minutes };
        break;
      }
      case 'shrink-start': {
        const dur = Math.max(resolved.duration_minutes - minutes, 0);
        const newStart = new Date(resolved.end.getTime() - dur * 60000);
        changes = { start: toLocalISO(newStart), duration_minutes: dur };
        break;
      }
      case 'move-next-day': {
        const newStart = addDays(resolved.start, 1);
        const newEnd = addDays(resolved.end, 1);
        changes = { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
        break;
      }
      case 'move-prev-day': {
        const newStart = addDays(resolved.start, -1);
        const newEnd = addDays(resolved.end, -1);
        changes = { start: toLocalISO(newStart), end: toLocalISO(newEnd) };
        break;
      }
    }

    await calendar.updateEvent(event.id, changes);
  }, 'Quick edit');
  await calendar.reloadData();
}

export function activate(calendar) {
  const qe = (mode, min) => () => quickEdit(calendar, mode, min);

  // Configurable step
  calendar.registerAction('event.move-later', {
    name: 'Move event later', category: 'Quick Edit',
    description: 'Move by configurable step (default 15 min)',
    defaults: ['Shift+ArrowDown', 'Shift+j'],
    handler: () => quickEdit(calendar, 'move-later', getStep(calendar)),
  });
  calendar.registerAction('event.move-earlier', {
    name: 'Move event earlier', category: 'Quick Edit',
    description: 'Move by configurable step (default 15 min)',
    defaults: ['Shift+ArrowUp', 'Shift+k'],
    handler: () => quickEdit(calendar, 'move-earlier', getStep(calendar)),
  });
  calendar.registerAction('event.extend-end', {
    name: 'Extend end time', category: 'Quick Edit',
    description: 'Extend by configurable step',
    defaults: ['Ctrl+ArrowDown'],
    handler: () => quickEdit(calendar, 'extend-end', getStep(calendar)),
  });
  calendar.registerAction('event.shrink-end', {
    name: 'Shrink end time', category: 'Quick Edit',
    description: 'Shrink by configurable step',
    defaults: ['Ctrl+ArrowUp'],
    handler: () => quickEdit(calendar, 'shrink-end', getStep(calendar)),
  });
  calendar.registerAction('event.extend-start', {
    name: 'Extend start earlier', category: 'Quick Edit',
    description: 'Extend by configurable step',
    defaults: ['Ctrl+Shift+ArrowUp'],
    handler: () => quickEdit(calendar, 'extend-start', getStep(calendar)),
  });
  calendar.registerAction('event.shrink-start', {
    name: 'Shrink start later', category: 'Quick Edit',
    description: 'Shrink by configurable step',
    defaults: ['Ctrl+Shift+ArrowDown'],
    handler: () => quickEdit(calendar, 'shrink-start', getStep(calendar)),
  });
  calendar.registerAction('event.move-next-day', {
    name: 'Move event to next day', category: 'Quick Edit',
    defaults: ['Ctrl+ArrowRight'],
    handler: qe('move-next-day', 0),
  });
  calendar.registerAction('event.move-prev-day', {
    name: 'Move event to previous day', category: 'Quick Edit',
    defaults: ['Ctrl+ArrowLeft'],
    handler: qe('move-prev-day', 0),
  });

  // Fixed 5-minute variants
  calendar.registerAction('event.move-later-5', {
    name: 'Move event later (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('move-later', 5),
  });
  calendar.registerAction('event.move-earlier-5', {
    name: 'Move event earlier (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('move-earlier', 5),
  });
  calendar.registerAction('event.extend-end-5', {
    name: 'Extend end time (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('extend-end', 5),
  });
  calendar.registerAction('event.shrink-end-5', {
    name: 'Shrink end time (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('shrink-end', 5),
  });
  calendar.registerAction('event.extend-start-5', {
    name: 'Extend start earlier (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('extend-start', 5),
  });
  calendar.registerAction('event.shrink-start-5', {
    name: 'Shrink start later (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('shrink-start', 5),
  });
}
