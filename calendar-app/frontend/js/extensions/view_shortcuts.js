/**
 * view_shortcuts extension
 *
 * Keyboard shortcuts for switching views (day/nday/week/month)
 * and scrolling the calendar container.
 */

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
}
