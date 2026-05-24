/**
 * Convert an OS-native filesystem path to a URL-style segment.
 *
 * On Windows, path.join / path.relative produce backslash-separated paths,
 * but URLs always use forward slashes. This helper makes path-to-URL
 * conversions cross-platform.
 *
 * ES module.
 */

/**
 * @param {string} p
 * @returns {string}
 */
export function pathToUrlSegment(p) {
  return p.replace(/\\/g, '/');
}
