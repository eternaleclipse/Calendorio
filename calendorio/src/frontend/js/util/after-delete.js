/**
 * after-delete — shared helper for post-delete event selection.
 *
 * Pure function: given sorted events, deleted IDs, and the primary event's
 * position, returns the event to select next according to the user's
 * `after_delete_select` setting.
 */

/**
 * Pick the event to select after a delete operation.
 *
 * @param {Array}  sorted      - getVisibleEventsSorted() snapshot taken BEFORE deletion
 * @param {Set}    deletedIds  - IDs being deleted
 * @param {object|null} primary - the primary selected event (getSelectedEvent()) before deletion
 * @param {string} mode        - 'next' | 'previous' | 'first_in_day' | 'first_in_view' | 'none'
 * @returns {object|null} the event to select, or null for no selection
 */
export function pickAfterDelete(sorted, deletedIds, primary, mode) {
  if (mode === 'none') return null;

  const remaining = sorted.filter(e => !deletedIds.has(e.id));
  if (remaining.length === 0) return null;

  if (mode === 'first_in_view') {
    return remaining[0];
  }

  // All position-relative modes need the primary's index in the original sorted list
  const primaryIdx = primary
    ? sorted.findIndex(e => e.id === primary.id)
    : -1;

  if (mode === 'first_in_day' && primary?.start) {
    const dayStr = new Date(primary.start).toDateString();
    const sameDay = remaining.find(e => e.start && new Date(e.start).toDateString() === dayStr);
    return sameDay || remaining[0];
  }

  if (mode === 'next') {
    // First non-deleted event AFTER the primary's position
    const after = sorted.slice(primaryIdx + 1).find(e => !deletedIds.has(e.id));
    return after || remaining[remaining.length - 1];
  }

  if (mode === 'previous') {
    // Last non-deleted event BEFORE the primary's position
    for (let i = primaryIdx - 1; i >= 0; i--) {
      if (!deletedIds.has(sorted[i].id)) return sorted[i];
    }
    return remaining[0];
  }

  return remaining[0];
}
