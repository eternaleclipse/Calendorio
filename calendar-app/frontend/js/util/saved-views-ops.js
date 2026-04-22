/**
 * Pure operations for saved views.
 *
 * No state or storage imports — callers pass data in, get data back.
 * Used by both the saved-views dropdown (component) and view-switcher (extension).
 */

/**
 * Build a saved-view snapshot from current state.
 *
 * @param {string} name
 * @param {string} currentView  - 'day'|'nday'|'week'|'month'
 * @param {number} ndayCount
 * @param {Array}  calendars    - full calendar objects with .id and .visible
 * @returns {Object} saved view object with UUID
 */
export function buildViewSnapshot(name, currentView, ndayCount, calendars) {
  return {
    id: crypto.randomUUID(),
    name,
    view_type: currentView,
    nday_count: currentView === 'nday' ? ndayCount : undefined,
    visibleCalendars: calendars.filter(c => c.visible).map(c => c.id),
    hiddenCalendars: calendars.filter(c => !c.visible).map(c => c.id),
  };
}

/**
 * Check if a saved view matches the current app state.
 *
 * @param {Object} view         - saved view object
 * @param {string} currentView  - current view type
 * @param {number} ndayCount    - current nday count
 * @param {Array}  calendars    - current calendar objects
 * @returns {boolean}
 */
export function isCurrentViewMatch(view, currentView, ndayCount, calendars) {
  if (view.view_type !== currentView) return false;
  if (view.view_type === 'nday' && view.nday_count !== ndayCount) return false;
  if (!view.visibleCalendars) return true; // legacy view without visibility data
  const currentVisible = new Set(calendars.filter(c => c.visible).map(c => c.id));
  const savedVisible = new Set(view.visibleCalendars);
  if (currentVisible.size !== savedVisible.size) return false;
  for (const id of currentVisible) {
    if (!savedVisible.has(id)) return false;
  }
  return true;
}

/**
 * Format a human-readable label for a saved view.
 *
 * @param {Object} view - saved view object
 * @returns {string} e.g. "Week", "5-day", "Month (2 hidden)"
 */
export function formatViewLabel(view) {
  let label = view.view_type === 'nday'
    ? `${view.nday_count}-day`
    : view.view_type.charAt(0).toUpperCase() + view.view_type.slice(1);
  const hiddenCount = view.hiddenCalendars?.length ?? 0;
  if (hiddenCount > 0) label += ` (${hiddenCount} hidden)`;
  return label;
}

/**
 * Generate a default name for a new saved view.
 *
 * @param {string} currentView
 * @param {number} ndayCount
 * @returns {string} e.g. "Week View", "5-Day View"
 */
export function defaultViewName(currentView, ndayCount) {
  return currentView === 'nday'
    ? `${ndayCount}-Day View`
    : currentView.charAt(0).toUpperCase() + currentView.slice(1) + ' View';
}
