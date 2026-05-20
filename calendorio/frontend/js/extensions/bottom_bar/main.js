/**
 * bottom_bar extension
 *
 * Mobile-friendly bottom navigation bar. Each button just calls
 * calendar.fireAction(id) — zero coupling to other extensions' internals.
 *
 * Items, order, and labels are configurable via the `bottom_bar_items`
 * setting in settings-registry.js (a list of { actionId, icon, label }).
 */

export function activate(calendar) {
  const isAndroid = calendar.getPlatform() === 'android';
  if (!isAndroid && !calendar.getSettings('touch_input_force_enable')) return;

  const items = calendar.getSettings('bottom_bar_items');
  if (!Array.isArray(items) || items.length === 0) return;

  const bar = document.createElement('nav');
  bar.className = 'bottom-bar';

  for (const { actionId, icon, label } of items) {
    const btn = document.createElement('button');
    btn.className = 'bottom-bar-btn';
    btn.title = label;
    btn.innerHTML = `<span class="bb-icon">${icon}</span><span class="bb-label">${label}</span>`;
    btn.addEventListener('click', () => calendar.fireAction(actionId));
    bar.appendChild(btn);
  }

  document.getElementById('app').appendChild(bar);
  document.documentElement.style.setProperty('--bottom-bar-height', '56px');
}
