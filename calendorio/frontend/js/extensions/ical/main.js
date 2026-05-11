/**
 * iCal Import/Export extension.
 *
 * Implements feature 4.1 from the roadmap:
 *   - Import .ics files via file picker or drag-and-drop
 *   - Export events to .ics via context menu, command palette, hamburger menu
 *   - Keyboard actions for import, export-selected, export-all
 *   - Search panel "Export results" button
 *   - CLI support (--import, --export) handled separately in utils/cli.js
 */

import { parseICS, parseRRule, parseDuration, parseTrigger, parseDTValue } from './parser.js';
import { generateICS } from './generator.js';
import { toDateISO, toLocalISO } from '../../util/date.js';
import { el } from '../../util/dom.js';
import { DEFINED_BY } from '../../shared/consts.js';
import { openModal } from '../../components/modal.js';

/** Return all events whose start falls on the given day. */
function eventsForDay(allEvents, day) {
  const ymd = toDateISO(day);
  return allEvents.filter(ev => ev.start && ev.start.slice(0, 10) === ymd);
}

/** Slugify a string for use in filenames. */
function slugify(str) {
  return (str || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

/** Read a file as text using FileReader. */
function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/** Trigger a file download using Blob + anchor pattern. */
function downloadICS(icsText, filename) {
  const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Dialogs ──────────────────────────────────────────────────────────────────

const CREATE_NEW_VALUE = '__create_new__';

/**
 * Prompt user to choose a calendar for import, with a "Create new calendar" option.
 * Resolves to calendar_id or null (cancelled).
 * If user picks "Create new", shows a name input inline.
 */
function promptCalendar(calendars, addCalendarFn) {
  return new Promise(resolve => {
    let resolved = false;

    const { modal, body, close } = openModal({
      title: 'Import to calendar',
      enterSubmits: false,
      onClose: () => { if (!resolved) resolve(null); },
    });

    const select = el('select', { class: 'input', style: { width: '100%' } }, [
      ...calendars.map(cal =>
        el('option', { value: cal.id, textContent: cal.path || cal.name })
      ),
      el('option', { value: CREATE_NEW_VALUE, textContent: '+ Create new calendar\u2026' }),
    ]);

    const nameInput = el('input', {
      type: 'text', class: 'input', placeholder: 'New calendar name',
      style: { width: '100%' },
    });
    const nameRow = el('div', { style: { display: 'none', marginTop: '8px' } }, [nameInput]);

    select.addEventListener('change', () => {
      nameRow.style.display = select.value === CREATE_NEW_VALUE ? '' : 'none';
      if (select.value === CREATE_NEW_VALUE) nameInput.focus();
    });

    body.appendChild(select);
    body.appendChild(nameRow);

    async function handleImport() {
      if (select.value === CREATE_NEW_VALUE) {
        const name = nameInput.value.trim();
        if (!name) { nameInput.focus(); return; }
        const newCal = await addCalendarFn({ name });
        resolved = true;
        close();
        resolve(newCal.id);
      } else {
        resolved = true;
        close();
        resolve(select.value);
      }
    }

    const onKey = e => {
      if (e.key === 'Enter') { e.preventDefault(); handleImport(); }
    };
    select.addEventListener('keydown', onKey);
    nameInput.addEventListener('keydown', onKey);

    modal.appendChild(el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
      el('button', { class: 'btn btn-primary', textContent: 'Import', onClick: handleImport }),
    ]));

    requestAnimationFrame(() => select.focus());
  });
}

/** Simple confirm dialog. Resolves to true/false. */
function promptConfirm(message) {
  return new Promise(resolve => {
    let resolved = false;

    const { modal, body, close } = openModal({
      title: 'Confirm',
      onClose: () => { if (!resolved) resolve(false); },
    });

    body.appendChild(el('p', { class: 'prompt-message', textContent: message }));

    modal.appendChild(el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
      el('button', { class: 'btn btn-primary', textContent: 'Continue', onClick: () => {
        resolved = true;
        close();
        resolve(true);
      }}),
    ]));
  });
}

