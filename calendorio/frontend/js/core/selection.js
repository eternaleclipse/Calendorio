/**
 * Event selection manager.
 *
 * Handles single selection, multi-selection (Ctrl+click),
 * visual highlighting, and event navigation (next/prev).
 */

import { get, set, getSettings, getVisibleEvents } from '../state.js';
import { bus } from '../util/event-bus.js';
import { startOfWeek, addDays, ndayWindowStart, isSameDay } from '../util/date.js';

function getOffsetFromContainer(el, container) {
  let top = 0;
  let current = el;
  while (current && current !== container) {
    top += current.offsetTop;
    current = current.offsetParent;
  }
  return top;
}

let multiSelectedIds = new Set();

export function getSelectedEvent() {
  const id = get('selectedEventId');
  if (!id) return null;
  return get('events').find(e => e.id === id) || null;
}

export function getMultiSelectedIds() {
  return multiSelectedIds;
}

/**
 * Set multi-selection to a specific set of event IDs.
 *
 * @param {string[]} ids - event IDs to select
 * @param {Object} [opts]
 * @param {boolean} [opts.append=false] - true: add to existing selection; false: replace
 */
export function selectEvents(ids, { append = false } = {}) {
  if (!append) multiSelectedIds.clear();
  for (const id of ids) multiSelectedIds.add(id);
  if (!append || !get('selectedEventId')) {
    set('selectedEventId', ids[0] ?? null);
  }
  set('selectedRecurrenceDate', null);
  updateSelectionVisuals();
  bus.emit('selection:changed', { selectedId: get('selectedEventId'), multiSelectedIds: new Set(multiSelectedIds) });
}

export function selectEvent(id, { addToMulti = false, forceAdd = false, preserveMulti = false, recurrenceDate = null } = {}) {
  if (preserveMulti && id) {
    // Set primary without touching multiSelectedIds (right-click, hover-navigate)
    set('selectedEventId', id);
  } else if (forceAdd && id) {
    // Always add, never toggle (Alt+Shift+Arrow extend-selection)
    multiSelectedIds.add(id);
    set('selectedEventId', id);
  } else if (addToMulti && id) {
    if (multiSelectedIds.has(id)) {
      multiSelectedIds.delete(id);
    } else {
      multiSelectedIds.add(id);
    }
    set('selectedEventId', id);
  } else {
    multiSelectedIds.clear();
    set('selectedEventId', id);
    if (id) multiSelectedIds.add(id);
  }
  set('selectedRecurrenceDate', recurrenceDate);
  updateSelectionVisuals();
  // Keep currentDate in sync with the selected event's day so that
  // day-navigation (left/right arrow) is relative to the event's actual position.
  if (id) {
    const ev = get('events').find(e => e.id === id);
    if (ev?.start && !ev.extra_data?.storage) {
      const eventDate = recurrenceDate ? new Date(recurrenceDate + 'T00:00:00') : new Date(ev.start);
      const current = get('currentDate');
      if (current && !isSameDay(eventDate, current)) bus.emit('navigate', { date: eventDate });
    }
  }
  bus.emit('selection:changed', { selectedId: id, multiSelectedIds: new Set(multiSelectedIds) });
}

/**
 * Select an event based on its block element.
 * Automatically extracts recurrenceDate from data-recurrence-date attribute if present.
 */
export function selectEventBlockElement(blockElement, { addToMulti = false } = {}) {
  const eventId = blockElement.dataset.eventId;
  const recurrenceDate = blockElement.dataset.recurrenceDate || null;
  selectEvent(eventId, { addToMulti, recurrenceDate });
}

