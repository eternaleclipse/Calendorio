/**
 * Event factory shared between the frontend (browser) and Node.js backend.
 * The single source of truth for how new event objects are constructed.
 */

import { DEFAULT_EVENT } from './constants.js';

/**
 * Create a fully-formed event object from defaults + overrides.
 *
 * An ID is auto-generated via crypto.randomUUID() unless the caller supplies
 * one in overrides (e.g. seed events with stable IDs like 'welcome-install').
 * extra_data is always deep-merged so extensions don't clobber each other.
 *
 * @param {Object} overrides — only the fields that differ from DEFAULT_EVENT
 * @returns {Object}
 */
export function createEvent(overrides = {}) {
  const now = new Date().toISOString();
  return {
    ...DEFAULT_EVENT,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
    ...overrides,
    extra_data: { ...DEFAULT_EVENT.extra_data, ...(overrides.extra_data ?? {}) },
  };
}
