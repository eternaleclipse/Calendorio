import { el, clearChildren } from '../../util/dom.js';
import { get, getSettings, getExpandedEvents, isCalendarVisible } from '../../state.js';
import { resolveEventColor } from '../../util/calendar-resolvers.js';
import { formatTime, toDateISO, isToday, formatDateByFormat } from '../../util/date.js';
import { getDateFormat } from '../../util/date-format.js';
import { fuzzyMatch, fuzzyScore, highlightFuzzy } from '../../util/fuzzy.js';
import { getTextDir } from '../../util/rtl.js';
import { createNavigableList } from '../../components/navigable-list.js';

/**
 * Create the search panel for the sidebar.
 *
 * Features:
 *   - Fuzzy search (default ON) with toggle
 *   - Regex search with toggle (mutually exclusive with fuzzy)
 *   - Search scope: title / description / date / calendar name
 *   - Results sorted by proximity to now (closest future first, then past)
 *   - Keyboard navigation: ↑/↓ to move, Enter to jump to event
 *   - Ctrl+F focuses the search input when the sidebar is visible
 *
 * @param {HTMLElement} container - element to render into
 * @param {Object} callbacks - { onEventClick, onSearchChange }
 * @returns {{ focus, focusRegex, clear, update, focusFuzzy }}
 */
