/**
 * Shared goal helpers.
 *
 * `createGoalsApi` builds the per-activation closure: the pending-animation
 * queue, the canonical setCompletion/toggleCompletion functions, and the
 * key-derivation utilities. Other goal modules receive this object from
 * activate() and operate on the same shared state.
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

export function animKey(id, occKey) {
  return `${id}|${occKey}`;
}

/**
 * Build the closure of shared mutable state + write functions used across
 * every entry point (decorator click, keyboard action, context menu, etc.).
 *
 * `pendingAnimations` queues tick animations for the next decorator render so
 * each toggle path animates uniformly. `setCompletion` is the single write
 * point that also handles the confirm_uncomplete prompt and queue insertion.
 */
export function createGoalsApi(calendar) {
  const pendingAnimations = new Set();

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
    if (targetState) {
      completions[occKey] = new Date().toISOString();
      if (calendar.getExtensionSetting('animation_style', 'subtle') !== 'off') {
        pendingAnimations.add(animKey(event.id, occKey));
      }
    } else {
      delete completions[occKey];
    }
    await calendar.updateEventExtData(event.id, 'goals', { completions });
    return true;
  }

  async function toggleCompletion(event) {
    const key = occurrenceKey(event);
    return setCompletion(event, key, !isComplete(event, key));
  }

  return { pendingAnimations, setCompletion, toggleCompletion };
}
