/**
 * Rules UI — dialogs for managing and editing automation rules.
 *
 * Not an extension itself; imported by rules.js.
 * Exports: openRulesDialog, showRuleConfirmation
 *
 * Dialog flow: openModal uses a single shared overlay, so modals cannot stack.
 * The rules list closes before the editor opens; the editor re-opens the list
 * on save or cancel (Escape).
 */

import { el, clearChildren } from '../util/dom.js';
import { openModal } from '../components/modal.js';
import { createNavigableList } from '../components/navigable-list.js';
import {
  CONDITION_FIELDS, OPERATORS_BY_TYPE, OPERATOR_LABELS,
  ACTION_FIELDS, TOUCHED_KEY_MAP,
  summarizeConditions, summarizeActions,
  groupConditionsByOr, isValidRegex,
} from '../util/rules-engine.js';

const RULES_FILE = 'rules.json';

// ── Storage ──

function loadRules(calendar) {
  return calendar.readDataFile(RULES_FILE)?.rules ?? [];
}

async function saveRules(calendar, rules) {
  await calendar.writeDataFile(RULES_FILE, { rules });
}

// ── Resolve helpers ──

function resolveCalendarName(calendar, calId) {
  const cal = calendar.getState('calendars')?.find(c => c.id === calId);
  return cal ? (cal.path || cal.name) : '(deleted)';
}

function resolveActionLabel(calendar, field, value) {
  if (field === 'calendar_id') return resolveCalendarName(calendar, value);
  if (field === 'color') return value;
  if (field === 'duration_minutes') return `${value} min`;
  return String(value);
}

// ── Preserved list state across editor round-trips ──

const _NEW_RULE = '_new_rule_';
let _listState = { focusRuleId: null, query: '' };

// ── Rules List Dialog ──

