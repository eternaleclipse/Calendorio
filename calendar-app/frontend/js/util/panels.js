/**
 * Responsive panel visibility helpers.
 *
 * Shared logic for sidebar (#calendar-panel) and right panel (#right-panel):
 *   narrow screens → .open class (hidden by default, shown when open)
 *   wide screens   → .collapsed class (shown by default, hidden when collapsed)
 */

import { isNarrowScreen } from './platform.js';

export function togglePanel(elementId) {
  const panel = document.getElementById(elementId);
  if (!panel) return;
  if (isNarrowScreen()) { panel.classList.toggle('open'); }
  else { panel.classList.toggle('collapsed'); }
}

export function showPanel(elementId) {
  const panel = document.getElementById(elementId);
  if (!panel) return;
  if (isNarrowScreen()) { panel.classList.add('open'); }
  else { panel.classList.remove('collapsed'); }
}

export function hidePanel(elementId) {
  const panel = document.getElementById(elementId);
  if (!panel) return;
  if (isNarrowScreen()) { panel.classList.remove('open'); }
  else { panel.classList.add('collapsed'); }
}

export function isPanelOpen(elementId) {
  const panel = document.getElementById(elementId);
  if (!panel) return false;
  if (isNarrowScreen()) return panel.classList.contains('open');
  return !panel.classList.contains('collapsed');
}
