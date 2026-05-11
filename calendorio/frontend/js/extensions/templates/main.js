/**
 * Templates extension.
 *
 * Implements guidelines 13, 14, 15:
 *
 * 13. Event right-click actions:
 *   - "Copy to Tomorrow"     -- duplicate event shifted +1 day (no dialog)
 *   - "Copy to Another Date" -- prompt for target date, open event dialog pre-filled
 *   - "Save as Template"     -- prompt for name, save to templates.json
 *
 * 14. Day right-click actions (all views):
 *   - "Copy to Tomorrow"     -- copy all events on the day to the next day
 *   - "Copy to Another Date" -- prompt for target date, copy all events there
 *   - "Save Day as Template" -- prompt for name, save to templates.json
 *
 * 15. Week right-click actions (week / month views only -- added to day menu):
 *   - "Copy to Next Week"    -- copy all events in the week to the following week
 *   - "Copy to Another Week" -- prompt for target date, copy all events in that week
 *   - "Save Week as Template"-- prompt for name, save to templates.json
 *
 * Conflict check: when copying to a day/week that already has events with the
 * same title, a dialog asks: Keep new / Keep old / Keep both, with an optional
 * "remember for this copy" checkbox.
 *
 * Template storage: templates.json  { templates: { events: [], days: [], weeks: [] } }
 */

import { addDays, startOfWeek, toDateISO } from '../../util/date.js';
import { promptInput, promptDate, promptConflict, stripMeta, shiftEvent, shiftChanges, daysBetween, copyEvents } from '../../util/copy-helpers.js';

const TEMPLATES_FILE = 'templates.json';

// -- Helpers --

function loadTemplates(calendar) {
  return calendar.readDataFile(TEMPLATES_FILE) ?? { templates: { events: [], days: [], weeks: [] } };
}

async function saveTemplates(calendar, data) {
  await calendar.writeDataFile(TEMPLATES_FILE, data);
}

/** Return all events whose stored start falls on the given day. */
function eventsForDay(allEvents, day) {
  const ymd = toDateISO(day);
  return allEvents.filter(ev => ev.start && ev.start.slice(0, 10) === ymd);
}

/** Return all events for 7 days starting from weekStart. */
function eventsForWeek(allEvents, weekStart) {
  const events = [];
  for (let d = 0; d < 7; d++) {
    events.push(...eventsForDay(allEvents, addDays(weekStart, d)));
  }
  return events;
}

// -- Dialogs --

function promptName(title) {
  return promptInput(title, { okLabel: 'Save', placeholder: 'Template name' });
}

// -- Week items (shared by day-context and week-context handlers) --