export function openRulesDialog(calendar) {
  let rules = loadRules(calendar);
  let searchQuery = _listState.query;
  const initialFocusRuleId = _listState.focusRuleId;
  _listState = { focusRuleId: null, query: '' };
  let navList = null;

  const { modal, body, close, searchInput } = openModal({
    title: 'Rules',
    className: 'rules-modal',
    searchable: {
      placeholder: 'Filter rules...',
      onFilter(q) { searchQuery = q; render(); },
    },
    enterSubmits: false,
    onKeyDown(e) {
      // Yield when DOM focus is outside the list area
      const active = document.activeElement;
      if (active && active !== document.body && !body.contains(active)) return;
      // Delete, Space — safe here (NavList doesn't intercept these)
      const idx = navList.getFocusedIndex();
      if (idx < 0) return;
      const row = listContainer.querySelectorAll('.rule-row')[idx];
      const ruleId = row?.dataset.ruleId;
      if (!ruleId) return;
      const inSearch = document.activeElement === searchInput;
      if ((e.key === 'Delete' || e.key === 'Backspace') && !inSearch) {
        e.preventDefault();
        deleteRule(ruleId);
        return false;
      }
      if (e.key === ' ' && !inSearch) {
        e.preventDefault();
        toggleRule(ruleId);
        return false;
      }
    },
    onClose() {
      document.removeEventListener('keydown', captureHandler, true);
      navList?.destroy();
    },
  });

  if (searchQuery && searchInput) {
    searchInput.value = searchQuery;
  }

  const listContainer = el('div', { class: 'rules-list' });
  const noResults = el('div', { class: 'rules-empty', textContent: 'No rules found' });
  noResults.style.display = 'none';
  body.appendChild(listContainer);
  body.appendChild(noResults);

  // Capture-phase handler for shortcuts that use arrow keys (must fire BEFORE NavList).
  // Registered before NavList so it gets first priority on document capture.
  function captureHandler(e) {
    // Yield when DOM focus is outside the list area
    const active = document.activeElement;
    if (active && active !== document.body && !listContainer.contains(active)) return;
    const idx = navList.getFocusedIndex();
    if (idx < 0) return;
    const row = listContainer.querySelectorAll('.rule-row')[idx];
    const ruleId = row?.dataset.ruleId;
    if (!ruleId) return;
    // Shift+Arrow: reorder (matches calendar's Shift+Arrow for move-event)
    if (e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveRule(ruleId, e.key === 'ArrowUp' ? -1 : 1);
      return;
    }
    // Ctrl+D: duplicate
    if (e.key === 'd' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      duplicateRule(ruleId);
    }
  }
  document.addEventListener('keydown', captureHandler, true);

  navList = createNavigableList({
    scope: body,
    focusClass: 'rule-row-focused',
    scrollIntoView: true,
    boundaryExit: true,
    wrap: calendar.getSettings('menu_wrap_navigation', false),
    onSelect(idx) {
      const row = listContainer.querySelectorAll('.rule-row')[idx];
      const ruleId = row?.dataset.ruleId;
      if (ruleId) editRule(ruleId);
      else addNewRule();
    },
  });

  function matchesSearch(rule) {
    if (!searchQuery) return true;
    const q = searchQuery;
    if (rule.name?.toLowerCase().includes(q)) return true;
    if (summarizeConditions(rule.conditions).toLowerCase().includes(q)) return true;
    return false;
  }

  function render(focusRuleId) {
    clearChildren(listContainer);
    const filtered = rules.filter(matchesSearch);
    noResults.style.display = filtered.length === 0 ? '' : 'none';

    for (const rule of filtered) {
      const condSummary = summarizeConditions(rule.conditions);
      const actSummary = summarizeActions(rule.actions, (f, v) => resolveActionLabel(calendar, f, v));

      const enableCheck = el('input', {
        type: 'checkbox',
        onClick: (e) => e.stopPropagation(),
        onInput: async () => {
          rule.enabled = enableCheck.checked;
          await saveRules(calendar, rules);
        },
      });
      enableCheck.checked = rule.enabled;

      const badges = [];
      badges.push(el('span', {
        class: 'rule-badge',
        textContent: rule.trigger === 'all_new' ? 'all new' : 'dialog',
      }));
      if (rule.confirm) {
        badges.push(el('span', { class: 'rule-badge rule-badge-confirm', textContent: 'confirm' }));
      }

      const row = el('div', { class: 'rule-row', dataset: { ruleId: rule.id } }, [
        el('label', { class: 'rule-enable', onClick: (e) => e.stopPropagation() }, [enableCheck]),
        el('div', { class: 'rule-info' }, [
          el('span', { class: 'rule-name', textContent: rule.name || '(unnamed)' }),
          el('span', { class: 'rule-summary', textContent: `if ${condSummary}` }),
          el('span', { class: 'rule-summary', textContent: `\u2192 ${actSummary}` }),
          el('div', { class: 'rule-badges' }, badges),
          el('div', { class: 'rule-hints' }, [
            el('span', { textContent: '\u21b5 edit' }),
            el('span', { textContent: 'Space toggle' }),
            el('span', { textContent: 'Ctrl+D dup' }),
            el('span', { textContent: 'Shift+\u2191\u2193 move' }),
            el('span', { textContent: 'Del remove' }),
          ]),
        ]),
        el('div', { class: 'rule-actions' }, [
          el('button', {
            class: 'btn btn-sm', textContent: 'Edit',
            onClick: (e) => { e.stopPropagation(); editRule(rule.id); },
          }),
          el('button', {
            class: 'btn btn-sm btn-danger-text', textContent: 'Del',
            onClick: (e) => { e.stopPropagation(); deleteRule(rule.id); },
          }),
        ]),
      ]);

      row.addEventListener('click', () => editRule(rule.id));
      if (!rule.enabled) row.classList.add('rule-disabled');
      listContainer.appendChild(row);
    }

    // "+ New Rule" item at the bottom of the list (view switcher pattern)
    const newRuleRow = el('div', { class: 'rule-row rule-row-new' }, [
      el('div', { class: 'rule-info' }, [
        el('span', { class: 'rule-name', textContent: '+ New Rule' }),
      ]),
    ]);
    newRuleRow.addEventListener('click', () => addNewRule());
    listContainer.appendChild(newRuleRow);

    const rows = listContainer.querySelectorAll('.rule-row');
    rows.forEach((row, i) => row.addEventListener('mouseenter', () => navList.setFocusedIndex(i)));
    navList.setItems(rows);

    // Resolve focus: by rule ID, by sentinel, or default to 0
    let focusIdx = 0;
    if (focusRuleId === _NEW_RULE) {
      focusIdx = rows.length - 1; // "+ New Rule" is the last item
    } else if (focusRuleId) {
      const targetIdx = filtered.findIndex(r => r.id === focusRuleId);
      if (targetIdx >= 0) focusIdx = targetIdx;
    }
    if (rows.length > 0) navList.setFocusedIndex(Math.min(focusIdx, rows.length - 1));
  }

  function saveState(ruleId) {
    _listState = { focusRuleId: ruleId, query: searchQuery };
  }

  function editRule(ruleId) {
    const rule = rules.find(r => r.id === ruleId);
    if (!rule) return;
    saveState(ruleId);
    close();
    openRuleEditor(calendar, rule, async (updated) => {
      const idx = rules.findIndex(r => r.id === ruleId);
      if (idx >= 0) rules[idx] = updated;
      await saveRules(calendar, rules);
      openRulesDialog(calendar);
    }, () => {
      openRulesDialog(calendar);
    });
  }

  async function deleteRule(ruleId) {
    const focusedIdx = navList.getFocusedIndex();
    rules = rules.filter(r => r.id !== ruleId);
    await saveRules(calendar, rules);
    const filtered = rules.filter(matchesSearch);
    render();
    navList.setFocusedIndex(Math.min(focusedIdx, filtered.length - 1));
  }

  async function toggleRule(ruleId) {
    const rule = rules.find(r => r.id === ruleId);
    if (!rule) return;
    rule.enabled = !rule.enabled;
    await saveRules(calendar, rules);
    render(ruleId);
  }

  async function duplicateRule(ruleId) {
    const rule = rules.find(r => r.id === ruleId);
    if (!rule) return;
    const copy = JSON.parse(JSON.stringify(rule));
    copy.id = crypto.randomUUID();
    const addSuffix = calendar.getSettings('duplicate_suffix_copy', true);
    const suffixText = calendar.getSettings('duplicate_suffix_text', '(copy)');
    if (addSuffix !== false) copy.name = (copy.name || 'Unnamed') + ` ${suffixText}`;
    const idx = rules.indexOf(rule);
    rules.splice(idx + 1, 0, copy);
    await saveRules(calendar, rules);
    render(copy.id);
  }

  async function moveRule(ruleId, direction) {
    const idx = rules.findIndex(r => r.id === ruleId);
    if (idx < 0) return;
    const target = idx + direction;
    if (target < 0 || target >= rules.length) return;
    [rules[idx], rules[target]] = [rules[target], rules[idx]];
    await saveRules(calendar, rules);
    render(ruleId);
  }

  // Footer
  const footer = el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Close', onClick: () => close() }),
  ]);
  modal.appendChild(footer);

  function addNewRule() {
    const newRule = {
      id: crypto.randomUUID(),
      name: '',
      enabled: true,
      trigger: 'dialog_only',
      confirm: calendar.getExtensionSetting('confirm_by_default', false),
      conditions: [{ field: 'title', operator: 'contains', value: '' }],
      actions: [{ field: 'calendar_id', value: '', only_if_untouched: true }],
    };
    saveState(_NEW_RULE);
    close();
    openRuleEditor(calendar, newRule, async (saved) => {
      rules.push(saved);
      await saveRules(calendar, rules);
      _listState.focusRuleId = saved.id;
      openRulesDialog(calendar);
    }, () => {
      openRulesDialog(calendar);
    });
  }

  render(initialFocusRuleId);
}