export function updateSelectionVisuals() {
  document.querySelectorAll('.event-block.selected').forEach(el => el.classList.remove('selected'));
  document.querySelectorAll('.event-block.multi-selected').forEach(el => el.classList.remove('multi-selected'));
  document.querySelectorAll('.event-block.selected-primary').forEach(el => el.classList.remove('selected-primary'));
  document.querySelectorAll('.event-block.event-focus').forEach(el => el.classList.remove('event-focus'));
  document.querySelectorAll('.event-block.group-selected').forEach(el => el.classList.remove('group-selected'));
  for (const selId of multiSelectedIds) {
    const blocks = document.querySelectorAll(`.event-block[data-event-id="${selId}"]`);
    blocks.forEach(el => {
      el.classList.add('selected');
      if (multiSelectedIds.size > 1) el.classList.add('multi-selected');
    });
  }

  const primaryId = get('selectedEventId');
  const recurrenceDate = get('selectedRecurrenceDate');

  // Mark the focused/primary event (always visible, even during hover navigation)
  if (primaryId) {
    const selector = recurrenceDate
      ? `.event-block[data-event-id="${primaryId}"][data-recurrence-date="${recurrenceDate}"]`
      : `.event-block[data-event-id="${primaryId}"]`;
    const primaryBlock = document.querySelector(selector);
    if (primaryBlock) {
      primaryBlock.classList.add('selected-primary');
      // Add focus indicator when hovering outside the selection set
      if (!multiSelectedIds.has(primaryId) || multiSelectedIds.size > 1) {
        primaryBlock.classList.add('event-focus');
      }
    }
  }

  // Highlight group siblings when a single grouped event is selected
  if (primaryId && multiSelectedIds.size <= 1) {
    const primaryBlock = document.querySelector(`.event-block[data-event-id="${primaryId}"]`);
    const groupId = primaryBlock?.dataset.groupEventId;
    if (groupId) {
      document.querySelectorAll(`.event-block[data-group-event-id="${groupId}"]`).forEach(b => {
        if (b.dataset.eventId !== primaryId) b.classList.add('group-selected');
      });
    }
  }

  if (primaryId) {
    const primaryEvent = get('events').find(e => e.id === primaryId);
    if (primaryEvent?.all_day) return; // skip auto-scroll for all-day events in sticky header

    // Find the specific block to scroll to (respecting recurrenceDate)
    let targetBlock = null;
    if (recurrenceDate) {
      targetBlock = document.querySelector(
        `.event-block[data-event-id="${primaryId}"][data-recurrence-date="${recurrenceDate}"]`
      );
    }
    if (!targetBlock) {
      targetBlock = document.querySelector(`.event-block[data-event-id="${primaryId}"]`);
    }

    if (targetBlock) {
      const calContainer = document.getElementById('calendar-container');
      if (calContainer) {
        const stickyHeader = calContainer.querySelector('.sticky-header-group');
        const stickyHeight = stickyHeader ? stickyHeader.offsetHeight : 0;
        const blockTop = getOffsetFromContainer(targetBlock, calContainer);
        const blockBottom = blockTop + targetBlock.offsetHeight;
        const visibleTop = calContainer.scrollTop + stickyHeight;
        const visibleBottom = calContainer.scrollTop + calContainer.clientHeight;
        if (blockTop < visibleTop) {
          calContainer.scrollTop = blockTop - stickyHeight - 4;
        } else if (blockBottom > visibleBottom) {
          calContainer.scrollTop = blockBottom - calContainer.clientHeight + 4;
        }
      }
    }
  }
}

/**
 * Compute the visible date range for the current view.
 */
