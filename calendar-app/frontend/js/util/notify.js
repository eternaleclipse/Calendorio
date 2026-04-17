/**
 * Platform-abstracted notification.
 *
 * Calls window.storageBackend.notify(title, body, options) which must be
 * provided by the platform (Electron preload, Capacitor plugin, etc).
 *
 * Options:
 *   replaceId?: number   - Replace notification with this ID (Linux notify-send -r)
 *   expireMs?: number    - Auto-dismiss after this many milliseconds (Linux notify-send -t)
 */

export function notify(title, body, options = {}) {
  window.storageBackend?.notify?.(title, body, options);
}
