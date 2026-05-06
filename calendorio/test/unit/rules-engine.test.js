// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import {
  evaluateCondition,
  evaluateConditions,
  findMatchingRules,
  computeChanges,
  groupConditionsByOr,
  isValidRegex,
  summarizeConditions,
  UNARY_OPERATORS,
} from '../../frontend/js/util/rules-engine.js';

// ── evaluateCondition ──

describe('evaluateCondition', () => {
  const event = { title: 'Factorio Session', description: 'Playing with friends', calendar_id: 'cal-1', duration_minutes: 60, is_break: false, all_day: false };

  // String: contains
  it('contains matches substring (case-insensitive)', () => {
    expect(evaluateCondition({ field: 'title', operator: 'contains', value: 'factorio' }, event)).toBe(true);
    expect(evaluateCondition({ field: 'title', operator: 'contains', value: 'FACTORIO' }, event)).toBe(true);
    expect(evaluateCondition({ field: 'title', operator: 'contains', value: 'minecraft' }, event)).toBe(false);
  });

  it('contains with case_sensitive', () => {
    expect(evaluateCondition({ field: 'title', operator: 'contains', value: 'Factorio', case_sensitive: true }, event)).toBe(true);
    expect(evaluateCondition({ field: 'title', operator: 'contains', value: 'factorio', case_sensitive: true }, event)).toBe(false);
  });

  it('not_contains is the inverse', () => {
    expect(evaluateCondition({ field: 'title', operator: 'not_contains', value: 'factorio' }, event)).toBe(false);
    expect(evaluateCondition({ field: 'title', operator: 'not_contains', value: 'minecraft' }, event)).toBe(true);
  });

  // String: is
  it('is matches exact string (case-insensitive)', () => {
    expect(evaluateCondition({ field: 'title', operator: 'is', value: 'factorio session' }, event)).toBe(true);
    expect(evaluateCondition({ field: 'title', operator: 'is', value: 'factorio' }, event)).toBe(false);
  });

  it('is_not is the inverse', () => {
    expect(evaluateCondition({ field: 'title', operator: 'is_not', value: 'factorio session' }, event)).toBe(false);
    expect(evaluateCondition({ field: 'title', operator: 'is_not', value: 'other' }, event)).toBe(true);
  });

  // String: matches (regex)
  it('matches uses regex', () => {
    expect(evaluateCondition({ field: 'title', operator: 'matches', value: '^Fact.*ion$' }, event)).toBe(true);
    expect(evaluateCondition({ field: 'title', operator: 'matches', value: '^minecraft' }, event)).toBe(false);
  });

  it('matches with case_sensitive changes regex flags', () => {
    expect(evaluateCondition({ field: 'title', operator: 'matches', value: '^factorio', case_sensitive: true }, event)).toBe(false);
    expect(evaluateCondition({ field: 'title', operator: 'matches', value: '^Factorio', case_sensitive: true }, event)).toBe(true);
  });

  it('invalid regex returns false (no crash)', () => {
    expect(evaluateCondition({ field: 'title', operator: 'matches', value: '[invalid' }, event)).toBe(false);
  });

  // String: is_empty / is_not_empty
  it('is_empty matches empty string', () => {
    const emptyEvent = { ...event, title: '' };
    expect(evaluateCondition({ field: 'title', operator: 'is_empty' }, emptyEvent)).toBe(true);
    expect(evaluateCondition({ field: 'title', operator: 'is_empty' }, event)).toBe(false);
  });

  it('is_not_empty matches non-empty string', () => {
    const emptyEvent = { ...event, title: '' };
    expect(evaluateCondition({ field: 'title', operator: 'is_not_empty' }, event)).toBe(true);
    expect(evaluateCondition({ field: 'title', operator: 'is_not_empty' }, emptyEvent)).toBe(false);
  });

  it('is_empty treats null/undefined as empty', () => {
    const nullEvent = { ...event, title: null };
    const undefEvent = { ...event };
    delete undefEvent.title;
    expect(evaluateCondition({ field: 'title', operator: 'is_empty' }, nullEvent)).toBe(true);
    expect(evaluateCondition({ field: 'title', operator: 'is_empty' }, undefEvent)).toBe(true);
  });

  it('is_empty ignores stale value property', () => {
    expect(evaluateCondition({ field: 'title', operator: 'is_empty', value: 'leftover' }, { ...event, title: '' })).toBe(true);
  });

  // Calendar: exact match
  it('calendar is/is_not uses exact match', () => {
    expect(evaluateCondition({ field: 'calendar', operator: 'is', value: 'cal-1' }, event)).toBe(true);
    expect(evaluateCondition({ field: 'calendar', operator: 'is', value: 'cal-2' }, event)).toBe(false);
    expect(evaluateCondition({ field: 'calendar', operator: 'is_not', value: 'cal-1' }, event)).toBe(false);
  });

  // Number
  it('number operators work', () => {
    expect(evaluateCondition({ field: 'duration_minutes', operator: 'equals', value: 60 }, event)).toBe(true);
    expect(evaluateCondition({ field: 'duration_minutes', operator: 'not_equals', value: 60 }, event)).toBe(false);
    expect(evaluateCondition({ field: 'duration_minutes', operator: 'greater_than', value: 30 }, event)).toBe(true);
    expect(evaluateCondition({ field: 'duration_minutes', operator: 'less_than', value: 30 }, event)).toBe(false);
  });

  // Boolean
  it('boolean is works', () => {
    expect(evaluateCondition({ field: 'is_break', operator: 'is', value: false }, event)).toBe(true);
    expect(evaluateCondition({ field: 'is_break', operator: 'is', value: 'false' }, event)).toBe(true);
    expect(evaluateCondition({ field: 'is_break', operator: 'is', value: true }, event)).toBe(false);
    expect(evaluateCondition({ field: 'all_day', operator: 'is', value: false }, event)).toBe(true);
  });

  // Unknown field
  it('unknown field returns false', () => {
    expect(evaluateCondition({ field: 'nonexistent', operator: 'is', value: 'x' }, event)).toBe(false);
  });

  // Empty value
  it('contains empty string matches everything', () => {
    expect(evaluateCondition({ field: 'title', operator: 'contains', value: '' }, event)).toBe(true);
  });
});

