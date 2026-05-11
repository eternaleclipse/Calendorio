/**
 * Shared helpers for copying/moving events between days and resolving conflicts.
 * Used by templates.js, storage_area.js, and potentially other extensions.
 */

import { toDateISO, toLocalISO } from './date.js';
import { el } from './dom.js';
import { createDatePicker } from '../components/date-picker.js';
import { openModal } from '../components/modal.js';

// ── Prompts ───────────────────────────────────────────────────────────────────

/** Prompt for a text value. Resolves to a trimmed string or null (cancelled). */
export function promptInput(title, { okLabel = 'OK', placeholder = '', defaultValue = '' } = {}) {
  return new Promise(resolve => {
    let resolved = false;

    const { modal, body, close } = openModal({
      title,
      enterSubmits: false,
      onClose: () => { if (!resolved) resolve(null); },
    });

    const input = el('input', {
      type: 'text',
      class: 'input prompt-input',
      placeholder,
      value: defaultValue,
      autocomplete: 'off',
    });
    body.appendChild(input);

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const v = input.value.trim();
        if (!v) return;
        resolved = true;
        close();
        resolve(v);
      }
    });

    modal.appendChild(el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
      el('button', { class: 'btn btn-primary', textContent: okLabel, onClick: () => {
        const v = input.value.trim();
        if (!v) return;
        resolved = true;
        close();
        resolve(v);
      }}),
    ]));

    requestAnimationFrame(() => { if (defaultValue) input.select(); else input.focus(); });
  });
}

/** Prompt for a date. Resolves to a Date or null (cancelled). */
export function promptDate(title, defaultDate = new Date()) {
  return new Promise(resolve => {
    let resolved = false;

    const { modal, body, close } = openModal({
      title,
      enterSubmits: false,
      onClose: () => { if (!resolved) resolve(null); },
    });

    let selectedDate = new Date(defaultDate);
    const picker = createDatePicker({
      value: defaultDate,
      onChange: (date) => { selectedDate = date; },
    });
    body.appendChild(picker);

    picker.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        resolved = true;
        close();
        resolve(selectedDate);
      }
    });

    modal.appendChild(el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
      el('button', { class: 'btn btn-primary', textContent: 'OK', onClick: () => {
        resolved = true;
        close();
        resolve(selectedDate);
      }}),
    ]));

    requestAnimationFrame(() => picker.focus());
  });
}

/**
 * Conflict resolution dialog.
 * Resolves to { action: 'new'|'old'|'both', remember: boolean } or null (cancelled).
 */
export function promptConflict(title, targetLabel) {
  return new Promise(resolve => {
    let resolved = false;

    const { modal, body, close } = openModal({
      title: 'Conflict',
      enterSubmits: false,
      onClose: () => { if (!resolved) resolve(null); },
    });

    body.appendChild(el('p', {
      class: 'prompt-message',
      textContent: `"${title}" already exists on ${targetLabel}. What should be done?`,
    }));

    const rememberCheck = el('input', { type: 'checkbox' });
    body.appendChild(el('label', { class: 'prompt-remember' }, [
      rememberCheck,
      document.createTextNode('Remember for this copy'),
    ]));

    const finish = (action) => {
      resolved = true;
      close();
      resolve({ action, remember: rememberCheck.checked });
    };

    modal.appendChild(el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn', textContent: 'Keep both', onClick: () => finish('both') }),
      el('button', { class: 'btn', textContent: 'Keep old', onClick: () => finish('old') }),
      el('button', { class: 'btn', textContent: 'Keep new', onClick: () => finish('new') }),
    ]));

    requestAnimationFrame(() => modal.querySelector('.modal-actions button')?.focus());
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
        if (!res) break;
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

