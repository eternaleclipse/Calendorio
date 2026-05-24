/**
 * Toast notification system.
 *
 * Usage:
 *   showToast('Event created', { type: 'success', duration: 3000 });
 *   const dismiss = showToast('Working...', { duration: 0 }); // persistent
 *   dismiss(); // call to remove it
 */

import { getSettings } from '../state.js';

let container = null;

function ensureContainer() {
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  return container;
}

/**
 * Show a toast message.
 *
 * @param {string} message - text to display
 * @param {Object} [opts]
 * @param {number} [opts.duration=3000] - ms before auto-dismiss (0 = no auto-dismiss)
 * @param {'info'|'success'|'warn'|'error'} [opts.type='info']
 * @returns {Function} dismiss - call to remove the toast early
 */
export function showToast(message, { duration, type = 'info' } = {}) {
  if (duration === undefined) duration = getSettings('toast_duration_ms');
  const ct = ensureContainer();
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  ct.appendChild(toast);

  // Animate in after paint
  requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('toast-visible')));

  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    toast.classList.remove('toast-visible');
    const onEnd = () => { if (toast.parentNode) toast.remove(); };
    toast.addEventListener('transitionend', onEnd, { once: true });
    // Fallback if transition doesn't fire
    setTimeout(onEnd, 400);
  };

  if (duration > 0) {
    setTimeout(dismiss, duration);
  }

  toast.addEventListener('click', dismiss);
  return dismiss;
}

/**
 * Log an error and show an error toast to the user.
 * Use this in catch blocks for user-initiated actions (save, delete, etc.).
 */
export function showErrorToast(message, err) {
  console.error(message + ':', err);
  showToast(message, { type: 'error' });
}
