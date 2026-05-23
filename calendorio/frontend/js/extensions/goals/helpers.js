/**
 * Shared goal helpers.
 *
 * `createGoalsApi` builds the per-activation closure exposing the canonical
 * setCompletion / toggleCompletion functions. Other modules receive this from
 * activate() and operate on the same shared state.
 *
 * Animation is event-driven — setCompletion emits `goals:completed` after a
 * successful tick-to-complete write, and animations.js listens for it.
 */

import { toDateISO } from '../../util/date.js';
import { promptConfirm } from '../../util/copy-helpers.js';

export function occurrenceKey(event) {
  if (event._recurrenceDate) return event._recurrenceDate;
  return toDateISO(new Date(event.start));
}

export function isComplete(event, key = null) {
  const k = key ?? occurrenceKey(event);
  return Boolean(event.extra_data?.goals?.completions?.[k]);
}

export function calendarDefaultIsGoal(calendar, calendarId) {
  if (!calendarId) return false;
  const cal = (calendar.getState('calendars') ?? []).find(c => c.id === calendarId);
  return cal?.default_is_goal === true;
}

export function createGoalsApi(calendar) {
  async function setCompletion(event, occKey, targetState) {
    if (!targetState && calendar.getExtensionSetting('confirm_uncomplete', false)) {
      const title = event.title || 'this event';
      const ok = await promptConfirm('Unmark goal?', {
        message: `Mark "${title}" as incomplete?`,
        okLabel: 'Mark incomplete',
      });
      if (!ok) return false;
    }
    const completions = { ...(event.extra_data?.goals?.completions ?? {}) };
    if (targetState) completions[occKey] = new Date().toISOString();
    else delete completions[occKey];
    await calendar.updateEventExtData(event.id, 'goals', { completions });

    if (targetState) calendar.emit('goals:completed', { event, occKey });
    return true;
  }

  async function toggleCompletion(event) {
    const key = occurrenceKey(event);
    return setCompletion(event, key, !isComplete(event, key));
  }

  return { setCompletion, toggleCompletion };
}
