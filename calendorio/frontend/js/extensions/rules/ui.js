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

import { el, clearChildren } from '../../util/dom.js';
import { openModal } from '../../components/modal.js';
import { createNavigableList } from '../../components/navigable-list.js';
import { summarizeConditions, summarizeActions, isConditionComplete } from '../../util/rules-engine.js';
import { buildConditionBuilder, buildActionBuilder } from './ui_builders.js';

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

  const { modal, body, close, searchInput, keys } = openModal({
    title: 'Rules',
    className: 'rules-modal',
    searchable: {
      placeholder: 'Filter rules...',
      onFilter(q) { searchQuery = q; render(); },
    },
    enterSubmits: false,
    onClose() {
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

  navList = createNavigableList({
    scope: body,
    focusClass: 'rule-row-focused',
    scrollIntoView: true,
    boundaryExit: true,
    wrap: calendar.getSettings('menu_wrap_navigation'),
    onSelect(idx) {
      const row = listContainer.querySelectorAll('.rule-row')[idx];
      const ruleId = row?.dataset.ruleId;
      if (ruleId) editRule(ruleId);
      else addNewRule();
    },
  });

  keys.on('Delete', (e) => {
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const row = listContainer.querySelectorAll('.rule-row')[idx];
    const ruleId = row?.dataset.ruleId;
    if (!ruleId) return false;
    if (document.activeElement === searchInput) return false;
    deleteRule(ruleId);
  });

  keys.on('Backspace', (e) => {
    // same as Delete
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const row = listContainer.querySelectorAll('.rule-row')[idx];
    const ruleId = row?.dataset.ruleId;
    if (!ruleId) return false;
    if (document.activeElement === searchInput) return false;
    deleteRule(ruleId);
  });

  keys.on('Space', (e) => {
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const row = listContainer.querySelectorAll('.rule-row')[idx];
    const ruleId = row?.dataset.ruleId;
    if (!ruleId) return false;
    if (document.activeElement === searchInput) return false;
    toggleRule(ruleId);
  });

  keys.on('Shift+ArrowUp', (e) => {
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const row = listContainer.querySelectorAll('.rule-row')[idx];
    const ruleId = row?.dataset.ruleId;
    if (!ruleId) return false;
    moveRule(ruleId, -1);
  });

  keys.on('Shift+ArrowDown', (e) => {
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const row = listContainer.querySelectorAll('.rule-row')[idx];
    const ruleId = row?.dataset.ruleId;
    if (!ruleId) return false;
    moveRule(ruleId, 1);
  });

  keys.on('Ctrl+d', (e) => {
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const row = listContainer.querySelectorAll('.rule-row')[idx];
    const ruleId = row?.dataset.ruleId;
    if (!ruleId) return false;
    duplicateRule(ruleId);
  });

  keys.on('Meta+d', (e) => {
    // same as Ctrl+d for Mac
    const idx = navList.getFocusedIndex();
    if (idx < 0) return false;
    const row = listContainer.querySelectorAll('.rule-row')[idx];
    const ruleId = row?.dataset.ruleId;
    if (!ruleId) return false;
    duplicateRule(ruleId);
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
    const addSuffix = calendar.getSettings('duplicate_suffix_copy');
    const suffixText = calendar.getSettings('duplicate_suffix_text');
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
    const hasCondition = draft.conditions.some(isConditionComplete);
    if (!hasCondition) {
      calendar.showToast('Add at least one complete condition', { type: 'warning' });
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
      // Block ALL keys from reaching the modal beneath
      e.stopImmediatePropagation();

      if (e.key === 'Escape') { e.preventDefault(); cancel(); return; }
      if (e.key === 'Enter') {
        // Enter on Skip button → native click fires skip(); everywhere else → apply
        if (document.activeElement?.tagName === 'BUTTON'
            && !document.activeElement.classList.contains('btn-primary')) return;
        e.preventDefault();
        apply();
        return;
      }

      // Arrow keys and Tab: cycle through all focusable elements
      const focusable = [...dialog.querySelectorAll('input, button')];
      const i = focusable.indexOf(document.activeElement);

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp'
          || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (focusable.length === 0) return;
        e.preventDefault();
        const dir = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
        const next = i < 0 ? 0 : (i + dir + focusable.length) % focusable.length;
        focusable[next].focus();
        return;
      }

      if (e.key === 'Tab') {
        if (focusable.length === 0) return;
        e.preventDefault();
        const dir = e.shiftKey ? -1 : 1;
        const next = i < 0 ? 0 : (i + dir + focusable.length) % focusable.length;
        focusable[next].focus();
        return;
      }
      // Space on checkboxes: native toggle (no preventDefault)
    };
    document.addEventListener('keydown', onKey, true);
    dialog.querySelector('.btn-primary').focus();
  });
}
