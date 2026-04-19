import { snapToGrid, resolveTime, applyMove, applyResizeStart, applyResizeEnd } from '../util/time-calc.js';
import { minutesSinceMidnight, addDays, toLocalISO } from '../util/date.js';
import { minutesToPx, pxToMinutes } from '../components/time-grid.js';
import { get as stateGet, getSettings } from '../state.js';
import { updateEvent } from '../storage.js';
import { setExclusiveKeyHandler } from '../keyboard.js';

function getMoveThreshold() { return getSettings('drag_threshold_px', 4); }

/** Eat the next click on an element so drag-then-return doesn't open edit dialog */
function suppressNextClick(el) {
  function handler(e) { e.stopPropagation(); e.preventDefault(); }
  el.addEventListener('click', handler, { capture: true, once: true });
  // Safety: remove if click never fires (e.g. pointer left the element)
  setTimeout(() => el.removeEventListener('click', handler, { capture: true }), 300);
}

/**
 * Initialize drag interaction on the calendar container.
 *
 * @param {HTMLElement} calendarContainer - #calendar-container
 * @param {Function} onEventUpdated - called after a drag completes to refresh the view
 */
export function initDragInteraction(calendarContainer, onEventUpdated) {
  let dragState = null;

  calendarContainer.addEventListener('pointerdown', onPointerDown);

  function onPointerDown(e) {
    const block = e.target.closest('.event-block');
    if (!block) return;

    const eventId = block.dataset.eventId;
    const events = stateGet('events');
    const event = events.find(ev => ev.id === eventId);
    if (!event || event.all_day) return;

    // Detect mode from clicked element rather than pixel position
    let mode;
    if (e.target.classList.contains('resize-handle-top')) {
      mode = 'resize-start';
    } else if (e.target.classList.contains('resize-handle-bottom')) {
      mode = 'resize-end';
    } else {
      mode = 'move';
    }

    const resolved = resolveTime(event);
    const column = block.closest('.day-column');
    if (!column) return;
    const columnRect = column.getBoundingClientRect();

    // Collect all day columns for cross-day drag detection
    const allColumns = [...calendarContainer.querySelectorAll('.day-column')];
    const originColumnIndex = allColumns.indexOf(column);

    dragState = {
      eventId,
      event,
      mode,
      resolved,
      block,
      column,
      columnRect,
      startX: e.clientX,
      startY: e.clientY,
      startMinuteOfDay: minutesSinceMidnight(resolved.start),
      scrollTop: calendarContainer.scrollTop,
      hasMoved: false,
      allColumns,
      originColumnIndex,
      targetColumnIndex: originColumnIndex,
      highlightedColumn: null,
      pointerId: e.pointerId,
      // Save original inline styles for cancel
      origTop: block.style.top,
      origHeight: block.style.height,
    };

    block.setPointerCapture(e.pointerId);

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('keydown', onKeyDown);

    // Register exclusive escape handler so keyboard.js doesn't intercept it
    setExclusiveKeyHandler((evt) => {
      if (evt.key === 'Escape' && dragState) {
        evt.preventDefault();
        evt.stopPropagation();
        cancelDrag();
        return true;
      }
      return false;
    });

    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!dragState) return;

    const dy = e.clientY - dragState.startY;
    const dx = e.clientX - dragState.startX;

    // Only start visual drag after crossing the movement threshold
    if (!dragState.hasMoved && (Math.abs(dy) >= getMoveThreshold() || Math.abs(dx) >= getMoveThreshold())) {
      dragState.hasMoved = true;
      dragState.block.classList.add('dragging');
    }
    if (!dragState.hasMoved) return;

    const deltaMinutes = pxToMinutes(dy);
    const snap = stateGet('settings')?.event_creation_snap_minutes ?? 15;
    const snappedDelta = Math.round(deltaMinutes / snap) * snap;

    const { mode, resolved, block, allColumns } = dragState;

    if (mode === 'move') {
      const newTop = minutesToPx(dragState.startMinuteOfDay + snappedDelta);
      block.style.top = `${Math.max(0, newTop)}px`;

      // Cross-day: detect which column the pointer is over
      let targetIdx = dragState.originColumnIndex;
      for (let i = 0; i < allColumns.length; i++) {
        const rect = allColumns[i].getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX < rect.right) {
          targetIdx = i;
          break;
        }
      }
      dragState.targetColumnIndex = targetIdx;

      // Highlight target column
      if (dragState.highlightedColumn && dragState.highlightedColumn !== allColumns[targetIdx]) {
        dragState.highlightedColumn.classList.remove('drag-target');
      }
      if (targetIdx !== dragState.originColumnIndex) {
        allColumns[targetIdx].classList.add('drag-target');
        dragState.highlightedColumn = allColumns[targetIdx];
      } else if (dragState.highlightedColumn) {
        dragState.highlightedColumn.classList.remove('drag-target');
        dragState.highlightedColumn = null;
      }
    } else if (mode === 'resize-start') {
      const newStartMin = dragState.startMinuteOfDay + snappedDelta;
      const endMin = minutesSinceMidnight(resolved.end);
      const clampedStart = Math.max(0, Math.min(newStartMin, endMin));
      block.style.top = `${minutesToPx(clampedStart)}px`;
      block.style.height = `${Math.max(minutesToPx(endMin - clampedStart), stateGet('settings')?.event_block_min_height_px ?? 18)}px`;
    } else if (mode === 'resize-end') {
      const startMin = minutesSinceMidnight(resolved.start);
      const newEndMin = startMin + resolved.duration_minutes + snappedDelta;
      const clampedEnd = Math.max(startMin, Math.min(newEndMin, 24 * 60));
      block.style.height = `${Math.max(minutesToPx(clampedEnd - startMin), stateGet('settings')?.event_block_min_height_px ?? 18)}px`;
    }
  }

  function cancelDrag() {
    if (!dragState) return;
    // Revert visual changes
    dragState.block.style.top = dragState.origTop;
    dragState.block.style.height = dragState.origHeight;
    dragState.block.classList.remove('dragging');
    if (dragState.highlightedColumn) {
      dragState.highlightedColumn.classList.remove('drag-target');
    }
    try {
      dragState.block.releasePointerCapture(dragState.pointerId);
    } catch (_) {}
    suppressNextClick(dragState.block);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('keydown', onKeyDown);
    setExclusiveKeyHandler(null);
    dragState = null;
    onEventUpdated?.();
  }

  function onKeyDown(e) {
    if (!dragState || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    cancelDrag();
  }

  async function onPointerUp(e) {
    if (!dragState) return;

    const { eventId, event, mode, resolved, hasMoved, originColumnIndex, targetColumnIndex } = dragState;
    const dy = e.clientY - dragState.startY;
    const deltaMinutes = pxToMinutes(dy);
    const snap = stateGet('settings')?.event_creation_snap_minutes ?? 15;
    const snappedDelta = Math.round(deltaMinutes / snap) * snap;
    const dayDelta = targetColumnIndex - originColumnIndex;

    dragState.block.classList.remove('dragging');
    // Clean up column highlight
    if (dragState.highlightedColumn) {
      dragState.highlightedColumn.classList.remove('drag-target');
    }
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('keydown', onKeyDown);
    setExclusiveKeyHandler(null);

    // If user moved then released back in place (same time, same day): suppress click, no-op
    if (hasMoved && Math.abs(snappedDelta) < 1 && dayDelta === 0) {
      suppressNextClick(dragState.block);
      dragState = null;
      onEventUpdated?.();
      return;
    }

    // If user didn't move at all, let the normal click handler fire
    if (!hasMoved) {
      dragState = null;
      return;
    }

    let newTimes;
    if (mode === 'move') {
      newTimes = applyMove(resolved, snappedDelta);
      // Apply day offset for cross-day drag
      if (dayDelta !== 0) {
        newTimes.start = addDays(newTimes.start, dayDelta);
        newTimes.end = addDays(newTimes.end, dayDelta);
      }
    } else if (mode === 'resize-start') {
      const newStart = snapToGrid(
        new Date(resolved.start.getTime() + snappedDelta * 60000), 15
      );
      newTimes = applyResizeStart(resolved, newStart);
    } else if (mode === 'resize-end') {
      const newEnd = snapToGrid(
        new Date(resolved.end.getTime() + snappedDelta * 60000), 15
      );
      newTimes = applyResizeEnd(resolved, newEnd);
    }

    // Build changes for the dragged event
    function buildChanges(ev, times) {
      const changes = {};
      const db = ev.defined_by;
      if (db.includes('start')) changes.start = toLocalISO(times.start);
      if (db.includes('end')) changes.end = toLocalISO(times.end);
      if (db.includes('duration')) changes.duration_minutes = times.duration_minutes;
      if (!db.includes('start')) changes.start = toLocalISO(times.start);
      if (!db.includes('end')) changes.end = toLocalISO(times.end);
      if (!db.includes('duration')) changes.duration_minutes = times.duration_minutes;
      return changes;
    }

    const changes = buildChanges(event, newTimes);

    try {
      await updateEvent(eventId, changes);

      // If this is a grouped event and we're moving (not resizing), move siblings too
      if (mode === 'move' && event.group_event_id) {
        const allEvents = stateGet('events');
        const siblings = allEvents.filter(
          e => e.group_event_id === event.group_event_id && e.id !== eventId
        );
        for (const sib of siblings) {
          const sibResolved = resolveTime(sib);
          const sibNewTimes = applyMove(sibResolved, snappedDelta);
          if (dayDelta !== 0) {
            sibNewTimes.start = addDays(sibNewTimes.start, dayDelta);
            sibNewTimes.end = addDays(sibNewTimes.end, dayDelta);
          }
          await updateEvent(sib.id, buildChanges(sib, sibNewTimes));
        }
      }

      onEventUpdated?.();
    } catch (err) {
      console.error('Failed to update event after drag:', err);
      onEventUpdated?.(); // refresh to revert visual
    }

    dragState = null;
  }

  return {
    destroy() {
      calendarContainer.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('keydown', onKeyDown);
    },
  };
}
