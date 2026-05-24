/**
 * Platform-specific OS notification dispatch.
 *
 * Linux: uses notify-send.
 * Other platforms: extend here (e.g. Capacitor native API on Android).
 *
 * ES module.
 */

import { execFile } from 'child_process';

/**
 * Send an OS notification.
 * @param {string} title
 * @param {string} body
 * @param {{ replaceId?: number, expireMs?: number }} [options]
 */
export function notify(title, body, options = {}) {
  const args = [];
  if (options.replaceId != null) args.push('-r', String(options.replaceId));
  if (options.expireMs != null) args.push('-t', String(options.expireMs));
  args.push(title, body);
  execFile('/usr/bin/notify-send', args, (err) => {
    if (err) console.warn('notify-send failed:', err.message);
  });
}
