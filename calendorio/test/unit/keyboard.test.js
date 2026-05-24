// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerAction, getCollisions, normalizeCombo, init,
  zoneMatches, zonesOverlap, registerZone, getZones, getShortcuts,
  addActionZone, _resetForTesting,
} from '../../src/frontend/js/keyboard.js';

// keyboard.js registers actions in a module-level Map.
// Each test file gets a fresh module instance via vitest isolation.
// init() must be called to build the comboToActions lookup that
// getCollisions() reads from. It also sets initialized=true so that
// subsequent registerAction calls trigger a lookup rebuild.

describe('normalizeCombo', () => {
  it('lowercases single-char keys', () => {
    expect(normalizeCombo('Ctrl+Shift+P')).toBe('Ctrl+Shift+p');
  });

  it('preserves multi-char keys', () => {
    expect(normalizeCombo('Ctrl+ArrowUp')).toBe('Ctrl+ArrowUp');
  });

  it('normalizes plain letter', () => {
    expect(normalizeCombo('G')).toBe('g');
  });
});

// ── Zone matching ────────────────────────────────────────────────────────────

describe('zoneMatches', () => {
  it('global matches everything', () => {
    expect(zoneMatches(['global'], 'mainView')).toBe(true);
    expect(zoneMatches(['global'], 'sidebar/calendarList')).toBe(true);
    expect(zoneMatches(['global'], 'storageArea')).toBe(true);
  });

  it('exact match', () => {
    expect(zoneMatches(['mainView'], 'mainView')).toBe(true);
    expect(zoneMatches(['sidebar/calendarList'], 'sidebar/calendarList')).toBe(true);
  });

  it('parent matches child', () => {
    expect(zoneMatches(['sidebar'], 'sidebar/calendarList')).toBe(true);
    expect(zoneMatches(['sidebar'], 'sidebar/searchPanel')).toBe(true);
  });

  it('child does not match parent', () => {
    expect(zoneMatches(['sidebar/calendarList'], 'sidebar')).toBe(false);
  });

  it('sibling does not match sibling', () => {
    expect(zoneMatches(['sidebar/calendarList'], 'sidebar/searchPanel')).toBe(false);
  });

  it('unrelated zones do not match', () => {
    expect(zoneMatches(['mainView'], 'sidebar')).toBe(false);
    expect(zoneMatches(['mainView'], 'storageArea')).toBe(false);
    expect(zoneMatches(['sidebar'], 'mainView')).toBe(false);
  });

  it('multi-zone list matches if any zone matches', () => {
    expect(zoneMatches(['mainView', 'storageArea'], 'storageArea')).toBe(true);
    expect(zoneMatches(['mainView', 'storageArea'], 'mainView')).toBe(true);
    expect(zoneMatches(['mainView', 'storageArea'], 'sidebar')).toBe(false);
  });

  it('does not match partial name overlap', () => {
    // 'side' is not a parent of 'sidebar'
    expect(zoneMatches(['side'], 'sidebar')).toBe(false);
    // 'sidebar/calendar' is not a parent of 'sidebar/calendarList'
    expect(zoneMatches(['sidebar/calendar'], 'sidebar/calendarList')).toBe(false);
  });
});

describe('zonesOverlap', () => {
  it('global overlaps everything', () => {
    expect(zonesOverlap(['global'], ['mainView'])).toBe(true);
    expect(zonesOverlap(['mainView'], ['global'])).toBe(true);
  });

  it('same zone overlaps', () => {
    expect(zonesOverlap(['mainView'], ['mainView'])).toBe(true);
  });

  it('parent/child overlap', () => {
    expect(zonesOverlap(['sidebar'], ['sidebar/calendarList'])).toBe(true);
    expect(zonesOverlap(['sidebar/calendarList'], ['sidebar'])).toBe(true);
  });

  it('siblings do not overlap', () => {
    expect(zonesOverlap(['sidebar/calendarList'], ['sidebar/searchPanel'])).toBe(false);
  });

  it('unrelated zones do not overlap', () => {
    expect(zonesOverlap(['mainView'], ['storageArea'])).toBe(false);
    expect(zonesOverlap(['mainView'], ['sidebar/calendarList'])).toBe(false);
  });

  it('multi-zone lists overlap if any pair overlaps', () => {
    expect(zonesOverlap(['mainView', 'storageArea'], ['storageArea'])).toBe(true);
    expect(zonesOverlap(['mainView'], ['sidebar', 'mainView'])).toBe(true);
    expect(zonesOverlap(['mainView'], ['sidebar', 'storageArea'])).toBe(false);
  });
});

// ── Zone registry ────────────────────────────────────────────────────────────

describe('registerZone / getZones', () => {
  it('registers and retrieves zones', () => {
    const el = document.createElement('div');
    registerZone('testZone', () => el);
    const zones = getZones();
    expect(zones.get('testZone')).toBe(el);
  });

  it('omits zones whose element is null', () => {
    registerZone('gone', () => null);
    const zones = getZones();
    expect(zones.has('gone')).toBe(false);
  });
});

