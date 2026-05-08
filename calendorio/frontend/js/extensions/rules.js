/**
 * Rules extension
 *
 * Automation rules that fire when new events are created, automatically
 * setting event properties based on conditions. E.g. "if title contains
 * 'factorio', set calendar to 'Gaming'."
 *
 * Rules are evaluated in two hooks:
 * - eventDialog:saving — for dialog-created events (has _touched context)
 * - event:created — for all-new-events rules (paste, templates, etc.)
 *
 * Silent rules modify `changes` directly in eventDialog:saving.
 * Confirm-required rules cancel the save, show a prompt, then re-click save.
 *
 * Per-action `only_if_untouched` checks _touched to skip fields the user
 * explicitly changed. Non-dialog events skip these actions entirely.
 */

export const css_files = ['rules.css'];

import { findMatchingRules, computeChanges, ACTION_FIELDS } from '../util/rules-engine.js';
import { openRulesDialog, showRuleConfirmation } from './rules_ui.js';

const RULES_FILE = 'rules.json';

// ── Storage ──

function loadRules(calendar) {
  return calendar.readDataFile(RULES_FILE)?.rules ?? [];
}

// ── Helpers ──

function buildEventData(source) {
  return {
    title: source.title,
    description: source.description,
    calendar_id: source.calendar_id,
    duration_minutes: source.duration_minutes,
    is_break: source.is_break,
    all_day: source.all_day,
  };
}

function showAppliedToast(calendar, rules) {
  if (!calendar.getExtensionSetting('toast_on_apply', true)) return;
  const names = rules.map(r => r.name || 'Unnamed').join(', ');
  calendar.showToast(`Rule applied: ${names}`, { type: 'info' });
}

function showSkippedToast(calendar, rules, touched) {
  if (!calendar.getExtensionSetting('toast_on_skip', false)) return;
  // Compare what would apply without filtering vs what actually applied
  const all = computeChanges(rules, new Set());
  const applied = computeChanges(rules, touched);
  const skipped = Object.keys(all).filter(k => !(k in applied));
  if (skipped.length === 0) return;
  const labels = skipped.map(k => ACTION_FIELDS[k]?.label || k).join(', ');
  calendar.showToast(`Rule actions skipped: ${labels} (manually changed)`, { type: 'info' });
}

// ── Activate ──

export function activate(calendar) {
  const log = calendar.createLogger('rules');

  // Stashed confirmation state for the re-click flow
  let confirmedChanges = null;

  // Register settings
  calendar.registerSettings('Rules', [
    { key: 'confirm_by_default', label: 'Confirm rules by default', type: 'checkbox', default: false },
    { key: 'toast_on_apply', label: 'Notify when rules are applied', type: 'checkbox', default: true },
    { key: 'toast_on_skip', label: 'Notify when actions are skipped (field manually changed)', type: 'checkbox', default: false },
  ]);

  // Register action for managing rules
  calendar.registerAction('rules.manage', {
    name: 'Manage automation rules',
    category: 'Rules',
    description: 'Open the rules manager dialog',
    zone: ['global'],
    defaults: [],
    handler: () => openRulesDialog(calendar),
  });

  // ── Hook 1: eventDialog:saving (dialog-created events) ──

  calendar.on('eventDialog:saving', (payload) => {
    if (!payload.isNew) return;

    const rules = loadRules(calendar);
    if (rules.length === 0 && !confirmedChanges) return;

    const eventData = buildEventData(payload.changes);
    const context = { trigger: 'dialog' };
    const touched = payload.formData._touched || new Set();

    // If we have stashed confirmed changes from a previous prompt, apply them
    if (confirmedChanges) {
      Object.assign(payload.changes, confirmedChanges);
      confirmedChanges = null;
      const silent = findMatchingRules(rules, eventData, context).filter(r => !r.confirm);
      Object.assign(payload.changes, computeChanges(silent, touched));
      return;
    }

    const hasApplicableActions = rule => Object.keys(computeChanges([rule], touched)).length > 0;
    const matching = findMatchingRules(rules, eventData, context).filter(hasApplicableActions);
    if (matching.length === 0) return;

    const silent = matching.filter(r => !r.confirm);
    const needConfirm = matching.filter(r => r.confirm);

    // Apply silent rules directly
    if (silent.length > 0) {
      Object.assign(payload.changes, computeChanges(silent, touched));
      log.info(`Applied ${silent.length} silent rule(s) to new event "${eventData.title}"`);
      showAppliedToast(calendar, silent);
      showSkippedToast(calendar, silent, touched);
    }

    // If confirmation needed, cancel save and show prompt
    if (needConfirm.length > 0) {
      payload.cancelled = true;

      setTimeout(async () => {
        const approved = await showRuleConfirmation(calendar, needConfirm, payload.changes);
        if (approved === null) return;  // Escape: return to editor
        confirmedChanges = computeChanges(approved, touched);
        const saveBtn = payload.modal.querySelector('.btn-primary');
        saveBtn?.click();
      }, 0);
    }
  });

  // ── Hook 2: event:created (non-dialog events, for all_new trigger) ──

  calendar.on('event:created', async ({ event }) => {
    const rules = loadRules(calendar);
    if (rules.length === 0) return;

    const allNewRules = rules.filter(r => r.trigger === 'all_new' && r.enabled);
    if (allNewRules.length === 0) return;

    const eventData = buildEventData(event);
    const context = { trigger: 'created' };

    const matching = findMatchingRules(allNewRules, eventData, context);
    if (matching.length === 0) return;

    const changes = computeChanges(matching, null);
    if (Object.keys(changes).length === 0) return;

    await calendar.updateEvent(event.id, changes);
    await calendar.reloadData();
    log.info(`Applied ${matching.length} rule(s) to non-dialog event "${event.title}"`);
    showAppliedToast(calendar, matching);
  });
}
