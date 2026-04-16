/**
 * Quick-edit action handlers (move, extend, shrink events by step).
 */

import { state } from '../state.js';
import { storage } from '../storage.js';
import { resolveTime } from '../util/time-calc.js';
import { addDays, toLocalISO } from '../util/date.js';
import { getSelectedEvent } from '../core/selection.js';

function getStep() {
  return state.get('settings').quick_edit_step_minutes || 15;
}

async function quickEditSelected(mode, minutes, reloadAndRefresh) {
  const event = getSelectedEvent();
  if (!event) return;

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

  try {
    await storage.updateEvent(event.id, changes);
    await reloadAndRefresh();
  } catch (err) {
    console.error('Quick edit failed:', err);
  }
}

export function register(keyboard, { reloadAndRefresh }) {
  const qe = (mode, min) => () => quickEditSelected(mode, min, reloadAndRefresh);

  // Configurable step
  keyboard.registerAction('event.move-later', {
    name: 'Move event later', category: 'Quick Edit',
    description: 'Move by configurable step (default 15 min)',
    defaults: ['Shift+ArrowDown', 'Shift+J'],
    handler: () => quickEditSelected('move-later', getStep(), reloadAndRefresh),
  });
  keyboard.registerAction('event.move-earlier', {
    name: 'Move event earlier', category: 'Quick Edit',
    description: 'Move by configurable step (default 15 min)',
    defaults: ['Shift+ArrowUp', 'Shift+K'],
    handler: () => quickEditSelected('move-earlier', getStep(), reloadAndRefresh),
  });
  keyboard.registerAction('event.extend-end', {
    name: 'Extend end time', category: 'Quick Edit',
    description: 'Extend by configurable step',
    defaults: ['Ctrl+ArrowDown'],
    handler: () => quickEditSelected('extend-end', getStep(), reloadAndRefresh),
  });
  keyboard.registerAction('event.shrink-end', {
    name: 'Shrink end time', category: 'Quick Edit',
    description: 'Shrink by configurable step',
    defaults: ['Ctrl+ArrowUp'],
    handler: () => quickEditSelected('shrink-end', getStep(), reloadAndRefresh),
  });
  keyboard.registerAction('event.extend-start', {
    name: 'Extend start earlier', category: 'Quick Edit',
    description: 'Extend by configurable step',
    defaults: ['Ctrl+Shift+ArrowUp'],
    handler: () => quickEditSelected('extend-start', getStep(), reloadAndRefresh),
  });
  keyboard.registerAction('event.shrink-start', {
    name: 'Shrink start later', category: 'Quick Edit',
    description: 'Shrink by configurable step',
    defaults: ['Ctrl+Shift+ArrowDown'],
    handler: () => quickEditSelected('shrink-start', getStep(), reloadAndRefresh),
  });
  keyboard.registerAction('event.move-next-day', {
    name: 'Move event to next day', category: 'Quick Edit',
    defaults: ['Ctrl+ArrowRight'],
    handler: qe('move-next-day', 0),
  });
  keyboard.registerAction('event.move-prev-day', {
    name: 'Move event to previous day', category: 'Quick Edit',
    defaults: ['Ctrl+ArrowLeft'],
    handler: qe('move-prev-day', 0),
  });

  // Fixed 5-minute variants
  keyboard.registerAction('event.move-later-5', {
    name: 'Move event later (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('move-later', 5),
  });
  keyboard.registerAction('event.move-earlier-5', {
    name: 'Move event earlier (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('move-earlier', 5),
  });
  keyboard.registerAction('event.extend-end-5', {
    name: 'Extend end time (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('extend-end', 5),
  });
  keyboard.registerAction('event.shrink-end-5', {
    name: 'Shrink end time (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('shrink-end', 5),
  });
  keyboard.registerAction('event.extend-start-5', {
    name: 'Extend start earlier (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('extend-start', 5),
  });
  keyboard.registerAction('event.shrink-start-5', {
    name: 'Shrink start later (5 min)', category: 'Quick Edit (Fine)',
    defaults: [],
    handler: qe('shrink-start', 5),
  });
}