// ── Rule Editor Dialog ──

function openRuleEditor(calendar, rule, onSave, onCancel) {
  const draft = JSON.parse(JSON.stringify(rule));
  let saved = false;

  const { modal, body, close } = openModal({
    title: draft.name ? `Edit Rule: ${draft.name}` : 'New Rule',
    className: 'rule-editor-modal',
    onClose() { if (!saved) onCancel?.(); },
  });

  // ── Name ──
  const nameInput = el('input', {
    type: 'text', id: 'rule-name', value: draft.name,
    placeholder: 'Rule name...',
    onInput: () => { draft.name = nameInput.value; },
  });
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Name' }),
    nameInput,
  ]));

  // ── Trigger ──
  const triggerGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Trigger' }),
    el('div', { class: 'radio-group' }, [
      radioOption('trigger', 'dialog_only', 'New event dialog only', draft.trigger === 'dialog_only'),
      radioOption('trigger', 'all_new', 'All new events', draft.trigger === 'all_new'),
    ]),
  ]);
  triggerGroup.addEventListener('change', (e) => {
    if (e.target.name === 'trigger') draft.trigger = e.target.value;
  });
  body.appendChild(triggerGroup);

  // ── Confirm checkbox ──
  const confirmCheck = el('input', { type: 'checkbox' });
  confirmCheck.checked = draft.confirm;
  confirmCheck.addEventListener('change', () => { draft.confirm = confirmCheck.checked; });
  body.appendChild(el('div', { class: 'form-check' }, [
    confirmCheck,
    el('label', { textContent: 'Confirm before applying' }),
  ]));

  // ── Conditions ──
  body.appendChild(el('div', { class: 'rule-section-header', textContent: 'Conditions' }));
  const condBuilder = buildConditionBuilder(draft.conditions, calendar);
  body.appendChild(condBuilder.element);

  // ── Actions ──
  body.appendChild(el('div', { class: 'rule-section-header', textContent: 'Actions' }));
  const actBuilder = buildActionBuilder(draft.actions, calendar);
  body.appendChild(actBuilder.element);

  // ── Footer ──
  function doSave() {
    draft.conditions = condBuilder.getConditions();
    draft.actions = actBuilder.getActions();
    if (!draft.name.trim()) draft.name = 'Unnamed rule';
    const hasCondition = draft.conditions.some(c => c.value !== undefined && c.value !== '');
    if (!hasCondition) {
      calendar.showToast('Add at least one condition with a value', { type: 'warning' });
      return;
    }
    saved = true;
    onSave(draft);
    close();
  }

  const footer = el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: () => close() }),
    el('button', { class: 'btn btn-primary', textContent: 'Save', onClick: doSave }),
  ]);
  modal.appendChild(footer);

  setTimeout(() => nameInput.focus(), 50);
}