// ── evaluateConditions (AND/OR grouping) ──

describe('evaluateConditions', () => {
  const event = { title: 'Factorio', description: 'game', calendar_id: 'cal-1' };

  it('empty conditions returns false', () => {
    expect(evaluateConditions([], event)).toBe(false);
    expect(evaluateConditions(null, event)).toBe(false);
  });

  it('single condition', () => {
    expect(evaluateConditions([
      { field: 'title', operator: 'contains', value: 'factorio' },
    ], event)).toBe(true);
  });

  it('AND: both must match', () => {
    expect(evaluateConditions([
      { field: 'title', operator: 'contains', value: 'factorio' },
      { connector: 'and', field: 'description', operator: 'contains', value: 'game' },
    ], event)).toBe(true);

    expect(evaluateConditions([
      { field: 'title', operator: 'contains', value: 'factorio' },
      { connector: 'and', field: 'description', operator: 'contains', value: 'nope' },
    ], event)).toBe(false);
  });

  it('OR: either can match', () => {
    expect(evaluateConditions([
      { field: 'title', operator: 'contains', value: 'nope' },
      { connector: 'or', field: 'description', operator: 'contains', value: 'game' },
    ], event)).toBe(true);
  });

  it('mixed: (A AND B) OR C — AND binds tighter', () => {
    // (title=nope AND desc=game) OR (title=factorio)
    // false AND true → false; OR true → true
    expect(evaluateConditions([
      { field: 'title', operator: 'contains', value: 'nope' },
      { connector: 'and', field: 'description', operator: 'contains', value: 'game' },
      { connector: 'or', field: 'title', operator: 'contains', value: 'factorio' },
    ], event)).toBe(true);
  });

  it('mixed: A OR (B AND C)', () => {
    // (title=nope) OR (desc=game AND title=factorio)
    // false; OR (true AND true) → true
    expect(evaluateConditions([
      { field: 'title', operator: 'contains', value: 'nope' },
      { connector: 'or', field: 'description', operator: 'contains', value: 'game' },
      { connector: 'and', field: 'title', operator: 'contains', value: 'factorio' },
    ], event)).toBe(true);

    // Change last to fail: (nope) OR (game AND minecraft) → false OR false → false
    expect(evaluateConditions([
      { field: 'title', operator: 'contains', value: 'nope' },
      { connector: 'or', field: 'description', operator: 'contains', value: 'game' },
      { connector: 'and', field: 'title', operator: 'contains', value: 'minecraft' },
    ], event)).toBe(false);
  });
});

// ── findMatchingRules ──

describe('findMatchingRules', () => {
  const rules = [
    { id: '1', name: 'R1', enabled: true, trigger: 'dialog_only', conditions: [{ field: 'title', operator: 'contains', value: 'factorio' }], actions: [] },
    { id: '2', name: 'R2', enabled: false, trigger: 'dialog_only', conditions: [{ field: 'title', operator: 'contains', value: 'factorio' }], actions: [] },
    { id: '3', name: 'R3', enabled: true, trigger: 'all_new', conditions: [{ field: 'title', operator: 'contains', value: 'factorio' }], actions: [] },
  ];
  const event = { title: 'Factorio', description: '', calendar_id: 'cal-1' };

  it('skips disabled rules', () => {
    const matches = findMatchingRules(rules, event, { trigger: 'dialog' });
    expect(matches.map(r => r.id)).toEqual(['1', '3']);
  });

  it('dialog_only rules only match in dialog context', () => {
    const matches = findMatchingRules(rules, event, { trigger: 'created' });
    expect(matches.map(r => r.id)).toEqual(['3']);
  });
});

