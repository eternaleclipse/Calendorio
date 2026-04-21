/**
 * Platform detection and screen-size utilities.
 *
 * Centralizes the narrow-screen breakpoint (768px — matches mobile.css)
 * and platform detection so these constants aren't scattered as magic numbers.
 */

/** Breakpoint below which the app is considered "narrow" (mobile-like). Matches mobile.css. */
export const NARROW_BREAKPOINT_PX = 768;

/** True if the viewport is at or below the narrow breakpoint. */
export function isNarrowScreen() {
  return window.innerWidth <= NARROW_BREAKPOINT_PX;
}

/**
 * Returns the platform string ('linux', 'darwin', 'win32', 'android', 'unknown').
 * Reads from the Electron preload bridge; falls back to 'unknown'.
 */
export function getPlatform() {
  return window.storageBackend?.getPlatform?.() ?? 'unknown';
}

/**
 * Sets the platform class on <html> for platform-specific CSS.
 * Call once at startup.
 */
export function initPlatform() {
  document.documentElement.dataset.platform = getPlatform();
}
