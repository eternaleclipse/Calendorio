/**
 * Pure evaluation engine for automation rules.
 *
 * No state, storage, or DOM imports — callers pass data in, get data back.
 * Used by the rules extension to evaluate conditions and compute actions.
 */

// ── Field & operator definitions ──

export const CONDITION_FIELDS = {
  title:            { type: 'string',   label: 'Title',          eventKey: 'title' },
  description:      { type: 'string',   label: 'Description',    eventKey: 'description' },
  calendar:         { type: 'calendar', label: 'Calendar',       eventKey: 'calendar_id' },
  duration_minutes: { type: 'number',   label: 'Duration (min)', eventKey: 'duration_minutes' },
  is_break:         { type: 'boolean',  label: 'Is break',       eventKey: 'is_break' },
  all_day:          { type: 'boolean',  label: 'All-day',        eventKey: 'all_day' },
};

export const OPERATORS = {
  contains:     { label: 'contains',        types: ['string'] },
  not_contains: { label: "doesn't contain", types: ['string'] },
  is:           { label: 'is',              types: ['string', 'calendar', 'boolean'] },
  is_not:       { label: "isn't",           types: ['string', 'calendar'] },
  matches:      { label: 'matches',         types: ['string'] },
  not_matches:  { label: "doesn't match",   types: ['string'] },
  is_empty:     { label: 'is empty',        types: ['string'], unary: true },
  is_not_empty: { label: "isn't empty",     types: ['string'], unary: true },
  equals:       { label: '=',              types: ['number'] },
  not_equals:   { label: '\u2260',         types: ['number'] },
  greater_than: { label: '>',              types: ['number'] },
  less_than:    { label: '<',              types: ['number'] },
};

export const OPERATORS_BY_TYPE = {};
for (const [key, def] of Object.entries(OPERATORS)) {
  for (const type of def.types) (OPERATORS_BY_TYPE[type] ??= []).push(key);
}

export const ACTION_FIELDS = {
  calendar_id:      { label: 'Calendar',        valueType: 'calendar' },
  color:            { label: 'Color',           valueType: 'color' },
  duration_minutes: { label: 'Duration (min)',  valueType: 'number' },
  is_break:         { label: 'Is break',        valueType: 'boolean' },
  all_day:          { label: 'All-day',         valueType: 'boolean' },
};

/** Maps action field names to _touched key names for only_if_untouched checks. */
export const TOUCHED_KEY_MAP = {
  calendar_id: 'calendar_id',
  color: 'color',
  duration_minutes: 'duration',
};

// ── Condition evaluation ──

/**
 * Evaluate a single condition against event data.
 *
 * @param {Object} condition - { field, operator, value, case_sensitive? }
 * @param {Object} eventData - { title, description, calendar_id, ... }
 * @returns {boolean}
 */
export function evaluateCondition(condition, eventData) {
  const fieldDef = CONDITION_FIELDS[condition.field];
  if (!fieldDef) return false;

  const actual = eventData[fieldDef.eventKey] ?? '';
  const expected = condition.value ?? '';

  if (fieldDef.type === 'calendar') {
    switch (condition.operator) {
      case 'is':     return actual === expected;
      case 'is_not': return actual !== expected;
      default:       return false;
    }
  }

  if (fieldDef.type === 'number') {
    const a = Number(actual) || 0;
    const e = Number(expected) || 0;
    switch (condition.operator) {
      case 'equals':       return a === e;
      case 'not_equals':   return a !== e;
      case 'greater_than': return a > e;
      case 'less_than':    return a < e;
      default:             return false;
    }
  }

  if (fieldDef.type === 'boolean') {
    const a = !!actual;
    const e = expected === true || expected === 'true';
    return condition.operator === 'is' ? a === e : a !== e;
  }

  // String fields
  const caseSensitive = !!condition.case_sensitive;
  const actualStr = caseSensitive ? String(actual) : String(actual).toLowerCase();
  const expectedStr = caseSensitive ? String(expected) : String(expected).toLowerCase();
  const regexFlags = caseSensitive ? '' : 'i';

  switch (condition.operator) {
    case 'contains':     return actualStr.includes(expectedStr);
    case 'not_contains': return !actualStr.includes(expectedStr);
    case 'is':           return actualStr === expectedStr;
    case 'is_not':       return actualStr !== expectedStr;
    case 'matches':      return testRegex(actual, expected, regexFlags);
    case 'not_matches':  return !testRegex(actual, expected, regexFlags);
    case 'is_empty':     return actualStr === '';
    case 'is_not_empty': return actualStr !== '';
    default:             return false;
  }
}

function testRegex(str, pattern, flags = 'i') {
  try {
    return new RegExp(pattern, flags).test(str);
  } catch {
    return false;
  }
}

