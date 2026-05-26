/**
 * view_shortcuts extension
 *
 * Keyboard shortcuts for switching views (day/nday/week/month),
 * scrolling the calendar container, and zooming the time grid.
 */

import { set } from '../../state.js';

const ZOOM_MIN = 24;
const ZOOM_MAX = 240;
const ZOOM_STEP = 12;
const ZOOM_DEFAULT = 72;

export function activate(calendar) {
  calendar.registerAction('view.day', {
    name: 'Day view', category: 'Views', zone: ['mainView'],
    defaults: ['d'],
    handler: () => calendar.emit('viewChange', { view: 'day' }),
  });
  calendar.registerAction('view.nday', {
    name: 'N-day view', category: 'Views', zone: ['mainView'],
    defaults: ['3'],
    handler: () => calendar.emit('viewChange', { view: 'nday' }),
  });
  calendar.registerAction('view.week', {
    name: 'Week view', category: 'Views', zone: ['mainView'],
    defaults: ['w'],
    handler: () => calendar.emit('viewChange', { view: 'week' }),
  });
  calendar.registerAction('view.month', {
    name: 'Month view', category: 'Views', zone: ['mainView'],
    defaults: ['m'],
    handler: () => calendar.emit('viewChange', { view: 'month' }),
  });
  calendar.registerAction('view.year', {
    name: 'Year view', category: 'Views', zone: ['mainView'],
    defaults: ['y'],
    handler: () => calendar.emit('viewChange', { view: 'year' }),
  });

  calendar.registerAction('view.month-toggle-mode', {
    name: 'Toggle month view mode (All / All-day only)', category: 'Views', zone: ['mainView'],
    defaults: [],
    handler: () => {
      if (calendar.getState('currentView') !== 'month') return;
      const current = calendar.getState('monthViewMode') || 'all';
      set('monthViewMode', current === 'all' ? 'allday' : 'all');
      calendar.emit('navigate', { date: calendar.getState('currentDate') });
    },
  });

  calendar.registerAction('view.scroll-down', {
    name: 'Scroll view down', category: 'Views', zone: ['mainView'],
    defaults: ['Ctrl+j'],
    handler: () => {
      const container = document.getElementById('calendar-container');
      const step = calendar.getSettings('scroll_step_px');
      if (container) container.scrollBy({ top: step, behavior: 'smooth' });
    },
  });

  calendar.registerAction('view.scroll-up', {
    name: 'Scroll view up', category: 'Views', zone: ['mainView'],
    defaults: ['Ctrl+k'],
    handler: () => {
      const container = document.getElementById('calendar-container');
      const step = calendar.getSettings('scroll_step_px');
      if (container) container.scrollBy({ top: -step, behavior: 'smooth' });
    },
  });

  // -- Zoom --

  // The hour-height currently on screen, derived from the live CSS var — so
  // manual zoom continues smoothly from the fit-to-screen default.
  function currentHourHeight() {
    const pxPerMin = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--px-per-minute'));
    return Math.round((pxPerMin || ZOOM_DEFAULT / 60) * 60);
  }

  function applyZoom(next) {
    const clamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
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

    // Manual zoom leaves fit-to-screen mode. app.js applies CSS + re-renders.
    calendar.emit('settings:update', { zoom_hour_height_px: clamped, zoom_fit_24h: false });
  }

  calendar.registerAction('view.zoom-in', {
    name: 'Zoom in (increase hour height)', category: 'Views', zone: ['mainView'],
    defaults: ['+'],
    handler: () => applyZoom(currentHourHeight() + ZOOM_STEP),
  });

  calendar.registerAction('view.zoom-out', {
    name: 'Zoom out (decrease hour height)', category: 'Views', zone: ['mainView'],
    defaults: ['-'],
    handler: () => applyZoom(currentHourHeight() - ZOOM_STEP),
  });

  calendar.registerAction('view.zoom-reset', {
    name: 'Reset zoom (fit 24h to screen)', category: 'Views', zone: ['mainView'],
    defaults: ['*'],
    handler: () => calendar.emit('settings:update', { zoom_fit_24h: true }),
  });

  // Ctrl+mouse-wheel zooms
  const container = document.getElementById('calendar-container');
  if (container) {
    container.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      applyZoom(currentHourHeight() + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
    }, { passive: false });
  }
}
