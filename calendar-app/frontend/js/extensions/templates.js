/**
 * Templates extension.
 *
 * Implements guidelines 13, 14, 15:
 *
 * 13. Event right-click actions:
 *   - "Copy to Tomorrow"     — duplicate event shifted +1 day (no dialog)
 *   - "Copy to Another Date" — prompt for target date, open event dialog pre-filled
 *   - "Save as Template"     — prompt for name, save to templates.json
 *
 * 14. Day right-click actions (all views):
 *   - "Copy to Tomorrow"     — copy all events on the day to the next day
 *   - "Copy to Another Date" — prompt for target date, copy all events there
 *   - "Save Day as Template" — prompt for name, save to templates.json
 *
 * 15. Week right-click actions (week / month views only — added to day menu):
 *   - "Copy to Next Week"    — copy all events in the week to the following week
 *   - "Copy to Another Week" — prompt for target date, copy all events in that week
 *   - "Save Week as Template"— prompt for name, save to templates.json
 *
 * Conflict check: when copying to a day/week that already has events with the
 * same title, a dialog asks: Keep new / Keep old / Keep both, with an optional
 * "remember for this copy" checkbox.
 *
 * Template storage: templates.json  { templates: { events: [], days: [], weeks: [] } }
 */

import { addDays, startOfWeek, toDateISO, toLocalISO, getDateFormat, formatDateByFormat, parseDateByFormat } from '../util/date.js';
import { createDatePicker } from '../components/date-picker.js';

const TEMPLATES_FILE = 'templates.json';

// ── Helpers ────────────────────────────────────────────────────────────────

function loadTemplates(calendar) {
  return calendar.readDataFile(TEMPLATES_FILE) ?? { templates: { events: [], days: [], weeks: [] } };
}

async function saveTemplates(calendar, data) {
  await calendar.writeDataFile(TEMPLATES_FILE, data);
}

/** Strip id and timestamps from an event, leaving only the data fields. */
function stripMeta({ id, created_at, updated_at, deleted_at, ...rest }) {
  return rest;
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

/** Shift an event's start/end by daysDelta days. */
function shiftEvent(event, daysDelta) {
  const result = { ...event };
  if (result.start) {
    const d = new Date(result.start);
    d.setDate(d.getDate() + daysDelta);
    result.start = toLocalISO(d);
  }
  if (result.end) {
    const d = new Date(result.end);
    d.setDate(d.getDate() + daysDelta);
    result.end = toLocalISO(d);
  }
  return result;
}

/** Days between two Date objects (date parts only). */
function daysBetween(from, to) {
  const a = new Date(from); a.setHours(0, 0, 0, 0);
  const b = new Date(to);   b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / 86400000);
}

// ── Dialogs ────────────────────────────────────────────────────────────────

/** Minimal floating dialog helper — returns a { el, close } object. */
function makeDialog() {
  const overlay = document.createElement('div');
  overlay.className = 'prompt-overlay';

  const box = document.createElement('div');
  box.className = 'prompt-dialog';

  overlay.appendChild(box);

  return {
    el: box,
    overlay,
    open() { document.body.appendChild(overlay); },
    close() { document.body.removeChild(overlay); },
  };
}

/** Prompt for a date. Resolves to a Date or null (cancelled). */
function promptDate(title, defaultDate = new Date()) {
  return new Promise(resolve => {
    const d = makeDialog();

    const h = document.createElement('h3');
    h.textContent = title;

    let selectedDate = new Date(defaultDate);
    const picker = createDatePicker({
      value: defaultDate,
      onChange: (date) => { selectedDate = date; },
    });

    const row = document.createElement('div');
    row.className = 'prompt-actions';

    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.className = 'btn';
    const ok = document.createElement('button');
    ok.textContent = 'OK';
    ok.className = 'btn btn-primary';

    const finish = (result) => { d.close(); resolve(result); };
    cancel.addEventListener('click', () => finish(null));
    ok.addEventListener('click', () => finish(selectedDate));
    picker.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); ok.click(); }
      if (e.key === 'Escape') { e.preventDefault(); cancel.click(); }
    });

    row.appendChild(cancel);
    row.appendChild(ok);
    d.el.appendChild(h);
    d.el.appendChild(picker);
    d.el.appendChild(row);
    d.open();
    picker.focus();
  });
}

