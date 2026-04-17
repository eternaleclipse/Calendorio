/**
 * recurring_split extension
 *
 * Adds context menu options to split/delete recurring event occurrences.
 * Only appears when right-clicking on a specific occurrence of a recurring event.
 */

import { toLocalISO, toDateISO, addDays } from '../util/date.js';
import { expandPlaceholders } from '../util/placeholders.js';

export function activate(calendar) {
  calendar.on('contextMenu:opening', ({ context, event, recurrenceDate, recurrenceIndex, items }) => {
    // Only show for event context with a specific recurrence instance
    if (context !== 'event' || !recurrenceDate || !event.recurrence) return;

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
          console.error('Failed to delete occurrence:', err);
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
          const occDate = new Date(recurrenceDate);
          const baseStart = new Date(event.start);
          occDate.setHours(baseStart.getHours(), baseStart.getMinutes(), baseStart.getSeconds(), baseStart.getMilliseconds());

          const duration = new Date(event.end).getTime() - new Date(event.start).getTime();
          const occEnd = new Date(occDate.getTime() + duration);

          const startingIndex = event.recurrence.starting_index ?? 1;
          const expandedTitle = expandPlaceholders(
            event.title,
            recurrenceIndex,
            startingIndex,
            occDate
          );

          const { recurrence, id, created_at, updated_at, deleted_at, ...rest } = event;
          await calendar.addEvent({
            ...rest,
            title: expandedTitle,
            start: toLocalISO(occDate),
            end: toLocalISO(occEnd),
            recurrence: null,
          });
        } catch (err) {
          console.error('Failed to split occurrence:', err);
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
          await calendar.updateEvent(event.id, { recurrence: truncatedRec });

          // 2. Create new recurrence starting from this occurrence
          const occDate = new Date(recurrenceDate);
          const baseStart = new Date(event.start);
          occDate.setHours(baseStart.getHours(), baseStart.getMinutes(), baseStart.getSeconds(), baseStart.getMilliseconds());

          const duration = new Date(event.end).getTime() - new Date(event.start).getTime();
          const occEnd = new Date(occDate.getTime() + duration);

          const startingIndex = event.recurrence.starting_index ?? 1;
          const expandedTitle = expandPlaceholders(
            event.title,
            recurrenceIndex,
            startingIndex,
            occDate
          );

          // Keep exceptions from recurrenceDate onward
          const laterExceptions = (event.recurrence.exceptions || [])
            .filter(d => d >= recurrenceDate);

          const newRec = {
            ...event.recurrence,
            starting_index: recurrenceIndex,
            exceptions: laterExceptions,
          };
          // Remove end_type constraints from the new series
          delete newRec.end_date;
          delete newRec.end_count;
          newRec.end_type = 'never';

          const { recurrence, id, created_at, updated_at, deleted_at, ...rest } = event;
          await calendar.addEvent({
            ...rest,
            title: expandedTitle,
            start: toLocalISO(occDate),
            end: toLocalISO(occEnd),
            recurrence: newRec,
          });
        } catch (err) {
          console.error('Failed to split forward:', err);
        }
        calendar.endUndoGroup();
      },
    });
  });
}