export function createSearchPanel(container, callbacks = {}) {
  let query = '';
  let useFuzzy = true;
  let useRegex = false;
  // Search scope flags — default to searching everything
  let scopeTitle = true;
  let scopeDesc = true;
  let scopeDate = true;
  let scopeCal = true;
  let scopeTrash = false;

  // Date range filter
  let dateRangeEnabled = false;
  let dateRangeDays = getSettings('search_date_range_days');

  // Checkbox element references for programmatic toggling (Ctrl+K chord)
  const scopeCheckboxes = {};
  // Dynamic scopes registered by extensions (key -> { active, setter })
  const dynamicScopes = {};

  let results = [];

  const wrapper = el('div', { class: 'search-panel' });

  // ── Header ──
  const header = el('div', { class: 'search-panel-header' }, [
    el('h3', { textContent: 'Search' }),
  ]);
  wrapper.appendChild(header);

  // ── Input row ──
  const inputRow = el('div', { class: 'search-input-row' });
  const input = el('input', {
    type: 'text',
    class: 'search-input',
    placeholder: 'Search events… (Ctrl+F)',
    autocomplete: 'off',
  });

  // Search mode buttons (fuzzy / exact / regex)
  const fuzzyBtn = el('button', {
    class: 'btn search-mode-btn active',
    textContent: '~',
    title: 'Fuzzy search (default)',
    type: 'button',
  });
  const exactBtn = el('button', {
    class: 'btn search-mode-btn',
    textContent: '=',
    title: 'Exact substring match',
    type: 'button',
  });
  const regexBtn = el('button', {
    class: 'btn search-mode-btn',
    textContent: '.*',
    title: 'Regex search',
    type: 'button',
  });

  inputRow.appendChild(input);
  inputRow.appendChild(fuzzyBtn);
  inputRow.appendChild(exactBtn);
  inputRow.appendChild(regexBtn);
  wrapper.appendChild(inputRow);

  // ── Scope checkboxes ──
  const scopeRow = el('div', { class: 'search-scope-row' });

  function makeScope(key, htmlLabel, getter, setter, hoverText) {
    const id = `scope-${key}`;
    const cb = el('input', { type: 'checkbox', id });
    cb.checked = getter();
    cb.addEventListener('change', () => { setter(cb.checked); performSearch(); });
    const lbl = el('label', { for: id });
    // Turn "T[r]ash" markup into "Trash" with the mnemonic letter styled.
    lbl.innerHTML = htmlLabel.replace(/\[([^\]])\]/g, '<span class="key-hint">$1</span>');
    if (hoverText) lbl.title = hoverText;
    const wrap = el('span', { class: 'scope-item' }, [cb, lbl]);
    scopeCheckboxes[key] = cb;
    return wrap;
  }

  scopeRow.appendChild(makeScope('title', '[T]itle', () => scopeTitle, v => { scopeTitle = v; }, 'Toggle title search (Ctrl+B, T)'));
  scopeRow.appendChild(makeScope('desc', 'De[s]c', () => scopeDesc, v => { scopeDesc = v; }, 'Toggle description search (Ctrl+B, S)'));
  scopeRow.appendChild(makeScope('date', '[D]ate', () => scopeDate, v => { scopeDate = v; }, 'Toggle date search (Ctrl+B, D)'));
  scopeRow.appendChild(makeScope('cal', '[C]al', () => scopeCal, v => { scopeCal = v; }, 'Toggle calendar name search (Ctrl+B, C)'));
  scopeRow.appendChild(makeScope('trash', 'T[r]ash', () => scopeTrash, v => { scopeTrash = v; }, 'Include deleted events in search (Ctrl+B, R)'));
  wrapper.appendChild(scopeRow);

  // ── Date range row ──
  const dateRangeRow = el('div', { class: 'search-date-range-row' });

  const dateRangeCheck = el('input', { type: 'checkbox', id: 'search-date-range-toggle' });
  dateRangeCheck.checked = dateRangeEnabled;
  const dateRangeLabel = el('label', { for: 'search-date-range-toggle', textContent: 'today ±' });

  const dateRangeDaysInput = el('input', {
    type: 'text',
    class: 'search-date-range-input',
    value: String(dateRangeDays),
    inputmode: 'numeric',
    title: 'Days around today (↑/↓ to adjust)',
  });

  const dateRangeInner = el('span', { class: 'search-date-range-value' }, [dateRangeLabel, dateRangeDaysInput]);
  dateRangeRow.appendChild(dateRangeCheck);
  dateRangeRow.appendChild(dateRangeInner);
  updateDateRangeVisual();
  wrapper.appendChild(dateRangeRow);

  dateRangeCheck.addEventListener('change', () => {
    dateRangeEnabled = dateRangeCheck.checked;
    updateDateRangeVisual();
    performSearch();
  });

  dateRangeDaysInput.addEventListener('input', () => {
    const v = parseInt(dateRangeDaysInput.value);
    if (!isNaN(v) && v >= 0) { dateRangeDays = v; performSearch(); }
  });

  dateRangeDaysInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      adjustDateRangeBy(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      adjustDateRangeBy(-1);
    }
  });

  function updateDateRangeVisual() {
    dateRangeInner.classList.toggle('search-date-range-disabled', !dateRangeEnabled);
  }

  function adjustDateRangeBy(delta) {
    dateRangeDays = Math.max(0, dateRangeDays + delta);
    dateRangeDaysInput.value = String(dateRangeDays);
    if (!dateRangeEnabled) {
      dateRangeEnabled = true;
      dateRangeCheck.checked = true;
      updateDateRangeVisual();
    }
    performSearch();
  }

  // ── Results list ──
  const resultsList = el('div', { class: 'search-results' });
  wrapper.appendChild(resultsList);

  // ── Select All button ──
  const selectAllBtn = el('button', {
    class: 'btn btn-sm search-select-all-btn',
    textContent: 'Select All Results',
    title: 'Add all search results to multi-selection (Ctrl+Enter)',
    style: { display: 'none' },
    onClick: () => callbacks.onSelectAllResults?.(),
  });
  wrapper.appendChild(selectAllBtn);

  container.appendChild(wrapper);

  // ── Mode toggles (mutually exclusive — exactly one always active) ──
  function setSearchMode(mode) {
    useFuzzy = mode === 'fuzzy';
    useRegex = mode === 'regex';
    fuzzyBtn.classList.toggle('active', useFuzzy);
    exactBtn.classList.toggle('active', !useFuzzy && !useRegex);
    regexBtn.classList.toggle('active', useRegex);
    performSearch();
  }

  fuzzyBtn.addEventListener('click', () => setSearchMode('fuzzy'));
  exactBtn.addEventListener('click', () => setSearchMode('exact'));
  regexBtn.addEventListener('click', () => setSearchMode('regex'));

  // ── Input events ──
  input.addEventListener('input', onQueryChange);

  const navList = createNavigableList({
    scope: wrapper,
    focusClass: 'search-result-selected',
    keyTarget: input,
    capture: true,
    scrollIntoView: true,
    wrap: getSettings('menu_wrap_navigation'),
    onSelect(idx) {
      const event = results[idx];
      if (event) callbacks.onEventClick?.(event);
    },
    onFocusChange() {
      notifyResultNavigate();
    },
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      input.value = '';
      query = '';
      performSearch();
      callbacks.onSearchChange?.('', []);
      input.blur();
      e.stopPropagation();
      return;
    }
    if (e.key === 'ContextMenu') {
      e.preventDefault();
      e.stopPropagation();
      openContextMenuAtResult();
      return;
    }
  });

  // ── Search logic ──

  function onQueryChange() {
    query = input.value.trim();
    performSearch();
    callbacks.onSearchChange?.(query, results);
  }

  function matchEvent(event) {
    if (!query) return true;
    const fields = [];
    if (scopeTitle) fields.push(event.title || '');
    if (scopeDesc)  fields.push(event.description || '');
    if (scopeDate) {
      // Match against ISO, locale, and user-configured date formats
      const start = new Date(event.start);
      const end = new Date(event.end);
      const fmt = getDateFormat();
      fields.push(toDateISO(start));
      fields.push(toDateISO(end));
      fields.push(formatDateByFormat(start, fmt));
      fields.push(formatDateByFormat(end, fmt));
      fields.push(start.toLocaleDateString());
    }
    if (scopeCal) {
      const calendars = get('calendars');
      const calendar = calendars.find(c => c.id === event.calendar_id);
      if (calendar) fields.push(calendar.name, calendar.path || '');
    }
    if (fields.length === 0) fields.push(event.title || '');

    if (useRegex) {
      try {
        const re = new RegExp(query, 'i');
        return fields.some(f => re.test(f));
      } catch { return false; }
    }
    if (useFuzzy) {
      return fields.some(f => fuzzyMatch(f, query));
    }
    // Plain case-insensitive substring
    const q = query.toLowerCase();
    return fields.some(f => f.toLowerCase().includes(q));
  }

  function eventScore(event) {
    if (!query) return 0;
    const title = event.title || '';
    if (useFuzzy) return fuzzyScore(title, query);
    return title.toLowerCase().includes(query.toLowerCase()) ? 0 : 1;
  }

  function performSearch() {
    clearChildren(resultsList);
    results = [];

    if (!query) {
      navList.setItems([]);
      removeHighlights();
      return;
    }

    const matchingIds = new Set();
    const includeHidden = getSettings('search_include_hidden_calendars');
    const recurrenceMode = getSettings('search_date_range_recurrence');

    // Date range filter bounds (inclusive)
    let rangeMin = -Infinity, rangeMax = Infinity;
    if (dateRangeEnabled) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      rangeMin = new Date(today).setDate(today.getDate() - dateRangeDays);
      rangeMax = new Date(today).setDate(today.getDate() + dateRangeDays + 1) - 1;
    }

    function inDateRange(event) {
      if (!dateRangeEnabled) return true;
      const startMs = new Date(event.start).getTime();
      return startMs >= rangeMin && startMs <= rangeMax;
    }

    // Get the full set of candidates (all events including storage); dynamic
    // scope filters below narrow the set based on the user's scope toggles.
    let candidates;
    if (dateRangeEnabled && recurrenceMode === 'each') {
      const rStart = new Date(rangeMin);
      const rEnd = new Date(rangeMax + 1); // getExpandedEvents uses exclusive end
      candidates = getExpandedEvents(rStart, rEnd, { includeHidden, includeStorage: true });
    } else {
      candidates = get('events');
      if (!includeHidden) {
        candidates = candidates.filter(e => isCalendarVisible(e.calendar_id));
      }
    }

    // Apply dynamic-scope filters from registerScope `filter` callbacks.
    // The filter is called with (event, active) so each scope can express both
    // "filter when ON" (e.g. goals: only show is_goal events when active) and
    // "filter when OFF" (e.g. storage: hide storage events when inactive).
    for (const [scopeKey, scope] of Object.entries(dynamicScopes)) {
      if (!scope.filter) continue;
      const active = scopeCheckboxes[scopeKey]?.checked ?? false;
      candidates = candidates.filter(e => scope.filter(e, active));
    }

    for (const event of candidates) {
      // In "each" mode, getExpandedEvents already filtered by range
      const passesDateRange = (dateRangeEnabled && recurrenceMode === 'each') || inDateRange(event);
      if (passesDateRange && matchEvent(event)) {
        results.push(event);
        matchingIds.add(event.id);
      }
    }

    // Include deleted events when trash scope is on (always parent-only, no expansion)
    if (scopeTrash) {
      const deletedEvents = get('deletedEvents') || [];
      for (const event of deletedEvents) {
        if (inDateRange(event) && matchEvent(event)) {
          results.push({ ...event, _fromTrash: true });
        }
      }
    }

    // Sort: by proximity to now. Future events first (ascending), then past (descending).
    // The result closest to now should be in the middle visually — we sort so closest
    // is at the top of the list (matching the guideline "closest in the middle, future
    // below, past above" — we represent this as: future events sorted ascending by time,
    // preceded by past events sorted descending).
    const nowMs = Date.now();
    const future = results.filter(e => new Date(e.start).getTime() >= nowMs)
      .sort((a, b) => new Date(a.start) - new Date(b.start));
    const past = results.filter(e => new Date(e.start).getTime() < nowMs)
      .sort((a, b) => new Date(b.start) - new Date(a.start));
    // Final order: past (most recent first), then future (soonest first).
    // The visually "closest to now" is at the boundary.
    results = [...past, ...future];

    // If fuzzy, further sort within each bucket by match score
    if (useFuzzy && query) {
      future.sort((a, b) => eventScore(a) - eventScore(b));
      past.sort((a, b) => eventScore(a) - eventScore(b));
      results = [...past, ...future];
    }

    const maxResults = getSettings('search_max_results');
    const shown = results.slice(0, maxResults);
    shown.forEach((event, i) => {
      const color = resolveEventColor(event);
      const startDate = new Date(event.start);
      const dateStr = startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const timeStr = event.all_day ? 'all-day' : formatTime(startDate);

      // Fuzzy: pass raw query for fuzzy char highlighting
      // Regex: pass raw query for regex highlighting
      // Exact: escape regex chars and use regex highlighting for substring match
      const highlightQuery = useFuzzy ? query
        : useRegex ? query
        : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const titleHtml = highlightFuzzy(event.title || '(no title)', highlightQuery, !useFuzzy);

      const classes = ['search-result-item'];
      if (event._fromTrash) classes.push('search-result-deleted');
      if (!event._fromTrash && !isCalendarVisible(event.calendar_id)) classes.push('search-result-hidden-cal');

      const item = el('div', {
        class: classes.join(' '),
        dataset: { eventId: event.id },
        title: event._fromTrash ? 'Deleted event (open Trash to restore)' : '',
      }, [
        el('span', { class: 'search-result-dot', style: { backgroundColor: color } }),
        el('div', { class: 'search-result-info' }, [
          el('div', { class: 'search-result-title', innerHTML: titleHtml, dir: getTextDir(event.title) }),
          el('div', {
            class: ['search-result-date', isToday(startDate) ? 'search-result-today' : ''].filter(Boolean).join(' '),
            textContent: event._fromTrash ? `${dateStr} ${timeStr} \u2014 deleted` : `${dateStr} ${timeStr}`,
          }),
        ]),
      ]);

      item.addEventListener('click', () => {
        navList.setFocusedIndex(i);
        if (!event._fromTrash) callbacks.onEventClick?.(event);
      });
      item.addEventListener('mouseenter', () => {
        navList.setFocusedIndex(i);
        notifyResultNavigate();
      });

      // Right-click on a search result item → context menu at result position
      item.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        navList.setFocusedIndex(i);
        openContextMenuAtResult();
      });

      resultsList.appendChild(item);
    });

    if (results.length > maxResults) {
      resultsList.appendChild(el('div', {
        class: 'search-result-more',
        textContent: `+ ${results.length - maxResults} more results`,
      }));
    }

    if (results.length === 0) {
      resultsList.appendChild(el('div', {
        class: 'search-result-empty',
        textContent: useRegex && query ? 'No matches (check regex syntax)' : 'No events found',
      }));
    }

    navList.setItems(resultsList.querySelectorAll('.search-result-item'));
    highlightMatching(matchingIds);
    selectAllBtn.style.display = results.some(e => !e._fromTrash) ? '' : 'none';
  }

  function highlightMatching(matchingIds) {
    removeHighlights();
    for (const id of matchingIds) {
      document.querySelectorAll(`.event-block[data-event-id="${id}"]`).forEach(block => {
        block.classList.add('search-highlight');
      });
    }
  }

  function removeHighlights() {
    document.querySelectorAll('.event-block.search-highlight').forEach(block => {
      block.classList.remove('search-highlight');
    });
  }

  // ── Result navigation helpers ──

  function notifyResultNavigate() {
    const event = results[navList.getFocusedIndex()];
    if (event && !event._fromTrash) {
      callbacks.onResultNavigate?.(event);
    }
  }

  function openContextMenuAtResult() {
    const idx = navList.getFocusedIndex();
    const event = results[idx];
    if (!event) return;
    const rows = resultsList.querySelectorAll('.search-result-item');
    const row = rows[idx];
    if (!row) return;
    const rect = row.getBoundingClientRect();
    if (event._fromTrash) {
      callbacks.onTrashResultContextMenu?.(event, rect.right, rect.top + rect.height / 2);
    } else {
      callbacks.onResultContextMenu?.(event, rect.right, rect.top + rect.height / 2);
    }
  }

  // ── Public API ──

  function focus() { input.focus(); }
  function focusRegex() { setSearchMode('regex'); input.focus(); }
  function focusFuzzy() { setSearchMode('fuzzy'); input.focus(); }
  function selectInput() { input.select(); }
  function clear() {
    input.value = '';
    query = '';
    setSearchMode('fuzzy');
  }
  function update() {
    if (query) performSearch();
  }

  /**
   * Toggle a search scope by key name (for Ctrl+K chord).
   * @param {'title'|'desc'|'date'|'cal'|'trash'} key
   */
  function toggleScope(key) {
    const cb = scopeCheckboxes[key];
    if (!cb) return;
    cb.checked = !cb.checked;
    cb.dispatchEvent(new Event('change'));
  }

  /** Toggle the date range filter on/off. */
  function toggleDateRange() {
    dateRangeEnabled = !dateRangeEnabled;
    dateRangeCheck.checked = dateRangeEnabled;
    updateDateRangeVisual();
    performSearch();
  }

  /** Adjust date range by delta days. Auto-enables if not already on. */
  function adjustDateRange(delta) {
    adjustDateRangeBy(delta);
  }

  /** Get IDs of all non-trash search results (for select-all). */
  function getResultIds() {
    return results.filter(e => !e._fromTrash).map(e => e.id);
  }

  /**
   * Register a dynamic scope from an extension.
   * @param {string} key - scope key (e.g. 'storage')
   * @param {string} htmlLabel - label with bracket-shortcut markup
   * @param {boolean} defaultOn - initial checked state
   * @param {string} [hoverText] - tooltip text
   * @param {(event: Object, active: boolean) => boolean} [filter] - when present,
   *   each candidate must pass `filter(event, active)` to remain in the results.
   *   The `active` flag lets a scope express either "filter when ON" semantics
   *   (e.g. `(e, on) => !on || isGoal(e)`) or "filter when OFF" semantics
   *   (e.g. `(e, on) => on || !isStorage(e)`).
   */
  function addScope(key, htmlLabel, defaultOn, hoverText, filter) {
    if (scopeCheckboxes[key]) return; // already registered
    let active = defaultOn;
    dynamicScopes[key] = { get: () => active, filter: filter || null };
    scopeRow.appendChild(makeScope(key, htmlLabel, () => active, v => { active = v; }, hoverText));
  }

  /** Check if a dynamic scope is active. */
  function isScopeActive(key) {
    return scopeCheckboxes[key]?.checked ?? false;
  }

  return { focus, focusRegex, focusFuzzy, selectInput, clear, update, toggleScope, toggleDateRange, adjustDateRange, getResultIds, addScope, isScopeActive };
}