// ── computeChanges ──

describe('computeChanges', () => {
  it('merges actions from multiple rules, last wins', () => {
    const rules = [
      { actions: [{ field: 'calendar_id', value: 'gaming' }] },
      { actions: [{ field: 'calendar_id', value: 'work' }, { field: 'color', value: '#ff0000' }] },
    ];
    expect(computeChanges(rules, new Set())).toEqual({ calendar_id: 'work', color: '#ff0000' });
  });

  it('only_if_untouched skips touched fields', () => {
    const rules = [
      { actions: [{ field: 'calendar_id', value: 'gaming', only_if_untouched: true }] },
    ];
    const touched = new Set(['calendar_id']);
    expect(computeChanges(rules, touched)).toEqual({});
  });

  it('only_if_untouched applies when field NOT touched', () => {
    const rules = [
      { actions: [{ field: 'calendar_id', value: 'gaming', only_if_untouched: true }] },
    ];
    const touched = new Set();
    expect(computeChanges(rules, touched)).toEqual({ calendar_id: 'gaming' });
  });

  it('only_if_untouched skips all when touchedFields is null (non-dialog)', () => {
    const rules = [
      { actions: [{ field: 'calendar_id', value: 'gaming', only_if_untouched: true }] },
    ];
    expect(computeChanges(rules, null)).toEqual({});
  });
});

// ── groupConditionsByOr ──

describe('groupConditionsByOr', () => {
  it('single group (all AND)', () => {
    const conds = [
      { field: 'title', operator: 'contains', value: 'a' },
      { connector: 'and', field: 'title', operator: 'contains', value: 'b' },
    ];
    expect(groupConditionsByOr(conds)).toHaveLength(1);
    expect(groupConditionsByOr(conds)[0]).toHaveLength(2);
  });

  it('splits on OR', () => {
    const conds = [
      { field: 'title', operator: 'contains', value: 'a' },
      { connector: 'or', field: 'title', operator: 'contains', value: 'b' },
    ];
    const groups = groupConditionsByOr(conds);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveLength(1);
    expect(groups[1]).toHaveLength(1);
  });

  it('empty returns empty', () => {
    expect(groupConditionsByOr([])).toEqual([]);
    expect(groupConditionsByOr(null)).toEqual([]);
  });
});

// ── isValidRegex ──

describe('isValidRegex', () => {
  it('valid patterns return true', () => {
    expect(isValidRegex('^test$')).toBe(true);
    expect(isValidRegex('foo.*bar')).toBe(true);
  });

  it('invalid patterns return false', () => {
    expect(isValidRegex('[invalid')).toBe(false);
    expect(isValidRegex('(?P<broken')).toBe(false);
  });
});

// ── UNARY_OPERATORS ──

describe('UNARY_OPERATORS', () => {
  it('contains is_empty and is_not_empty', () => {
    expect(UNARY_OPERATORS.has('is_empty')).toBe(true);
    expect(UNARY_OPERATORS.has('is_not_empty')).toBe(true);
  });

  it('does not contain binary operators', () => {
    expect(UNARY_OPERATORS.has('contains')).toBe(false);
    expect(UNARY_OPERATORS.has('is')).toBe(false);
  });
});

// ── summarizeConditions with unary ──

describe('summarizeConditions with unary operators', () => {
  it('renders without value or quotes', () => {
    expect(summarizeConditions([{ field: 'title', operator: 'is_empty' }])).toBe('Title is empty');
  });

  it('works with connectors', () => {
    expect(summarizeConditions([
      { field: 'title', operator: 'is_not_empty' },
      { connector: 'and', field: 'description', operator: 'is_empty' },
    ])).toBe("Title isn't empty AND Description is empty");
  });
});

// ── NavList cleanup pattern test ──

describe('NavList listener cleanup', () => {
  // This test verifies that creating a NavList and destroying it
  // properly removes its document-level keydown listener.
  it('destroy() removes the capture-phase keydown listener', async () => {
    const { createNavigableList } = await import('../../frontend/js/components/navigable-list.js');
    const items = [document.createElement('div'), document.createElement('div')];
    const onSelect = vi.fn();

    const nav = createNavigableList({ onSelect });
    nav.setItems(items);
    nav.setFocusedIndex(0);

    // Enter should fire onSelect
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onSelect).toHaveBeenCalledTimes(1);

    // After destroy, Enter should NOT fire onSelect
    nav.destroy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onSelect).toHaveBeenCalledTimes(1); // still 1, not 2
  });
});
