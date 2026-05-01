// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerAction, getCollisions, normalizeCombo, init,
} from '../../frontend/js/keyboard.js';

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

describe('getCollisions', () => {
  it('returns empty when no collisions', () => {
    registerAction('test.a', { name: 'A', category: 'Test', defaults: ['Ctrl+a'], handler: () => {} });
    registerAction('test.b', { name: 'B', category: 'Test', defaults: ['Ctrl+b'], handler: () => {} });
    init({});
    expect(getCollisions()).toEqual([]);
  });

  it('detects collision when two actions share a combo', () => {
    registerAction('test.x', { name: 'X', category: 'Test', defaults: ['Ctrl+g'], handler: () => {} });
    registerAction('test.y', { name: 'Y', category: 'Test', defaults: ['Ctrl+g'], handler: () => {} });
    const collisions = getCollisions();
    expect(collisions.length).toBe(1);
    expect(collisions[0].combo).toBe('Ctrl+g');
    expect(collisions[0].actionIds).toContain('test.x');
    expect(collisions[0].actionIds).toContain('test.y');
  });

  it('detects collision with case-insensitive normalization', () => {
    registerAction('test.upper', { name: 'Upper', category: 'Test', defaults: ['Ctrl+Shift+P'], handler: () => {} });
    registerAction('test.lower', { name: 'Lower', category: 'Test', defaults: ['Ctrl+Shift+p'], handler: () => {} });
    const collisions = getCollisions();
    expect(collisions.length).toBeGreaterThan(0);
  });
});
