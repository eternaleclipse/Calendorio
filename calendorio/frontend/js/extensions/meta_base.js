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
  'view_switcher',
  'ui_shortcuts',
  'drag',
  'drag_create',
  'command_palette',
  'search_panel',
  'clipboard',
  'templates',
  'recurring_split',
  'event_modifiers',
  'location_link',
  'reminders',
  'refresh_watcher',
  'trash',
  'rules',
  'hidden_calendar_toast',
  'storage_area',
  'ical',
  'detail_tooltip',
];
export function activate() {}
