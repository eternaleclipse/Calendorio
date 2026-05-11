/**
 * Shared helpers for copying/moving events between days and resolving conflicts.
 * Used by templates.js, storage_area.js, and potentially other extensions.
 */

import { toDateISO, toLocalISO } from './date.js';
import { createDatePicker } from '../components/date-picker.js';

// ── Dialog factory ────────────────────────────────────────────────────────────

/** Minimal floating dialog helper — returns a { el, open, close } object. */
export function makeDialog() {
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

// ── Prompts ───────────────────────────────────────────────────────────────────

/** Prompt for a text value. Resolves to a trimmed string or null (cancelled). */
export function promptInput(title, { okLabel = 'OK', placeholder = '', defaultValue = '' } = {}) {
  return new Promise(resolve => {
    const d = makeDialog();

    const h = document.createElement('h3');
    h.textContent = title;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'input prompt-input';
    input.placeholder = placeholder;
    input.value = defaultValue;

    const row = document.createElement('div');
    row.className = 'prompt-actions';
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.className = 'btn';
    const ok = document.createElement('button');
    ok.textContent = okLabel;
    ok.className = 'btn btn-primary';

    const finish = (v) => { d.close(); resolve(v); };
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
    if (defaultValue) input.select(); else input.focus();
  });
}

/** Prompt for a date. Resolves to a Date or null (cancelled). */
export function promptDate(title, defaultDate = new Date()) {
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

/**
 * Conflict resolution dialog.
 * Resolves to { action: 'new'|'old'|'both', remember: boolean }.
 */
export function promptConflict(title, targetLabel) {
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

// ── Copy logic ───────────────────────────────────────────────────────────────

/**
 * Copy a list of source events to a target day/week, applying a day delta.
 * Runs a conflict check against destEvents (events already on the target).
 */
export async function copyEvents(calendar, sourceEvents, destEvents, delta) {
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
        for (const existing of destEvents.filter(e => e.title === ev.title)) {
          await calendar.deleteEvent(existing.id);
        }
      }
    }

    await calendar.addEvent(shifted);
  }
}

// ── Event manipulation helpers ────────────────────────────────────────────────

/** Strip id and timestamps from an event, leaving only the data fields. */
export function stripMeta({ id, created_at, updated_at, deleted_at, ...rest }) {
  return rest;
}

/** Shift an event's start/end by daysDelta days. Returns a new object. */
export function shiftEvent(event, daysDelta) {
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

/** Compute start/end changes to shift an event by daysDelta days (for updateEvent). */
export function shiftChanges(event, daysDelta) {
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

/** Days between two Date objects (date parts only). */
export function daysBetween(from, to) {
  const a = new Date(from); a.setHours(0, 0, 0, 0);
  const b = new Date(to);   b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / 86400000);
}

