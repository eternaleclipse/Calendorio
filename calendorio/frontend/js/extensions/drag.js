/**
 * drag extension
 *
 * Mouse drag interaction for events: move, resize-start (top edge),
 * resize-end (bottom edge). Supports cross-day dragging, grouped event
 * movement, snap-to-grid, and Escape to cancel.
 *
 * Hooks into view:rendered to self-initialize on time-grid views.
 * Month view has no time grid, so drag is skipped.
 */

export const css_code = `
.event-block.dragging {
  opacity: 0.6;
  z-index: var(--z-drag-ghost);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
}

.event-block.drag-ghost {
  opacity: 0.4;
  pointer-events: none;
  z-index: var(--z-drag-ghost);
}

.day-column.drag-target {
  background-color: rgba(74, 158, 255, 0.08);
}
`;

import { snapToGrid, resolveTime, applyMove, applyResizeStart, applyResizeEnd } from '../util/time-calc.js';
import { minutesSinceMidnight, addDays, toLocalISO } from '../util/date.js';
import { minutesToPx, pxToMinutes } from '../components/time-grid.js';

function getMoveThreshold(calendar) {
  return calendar.getSettings('drag_threshold_px');
}

function getSnapMinutes(calendar) {
  return calendar.getSettings('event_creation_snap_minutes');
}

function getMinBlockHeight(calendar) {
  return calendar.getSettings('event_block_min_height_px');
}

/** Eat the next click on an element so drag-then-return doesn't open edit dialog */
function suppressNextClick(el) {
  function handler(e) { e.stopPropagation(); e.preventDefault(); }
  el.addEventListener('click', handler, { capture: true, once: true });
  setTimeout(() => el.removeEventListener('click', handler, { capture: true }), 300);
}

