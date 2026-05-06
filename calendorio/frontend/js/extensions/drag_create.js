/**
 * drag_create extension
 *
 * Click-and-drag on empty space in a day column to create a new event.
 * Shows a live preview rectangle during the drag; on release, opens the
 * event dialog with start + duration pre-filled from the drag range.
 *
 * Hooks into view:rendered to self-initialize on time-grid views.
 * Month view has no time grid, so drag-create is skipped.
 *
 * Complements the drag extension, which handles move/resize of existing
 * events.  The two are decoupled: drag.js only acts on .event-block
 * elements, drag_create.js only acts on empty column space.
 */

export const css_code = `
.drag-create-preview {
  position: absolute;
  left: 0;
  right: 12px;
  border-radius: var(--radius-sm);
  border-left: 3px solid rgba(0, 0, 0, 0.2);
  pointer-events: none;
  z-index: var(--z-event);
}

.drag-create-preview-time {
  padding: 2px 6px;
  font-size: 11px;
  color: #ffffff;
  opacity: 0.85;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
`;

import { minutesToPx, pxToMinutes } from '../components/time-grid.js';
import { formatTime } from '../util/date.js';

function getSnapMinutes(calendar) {
  return calendar.getSettings('event_creation_snap_minutes');
}

function getMoveThreshold(calendar) {
  return calendar.getSettings('drag_threshold_px');
}

/**
 * Resolve the default calendar's color for the preview rectangle.
 * Walks the calendar hierarchy (same logic as resolveEventColor for
 * a new event with color=null).
 */
function getPreviewColor(calendar) {
  const calendars = calendar.getState('calendars') || [];
  let calId = 'local-default';
  while (calId) {
    const cal = calendars.find(c => c.id === calId);
    if (!cal) break;
    if (cal.default_color) return cal.default_color;
    calId = cal.parent_id;
  }
  return '#4a9eff'; // DEFAULT_COLOR from util/color.js
}

/** Convert hex color to rgba string. */
function hexToRgba(hex, alpha) {
  if (!hex || hex.length < 7) return `rgba(128, 128, 128, ${alpha})`;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Eat the next click on an element so drag-then-release doesn't also fire the slot-click handler. */
function suppressNextClick(el) {
  function handler(e) { e.stopPropagation(); e.preventDefault(); }
  el.addEventListener('click', handler, { capture: true, once: true });
  setTimeout(() => el.removeEventListener('click', handler, { capture: true }), 300);
}

function initDragCreate(calendarContainer, calendar) {
  let dragState = null;

  calendarContainer.addEventListener('pointerdown', onPointerDown);

  function onPointerDown(e) {
    if (e.button !== 0) return;                        // left-click only
    if (e.target.closest('.event-block')) return;       // event blocks belong to drag.js
    const column = e.target.closest('.day-column');
    if (!column) return;

    const rect = column.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const snap = getSnapMinutes(calendar);
    const minutes = pxToMinutes(y);
    const snappedStart = Math.round(minutes / snap) * snap;

    dragState = {
      column,
      startClientY: e.clientY,
      startMinutes: snappedStart,
      currentStartMinutes: snappedStart,
      currentEndMinutes: snappedStart + snap,
      hasMoved: false,
      preview: null,
      pointerId: e.pointerId,
      day: new Date(column.dataset.date),
    };

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);

    calendar.setExclusiveKeyHandler((evt) => {
      if (evt.key === 'Escape' && dragState) {
        evt.preventDefault();
        evt.stopPropagation();
        cancelDrag();
        return true;
      }
      return false;
    });
  }

  function onPointerMove(e) {
    if (!dragState) return;

    const dy = e.clientY - dragState.startClientY;

    if (!dragState.hasMoved && Math.abs(dy) >= getMoveThreshold(calendar)) {
      dragState.hasMoved = true;
      // Create preview element (once, on first threshold crossing)
      const color = getPreviewColor(calendar);
      const preview = document.createElement('div');
      preview.className = 'drag-create-preview';
      preview.style.backgroundColor = hexToRgba(color, 0.4);
      const label = document.createElement('div');
      label.className = 'drag-create-preview-time';
      preview.appendChild(label);
      dragState.column.appendChild(preview);
      dragState.preview = preview;
      dragState.label = label;
    }
    if (!dragState.hasMoved) return;

    const rect = dragState.column.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const snap = getSnapMinutes(calendar);
    const currentMinutes = Math.round(pxToMinutes(y) / snap) * snap;

    // Support dragging in either direction
    const topMin = Math.min(dragState.startMinutes, currentMinutes);
    const bottomMin = Math.max(dragState.startMinutes, currentMinutes);
    // Enforce minimum duration of one snap interval
    const effectiveBottom = Math.max(bottomMin, topMin + snap);

    dragState.preview.style.top = `${minutesToPx(topMin)}px`;
    dragState.preview.style.height = `${minutesToPx(effectiveBottom - topMin)}px`;
    dragState.currentStartMinutes = topMin;
    dragState.currentEndMinutes = effectiveBottom;

    // Update time label
    const fmt = calendar.getSettings('time_format');
    const startDate = new Date(dragState.day);
    startDate.setHours(0, 0, 0, 0);
    startDate.setMinutes(topMin);
    const endDate = new Date(dragState.day);
    endDate.setHours(0, 0, 0, 0);
    endDate.setMinutes(effectiveBottom);
    dragState.label.textContent = `${formatTime(startDate, fmt)} \u2013 ${formatTime(endDate, fmt)}`;
  }

  function onPointerUp() {
    if (!dragState) return;

    cleanup();

    if (!dragState.hasMoved) {
      // No drag — let the native click event propagate to day-column's slot-click handler
      dragState = null;
      return;
    }

    suppressNextClick(dragState.column);

    const startMin = dragState.currentStartMinutes;
    const endMin = dragState.currentEndMinutes;
    const durationMinutes = endMin - startMin;

    const start = new Date(dragState.day);
    start.setHours(0, 0, 0, 0);
    start.setMinutes(startMin);

    // Detect storage column by data attribute (before clearing dragState)
    const storageDay = dragState.column.dataset.storageDay;

    if (dragState.preview) dragState.preview.remove();
    dragState = null;
    const overrides = { start, duration_minutes: durationMinutes };
    if (storageDay != null) {
      overrides.extra_data = { storage: true, storage_day: parseInt(storageDay) || 0 };
    }

    calendar.selectEvent(null);
    calendar.showEventDialog(null, overrides, () => {
      calendar.reloadData();
    });
  }

  function cancelDrag() {
    if (!dragState) return;
    if (dragState.preview) dragState.preview.remove();
    cleanup();
    suppressNextClick(dragState.column);
    dragState = null;
  }

  function cleanup() {
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    calendar.setExclusiveKeyHandler(null);
  }

  return {
    destroy() {
      calendarContainer.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
    },
  };
}

export function activate(calendar) {
  let handler = null;
  let rpHandler = null;

  calendar.on('view:rendered', ({ viewType, container }) => {
    if (handler) handler.destroy();
    handler = null;

    // Month view has no time grid — drag-create doesn't apply
    if (viewType === 'month') return;

    handler = initDragCreate(container, calendar);

    // Also enable drag-create in the right panel (storage area)
    if (rpHandler) rpHandler.destroy();
    rpHandler = null;
    const rightPanel = document.getElementById('right-panel');
    if (rightPanel?.querySelector('.day-column')) {
      rpHandler = initDragCreate(rightPanel, calendar);
    }
  });
}
