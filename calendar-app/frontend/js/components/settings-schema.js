/**
 * Settings schema — generated from the settings registry.
 *
 * Structure: { tabName: { sectionName: fieldArray | { fields, helpText } } }
 *
 * The registry (settings-registry.js) is the single source of truth for
 * setting keys, defaults, labels, types, and UI metadata.
 */

import { buildSchema } from '../settings-registry.js';

export const SETTINGS_SCHEMA = buildSchema();