/** Prompt for a template name. Resolves to string or null (cancelled). */
function promptName(title) {
  return new Promise(resolve => {
    const d = makeDialog();

    const h = document.createElement('h3');
    h.textContent = title;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'input prompt-input';
    input.placeholder = 'Template name';

    const row = document.createElement('div');
    row.className = 'prompt-actions';

    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.className = 'btn';
    const ok = document.createElement('button');
    ok.textContent = 'Save';
    ok.className = 'btn btn-primary';

    const finish = (result) => { d.close(); resolve(result); };
    cancel.addEventListener('click', () => finish(null));
    ok.addEventListener('click', () => {
      const v = input.value.trim();
      if (!v) return;
      finish(v);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') ok.click();
      if (e.key === 'Escape') cancel.click();
    });

    row.appendChild(cancel);
    row.appendChild(ok);
    d.el.appendChild(h);
    d.el.appendChild(input);
    d.el.appendChild(row);
    d.open();
    input.focus();
  });
}

/**
 * Conflict resolution dialog.
 * Resolves to { action: 'new'|'old'|'both', remember: boolean }.
 */
function promptConflict(title, targetLabel) {
  return new Promise(resolve => {
    const d = makeDialog();

    const msg = document.createElement('p');
    msg.className = 'prompt-message';
    msg.textContent =
      `"${title}" already exists on ${targetLabel}. What should be done?`;

    const rememberLabel = document.createElement('label');
    rememberLabel.className = 'prompt-remember';
    const rememberCheck = document.createElement('input');
    rememberCheck.type = 'checkbox';
    rememberLabel.appendChild(rememberCheck);
    rememberLabel.appendChild(document.createTextNode('Remember for this copy'));

    const row = document.createElement('div');
    row.className = 'prompt-actions';

    const finish = (action) => {
      d.close();
      resolve({ action, remember: rememberCheck.checked });
    };

    const both = document.createElement('button');
    both.textContent = 'Keep both';
    both.className = 'btn';
    const old = document.createElement('button');
    old.textContent = 'Keep old';
    old.className = 'btn';
    const newB = document.createElement('button');
    newB.textContent = 'Keep new';
    newB.className = 'btn';
    both.addEventListener('click', () => finish('both'));
    old.addEventListener('click',  () => finish('old'));
    newB.addEventListener('click', () => finish('new'));

    row.appendChild(both);
    row.appendChild(old);
    row.appendChild(newB);
    d.el.appendChild(msg);
    d.el.appendChild(rememberLabel);
    d.el.appendChild(row);
    d.open();
    both.focus();
  });
}

// ── Move helpers ──────────────────────────────────────────────────────────

/** Compute start/end changes to shift an event by daysDelta days. */
function shiftChanges(event, daysDelta) {
  const changes = {};
  if (event.start) {
    const d = new Date(event.start);
    d.setDate(d.getDate() + daysDelta);
    changes.start = toLocalISO(d);
  }
  if (event.end) {
    const d = new Date(event.end);
    d.setDate(d.getDate() + daysDelta);
    changes.end = toLocalISO(d);
  }
  return changes;
}

// ── Copy logic ─────────────────────────────────────────────────────────────

/**
 * Copy a list of source events to a target day/week, applying a day delta.
 * Runs a conflict check against destEvents (events already on the target).
 */
async function copyEvents(calendar, sourceEvents, destEvents, delta) {
  const destTitles = new Set(destEvents.map(e => e.title));
  let rememberedAction = null;

  for (const ev of sourceEvents) {
    const shifted = shiftEvent(stripMeta(ev), delta);

    if (destTitles.has(ev.title)) {
      let action;
      if (rememberedAction) {
        action = rememberedAction;
      } else {
        const target = new Date(ev.start);
        target.setDate(target.getDate() + delta);
        const res = await promptConflict(ev.title, toDateISO(target));
        if (res.remember) rememberedAction = res.action;
        action = res.action;
      }

      if (action === 'old') continue;
      if (action === 'new') {
        // Remove existing events on the target with the same title
        for (const existing of destEvents.filter(e => e.title === ev.title)) {
          await calendar.deleteEvent(existing.id);
        }
      }
      // 'both' or 'new' after removal: fall through and add
    }

    await calendar.addEvent(shifted);
  }
}

