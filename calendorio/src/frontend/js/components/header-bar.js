import { el } from '../util/dom.js';
import { addDays } from '../util/date.js';
import { showSettingsDialog } from './settings-dialog.js';
import { createSavedViewsDropdown } from './saved-views.js';
import { get, set, getSettings, subscribe } from '../state.js';
import { saveSettings } from '../storage.js';

/**
 * Render the header bar with date navigation and view switcher.
 *
 * @param {HTMLElement} container - #header-bar
 * @param {Object} callbacks - { onViewChange, onNavigate, onToggleSidebar }
 * @returns {{ updateTitle }}
 */
export function createHeaderBar(container, callbacks = {}) {
  container.className = 'header-bar';

  const sidebarToggle = el('button', {
    class: 'sidebar-toggle btn-icon',
    textContent: '\u2630',
    onClick: () => callbacks.onToggleSidebar?.(),
  });

  const prevBtn = el('button', { class: 'btn btn-icon', textContent: '\u2039', onClick: () => navigate(-1) });
  const nextBtn = el('button', { class: 'btn btn-icon', textContent: '\u203A', onClick: () => navigate(1) });
  const todayBtn = el('button', { class: 'btn', textContent: 'Today', onClick: () => navigateToday() });

  const dateDisplay = el('span', { class: 'date-display' });

  const dayBtn = el('button', { class: 'btn', textContent: 'Day', onClick: () => switchView('day') });

  // N-day button with editable count
  const ndayCount = el('input', {
    type: 'number',
    class: 'nday-count-input',
    value: String(get('ndayCount')),
    min: '1',
    max: '14',
    title: 'Number of days',
  });
  ndayCount.addEventListener('change', async () => {
    const n = Math.max(1, Math.min(14, parseInt(ndayCount.value) || get('ndayCount')));
    ndayCount.value = String(n);
    set('ndayCount', n);
    // Persist to settings
    const settings = getSettings();
    settings.nday_count = n;
    set('settings', settings);
    await saveSettings(settings);
    if (get('currentView') === 'nday') {
      callbacks.onViewChange?.();
    }
  });
  ndayCount.addEventListener('click', (e) => e.stopPropagation());
  ndayCount.addEventListener('keydown', (e) => e.stopPropagation()); // prevent keyboard shortcuts

  const ndayBtn = el('button', { class: 'btn nday-btn', onClick: () => switchView('nday') }, [
    ndayCount,
    el('span', { textContent: '-Day' }),
  ]);

  const weekBtn = el('button', { class: 'btn', textContent: 'Week', onClick: () => switchView('week') });
  const monthBtn = el('button', { class: 'btn', textContent: 'Month', onClick: () => switchView('month') });

  const settingsBtn = el('button', {
    class: 'btn btn-icon settings-btn',
    textContent: '\u2699',
    title: 'Settings',
    onClick: () => showSettingsDialog(() => {
      callbacks.onViewChange?.();
    }),
  });

  const navGroup = el('div', { class: 'nav-group' }, [prevBtn, todayBtn, nextBtn]);
  const savedViewsDropdown = createSavedViewsDropdown(() => callbacks.onViewChange?.());
  const viewGroup = el('div', { class: 'view-group' }, [dayBtn, ndayBtn, weekBtn, monthBtn, savedViewsDropdown]);

  // Widget group for extension-injected buttons (undo/redo, etc.)
  const widgetGroup = el('div', { class: 'header-widget-group' });

  container.appendChild(sidebarToggle);
  container.appendChild(navGroup);
  container.appendChild(dateDisplay);
  container.appendChild(widgetGroup);
  container.appendChild(viewGroup);
  container.appendChild(settingsBtn);

  function navigate(direction) {
    const view = get('currentView');
    const current = get('currentDate');
    if (view === 'month') {
      const d = new Date(current);
      d.setMonth(d.getMonth() + direction);
      set('currentDate', d);
      callbacks.onNavigate?.();
      return;
    }
    let delta;
    if (view === 'week') {
      delta = direction * 7;
    } else if (view === 'nday') {
      delta = direction * get('ndayCount');
    } else {
      delta = direction;
    }
    set('currentDate', addDays(current, delta));
    callbacks.onNavigate?.();
  }

  function navigateToday() {
    set('currentDate', new Date());
    callbacks.onNavigate?.();
  }

  function switchView(view) {
    set('currentView', view);
    callbacks.onViewChange?.(view);
  }

  function updateTitle(title) {
    dateDisplay.textContent = title;
  }

  function updateActiveView() {
    const view = get('currentView');
    dayBtn.classList.toggle('active', view === 'day');
    ndayBtn.classList.toggle('active', view === 'nday');
    weekBtn.classList.toggle('active', view === 'week');
    monthBtn.classList.toggle('active', view === 'month');
  }

  /**
   * Add a widget element to the header bar (used by extensions).
   * @param {{ element: HTMLElement }} opts
   */
  function addWidget({ element }) {
    if (element) widgetGroup.appendChild(element);
  }

  subscribe('currentView', updateActiveView);
  subscribe('ndayCount', (n) => { ndayCount.value = String(n); });
  updateActiveView();

  return { updateTitle, addWidget };
}
