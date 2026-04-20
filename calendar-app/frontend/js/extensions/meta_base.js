/**
 * meta_base — the default "load everything" extension.
 *
 * Depends on all shipped extensions. When extensions.json lists ["meta_base"],
 * the dependency resolver pulls in everything listed here.
 */
export const dependencies = [
  'undo',
  'context_menu',
  'event_navigation',
  'navigation',
  'quick_edit',
  'event_ops',
  'event_toggles',
  'view_shortcuts',
  'ui_shortcuts',
  'drag',
  'command_palette',
  'search_panel',
  'search_panel_ui',
  'templates',
  'recurring_split',
  'event_modifiers',
  'location_link',
  'reminders',
  'refresh_watcher',
  'trash',
];
export function activate() {}
