/**
 * Event selection manager.
 *
 * Handles single selection, multi-selection (Ctrl+click),
 * visual highlighting, and event navigation (next/prev).
 */

import { state } from '../state.js';
import { bus } from '../util/event-bus.js';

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
  const id = state.get('selectedEventId');
  if (!id) return null;
  return state.get('events').find(e => e.id === id) || null;
}

export function getMultiSelectedIds() {
  return multiSelectedIds;
}

export function selectEvent(id, { addToMulti = false, recurrenceDate = null } = {}) {
  if (addToMulti && id) {
    if (multiSelectedIds.has(id)) {
      multiSelectedIds.delete(id);
    } else {
      multiSelectedIds.add(id);
    }
    state.set('selectedEventId', id);
  } else {
    multiSelectedIds.clear();
    state.set('selectedEventId', id);
    if (id) multiSelectedIds.add(id);
  }
  state.set('selectedRecurrenceDate', recurrenceDate);
  updateSelectionVisuals();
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
  for (const selId of multiSelectedIds) {
    const blocks = document.querySelectorAll(`.event-block[data-event-id="${selId}"]`);
    blocks.forEach(el => {
      el.classList.add('selected');
      if (multiSelectedIds.size > 1) el.classList.add('multi-selected');
    });
  }
  const primaryId = state.get('selectedEventId');
  if (primaryId) {
    const primaryEvent = state.get('events').find(e => e.id === primaryId);
    if (primaryEvent?.all_day) return; // skip auto-scroll for all-day events in sticky header
    const blocks = document.querySelectorAll(`.event-block[data-event-id="${primaryId}"]`);
    if (blocks.length > 0) {
      const calContainer = document.getElementById('calendar-container');
      if (calContainer) {
        const stickyHeader = calContainer.querySelector('.sticky-header-group');
        const stickyHeight = stickyHeader ? stickyHeader.offsetHeight : 0;
        const blockTop = getOffsetFromContainer(blocks[0], calContainer);
        const blockBottom = blockTop + blocks[0].offsetHeight;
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

export function getVisibleEventsSorted() {
  const events = state.get('events').filter(e => state.isGroupVisible(e.group_id) && e.start);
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

export function selectNextEvent() {
  const sorted = getVisibleEventsSorted();
  if (sorted.length === 0) return;
  const currentId = state.get('selectedEventId');
  if (!currentId) {
    selectEvent(sorted[0].id);
    return;
  }
  const idx = sorted.findIndex(e => e.id === currentId);
  const next = sorted[Math.min(idx + 1, sorted.length - 1)];
  selectEvent(next.id);
}

export function selectPrevEvent() {
  const sorted = getVisibleEventsSorted();
  if (sorted.length === 0) return;
  const currentId = state.get('selectedEventId');
  if (!currentId) {
    selectEvent(sorted[sorted.length - 1].id);
    return;
  }
  const idx = sorted.findIndex(e => e.id === currentId);
  const prev = sorted[Math.max(idx - 1, 0)];
  selectEvent(prev.id);
}