function initDragInteraction(calendarContainer, calendar) {
  let dragState = null;

  calendarContainer.addEventListener('pointerdown', onPointerDown);

  function onPointerDown(e) {
    const block = e.target.closest('.event-block');
    if (!block) return;

    const eventId = block.dataset.eventId;
    const events = calendar.getState('events');
    const event = events.find(ev => ev.id === eventId);
    if (!event || event.all_day) return;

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

    const mainEl = document.getElementById('calendar-container');
    const rpEl = document.getElementById('right-panel');
    const allColumns = [
      ...(mainEl?.querySelectorAll('.day-column') || []),
      ...(rpEl?.querySelectorAll('.day-column') || []),
    ];
    const originColumnIndex = allColumns.indexOf(column);

    dragState = {
      eventId, event, mode, resolved, block, column, columnRect,
      startX: e.clientX,
      startY: e.clientY,
      startMinuteOfDay: minutesSinceMidnight(resolved.start),
      scrollTop: calendarContainer.scrollTop,
      hasMoved: false,
      allColumns, originColumnIndex,
      targetColumnIndex: originColumnIndex,
      highlightedColumn: null,
      pointerId: e.pointerId,
      origTop: block.style.top,
      origHeight: block.style.height,
    };

    block.setPointerCapture(e.pointerId);

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('keydown', onKeyDown);

    calendar.setExclusiveKeyHandler((evt) => {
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

    if (!dragState.hasMoved && (Math.abs(dy) >= getMoveThreshold(calendar) || Math.abs(dx) >= getMoveThreshold(calendar))) {
      dragState.hasMoved = true;
      dragState.block.classList.add('dragging');
    }
    if (!dragState.hasMoved) return;

    const deltaMinutes = pxToMinutes(dy);
    const snap = getSnapMinutes(calendar);
    const snappedDelta = Math.round(deltaMinutes / snap) * snap;

    const { mode, resolved, block, allColumns } = dragState;

    if (mode === 'move') {
      const newTop = minutesToPx(dragState.startMinuteOfDay + snappedDelta);
      block.style.top = `${Math.max(0, newTop)}px`;

      let targetIdx = dragState.originColumnIndex;
      for (let i = 0; i < allColumns.length; i++) {
        const rect = allColumns[i].getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX < rect.right) {
          targetIdx = i;
          break;
        }
      }
      dragState.targetColumnIndex = targetIdx;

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
      block.style.height = `${Math.max(minutesToPx(endMin - clampedStart), getMinBlockHeight(calendar))}px`;
    } else if (mode === 'resize-end') {
      const startMin = minutesSinceMidnight(resolved.start);
      const newEndMin = startMin + resolved.duration_minutes + snappedDelta;
      const clampedEnd = Math.max(startMin, Math.min(newEndMin, 24 * 60));
      block.style.height = `${Math.max(minutesToPx(clampedEnd - startMin), getMinBlockHeight(calendar))}px`;
    }
  }

  function cancelDrag() {
    if (!dragState) return;
    dragState.block.style.top = dragState.origTop;
    dragState.block.style.height = dragState.origHeight;
    dragState.block.classList.remove('dragging');
    if (dragState.highlightedColumn) {
      dragState.highlightedColumn.classList.remove('drag-target');
    }
    try { dragState.block.releasePointerCapture(dragState.pointerId); } catch (_) {}
    suppressNextClick(dragState.block);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('keydown', onKeyDown);
    calendar.setExclusiveKeyHandler(null);
    dragState = null;
    calendar.reloadData();
  }

  function onKeyDown(e) {
    if (!dragState || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    cancelDrag();
  }

  async function onPointerUp(e) {
    if (!dragState) return;

    const { eventId, event, mode, resolved, hasMoved, allColumns, originColumnIndex, targetColumnIndex } = dragState;
    const dy = e.clientY - dragState.startY;
    const deltaMinutes = pxToMinutes(dy);
    const snap = getSnapMinutes(calendar);
    const snappedDelta = Math.round(deltaMinutes / snap) * snap;
    const dayDelta = targetColumnIndex - originColumnIndex;

    dragState.block.classList.remove('dragging');
    if (dragState.highlightedColumn) {
      dragState.highlightedColumn.classList.remove('drag-target');
    }
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('keydown', onKeyDown);
    calendar.setExclusiveKeyHandler(null);

    if (hasMoved && Math.abs(snappedDelta) < 1 && dayDelta === 0) {
      suppressNextClick(dragState.block);
      dragState = null;
      calendar.reloadData();
      return;
    }

    if (!hasMoved) {
      dragState = null;
      return;
    }

    // Let extensions (e.g. storage_area) intercept cross-panel drops
    const targetColumn = allColumns[targetColumnIndex];
    const originColumn = allColumns[originColumnIndex];
    const dropData = { eventId, event, mode, snappedDelta, dayDelta, targetColumn, originColumn, handled: false };
    calendar.emit('drag:drop', dropData);
    if (dropData.handled) {
      dragState = null;
      return;
    }

    let newTimes;
    if (mode === 'move') {
      newTimes = applyMove(resolved, snappedDelta);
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
      const multiIds = calendar.getMultiSelectedIds();
      const needsUndoGroup = mode === 'move' && (multiIds.size > 1 || event.group_event_id);
      if (needsUndoGroup) calendar.beginUndoGroup('Move events');

      await calendar.updateEvent(eventId, changes);

      // Move siblings: grouped events and multi-selected events
      if (mode === 'move') {
        const allEvents = calendar.getState('events');
        const handledIds = new Set([eventId]);

        // Grouped events: move siblings with same group_event_id
        if (event.group_event_id) {
          const siblings = allEvents.filter(
            e => e.group_event_id === event.group_event_id && e.id !== eventId
          );
          for (const sib of siblings) {
            handledIds.add(sib.id);
            const sibResolved = resolveTime(sib);
            const sibNewTimes = applyMove(sibResolved, snappedDelta);
            if (dayDelta !== 0) {
              sibNewTimes.start = addDays(sibNewTimes.start, dayDelta);
              sibNewTimes.end = addDays(sibNewTimes.end, dayDelta);
            }
            await calendar.updateEvent(sib.id, buildChanges(sib, sibNewTimes));
          }
        }

        // Multi-selected events: move all others in the selection
        if (multiIds.size > 1) {
          for (const id of multiIds) {
            if (handledIds.has(id)) continue;
            const sib = allEvents.find(e => e.id === id);
            if (!sib || sib.all_day) continue;
            handledIds.add(sib.id);
            const sibResolved = resolveTime(sib);
            const sibNewTimes = applyMove(sibResolved, snappedDelta);
            if (dayDelta !== 0) {
              sibNewTimes.start = addDays(sibNewTimes.start, dayDelta);
              sibNewTimes.end = addDays(sibNewTimes.end, dayDelta);
            }
            await calendar.updateEvent(sib.id, buildChanges(sib, sibNewTimes));
            // Also move their group siblings
            if (sib.group_event_id) {
              const sibGroupSiblings = allEvents.filter(
                e => e.group_event_id === sib.group_event_id && !handledIds.has(e.id)
              );
              for (const gs of sibGroupSiblings) {
                handledIds.add(gs.id);
                const gsResolved = resolveTime(gs);
                const gsNewTimes = applyMove(gsResolved, snappedDelta);
                if (dayDelta !== 0) {
                  gsNewTimes.start = addDays(gsNewTimes.start, dayDelta);
                  gsNewTimes.end = addDays(gsNewTimes.end, dayDelta);
                }
                await calendar.updateEvent(gs.id, buildChanges(gs, gsNewTimes));
              }
            }
          }
        }
      }

      if (needsUndoGroup) calendar.endUndoGroup();
      calendar.reloadData();
    } catch (err) {
      if (mode === 'move' && (calendar.getMultiSelectedIds().size > 1 || event.group_event_id)) {
        calendar.endUndoGroup();
      }
      calendar.showErrorToast('Failed to move event', err);
      calendar.reloadData();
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

export function activate(calendar) {
  let dragHandler = null;
  let rpDragHandler = null;

  calendar.on('view:rendered', ({ viewType, container }) => {
    if (dragHandler) dragHandler.destroy();
    dragHandler = null;

    // Month view has no time grid — drag doesn't apply
    if (viewType === 'month') return;

    dragHandler = initDragInteraction(container, calendar);

    // Also enable drag on the right panel (storage area) if it has day columns
    if (rpDragHandler) rpDragHandler.destroy();
    rpDragHandler = null;
    const rightPanel = document.getElementById('right-panel');
    if (rightPanel?.querySelector('.day-column')) {
      rpDragHandler = initDragInteraction(rightPanel, calendar);
    }
  });
}