function radioOption(name, value, label, checked) {
  const input = el('input', { type: 'radio', name, value });
  if (checked) input.checked = true;
  return el('label', {}, [input, ` ${label}`]);
}

// ── Condition Builder ──

function buildConditionBuilder(initialConditions, calendar) {
  const conditions = (initialConditions || []).map(c => ({ ...c }));
  const container = el('div', { class: 'condition-builder' });

  function fullRender() {
    clearChildren(container);
    const groups = groupConditionsByOr(conditions);

    groups.forEach((group, gi) => {
      if (gi > 0) {
        container.appendChild(el('div', {
          class: 'rule-connector rule-connector-or', textContent: 'OR',
          onClick: () => {
            const condIdx = conditions.indexOf(group[0]);
            if (condIdx > 0) { conditions[condIdx].connector = 'and'; fullRender(); }
          },
        }));
      }

      const groupEl = el('div', { class: 'condition-group' });

      group.forEach((cond, ci) => {
        if (ci > 0) {
          groupEl.appendChild(el('div', {
            class: 'rule-connector rule-connector-and', textContent: 'AND',
            onClick: () => {
              const condIdx = conditions.indexOf(cond);
              if (condIdx > 0) { conditions[condIdx].connector = 'or'; fullRender(); }
            },
          }));
        }
        groupEl.appendChild(buildConditionRow(cond, conditions.indexOf(cond)));
      });

      container.appendChild(groupEl);
    });

    container.appendChild(el('button', {
      class: 'btn btn-sm rule-add-btn', textContent: '+ Add condition',
      onClick: () => {
        conditions.push({ connector: 'and', field: 'title', operator: 'contains', value: '' });
        fullRender();
      },
    }));
  }

  function buildConditionRow(cond, idx) {
    const row = el('div', { class: 'condition-row' });

    function populateRow() {
      clearChildren(row);
      const fieldDef = CONDITION_FIELDS[cond.field];
      const fieldType = fieldDef?.type || 'string';
      const operators = OPERATORS_BY_TYPE[fieldType] || OPERATORS_BY_TYPE.string;

      const fieldSelect = el('select', { class: 'cond-field' });
      for (const [key, def] of Object.entries(CONDITION_FIELDS)) {
        fieldSelect.appendChild(el('option', { value: key, textContent: def.label }));
      }
      fieldSelect.value = cond.field;
      fieldSelect.addEventListener('change', () => {
        const oldType = CONDITION_FIELDS[cond.field]?.type;
        cond.field = fieldSelect.value;
        const newType = CONDITION_FIELDS[cond.field]?.type || 'string';
        const newOps = OPERATORS_BY_TYPE[newType] || OPERATORS_BY_TYPE.string;
        if (!newOps.includes(cond.operator)) cond.operator = newOps[0];
        if (oldType !== newType) cond.value = '';
        if (newType !== 'string') delete cond.case_sensitive;
        // Rebuild just this row — no full re-render, keeps focus nearby
        populateRow();
        row.querySelector('.cond-value')?.focus();
      });

      const opSelect = el('select', { class: 'cond-op' });
      for (const op of operators) {
        opSelect.appendChild(el('option', { value: op, textContent: OPERATOR_LABELS[op] }));
      }
      opSelect.value = cond.operator;
      opSelect.addEventListener('change', () => { cond.operator = opSelect.value; });

      const valueEl = buildConditionValueInput(cond, fieldType);

      const csToggle = fieldType === 'string'
        ? el('button', {
            class: ['btn', 'btn-sm', 'cond-case-toggle', cond.case_sensitive ? 'active' : ''].filter(Boolean).join(' '),
            textContent: 'Aa',
            title: cond.case_sensitive ? 'Case sensitive (click to toggle)' : 'Case insensitive (click to toggle)',
            onClick: () => {
              cond.case_sensitive = !cond.case_sensitive;
              csToggle.classList.toggle('active', cond.case_sensitive);
              csToggle.title = cond.case_sensitive ? 'Case sensitive (click to toggle)' : 'Case insensitive (click to toggle)';
            },
          })
        : null;

      const removeBtn = el('button', {
        class: 'btn btn-sm cond-remove', textContent: '\u00d7',
        onClick: () => {
          conditions.splice(idx, 1);
          if (conditions.length > 0) delete conditions[0].connector;
          fullRender();
        },
      });

      for (const child of [fieldSelect, opSelect, valueEl, csToggle, removeBtn]) {
        if (child) row.appendChild(child);
      }
    }

    populateRow();
    return row;
  }

  function buildConditionValueInput(cond, fieldType) {
    if (fieldType === 'calendar' && calendar) {
      const select = el('select', { class: 'cond-value' });
      select.appendChild(el('option', { value: '', textContent: '(choose)' }));
      for (const cal of calendar.getState('calendars') || []) {
        select.appendChild(el('option', { value: cal.id, textContent: cal.path || cal.name }));
      }
      select.value = cond.value || '';
      select.addEventListener('change', () => { cond.value = select.value; });
      return select;
    }

    if (fieldType === 'boolean') {
      const select = el('select', { class: 'cond-value' });
      select.appendChild(el('option', { value: 'true', textContent: 'yes' }));
      select.appendChild(el('option', { value: 'false', textContent: 'no' }));
      select.value = (cond.value === true || cond.value === 'true') ? 'true' : 'false';
      select.addEventListener('change', () => { cond.value = select.value; });
      return select;
    }

    if (fieldType === 'number') {
      const input = el('input', {
        type: 'number', class: 'cond-value',
        value: cond.value ?? '', placeholder: 'value...',
        onInput: () => { cond.value = input.value; },
      });
      return input;
    }

    const input = el('input', {
      type: 'text', class: 'cond-value',
      value: cond.value ?? '', placeholder: 'value...',
      onInput: () => {
        cond.value = input.value;
        if (cond.operator === 'matches' || cond.operator === 'not_matches') {
          input.classList.toggle('cond-invalid-regex', !isValidRegex(input.value));
        } else {
          input.classList.remove('cond-invalid-regex');
        }
      },
    });
    return input;
  }

  fullRender();
  return { element: container, getConditions: () => conditions.map(c => ({ ...c })) };
}

