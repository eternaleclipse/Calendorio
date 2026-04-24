/**
 * view_shortcuts extension
 *
 * Keyboard shortcuts for switching views (day/nday/week/month),
 * scrolling the calendar container, and zooming the time grid.
 */

import { set } from '../state.js';

const ZOOM_MIN = 24;
const ZOOM_MAX = 240;
const ZOOM_STEP = 12;
const ZOOM_DEFAULT = 72;

export function activate(calendar) {
  calendar.registerAction('view.day', {
    name: 'Day view', category: 'Views',
    defaults: ['d'],
    handler: () => calendar.emit('viewChange', { view: 'day' }),
  });
  calendar.registerAction('view.nday', {
    name: 'N-day view', category: 'Views',
    defaults: ['3'],
    handler: () => calendar.emit('viewChange', { view: 'nday' }),
  });
  calendar.registerAction('view.week', {
    name: 'Week view', category: 'Views',
    defaults: ['w'],
    handler: () => calendar.emit('viewChange', { view: 'week' }),
  });
  calendar.registerAction('view.month', {
    name: 'Month view', category: 'Views',
    defaults: ['m'],
    handler: () => calendar.emit('viewChange', { view: 'month' }),
  });

  calendar.registerAction('view.month-toggle-mode', {
    name: 'Toggle month view mode (All / All-day only)', category: 'Views',
    defaults: [],
    handler: () => {
      if (calendar.getState('currentView') !== 'month') return;
      const current = calendar.getState('monthViewMode') || 'all';
      set('monthViewMode', current === 'all' ? 'allday' : 'all');
      calendar.emit('navigate', { date: calendar.getState('currentDate') });
    },
  });

  calendar.registerAction('view.scroll-down', {
    name: 'Scroll view down', category: 'Views',
    defaults: ['Ctrl+j'],
    handler: () => {
      const container = document.getElementById('calendar-container');
      const step = calendar.getState('settings')?.scroll_step_px ?? 200;
      if (container) container.scrollBy({ top: step, behavior: 'smooth' });
    },
  });

  calendar.registerAction('view.scroll-up', {
    name: 'Scroll view up', category: 'Views',
    defaults: ['Ctrl+k'],
    handler: () => {
      const container = document.getElementById('calendar-container');
      const step = calendar.getState('settings')?.scroll_step_px ?? 200;
      if (container) container.scrollBy({ top: -step, behavior: 'smooth' });
    },
  });

  // ── Zoom ────────────────────────────────────────────────────────────────────

  function applyZoom(next) {
    const clamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
    const current = calendar.getSettings('zoom_hour_height_px', ZOOM_DEFAULT);
    if (clamped === current) return;
    const container = document.getElementById('calendar-container');
    if (!container) return;

    // Preserve the time at viewport center
    const oldPxPerMin = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--px-per-minute'));
    const newPxPerMin = clamped / 60;
    const viewH = container.clientHeight;
    const centerPx = container.scrollTop + viewH / 2;
    const centerMin = centerPx / oldPxPerMin;
    container._freeScrollTarget = Math.max(0, centerMin * newPxPerMin - viewH / 2);

    // Persist — app.js settings:update handler applies CSS + re-renders
    calendar.emit('settings:update', { zoom_hour_height_px: clamped });
  }

  calendar.registerAction('view.zoom-in', {
    name: 'Zoom in (increase hour height)', category: 'Views',
    defaults: ['+'],
    handler: () => {
      const current = calendar.getSettings('zoom_hour_height_px', ZOOM_DEFAULT);
      applyZoom(current + ZOOM_STEP);
    },
  });

  calendar.registerAction('view.zoom-out', {
    name: 'Zoom out (decrease hour height)', category: 'Views',
    defaults: ['-'],
    handler: () => {
      const current = calendar.getSettings('zoom_hour_height_px', ZOOM_DEFAULT);
      applyZoom(current - ZOOM_STEP);
    },
  });

  calendar.registerAction('view.zoom-reset', {
    name: 'Reset zoom', category: 'Views',
    defaults: ['*'],
    handler: () => applyZoom(ZOOM_DEFAULT),
  });

  // Ctrl+mouse-wheel zooms
  const container = document.getElementById('calendar-container');
  if (container) {
    container.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const current = calendar.getSettings('zoom_hour_height_px', ZOOM_DEFAULT);
      applyZoom(current + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
    }, { passive: false });
  }
}