/**
 * Evaluate a list of conditions with AND/OR connectors.
 *
 * Uses Disjunctive Normal Form: AND binds tighter than OR.
 * Consecutive AND-connected conditions form a group; OR splits groups.
 * Result = OR of all AND-groups.
 *
 * @param {Array} conditions - [{ field, operator, value, connector? }, ...]
 * @param {Object} eventData
 * @returns {boolean}
 */
export function evaluateConditions(conditions, eventData) {
  if (!conditions || conditions.length === 0) return false;

  let groupResult = true;
  let finalResult = false;

  for (let i = 0; i < conditions.length; i++) {
    const result = evaluateCondition(conditions[i], eventData);
    if (i === 0 || conditions[i].connector === 'and') {
      groupResult = groupResult && result;
    } else {
      finalResult = finalResult || groupResult;
      groupResult = result;
    }
  }
  finalResult = finalResult || groupResult;
  return finalResult;
}

/**
 * Find all enabled rules that match the given event data and context.
 *
 * @param {Array} rules - all rules from storage
 * @param {Object} eventData - { title, description, calendar_id, duration_minutes, is_break, all_day }
 * @param {Object} context
 * @param {string} context.trigger - 'dialog' or 'created'
 * @returns {Array} matching rules in order
 */
export function findMatchingRules(rules, eventData, context) {
  if (!rules || rules.length === 0) return [];

  return rules.filter(rule => {
    if (!rule.enabled) return false;
    if (rule.trigger === 'dialog_only' && context.trigger !== 'dialog') return false;
    return evaluateConditions(rule.conditions, eventData);
  });
}

/**
 * Compute the merged changes from a list of matching rules.
 * Rules are applied in order; last wins for conflicting fields.
 * Actions with only_if_untouched are skipped when the target field was touched.
 *
 * @param {Array} matchingRules - rules whose conditions matched
 * @param {Set|null} touchedFields - _touched set from event dialog, or null for non-dialog
 * @returns {Object} merged changes to apply to the event
 */
export function computeChanges(matchingRules, touchedFields) {
  const changes = {};
  for (const rule of matchingRules) {
    for (const action of rule.actions ?? []) {
      if (action.field && action.value !== undefined) {
        if (action.only_if_untouched) {
          if (!touchedFields) continue; // Non-dialog path: no _touched context, skip
          const touchedKey = TOUCHED_KEY_MAP[action.field] || action.field;
          if (touchedFields.has(touchedKey)) continue;
        }
        changes[action.field] = action.value;
      }
    }
  }
  return changes;
}

// ── Summary helpers (for display) ──

/**
 * Generate a human-readable summary of a rule's conditions.
 */
export function summarizeConditions(conditions) {
  if (!conditions || conditions.length === 0) return '(no conditions)';
  return conditions.map((c, i) => {
    const field = CONDITION_FIELDS[c.field]?.label ?? c.field;
    const op = OPERATORS[c.operator]?.label ?? c.operator;
    const prefix = i > 0 ? (c.connector === 'or' ? ' OR ' : ' AND ') : '';
    if (OPERATORS[c.operator]?.unary) {
      return `${prefix}${field} ${op}`;
    }
    if (CONDITION_FIELDS[c.field]?.type === 'boolean') {
      return `${prefix}${field} ${op} ${c.value === true || c.value === 'true' ? 'yes' : 'no'}`;
    }
    const cs = c.case_sensitive ? ' [Aa]' : '';
    return `${prefix}${field} ${op} "${c.value ?? ''}"${cs}`;
  }).join('');
}

/**
 * Generate a human-readable summary of a rule's actions.
 */
export function summarizeActions(actions, resolveLabel) {
  if (!actions || actions.length === 0) return '(no actions)';
  return actions.map(a => {
    const field = ACTION_FIELDS[a.field]?.label ?? a.field;
    const valType = ACTION_FIELDS[a.field]?.valueType;
    let val;
    if (valType === 'boolean') {
      val = a.value === true || a.value === 'true' ? 'yes' : 'no';
    } else {
      val = resolveLabel ? resolveLabel(a.field, a.value) : a.value;
    }
    const suffix = a.only_if_untouched ? ' (if unchanged)' : '';
    return `set ${field} to "${val}"${suffix}`;
  }).join(', ');
}

/**
 * Check if a regex pattern is valid.
 */
export function isValidRegex(pattern) {
  try {
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
}

/**
 * Check whether a condition is complete (has a value, or is unary).
 */
export function isConditionComplete(condition) {
  return OPERATORS[condition.operator]?.unary || (condition.value !== undefined && condition.value !== '');
}

/**
 * Group conditions by OR boundaries for rendering.
 */
export function groupConditionsByOr(conditions) {
  if (!conditions || conditions.length === 0) return [];
  const groups = [];
  let current = [];
  for (const cond of conditions) {
    if (cond.connector === 'or' && current.length > 0) {
      groups.push(current);
      current = [];
    }
    current.push(cond);
  }
  if (current.length > 0) groups.push(current);
  return groups;
}