/**
 * Conflict resolution dialog. Resolves to { action: 'new'|'old'|'both', remember: boolean } or null.
 * Same pattern as copy-helpers promptConflict but with "Remember for this import".
 */
function promptConflict(title, startStr) {
  return new Promise(resolve => {
    let resolved = false;

    const { modal, body, close } = openModal({
      title: 'Conflict',
      enterSubmits: false,
      onClose: () => { if (!resolved) resolve(null); },
    });

    body.appendChild(el('p', {
      class: 'prompt-message',
      textContent: `"${title}" at ${startStr} already exists. What should be done?`,
    }));

    const rememberCheck = el('input', { type: 'checkbox' });
    body.appendChild(el('label', { class: 'prompt-remember' }, [
      rememberCheck,
      document.createTextNode('Remember for this import'),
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

// ── Mapping ──────────────────────────────────────────────────────────────────

/** Convert a ParsedVEvent into a Calendorio event shape. */
function mapToCalendorioEvent(parsed, calendarId) {
  if (!parsed.dtstart) return null;

  const dt = parseDTValue(parsed.dtstart.value, parsed.dtstart.params);
  const event = {
    title:       parsed.summary || '',
    description: parsed.description || '',
    calendar_id: calendarId,
    all_day:     dt.allDay,
    start:       dt.isoString,
    location:    parsed.location || null,
    web_link:    parsed.url || null,
  };

  if (parsed.dtend) {
    const endDt = parseDTValue(parsed.dtend.value, parsed.dtend.params);
    event.end = endDt.isoString;
    event.duration_minutes = Math.round((new Date(event.end) - new Date(event.start)) / 60000);
    event.defined_by = DEFINED_BY.START_END;
  } else if (parsed.duration) {
    event.duration_minutes = parseDuration(parsed.duration);
    const endDate = new Date(new Date(event.start).getTime() + event.duration_minutes * 60000);
    event.end = toLocalISO(endDate);
    event.defined_by = DEFINED_BY.START_DURATION;
  } else {
    // Default: all-day → 1 day, timed → 1 hour
    event.duration_minutes = dt.allDay ? 1440 : 60;
    const endDate = new Date(new Date(event.start).getTime() + event.duration_minutes * 60000);
    event.end = toLocalISO(endDate);
    event.defined_by = DEFINED_BY.START_DURATION;
  }

  // Recurrence
  if (parsed.rrule) {
    event.recurrence = parseRRule(parsed.rrule);
    if (parsed.exdates.length) {
      event.recurrence.exceptions = parsed.exdates;
    }
  }

  // Reminders
  if (parsed.valarms.length > 0) {
    event.reminders = parsed.valarms.map(a => parseTrigger(a.trigger));
  }

  return event;
}

// ── Activate ─────────────────────────────────────────────────────────────────

export function activate(calendar) {
  const log = calendar.createLogger('ical');

  // ── Extension setting ──

  calendar.registerSettings('iCal Import/Export', [
    { key: 'import_confirm', label: 'Confirm before importing', type: 'checkbox', default: true },
  ]);

  // ── Hidden file input for import ──

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.ics,.ical';
  fileInput.style.display = 'none';
  document.body.appendChild(fileInput);

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    fileInput.value = '';  // reset for next use
    try {
      const text = await readFileAsText(file);
      await doImport(text, file.name);
    } catch (err) {
      log.error('Import failed:', err);
      calendar.showToast('Import failed: ' + err.message, { type: 'error', duration: 4000 });
    }
  });

  // ── Import flow ──

  async function doImport(icsText, filename) {
    const parsed = parseICS(icsText);
    if (parsed.length === 0) {
      calendar.showToast('No events found in file', { type: 'info', duration: 3000 });
      return;
    }

    // Confirmation prompt (if setting enabled)
    if (calendar.getExtensionSetting('import_confirm', true)) {
      const confirmed = await promptConfirm(
        `About to import ${parsed.length} event${parsed.length === 1 ? '' : 's'} from "${filename}". Continue?`,
      );
      if (!confirmed) return;
    }

    // Prompt for target calendar (with "create new" option)
    const calendars = calendar.getState('calendars') || [];
    if (calendars.length === 0) {
      calendar.showToast('No calendars available', { type: 'error', duration: 3000 });
      return;
    }
    const calendarId = await promptCalendar(calendars, (overrides) => calendar.addCalendar(overrides));
    if (!calendarId) return;  // cancelled

    // Map to Calendorio events
    const mapped = parsed.map(p => mapToCalendorioEvent(p, calendarId)).filter(Boolean);
    if (mapped.length === 0) {
      calendar.showToast('No valid events to import', { type: 'info', duration: 3000 });
      return;
    }

    // Build conflict lookup: title + start (to minute) → existing event
    const existing = calendar.getState('events') || [];
    const existingByKey = new Map();
    for (const ev of existing) {
      if (ev.title && ev.start) {
        existingByKey.set(`${ev.title}|${ev.start.slice(0, 16)}`, ev);
      }
    }

    // Import with conflict resolution
    let importedCount = 0;
    let rememberedAction = null;

    calendar.beginUndoGroup(`Import ${mapped.length} event(s) from ${filename}`);
    try {
      for (const ev of mapped) {
        const key = `${ev.title}|${ev.start?.slice(0, 16)}`;
        const conflict = existingByKey.get(key);

        if (conflict) {
          let action;
          if (rememberedAction) {
            action = rememberedAction;
          } else {
            const res = await promptConflict(ev.title, ev.start?.slice(0, 16) || '');
            if (!res) break;
            if (res.remember) rememberedAction = res.action;
            action = res.action;
          }

          if (action === 'old') continue;
          if (action === 'new') {
            await calendar.deleteEvent(conflict.id);
          }
          // 'both' or 'new' after deletion: fall through and add
        }

        await calendar.addEvent(ev);
        importedCount++;
      }
    } finally {
      calendar.endUndoGroup();
    }

    await calendar.reloadData();
    calendar.showToast(
      `Imported ${importedCount} event(s) from ${filename}`,
      { type: 'success', duration: 3000 },
    );
  }

  // ── Export helpers ──

  function exportEvents(events, filename) {
    if (!events.length) {
      calendar.showToast('No events to export', { type: 'info', duration: 2000 });
      return;
    }
    const icsText = generateICS(events);
    downloadICS(icsText, filename);
    calendar.showToast(`Exported ${events.length} event(s)`, { type: 'success', duration: 2500 });
  }

  function exportSingle(event) {
    exportEvents([event], `event-${slugify(event.title)}.ics`);
  }

  function exportDay(day) {
    const allEvents = calendar.getState('events') || [];
    const dayEvents = eventsForDay(allEvents, day);
    exportEvents(dayEvents, `calendorio-${toDateISO(day)}.ics`);
  }

  function exportSelected() {
    const ids = calendar.getMultiSelectedIds();
    if (!ids || ids.size === 0) {
      // Fall back to single selected event
      const sel = calendar.getSelectedEvent();
      if (sel) { exportSingle(sel); return; }
      calendar.showToast('No events selected', { type: 'info', duration: 2000 });
      return;
    }
    const allEvents = calendar.getState('events') || [];
    const selected = allEvents.filter(e => ids.has(e.id));
    exportEvents(selected, 'calendorio-selected.ics');
  }

  function exportAll() {
    const allEvents = calendar.getState('events') || [];
    exportEvents(allEvents, 'calendorio-export.ics');
  }

  function exportSearchResults() {
    // Select all search results, then export the selection
    calendar.fireAction('event.select-all-results');
    const ids = calendar.getMultiSelectedIds();
    if (!ids || ids.size === 0) {
      calendar.showToast('No search results to export', { type: 'info', duration: 2000 });
      return;
    }
    const allEvents = calendar.getState('events') || [];
    const selected = allEvents.filter(e => ids.has(e.id));
    exportEvents(selected, 'calendorio-search.ics');
  }

  // ── Keyboard actions ──

  calendar.registerAction('ical.import', {
    name: 'Import .ics file',
    category: 'Import/Export',
    description: 'Open a file picker to import events from an .ics file',
    zone: ['global'],
    defaults: [],
    handler: () => fileInput.click(),
  });

  calendar.registerAction('ical.export-selected', {
    name: 'Export selected events to .ics',
    category: 'Import/Export',
    description: 'Export the currently selected event(s) to an .ics file',
    zone: ['global'],
    defaults: [],
    handler: () => exportSelected(),
  });

  calendar.registerAction('ical.export-all', {
    name: 'Export all events to .ics',
    category: 'Import/Export',
    description: 'Export all calendar events to a single .ics file',
    zone: ['global'],
    defaults: [],
    handler: () => exportAll(),
  });

  // ── Context menu: day export ──

  calendar.on('contextMenu:opening', ({ context, day, items }) => {
    if (context !== 'day') return;
    items.push({
      label: 'Export day to .ics',
      action: () => exportDay(day),
    });
  });

  // ── Event dialog hamburger menu ──

  calendar.on('eventDialog:hamburger', ({ event, items }) => {
    items.push({
      label: 'Export to .ics',
      action: () => exportSingle(event),
    });
  });

  // ── Search panel export button ──

  const searchPanel = document.querySelector('.search-panel');
  if (searchPanel) {
    const selectAllBtn = searchPanel.querySelector('.search-select-all-btn');
    const exportBtn = document.createElement('button');
    exportBtn.className = 'btn btn-sm search-export-btn';
    exportBtn.textContent = 'Export Results to .ics';
    exportBtn.title = 'Export all search results as an .ics file';
    exportBtn.style.display = 'none';
    exportBtn.addEventListener('click', () => exportSearchResults());

    // Insert after the Select All button
    if (selectAllBtn) selectAllBtn.after(exportBtn);
    else searchPanel.appendChild(exportBtn);

    // Show/hide based on whether search results exist
    const observer = new MutationObserver(() => {
      const hasResults = searchPanel.querySelector('.search-results .search-result-item') !== null;
      exportBtn.style.display = hasResults ? '' : 'none';
    });
    const resultsList = searchPanel.querySelector('.search-results');
    if (resultsList) {
      observer.observe(resultsList, { childList: true, subtree: true });
    }
  }

  // ── Drag-and-drop import ──

  const style = document.createElement('style');
  style.textContent = `
    .ical-drop-target {
      outline: 2px dashed var(--color-primary, #4a9eff);
      outline-offset: -4px;
    }
  `;
  document.head.appendChild(style);

  const container = document.getElementById('calendar-container');
  if (container) {
    let dragCounter = 0;

    container.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragCounter++;
      container.classList.add('ical-drop-target');
    });

    container.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });

    container.addEventListener('dragleave', () => {
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        container.classList.remove('ical-drop-target');
      }
    });

    container.addEventListener('drop', async (e) => {
      e.preventDefault();
      dragCounter = 0;
      container.classList.remove('ical-drop-target');

      const file = [...(e.dataTransfer?.files || [])].find(
        f => f.name.endsWith('.ics') || f.name.endsWith('.ical'),
      );
      if (!file) return;

      try {
        const text = await readFileAsText(file);
        await doImport(text, file.name);
      } catch (err) {
        log.error('Drag-drop import failed:', err);
        calendar.showToast('Import failed: ' + err.message, { type: 'error', duration: 4000 });
      }
    });
  }
}
