// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { INITIAL_DATA } from '../../src/frontend/js/consts.js';
import { SETTINGS_SCHEMA } from '../../src/frontend/js/components/settings-schema.js';

/**
 * Extract all setting keys from the schema.
 * Handles both plain field arrays and { fields, helpText } objects.
 */
function getSchemaKeys() {
  const keys = [];
  for (const sections of Object.values(SETTINGS_SCHEMA)) {
    for (const sectionValue of Object.values(sections)) {
      const fields = Array.isArray(sectionValue) ? sectionValue : sectionValue.fields;
      for (const field of fields) {
        keys.push(field.key);
      }
    }
  }
  return keys;
}

// Keys in INITIAL_DATA.settings() that are intentionally not in the UI schema
// (managed programmatically, not through the settings dialog).
const NON_UI_KEYS = new Set([
  'keyboard_shortcuts',
  'saved_views',
  'saved_colors',
  'recent_colors',
  'last_view',
  'last_date',
  'version',
]);

describe('settings sync', () => {
  const defaults = INITIAL_DATA.settings();
  const schemaKeys = getSchemaKeys();
  const defaultKeys = Object.keys(defaults);

  it('every schema key has a default in INITIAL_DATA.settings()', () => {
    const missing = schemaKeys.filter(k => !(k in defaults));
    expect(missing, `Schema keys missing from INITIAL_DATA.settings(): ${missing.join(', ')}`).toEqual([]);
  });

  it('every default key is either in the schema or in the NON_UI_KEYS allowlist', () => {
    const schemaKeySet = new Set(schemaKeys);
    const unexpected = defaultKeys.filter(k => !schemaKeySet.has(k) && !NON_UI_KEYS.has(k));
    expect(unexpected, `INITIAL_DATA keys not in schema or allowlist: ${unexpected.join(', ')}`).toEqual([]);
  });

  it('schema has no duplicate keys', () => {
    const seen = new Set();
    const dupes = schemaKeys.filter(k => {
      if (seen.has(k)) return true;
      seen.add(k);
      return false;
    });
    expect(dupes, `Duplicate schema keys: ${dupes.join(', ')}`).toEqual([]);
  });
});