function buildWeekItems(calendar, items, wkStart) {
  const nextWkStart = addDays(wkStart, 7);

  items.push({ label: 'Copy / Move Week\u2026', children: [
    {
      label: 'Copy Week to Next Week',
      action: async () => {
        const allEvents = calendar.getState('events');
        const src = eventsForWeek(allEvents, wkStart);
        if (src.length === 0) { calendar.showToast('No events in this week', { type: 'info', duration: 2000 }); return; }
        const dest = eventsForWeek(allEvents, nextWkStart);
        calendar.beginUndoGroup(`Copy week to next week (${src.length} event(s))`);
        try { await copyEvents(calendar, src, dest, 7); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
        calendar.showToast(`Copied ${src.length} event(s) to next week`, { duration: 2500 });
      },
    },
    {
      label: 'Copy Week to Another Week\u2026',
      action: async () => {
        const target = await promptDate('Copy week starting on\u2026', wkStart);
        if (!target) return;
        const delta = daysBetween(wkStart, startOfWeek(target, calendar.getSettings('week_start_day')));
        if (delta === 0) return;
        const allEvents = calendar.getState('events');
        const src = eventsForWeek(allEvents, wkStart);
        if (src.length === 0) { calendar.showToast('No events in this week', { type: 'info', duration: 2000 }); return; }
        const dest = eventsForWeek(allEvents, addDays(wkStart, delta));
        calendar.beginUndoGroup(`Copy week to ${toDateISO(addDays(wkStart, delta))} (${src.length} event(s))`);
        try { await copyEvents(calendar, src, dest, delta); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
        calendar.showToast(`Copied ${src.length} event(s) to week of ${toDateISO(addDays(wkStart, delta))}`, { duration: 2500 });
      },
    },
    'separator',
    {
      label: 'Move Week to Next Week',
      action: async () => {
        const allEvents = calendar.getState('events');
        const src = eventsForWeek(allEvents, wkStart);
        if (src.length === 0) { calendar.showToast('No events in this week', { type: 'info', duration: 2000 }); return; }
        calendar.beginUndoGroup(`Move week to next week (${src.length} event(s))`);
        try { for (const ev of src) await calendar.updateEvent(ev.id, shiftChanges(ev, 7)); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
        calendar.showToast(`Moved ${src.length} event(s) to next week`, { duration: 2500 });
      },
    },
    {
      label: 'Move Week to Another Week\u2026',
      action: async () => {
        const target = await promptDate('Move week starting on\u2026', wkStart);
        if (!target) return;
        const delta = daysBetween(wkStart, startOfWeek(target, calendar.getSettings('week_start_day')));
        if (delta === 0) return;
        const allEvents = calendar.getState('events');
        const src = eventsForWeek(allEvents, wkStart);
        if (src.length === 0) { calendar.showToast('No events in this week', { type: 'info', duration: 2000 }); return; }
        calendar.beginUndoGroup(`Move week to ${toDateISO(addDays(wkStart, delta))} (${src.length} event(s))`);
        try { for (const ev of src) await calendar.updateEvent(ev.id, shiftChanges(ev, delta)); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
        calendar.showToast(`Moved ${src.length} event(s) to week of ${toDateISO(addDays(wkStart, delta))}`, { duration: 2500 });
      },
    },
  ] });

  items.push({
    label: 'Save Week as Template\u2026',
    action: async () => {
      const allEvents = calendar.getState('events');
      const src = eventsForWeek(allEvents, wkStart);
      if (src.length === 0) {
        calendar.showToast('No events in this week to save', { type: 'info', duration: 2000 });
        return;
      }
      const name = await promptName('Save week as template');
      if (!name) return;
      const data = loadTemplates(calendar);
      data.templates.weeks.push({ name, events: src.map(stripMeta) });
      await saveTemplates(calendar, data);
      calendar.showToast(`Week template "${name}" saved`, { type: 'success', duration: 2500 });
    },
  });
}

// -- Activate --

export function activate(calendar) {

  // -- Shared event items builder (used by context menu and dialog hamburger) --

  function buildEventItems(event, items, { afterAction, flat } = {}) {
    const done = afterAction || (() => calendar.reloadData());

    const copyMoveChildren = [
      {
        label: 'Copy to Tomorrow',
        action: async () => {
          calendar.beginUndoGroup(`Copy "${event.title || '(no title)'}" to tomorrow`);
          try {
            const shifted = shiftEvent(stripMeta(event), 1);
            await calendar.addEvent(shifted);
          } finally {
            calendar.endUndoGroup();
          }
          await done();
        },
      },
      {
        label: 'Copy to Another Date\u2026',
        action: async () => {
          const currentDate = event.start ? new Date(event.start) : new Date();
          const target = await promptDate('Copy event to date', currentDate);
          if (!target) return;
          const delta = daysBetween(currentDate, target);
          const shifted = shiftEvent(stripMeta(event), delta);
          calendar.showEventDialog(null, shifted, () => calendar.reloadData());
        },
      },
      'separator',
      {
        label: 'Move to Tomorrow',
        action: async () => {
          calendar.beginUndoGroup(`Move "${event.title || '(no title)'}" to tomorrow`);
          try {
            await calendar.updateEvent(event.id, shiftChanges(event, 1));
          } finally {
            calendar.endUndoGroup();
          }
          await done();
        },
      },
      {
        label: 'Move to Another Date\u2026',
        action: async () => {
          const currentDate = event.start ? new Date(event.start) : new Date();
          const target = await promptDate('Move event to date', currentDate);
          if (!target) return;
          const delta = daysBetween(currentDate, target);
          if (delta === 0) return;
          calendar.beginUndoGroup(`Move "${event.title || '(no title)'}" to ${toDateISO(target)}`);
          try {
            await calendar.updateEvent(event.id, shiftChanges(event, delta));
          } finally {
            calendar.endUndoGroup();
          }
          await done();
        },
      },
    ];

    // Hamburger menu uses flat layout (no sub-menus in modals)
    if (flat) {
      items.push(...copyMoveChildren.filter(c => c !== 'separator'));
    } else {
      items.push({ label: 'Copy / Move\u2026', children: copyMoveChildren });
    }

    items.push({
      label: 'Save as Template\u2026',
      action: async () => {
        const name = await promptName('Save event as template');
        if (!name) return;
        const data = loadTemplates(calendar);
        data.templates.events.push({ name, data: stripMeta(event) });
        await saveTemplates(calendar, data);
        calendar.showToast(`Template "${name}" saved`, { type: 'success', duration: 2500 });
      },
    });
  }

  // -- Copy/Move date targets (for contextMenu:buildCopyMove) --

  function dateVisibility(sourceDate) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const tomorrow = addDays(today, 1);
    const selectedDay = new Date(calendar.getState('currentDate'));
    selectedDay.setHours(0, 0, 0, 0);
    const srcYMD = sourceDate ? toDateISO(sourceDate) : null;
    const todayYMD = toDateISO(today);
    const tomorrowYMD = toDateISO(tomorrow);
    const selectedYMD = toDateISO(selectedDay);

    return {
      today, tomorrow, selectedDay, selectedYMD,
      showToday: srcYMD !== todayYMD,
      showTomorrow: srcYMD !== tomorrowYMD,
      showSelected: srcYMD !== selectedYMD && selectedYMD !== todayYMD && selectedYMD !== tomorrowYMD,
    };
  }

  function pushSingleDateTargets(dateTargets, vis, event, eventDate) {
    function copyTo(target, label) {
      return async () => {
        const delta = daysBetween(eventDate, target);
        calendar.beginUndoGroup(`Copy "${event.title || '(no title)'}" to ${label}`);
        try { await calendar.addEvent(shiftEvent(stripMeta(event), delta)); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
      };
    }

    function moveTo(target, label) {
      return async () => {
        const delta = daysBetween(eventDate, target);
        if (delta === 0) return;
        calendar.beginUndoGroup(`Move "${event.title || '(no title)'}" to ${label}`);
        try { await calendar.updateEvent(event.id, shiftChanges(event, delta)); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
      };
    }

    if (vis.showToday) dateTargets.copy.push({ label: 'Today', action: copyTo(vis.today, 'today') });
    if (vis.showTomorrow) dateTargets.copy.push({ label: 'Tomorrow', action: copyTo(vis.tomorrow, 'tomorrow') });
    if (vis.showSelected) dateTargets.copy.push({ label: 'Selected day', action: copyTo(vis.selectedDay, vis.selectedYMD) });
    dateTargets.copy.push({
      label: 'Choose date\u2026',
      action: async () => {
        const target = await promptDate('Copy event to date', eventDate);
        if (!target) return;
        const delta = daysBetween(eventDate, target);
        const shifted = shiftEvent(stripMeta(event), delta);
        calendar.showEventDialog(null, shifted, () => calendar.reloadData());
      },
    });

    if (vis.showToday) dateTargets.move.push({ label: 'Today', action: moveTo(vis.today, 'today') });
    if (vis.showTomorrow) dateTargets.move.push({ label: 'Tomorrow', action: moveTo(vis.tomorrow, 'tomorrow') });
    if (vis.showSelected) dateTargets.move.push({ label: 'Selected day', action: moveTo(vis.selectedDay, vis.selectedYMD) });
    dateTargets.move.push({
      label: 'Choose date\u2026',
      action: async () => {
        const target = await promptDate('Move event to date', eventDate);
        if (!target) return;
        const delta = daysBetween(eventDate, target);
        if (delta === 0) return;
        calendar.beginUndoGroup(`Move "${event.title || '(no title)'}" to ${toDateISO(target)}`);
        try { await calendar.updateEvent(event.id, shiftChanges(event, delta)); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
      },
    });
  }

  function pushMultiDateTargets(dateTargets, vis, multiSelectedIds) {
    const count = multiSelectedIds.size;

    function copyTo(target, label) {
      return async () => {
        const allEvents = calendar.getState('events');
        const selected = allEvents.filter(e => multiSelectedIds.has(e.id));
        calendar.beginUndoGroup(`Copy ${count} events to ${label}`);
        try {
          for (const ev of selected) {
            const evDay = new Date(ev.start); evDay.setHours(0, 0, 0, 0);
            await calendar.addEvent(shiftEvent(stripMeta(ev), daysBetween(evDay, target)));
          }
        } finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
        calendar.showToast(`Copied ${count} event(s) to ${label}`, { duration: 2500 });
      };
    }

    function moveTo(target, label) {
      return async () => {
        const allEvents = calendar.getState('events');
        const selected = allEvents.filter(e => multiSelectedIds.has(e.id));
        calendar.beginUndoGroup(`Move ${count} events to ${label}`);
        try {
          for (const ev of selected) {
            const evDay = new Date(ev.start); evDay.setHours(0, 0, 0, 0);
            await calendar.updateEvent(ev.id, shiftChanges(ev, daysBetween(evDay, target)));
          }
        } finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
        calendar.showToast(`Moved ${count} event(s) to ${label}`, { duration: 2500 });
      };
    }

    if (vis.showToday) dateTargets.copy.push({ label: 'Today', action: copyTo(vis.today, 'today') });
    if (vis.showTomorrow) dateTargets.copy.push({ label: 'Tomorrow', action: copyTo(vis.tomorrow, 'tomorrow') });
    if (vis.showSelected) dateTargets.copy.push({ label: 'Selected day', action: copyTo(vis.selectedDay, vis.selectedYMD) });
    dateTargets.copy.push({
      label: 'Choose date\u2026',
      action: async () => {
        const target = await promptDate('Copy events to date', new Date());
        if (!target) return;
        copyTo(target, toDateISO(target))();
      },
    });

    if (vis.showToday) dateTargets.move.push({ label: 'Today', action: moveTo(vis.today, 'today') });
    if (vis.showTomorrow) dateTargets.move.push({ label: 'Tomorrow', action: moveTo(vis.tomorrow, 'tomorrow') });
    if (vis.showSelected) dateTargets.move.push({ label: 'Selected day', action: moveTo(vis.selectedDay, vis.selectedYMD) });
    dateTargets.move.push({
      label: 'Choose date\u2026',
      action: async () => {
        const target = await promptDate('Move events to date', new Date());
        if (!target) return;
        moveTo(target, toDateISO(target))();
      },
    });
  }

  function pushDayDateTargets(dateTargets, vis, day) {
    function copyDayTo(target, label) {
      return async () => {
        const allEvents = calendar.getState('events');
        const src = eventsForDay(allEvents, day);
        if (src.length === 0) { calendar.showToast('No events on this day', { type: 'info', duration: 2000 }); return; }
        const delta = daysBetween(day, target);
        const dest = eventsForDay(allEvents, target);
        calendar.beginUndoGroup(`Copy day to ${label} (${src.length} event(s))`);
        try { await copyEvents(calendar, src, dest, delta); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
        calendar.showToast(`Copied ${src.length} event(s) to ${label}`, { duration: 2500 });
      };
    }

    function moveDayTo(target, label) {
      return async () => {
        const allEvents = calendar.getState('events');
        const src = eventsForDay(allEvents, day);
        if (src.length === 0) { calendar.showToast('No events on this day', { type: 'info', duration: 2000 }); return; }
        const delta = daysBetween(day, target);
        if (delta === 0) return;
        calendar.beginUndoGroup(`Move day to ${label} (${src.length} event(s))`);
        try { for (const ev of src) await calendar.updateEvent(ev.id, shiftChanges(ev, delta)); }
        finally { calendar.endUndoGroup(); }
        await calendar.reloadData();
        calendar.showToast(`Moved ${src.length} event(s) to ${label}`, { duration: 2500 });
      };
    }

    if (vis.showToday) dateTargets.copy.push({ label: 'Today', action: copyDayTo(vis.today, toDateISO(vis.today)) });
    if (vis.showTomorrow) dateTargets.copy.push({ label: 'Tomorrow', action: copyDayTo(vis.tomorrow, toDateISO(vis.tomorrow)) });
    if (vis.showSelected) dateTargets.copy.push({ label: 'Selected day', action: copyDayTo(vis.selectedDay, vis.selectedYMD) });
    dateTargets.copy.push({
      label: 'Choose date\u2026',
      action: async () => {
        const target = await promptDate('Copy day to date', day);
        if (!target) return;
        await copyDayTo(target, toDateISO(target))();
      },
    });

    if (vis.showToday) dateTargets.move.push({ label: 'Today', action: moveDayTo(vis.today, toDateISO(vis.today)) });
    if (vis.showTomorrow) dateTargets.move.push({ label: 'Tomorrow', action: moveDayTo(vis.tomorrow, toDateISO(vis.tomorrow)) });
    if (vis.showSelected) dateTargets.move.push({ label: 'Selected day', action: moveDayTo(vis.selectedDay, vis.selectedYMD) });
    dateTargets.move.push({
      label: 'Choose date\u2026',
      action: async () => {
        const target = await promptDate('Move day to date', day);
        if (!target) return;
        await moveDayTo(target, toDateISO(target))();
      },
    });
  }

  calendar.on('contextMenu:buildCopyMove', ({ context, event, day, multiSelectedIds, dateTargets }) => {
    if (context === 'event') {
      if (event?.extra_data?.storage) return;

      const eventDate = event.start ? new Date(event.start) : new Date();
      eventDate.setHours(0, 0, 0, 0);
      const vis = dateVisibility(eventDate);

      if (multiSelectedIds.size >= 2) {
        pushMultiDateTargets(dateTargets, vis, multiSelectedIds);
      } else {
        pushSingleDateTargets(dateTargets, vis, event, eventDate);
      }
    }

    if (context === 'day' && day) {
      const dayDate = new Date(day); dayDate.setHours(0, 0, 0, 0);
      const vis = dateVisibility(dayDate);
      pushDayDateTargets(dateTargets, vis, day);
    }
  });

  // -- Event context menu items --

  calendar.on('contextMenu:opening', ({ context, event, items }) => {
    if (context !== 'event') return;
    // Copy/Move targets are now in contextMenu:buildCopyMove — only Save as Template remains
    items.push({
      label: 'Save as Template\u2026',
      action: async () => {
        const name = await promptName('Save event as template');
        if (!name) return;
        const data = loadTemplates(calendar);
        data.templates.events.push({ name, data: stripMeta(event) });
        await saveTemplates(calendar, data);
        calendar.showToast(`Template "${name}" saved`, { type: 'success', duration: 2500 });
      },
    });
  });

  // -- Event dialog hamburger menu --

  calendar.on('eventDialog:hamburger', ({ event, items, closeDialog }) => {
    buildEventItems(event, items, { afterAction: closeDialog, flat: true });
  });

  // -- Day context menu items (guideline 14) --

  calendar.on('contextMenu:opening', async ({ context, day, items }) => {
    if (context !== 'day') return;

    // Copy/Move day targets are now in contextMenu:buildCopyMove — only Save as Template remains

    items.push({
      label: 'Save Day as Template\u2026',
      action: async () => {
        const allEvents = calendar.getState('events');
        const src = eventsForDay(allEvents, day);
        if (src.length === 0) {
          calendar.showToast('No events on this day to save', { type: 'info', duration: 2000 });
          return;
        }
        const name = await promptName('Save day as template');
        if (!name) return;
        const data = loadTemplates(calendar);
        data.templates.days.push({ name, events: src.map(stripMeta) });
        await saveTemplates(calendar, data);
        calendar.showToast(`Day template "${name}" saved`, { type: 'success', duration: 2500 });
      },
    });

    // Week actions -- only in week and month views (guideline 15)
    const view = calendar.getState('currentView');
    if (view === 'week' || view === 'month') {
      const wkStart = startOfWeek(day, calendar.getSettings('week_start_day'));
      items.push('separator');
      buildWeekItems(calendar, items, wkStart);
    }
  });

  // -- Week row context menu (month view -- guideline 15) --

  calendar.on('contextMenu:opening', ({ context, weekStart, items }) => {
    if (context !== 'week') return;
    buildWeekItems(calendar, items, weekStart);
  });
}