// ── Action Builder ──

function buildActionBuilder(initialActions, calendar) {
  const actions = (initialActions || []).map(a => ({ ...a }));
  const container = el('div', { class: 'action-builder' });

  function render() {
    clearChildren(container);
    actions.forEach((action, idx) => container.appendChild(buildActionRow(action, idx)));
    container.appendChild(el('button', {
      class: 'btn btn-sm rule-add-btn', textContent: '+ Add action',
      onClick: () => {
        const usedFields = new Set(actions.map(a => a.field));
        const available = Object.keys(ACTION_FIELDS).find(f => !usedFields.has(f));
        actions.push({ field: available || Object.keys(ACTION_FIELDS)[0], value: '' });
        render();
      },
    }));
  }

  function buildActionRow(action, idx) {
    const fieldSelect = el('select', { class: 'action-field' });
    for (const [key, def] of Object.entries(ACTION_FIELDS)) {
      fieldSelect.appendChild(el('option', { value: key, textContent: def.label }));
    }
    fieldSelect.value = action.field;
    fieldSelect.addEventListener('change', () => {
      action.field = fieldSelect.value;
      action.value = '';
      render();
    });

    const eq = el('span', { class: 'action-eq', textContent: '=' });
    const valueEl = buildActionValueInput(action, calendar);
    const removeBtn = el('button', {
      class: 'btn btn-sm cond-remove', textContent: '\u00d7',
      onClick: () => { actions.splice(idx, 1); render(); },
    });

    const hasTouched = action.field in TOUCHED_KEY_MAP;
    const untouchedCheck = hasTouched
      ? (() => {
          const cb = el('input', { type: 'checkbox' });
          cb.checked = !!action.only_if_untouched;
          cb.addEventListener('change', () => { action.only_if_untouched = cb.checked; });
          return el('label', {
            class: 'action-untouched-label',
            title: 'Only apply if the user did not manually change this field',
          }, [cb, ' if unchanged']);
        })()
      : null;

    const children = [fieldSelect, eq, valueEl, untouchedCheck, removeBtn].filter(Boolean);
    return el('div', { class: 'action-row' }, children);
  }

  function buildActionValueInput(action, calendar) {
    const fieldDef = ACTION_FIELDS[action.field];
    if (!fieldDef) return el('input', { type: 'text', class: 'action-value', value: '' });

    switch (fieldDef.valueType) {
      case 'calendar': {
        const select = el('select', { class: 'action-value' });
        select.appendChild(el('option', { value: '', textContent: '(choose)' }));
        for (const cal of calendar.getState('calendars') || []) {
          select.appendChild(el('option', { value: cal.id, textContent: cal.path || cal.name }));
        }
        select.value = action.value || '';
        select.addEventListener('change', () => { action.value = select.value; });
        return select;
      }
      case 'color': {
        const wrapper = el('div', { class: 'action-color-wrapper' });
        const swatch = el('div', {
          class: 'action-color-swatch',
          style: { backgroundColor: action.value || 'transparent' },
        });
        const hexInput = el('input', {
          type: 'text', class: 'action-value action-color-hex',
          value: action.value || '', placeholder: '#000000',
          onInput: () => {
            action.value = hexInput.value;
            swatch.style.backgroundColor = hexInput.value || 'transparent';
          },
        });
        wrapper.appendChild(swatch);
        wrapper.appendChild(hexInput);
        return wrapper;
      }
      case 'number': {
        const input = el('input', {
          type: 'number', class: 'action-value',
          value: action.value || '', min: '1', placeholder: 'minutes',
          onInput: () => { action.value = parseInt(input.value, 10) || ''; },
        });
        return input;
      }
      case 'boolean': {
        const select = el('select', { class: 'action-value' });
        select.appendChild(el('option', { value: 'true', textContent: 'yes' }));
        select.appendChild(el('option', { value: 'false', textContent: 'no' }));
        select.value = (action.value === true || action.value === 'true') ? 'true' : 'false';
        select.addEventListener('change', () => { action.value = select.value === 'true'; });
        return select;
      }
      default: {
        const input = el('input', {
          type: 'text', class: 'action-value',
          value: action.value ?? '',
          onInput: () => { action.value = input.value; },
        });
        return input;
      }
    }
  }

  render();
  return { element: container, getActions: () => actions.map(a => ({ ...a })) };
}