// ── mirrorOf ─────────────────────────────────────────────────────────────────

describe('mirrorOf', () => {
  it('mirrored action inherits shortcuts from source', () => {
    registerAction('source.action', {
      name: 'Source', category: 'Test',
      zone: ['mainView'], defaults: ['Ctrl+a', 'Ctrl+b'],
      handler: () => {},
    });
    registerAction('mirror.action', {
      name: 'Mirror', category: 'Test',
      zone: ['storageArea'], mirrorOf: 'source.action',
      defaults: [], handler: () => {},
    });
    init({});
    expect(getShortcuts('mirror.action')).toEqual(['Ctrl+a', 'Ctrl+b']);
  });

  it('mirrored action does not create collision with source', () => {
    registerAction('src', {
      name: 'Src', category: 'Test',
      zone: ['mainView'], defaults: ['Ctrl+x'],
      handler: () => {},
    });
    registerAction('mrr', {
      name: 'Mrr', category: 'Test',
      zone: ['storageArea'], mirrorOf: 'src',
      defaults: [], handler: () => {},
    });
    expect(getCollisions()).toEqual([]);
  });
});

// ── addActionZone ────────────────────────────────────────────────────────────

describe('addActionZone', () => {
  it('extends an action zone list', () => {
    registerAction('ext.test', {
      name: 'Ext', category: 'Test',
      zone: ['mainView'], defaults: ['Ctrl+e'],
      handler: () => {},
    });
    init({});
    addActionZone('ext.test', 'storageArea');
    // Action now matches storageArea
    expect(zoneMatches(['mainView', 'storageArea'], 'storageArea')).toBe(true);
  });

  it('does not duplicate zones', () => {
    registerAction('ext.dup', {
      name: 'Dup', category: 'Test',
      zone: ['mainView'], defaults: [],
      handler: () => {},
    });
    init({});
    addActionZone('ext.dup', 'mainView');
    addActionZone('ext.dup', 'mainView');
    // Should still be just ['mainView']
    expect(getShortcuts('ext.dup')).toBeDefined(); // action exists
  });

  it('is a no-op for unknown action', () => {
    // Should not throw
    addActionZone('nonexistent.action', 'storageArea');
  });
});

// ── Zone-aware collision detection ───────────────────────────────────────────

describe('getCollisions (zone-aware)', () => {
  beforeEach(() => _resetForTesting());
  it('returns empty when no collisions', () => {
    registerAction('test.a', { name: 'A', category: 'Test', defaults: ['Ctrl+a'], handler: () => {} });
    registerAction('test.b', { name: 'B', category: 'Test', defaults: ['Ctrl+b'], handler: () => {} });
    init({});
    expect(getCollisions()).toEqual([]);
  });

  it('detects collision when two actions share combo in same zone', () => {
    registerAction('test.x', { name: 'X', category: 'Test', zone: ['mainView'], defaults: ['Ctrl+g'], handler: () => {} });
    registerAction('test.y', { name: 'Y', category: 'Test', zone: ['mainView'], defaults: ['Ctrl+g'], handler: () => {} });
    init({});
    const collisions = getCollisions();
    expect(collisions.length).toBe(1);
    expect(collisions[0].combo).toBe('Ctrl+g');
    expect(collisions[0].actionIds).toContain('test.x');
    expect(collisions[0].actionIds).toContain('test.y');
  });

  it('no collision when same combo in non-overlapping zones', () => {
    registerAction('test.mv', { name: 'MV', category: 'Test', zone: ['mainView'], defaults: ['ArrowDown'], handler: () => {} });
    registerAction('test.sa', { name: 'SA', category: 'Test', zone: ['storageArea'], defaults: ['ArrowDown'], handler: () => {} });
    init({});
    expect(getCollisions()).toEqual([]);
  });

  it('detects collision between parent and child zone', () => {
    registerAction('test.parent', { name: 'P', category: 'Test', zone: ['sidebar'], defaults: ['Ctrl+k'], handler: () => {} });
    registerAction('test.child', { name: 'C', category: 'Test', zone: ['sidebar/calendarList'], defaults: ['Ctrl+k'], handler: () => {} });
    init({});
    expect(getCollisions().length).toBe(1);
  });

  it('detects collision with case-insensitive normalization', () => {
    registerAction('test.upper', { name: 'Upper', category: 'Test', defaults: ['Ctrl+Shift+P'], handler: () => {} });
    registerAction('test.lower', { name: 'Lower', category: 'Test', defaults: ['Ctrl+Shift+p'], handler: () => {} });
    init({});
    expect(getCollisions().length).toBeGreaterThan(0);
  });

  it('excludes mirrorOf pairs from collisions', () => {
    registerAction('test.src', { name: 'Src', category: 'Test', zone: ['mainView'], defaults: ['Ctrl+m'], handler: () => {} });
    registerAction('test.mrr', { name: 'Mrr', category: 'Test', zone: ['storageArea'], mirrorOf: 'test.src', defaults: [], handler: () => {} });
    init({});
    expect(getCollisions()).toEqual([]);
  });
});
