/**
 * Hidden calendar toast extension.
 *
 * When events are created on a hidden calendar -- via dialog, copy day/week,
 * paste, import, or rules auto-assignment -- shows a toast with the count:
 * "Added N event(s) to hidden calendars".
 *
 * Batching: batch operations (copy day/week, import) wrap in undo groups.
 * This extension collects hidden-calendar events during a group and shows
 * one toast at the end. Single-event creation (dialog, paste) flushes via
 * queueMicrotask.
 */

export function activate(calendar) {
  calendar.registerSettings('Hidden Calendar Toast', [
    { key: 'enabled', label: 'Show toast when adding events to hidden calendars', type: 'checkbox', default: true },
  ]);

  let hiddenCount = 0;
  let inGroup = false;
  let flushScheduled = false;

  function isHidden(calendarId) {
    const cals = calendar.getState('calendars') || [];
    const cal = cals.find(c => c.id === calendarId);
    return cal ? !cal.visible : false;
  }

  function flush() {
    flushScheduled = false;
    if (hiddenCount === 0) return;
    const n = hiddenCount;
    hiddenCount = 0;
    if (!calendar.getExtensionSetting('enabled', true)) return;
    calendar.showToast(`Added ${n} event(s) to hidden calendars`, { type: 'info' });
  }

  calendar.on('event:created', ({ event }) => {
    if (!isHidden(event.calendar_id)) return;
    hiddenCount++;
    if (!inGroup && !flushScheduled) {
      flushScheduled = true;
      queueMicrotask(flush);
    }
  });

  calendar.on('undoGroup:begin', () => { inGroup = true; });
  calendar.on('undoGroup:end', () => {
    inGroup = false;
    flush();
  });
}