function getCurrentViewRange() {
  const currentDate = get('currentDate') || new Date();
  const currentView = get('currentView') || 'week';
  const weekStart = getSettings('week_start_day');

  let rangeStart, rangeEnd;
  switch (currentView) {
    case 'day': {
      rangeStart = new Date(currentDate);
      rangeStart.setHours(0, 0, 0, 0);
      rangeEnd = new Date(rangeStart);
      rangeEnd.setHours(23, 59, 59, 999);
      break;
    }
    case 'week': {
      const weekShift = get('weekAnchorShift') || 0;
      rangeStart = addDays(startOfWeek(currentDate, weekStart), weekShift);
      rangeEnd = addDays(rangeStart, 6);
      rangeEnd.setHours(23, 59, 59, 999);
      break;
    }
    case 'nday': {
      const numDays = get('ndayCount');
      const mode = getSettings('nday_navigation');
      if (mode === 'fixed') {
        const ndayShift = get('ndayAnchorShift') || 0;
        rangeStart = ndayWindowStart(currentDate, numDays, ndayShift);
      } else {
        rangeStart = new Date(currentDate);
      }
      rangeStart.setHours(0, 0, 0, 0);
      rangeEnd = addDays(rangeStart, numDays - 1);
      rangeEnd.setHours(23, 59, 59, 999);
      break;
    }
    case 'month': {
      // Month view shows full weeks spanning the month
      const year = currentDate.getFullYear();
      const month = currentDate.getMonth();
      const firstOfMonth = new Date(year, month, 1);
      rangeStart = startOfWeek(firstOfMonth, weekStart);
      const lastOfMonth = new Date(year, month + 1, 0);
      rangeEnd = addDays(startOfWeek(lastOfMonth, weekStart), 6);
      rangeEnd.setHours(23, 59, 59, 999);
      break;
    }
    default: {
      rangeStart = new Date(currentDate);
      rangeStart.setHours(0, 0, 0, 0);
      rangeEnd = new Date(rangeStart);
      rangeEnd.setHours(23, 59, 59, 999);
    }
  }
  return { rangeStart, rangeEnd };
}

/**
 * When today is in the current view, find the event nearest to "now"
 * for initial selection (no event currently selected).
 * Returns null when today is not in view.
 */
function findNowAnchor(sorted, direction) {
  const { rangeStart, rangeEnd } = getCurrentViewRange();
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(todayStart);
  todayEnd.setHours(23, 59, 59, 999);

  if (todayStart > rangeEnd || todayEnd < rangeStart) return null;

  if (direction === 'next') {
    return sorted.find(e => new Date(e.start) >= now) || sorted[sorted.length - 1];
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (new Date(sorted[i].start) < now) return sorted[i];
  }
  return sorted[0];
}

/**
 * Return the event that should be selected on first keypress (no current selection).
 * When today is in view, anchors near "now"; otherwise returns first or last event.
 */
export function getInitialEvent(direction = 'next') {
  const sorted = getVisibleEventsSorted();
  if (sorted.length === 0) return null;
  const anchor = findNowAnchor(sorted, direction);
  return anchor || (direction === 'next' ? sorted[0] : sorted[sorted.length - 1]);
}

/**
 * Get visible events sorted by day then start time, with recurring events expanded.
 */
export function getVisibleEventsSorted() {
  const { rangeStart, rangeEnd } = getCurrentViewRange();
  const events = getVisibleEvents(rangeStart, rangeEnd);

  events.sort((a, b) => {
    const aDate = new Date(a.start);
    const bDate = new Date(b.start);
    const aDayStart = new Date(aDate.getFullYear(), aDate.getMonth(), aDate.getDate());
    const bDayStart = new Date(bDate.getFullYear(), bDate.getMonth(), bDate.getDate());
    if (aDayStart.getTime() !== bDayStart.getTime()) return aDayStart - bDayStart;
    if (a.all_day && !b.all_day) return -1;
    if (!a.all_day && b.all_day) return 1;
    if (a.all_day && b.all_day) return (a.title || '').localeCompare(b.title || '');
    return aDate - bDate;
  });
  return events;
}

