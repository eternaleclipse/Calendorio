/**
 * recurring_split extension
 *
 * Adds context menu options to split/delete recurring event occurrences.
 * Only appears when right-clicking on a specific occurrence of a recurring event.
 */

import { toLocalISO, toDateISO, addDays } from '../util/date.js';
import { expandPlaceholders } from '../util/placeholders.js';

/**
 * Compute the start and end times for a specific occurrence of a recurring event.
 */
function computeOccurrenceTimes(event, recurrenceDate) {
  const occStart = new Date(recurrenceDate);
  const baseStart = new Date(event.start);
  occStart.setHours(baseStart.getHours(), baseStart.getMinutes(),
    baseStart.getSeconds(), baseStart.getMilliseconds());
  const durationMs = new Date(event.end).getTime() - new Date(event.start).getTime();
  return { occStart, occEnd: new Date(occStart.getTime() + durationMs) };
}

export const dependencies = ['context_menu', 'undo'];

export function activate(calendar) {
  calendar.on('contextMenu:opening', ({ context, event, recurrenceDate, recurrenceIndex, items }) => {
    // Only show for event context with a specific recurrence instance
    if (context !== 'event' || !recurrenceDate || !event.recurrence) return;

    // Use display index (recurrenceIndex) for split operations, so numbering continues naturally
    const splitIndex = recurrenceIndex;

    if (!Number.isFinite(splitIndex) || splitIndex < 1) {
      console.error('[recurring_split] Invalid splitIndex:', splitIndex, 'from recurrenceIndex:', recurrenceIndex);
      return;
    }

    items.push('separator');

    // ─── Delete this occurrence ───
    items.push({
      label: 'Delete this occurrence',
      action: async () => {
        calendar.beginUndoGroup('Delete recurrence occurrence');
        try {
          const newRec = {
            ...event.recurrence,
            exceptions: [...(event.recurrence.exceptions || []), recurrenceDate],
          };
          await calendar.updateEvent(event.id, { recurrence: newRec });
        } catch (err) {
          calendar.showErrorToast('Failed to delete occurrence', err);
        }
        calendar.endUndoGroup();
      },
    });

    // ─── Split: this event stands alone ───
    items.push({
      label: 'Split: this event stands alone',
      action: async () => {
        calendar.beginUndoGroup('Split recurrence: standalone occurrence');
        try {
          // 1. Add exception to parent
          const newRec = {
            ...event.recurrence,
            exceptions: [...(event.recurrence.exceptions || []), recurrenceDate],
          };
          await calendar.updateEvent(event.id, { recurrence: newRec });

          // 2. Create standalone copy of this occurrence
          const { occStart, occEnd } = computeOccurrenceTimes(event, recurrenceDate);

          const startingIndex = event.recurrence.starting_index ?? 1;
          const expandedTitle = expandPlaceholders(
            event.title,
            splitIndex,
            startingIndex,
            occStart,
            calendar.getSettings('week_start_day'),
          );

          const { recurrence, id, created_at, updated_at, deleted_at, ...rest } = event;
          await calendar.addEvent({
            ...rest,
            title: expandedTitle,
            start: toLocalISO(occStart),
            end: toLocalISO(occEnd),
            recurrence: null,
          });
        } catch (err) {
          calendar.showErrorToast('Failed to split event', err);
        }
        calendar.endUndoGroup();
      },
    });

    // ─── Split from here forward ───
    items.push({
      label: 'Split from here forward',
      action: async () => {
        calendar.beginUndoGroup('Split recurrence: from this point forward');
        try {
          // 1. Truncate parent: set end_date to day before recurrenceDate
          const endDate = new Date(recurrenceDate);
          endDate.setDate(endDate.getDate() - 1);
          const endDateISO = toDateISO(endDate);

          // Keep only exceptions before recurrenceDate
          const filteredException = (event.recurrence.exceptions || [])
            .filter(d => d < recurrenceDate);

          const truncatedRec = {
            ...event.recurrence,
            end_type: 'date',
            end_date: endDateISO,
            exceptions: filteredException,
          };
          // Remove the old end constraint to avoid conflict with new end_date
          delete truncatedRec.end_count;
          await calendar.updateEvent(event.id, { recurrence: truncatedRec });

          // 2. Create new recurrence starting from this occurrence
          const { occStart, occEnd } = computeOccurrenceTimes(event, recurrenceDate);

          // Keep exceptions from recurrenceDate onward
          const laterExceptions = (event.recurrence.exceptions || [])
            .filter(d => d >= recurrenceDate);

          const newRec = {
            ...event.recurrence,
            starting_index: splitIndex,
            exceptions: laterExceptions,
          };

          // Adjust end condition for the new series
          if (event.recurrence.end_type === 'count' && event.recurrence.end_count) {
            // Calculate remaining occurrences after split point
            const originalCount = event.recurrence.end_count;
            const remainingCount = Math.max(1, originalCount - recurrenceIndex + 1);
            newRec.end_count = remainingCount;
            newRec.end_type = 'count';
            delete newRec.end_date;
          } else if (event.recurrence.end_type === 'date') {
            // Keep the original end_date (it's still valid for the new series)
            newRec.end_type = 'date';
          } else {
            // If original was 'never', new series is also 'never'
            newRec.end_type = 'never';
            delete newRec.end_date;
            delete newRec.end_count;
          }

          const { recurrence, id, created_at, updated_at, deleted_at, ...rest } = event;
          await calendar.addEvent({
            ...rest,
            // Keep original title (with %d if present) so recurrence expansion works correctly
            title: event.title,
            start: toLocalISO(occStart),
            end: toLocalISO(occEnd),
            recurrence: newRec,
          });
        } catch (err) {
          calendar.showErrorToast('Failed to split event', err);
        }
        calendar.endUndoGroup();
      },
    });
  });
}