// ── Confirmation Overlay ──

export function showRuleConfirmation(calendar, matchingRules, currentChanges) {
  return new Promise((resolve) => {
    const overlay = el('div', { class: 'prompt-overlay' });
    const checked = new Set(matchingRules.map(r => r.id));

    function apply() {
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
      const approved = matchingRules.filter(r => checked.has(r.id));
      resolve(approved);
    }

    function skip() {
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
      resolve([]);
    }

    function cancel() {
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
      resolve(null);
    }

    const ruleItems = matchingRules.map(rule => {
      const cb = el('input', { type: 'checkbox' });
      cb.checked = true;
      cb.addEventListener('change', () => {
        if (cb.checked) checked.add(rule.id);
        else checked.delete(rule.id);
      });
      const actSummary = summarizeActions(rule.actions, (f, v) => resolveActionLabel(calendar, f, v));
      return el('label', { class: 'rule-confirm-item' }, [
        cb,
        el('div', { class: 'rule-confirm-info' }, [
          el('span', { class: 'rule-confirm-name', textContent: rule.name || '(unnamed)' }),
          el('span', { class: 'rule-confirm-action', textContent: actSummary }),
        ]),
      ]);
    });

    const dialog = el('div', { class: 'prompt-dialog' }, [
      el('h3', { textContent: 'Rules Matched' }),
      el('div', { class: 'prompt-message', textContent: 'The following rules matched your new event:' }),
      el('div', { class: 'rule-confirm-list' }, ruleItems),
      el('div', { class: 'prompt-actions' }, [
        el('button', { class: 'btn', textContent: 'Skip', onClick: skip }),
        el('button', { class: 'btn btn-primary', textContent: 'Apply Selected', onClick: apply }),
      ]),
    ]);

    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      if (e.key === 'Enter') { e.preventDefault(); apply(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const btns = [...dialog.querySelectorAll('.prompt-actions .btn')];
        const i = btns.indexOf(document.activeElement);
        if (i < 0) return;
        e.preventDefault();
        const next = e.key === 'ArrowRight'
          ? (i + 1) % btns.length
          : (i - 1 + btns.length) % btns.length;
        btns[next].focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    dialog.querySelector('.btn-primary').focus();
  });
}