export function selectNextEvent(opts = {}) {
  const sorted = getVisibleEventsSorted();
  if (sorted.length === 0) return;

  const currentId = get('selectedEventId');
  const currentRecDate = get('selectedRecurrenceDate');

  if (!currentId) {
    const first = findNowAnchor(sorted, 'next') || sorted[0];
    selectEvent(first.id, { ...opts, recurrenceDate: first._recurrenceDate || null });
    return;
  }

  let idx = sorted.findIndex(e =>
    e.id === currentId &&
    (e._recurrenceDate || null) === (currentRecDate || null)
  );

  // If not found (e.g. after cross-view jump with stale recurrence date),
  // try matching by id only so we don't get stuck
  if (idx === -1) {
    idx = sorted.findIndex(e => e.id === currentId);
  }

  if (idx !== -1 && idx < sorted.length - 1) {
    // Normal case: move to next event in current view
    const next = sorted[idx + 1];
    selectEvent(next.id, { ...opts, recurrenceDate: next._recurrenceDate || null });
  } else if (idx === -1) {
    // Selected event not in current visible set (e.g. storage, hidden calendar)
    // — don't override an explicit selection with a fallback
    return;
  } else if (!(opts.preserveMulti || opts.forceAdd)) {
    const mode = getSettings('event_nav_boundary_mode');
    if (mode === 'jump') {
      jumpToAdjacentEvent('next');
    } else if (mode === 'wrap') {
      const first = sorted[0];
      selectEvent(first.id, { ...opts, recurrenceDate: first._recurrenceDate || null });
    }
  }
}

export function selectPrevEvent(opts = {}) {
  const sorted = getVisibleEventsSorted();
  if (sorted.length === 0) return;

  const currentId = get('selectedEventId');
  const currentRecDate = get('selectedRecurrenceDate');

  if (!currentId) {
    const last = findNowAnchor(sorted, 'prev') || sorted[sorted.length - 1];
    selectEvent(last.id, { ...opts, recurrenceDate: last._recurrenceDate || null });
    return;
  }

  let idx = sorted.findIndex(e =>
    e.id === currentId &&
    (e._recurrenceDate || null) === (currentRecDate || null)
  );

  // If not found (e.g. after cross-view jump with stale recurrence date),
  // try matching by id only so we don't get stuck
  if (idx === -1) {
    idx = sorted.findIndex(e => e.id === currentId);
  }

  if (idx > 0) {
    // Normal case: move to previous event in current view
    const prev = sorted[idx - 1];
    selectEvent(prev.id, { ...opts, recurrenceDate: prev._recurrenceDate || null });
  } else if (idx === -1) {
    // Selected event not in current visible set (e.g. storage, hidden calendar)
    // — don't override an explicit selection with a fallback
    return;
  } else if (!(opts.preserveMulti || opts.forceAdd)) {
    const mode = getSettings('event_nav_boundary_mode');
    if (mode === 'jump') {
      jumpToAdjacentEvent('prev');
    } else if (mode === 'wrap') {
      const last = sorted[sorted.length - 1];
      selectEvent(last.id, { ...opts, recurrenceDate: last._recurrenceDate || null });
    }
  }
}

/**
 * Jump to the next or previous event outside the current view range.
 * Navigates the view to the event's date and selects it.
 */
function jumpToAdjacentEvent(direction) {
  const { rangeStart, rangeEnd } = getCurrentViewRange();
  const allEvents = get('events');

  // Build a flat, sorted list of all events with their start times
  const candidates = [];
  for (const event of allEvents) {
    if (!event.start) continue;
    const startMs = new Date(event.start).getTime();
    if (direction === 'next' && startMs >= rangeEnd.getTime()) {
      candidates.push({ event, startMs });
    } else if (direction === 'prev' && startMs < rangeStart.getTime()) {
      candidates.push({ event, startMs });
    }
  }

  if (candidates.length === 0) return;

  // Sort: for 'next' pick the earliest future event; for 'prev' pick the latest past event
  candidates.sort((a, b) => direction === 'next' ? a.startMs - b.startMs : b.startMs - a.startMs);

  const target = candidates[0].event;
  bus.emit('navigate', { date: new Date(target.start) });

  // After navigation, select the boundary event in the new view:
  // first event for 'next' (continuing forward), last for 'prev' (continuing backward).
  // This handles recurring events correctly since getVisibleEventsSorted() expands them.
  const sorted = getVisibleEventsSorted();
  if (sorted.length === 0) return;
  const pick = direction === 'next' ? sorted[0] : sorted[sorted.length - 1];
  selectEvent(pick.id, { recurrenceDate: pick._recurrenceDate || null });
}
