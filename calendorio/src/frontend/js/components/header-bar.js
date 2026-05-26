import { el, clearChildren } from '../util/dom.js';
import { addDays } from '../util/date.js';
import { showSettingsDialog } from './settings-dialog.js';
import { createSavedViewsDropdown } from './saved-views.js';
import { get, set, getSettings, subscribe } from '../state.js';
import { saveSettings } from '../storage.js';
import { bus } from '../util/event-bus.js';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const TITLE_TOKEN_RE = /(January|February|March|April|May|June|July|August|September|October|November|December|\b\d{4}\b)/g;

// ── Clickable month/year tokens in the title bar ─────────────────────────────

let openPopover = null;
function closeDatePopover() {
  if (!openPopover) return;
  openPopover.cleanup?.();
  openPopover.el.remove();
  openPopover = null;
}
function openDatePopover(anchor, items, onSelect) {
  closeDatePopover();
  const popover = el('div', { class: 'date-picker-popover' });
  for (const it of items) {
    const btn = el('button', {
      class: 'date-picker-item' + (it.active ? ' active' : ''),
      type: 'button',
      textContent: it.label,
      onClick: () => { onSelect(it.value); closeDatePopover(); },
    });
    popover.appendChild(btn);
  }
  const r = anchor.getBoundingClientRect();
  popover.style.cssText = `position:fixed;top:${r.bottom + 4}px;left:${r.left}px;z-index:1500;`;
  document.body.appendChild(popover);
  popover.querySelector('.active')?.scrollIntoView({ block: 'center' });
  const onDown = (e) => { if (!popover.contains(e.target)) closeDatePopover(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeDatePopover(); } };
  setTimeout(() => {
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
  }, 0);
  openPopover = {
    el: popover,
    cleanup: () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    },
  };
}

function showMonthPicker(anchor) {
  const cur = get('currentDate').getMonth();
  const items = MONTH_NAMES.map((name, i) => ({ label: name, value: i, active: i === cur }));
  openDatePopover(anchor, items, (m) => {
    const d = new Date(get('currentDate'));
    d.setMonth(m);
    bus.emit('navigate', { date: d });
  });
}

function showYearPicker(anchor) {
  const cur = get('currentDate').getFullYear();
  const items = [];
  for (let y = cur - 10; y <= cur + 10; y++) items.push({ label: String(y), value: y, active: y === cur });
  openDatePopover(anchor, items, (y) => {
    const d = new Date(get('currentDate'));
    d.setFullYear(y);
    bus.emit('navigate', { date: d });
  });
}

function buildMonthToken(label) {
  const s = el('span', {
    class: 'date-display-token date-display-month',
    textContent: label,
    title: 'Click to pick a month · scroll to step',
  });
  s.addEventListener('click', () => showMonthPicker(s));
  s.addEventListener('wheel', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const d = new Date(get('currentDate'));
    d.setMonth(d.getMonth() + (e.deltaY > 0 ? 1 : -1));
    bus.emit('navigate', { date: d });
  }, { passive: false });
  return s;
}

function buildYearToken(year) {
  const s = el('span', {
    class: 'date-display-token date-display-year',
    textContent: String(year),
    title: 'Click to pick a year · scroll to step',
  });
  s.addEventListener('click', () => showYearPicker(s));
  s.addEventListener('wheel', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const d = new Date(get('currentDate'));
    d.setFullYear(d.getFullYear() + (e.deltaY > 0 ? 1 : -1));
    bus.emit('navigate', { date: d });
  }, { passive: false });
  return s;
}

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
    title: 'Menu \u2014 calendars & trash',
    onClick: () => callbacks.onToggleSidebar?.(),
  });

  const prevBtn = el('button', { class: 'btn btn-icon', textContent: '\u2039', onClick: () => navigate(-1) });
  const nextBtn = el('button', { class: 'btn btn-icon', textContent: '\u203A', onClick: () => navigate(1) });
  const todayBtn = el('button', { class: 'btn', textContent: 'Today', onClick: () => navigateToday() });

  const dateDisplay = el('span', { class: 'date-display' });
  // Wheel anywhere on the title (outside a month/year token) steps by the
  // current view's natural unit: 1 day in day view, N days in n-day view, a
  // week, month, or year for the rest.
  dateDisplay.addEventListener('wheel', (e) => {
    e.preventDefault();
    const view = get('currentView');
    const dir = e.deltaY > 0 ? 1 : -1;
    const d = new Date(get('currentDate'));
    if (view === 'day')        d.setDate(d.getDate() + dir);
    else if (view === 'nday')  d.setDate(d.getDate() + dir * (get('ndayCount') || 5));
    else if (view === 'week')  d.setDate(d.getDate() + dir * 7);
    else if (view === 'month') d.setMonth(d.getMonth() + dir);
    else if (view === 'year')  d.setFullYear(d.getFullYear() + dir);
    else return;
    bus.emit('navigate', { date: d });
  }, { passive: false });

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
  const yearBtn = el('button', { class: 'btn', textContent: 'Year', onClick: () => switchView('year') });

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
  const viewGroup = el('div', { class: 'view-group' }, [dayBtn, ndayBtn, weekBtn, monthBtn, yearBtn, savedViewsDropdown]);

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
    if (view === 'year') {
      const d = new Date(current);
      d.setFullYear(d.getFullYear() + direction);
      set('currentDate', d);
      callbacks.onNavigate?.();
      return;
    }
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

  // Wrap an intermediate text chunk (day range, separators…) so it gets the
  // same hover-highlight as the month/year tokens. Leading/trailing whitespace
  // is left as plain text so the highlight hugs the actual content.
  function appendStepChunk(text) {
    if (!text) return;
    const [, lead, body, trail] = text.match(/^(\s*)(.*?)(\s*)$/s);
    if (lead) dateDisplay.appendChild(document.createTextNode(lead));
    if (body) {
      dateDisplay.appendChild(el('span', {
        class: 'date-display-token date-display-step',
        textContent: body,
        title: 'Scroll to step',
      }));
    }
    if (trail) dateDisplay.appendChild(document.createTextNode(trail));
  }

  function updateTitle(title) {
    clearChildren(dateDisplay);
    let last = 0, m;
    TITLE_TOKEN_RE.lastIndex = 0;
    while ((m = TITLE_TOKEN_RE.exec(title)) !== null) {
      if (m.index > last) appendStepChunk(title.slice(last, m.index));
      const tok = m[0];
      if (/^\d{4}$/.test(tok)) dateDisplay.appendChild(buildYearToken(parseInt(tok, 10)));
      else dateDisplay.appendChild(buildMonthToken(tok));
      last = m.index + tok.length;
    }
    if (last < title.length) appendStepChunk(title.slice(last));
  }

  function updateActiveView() {
    const view = get('currentView');
    dayBtn.classList.toggle('active', view === 'day');
    ndayBtn.classList.toggle('active', view === 'nday');
    weekBtn.classList.toggle('active', view === 'week');
    monthBtn.classList.toggle('active', view === 'month');
    yearBtn.classList.toggle('active', view === 'year');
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

  // Optional header buttons (N-Day, Saved Views) — hidden unless enabled in settings.
  function updateOptionalButtons() {
    ndayBtn.classList.toggle('hidden', !getSettings('show_nday_button'));
    savedViewsDropdown.classList.toggle('hidden', !getSettings('show_saved_views'));
  }
  subscribe('settings', updateOptionalButtons);
  updateOptionalButtons();
  updateActiveView();

  return { updateTitle, addWidget };
}