// ── Week items (shared by day-context and week-context handlers) ──────────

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
        const delta = daysBetween(wkStart, startOfWeek(target, calendar.getSettings('week_start_day', 0)));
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
        const delta = daysBetween(wkStart, startOfWeek(target, calendar.getSettings('week_start_day', 0)));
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

// ── Activate ───────────────────────────────────────────────────────────────

export const dependencies = ['context_menu', 'undo'];

export function activate(calendar) {

  // ── Shared event items builder (used by context menu and dialog hamburger) ──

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

  // ── Event context menu items (guideline 13) ──

  calendar.on('contextMenu:opening', ({ context, event, items }) => {
    if (context !== 'event') return;
    items.push('separator');

    const multiSelectedIds = calendar.getMultiSelectedIds();
    if (multiSelectedIds.size >= 2) {
      const count = multiSelectedIds.size;
      items.push({ label: `Copy / Move ${count}\u2026`, children: [
        {
          label: `Copy ${count} to Tomorrow`,
          action: async () => {
            const allEvents = calendar.getState('events');
            const selected = allEvents.filter(e => multiSelectedIds.has(e.id));
            const destEvents = eventsForDay(allEvents, addDays(new Date(), 1));
            calendar.beginUndoGroup(`Copy ${count} events to tomorrow`);
            try {
              await copyEvents(calendar, selected, destEvents, 1);
            } finally {
              calendar.endUndoGroup();
            }
            await calendar.reloadData();
            calendar.showToast(`Copied ${count} event(s) to tomorrow`, { duration: 2500 });
          },
        },
        {
          label: `Copy ${count} to Another Date\u2026`,
          action: async () => {
            const target = await promptDate('Copy events to date', new Date());
            if (!target) return;
            const allEvents = calendar.getState('events');
            const selected = allEvents.filter(e => multiSelectedIds.has(e.id));
            calendar.beginUndoGroup(`Copy ${count} events to ${toDateISO(target)}`);
            try {
              for (const ev of selected) {
                const evDay = new Date(ev.start); evDay.setHours(0, 0, 0, 0);
                const delta = daysBetween(evDay, target);
                const shifted = shiftEvent(stripMeta(ev), delta);
                await calendar.addEvent(shifted);
              }
            } finally {
              calendar.endUndoGroup();
            }
            await calendar.reloadData();
            calendar.showToast(`Copied ${count} event(s) to ${toDateISO(target)}`, { duration: 2500 });
          },
        },
        'separator',
        {
          label: `Move ${count} to Tomorrow`,
          action: async () => {
            await calendar.forEachSelected(async (ev) => {
              await calendar.updateEvent(ev.id, shiftChanges(ev, 1));
            }, `Move ${count} events to tomorrow`);
            await calendar.reloadData();
            calendar.showToast(`Moved ${count} event(s) to tomorrow`, { duration: 2500 });
          },
        },
        {
          label: `Move ${count} to Another Date\u2026`,
          action: async () => {
            const target = await promptDate('Move events to date', new Date());
            if (!target) return;
            const allEvents = calendar.getState('events');
            const selected = allEvents.filter(e => multiSelectedIds.has(e.id));
            calendar.beginUndoGroup(`Move ${count} events to ${toDateISO(target)}`);
            try {
              for (const ev of selected) {
                const evDay = new Date(ev.start); evDay.setHours(0, 0, 0, 0);
                const delta = daysBetween(evDay, target);
                await calendar.updateEvent(ev.id, shiftChanges(ev, delta));
              }
            } finally {
              calendar.endUndoGroup();
            }
            await calendar.reloadData();
            calendar.showToast(`Moved ${count} event(s) to ${toDateISO(target)}`, { duration: 2500 });
          },
        },
      ] });
    } else {
      buildEventItems(event, items);
    }
  });

  // ── Event dialog hamburger menu ──

  calendar.on('eventDialog:hamburger', ({ event, items, closeDialog }) => {
    buildEventItems(event, items, { afterAction: closeDialog, flat: true });
  });

  // ── Day context menu items (guideline 14) ──

  calendar.on('contextMenu:opening', async ({ context, day, items }) => {
    if (context !== 'day') return;

    const tomorrow = addDays(day, 1);

    items.push({ label: 'Copy / Move Day\u2026', children: [
      {
        label: 'Copy Day to Tomorrow',
        action: async () => {
          const allEvents = calendar.getState('events');
          const src = eventsForDay(allEvents, day);
          if (src.length === 0) { calendar.showToast('No events on this day', { type: 'info', duration: 2000 }); return; }
          const dest = eventsForDay(allEvents, tomorrow);
          calendar.beginUndoGroup(`Copy day to ${toDateISO(tomorrow)} (${src.length} event(s))`);
          try { await copyEvents(calendar, src, dest, 1); }
          finally { calendar.endUndoGroup(); }
          await calendar.reloadData();
          calendar.showToast(`Copied ${src.length} event(s) to ${toDateISO(tomorrow)}`, { duration: 2500 });
        },
      },
      {
        label: 'Copy Day to Another Date\u2026',
        action: async () => {
          const target = await promptDate('Copy day to date', day);
          if (!target) return;
          const delta = daysBetween(day, target);
          if (delta === 0) return;
          const allEvents = calendar.getState('events');
          const src = eventsForDay(allEvents, day);
          if (src.length === 0) { calendar.showToast('No events on this day', { type: 'info', duration: 2000 }); return; }
          const dest = eventsForDay(allEvents, target);
          calendar.beginUndoGroup(`Copy day to ${toDateISO(target)} (${src.length} event(s))`);
          try { await copyEvents(calendar, src, dest, delta); }
          finally { calendar.endUndoGroup(); }
          await calendar.reloadData();
          calendar.showToast(`Copied ${src.length} event(s) to ${toDateISO(target)}`, { duration: 2500 });
        },
      },
      'separator',
      {
        label: 'Move Day to Tomorrow',
        action: async () => {
          const allEvents = calendar.getState('events');
          const src = eventsForDay(allEvents, day);
          if (src.length === 0) { calendar.showToast('No events on this day', { type: 'info', duration: 2000 }); return; }
          calendar.beginUndoGroup(`Move day to ${toDateISO(tomorrow)} (${src.length} event(s))`);
          try { for (const ev of src) await calendar.updateEvent(ev.id, shiftChanges(ev, 1)); }
          finally { calendar.endUndoGroup(); }
          await calendar.reloadData();
          calendar.showToast(`Moved ${src.length} event(s) to ${toDateISO(tomorrow)}`, { duration: 2500 });
        },
      },
      {
        label: 'Move Day to Another Date\u2026',
        action: async () => {
          const target = await promptDate('Move day to date', day);
          if (!target) return;
          const delta = daysBetween(day, target);
          if (delta === 0) return;
          const allEvents = calendar.getState('events');
          const src = eventsForDay(allEvents, day);
          if (src.length === 0) { calendar.showToast('No events on this day', { type: 'info', duration: 2000 }); return; }
          calendar.beginUndoGroup(`Move day to ${toDateISO(target)} (${src.length} event(s))`);
          try { for (const ev of src) await calendar.updateEvent(ev.id, shiftChanges(ev, delta)); }
          finally { calendar.endUndoGroup(); }
          await calendar.reloadData();
          calendar.showToast(`Moved ${src.length} event(s) to ${toDateISO(target)}`, { duration: 2500 });
        },
      },
    ] });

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

    // Week actions — only in week and month views (guideline 15)
    const view = calendar.getState('currentView');
    if (view === 'week' || view === 'month') {
      const wkStart = startOfWeek(day, calendar.getSettings('week_start_day', 0));
      items.push('separator');
      buildWeekItems(calendar, items, wkStart);
    }
  });

  // ── Week row context menu (month view — guideline 15) ──

  calendar.on('contextMenu:opening', ({ context, weekStart, items }) => {
    if (context !== 'week') return;
    buildWeekItems(calendar, items, weekStart);
  });
}
