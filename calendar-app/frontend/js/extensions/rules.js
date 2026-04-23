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

import { findMatchingRules, computeChanges } from '../util/rules-engine.js';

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

// ── Activate ──

export function activate(calendar) {
  const log = calendar.createLogger('rules');

  // Stashed confirmation state for the re-click flow
  let confirmedChanges = null;

  // Register settings
  calendar.registerSettings('Rules', [
    { key: 'confirm_by_default', label: 'Confirm rules by default', type: 'checkbox', default: false },
  ]);

  // Register action for managing rules
  calendar.registerAction('rules.manage', {
    name: 'Manage automation rules',
    category: 'Rules',
    description: 'Open the rules manager dialog',
    defaults: [],
    handler: async () => {
      const { openRulesDialog } = await import('./rules_ui.js');
      openRulesDialog(calendar);
    },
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
      // Still apply silent rules (re-evaluated against current form state)
      const silent = findMatchingRules(rules, eventData, context).filter(r => !r.confirm);
      Object.assign(payload.changes, computeChanges(silent, touched));
      return;
    }

    const matching = findMatchingRules(rules, eventData, context);
    if (matching.length === 0) return;

    const silent = matching.filter(r => !r.confirm);
    const needConfirm = matching.filter(r => r.confirm);

    // Apply silent rules directly
    if (silent.length > 0) {
      Object.assign(payload.changes, computeChanges(silent, touched));
      log.info(`Applied ${silent.length} silent rule(s) to new event "${eventData.title}"`);
    }

    // If confirmation needed, cancel save and show prompt
    if (needConfirm.length > 0) {
      payload.cancelled = true;

      setTimeout(async () => {
        const { showRuleConfirmation } = await import('./rules_ui.js');
        const approved = await showRuleConfirmation(calendar, needConfirm, payload.changes);
        if (approved) {
          confirmedChanges = computeChanges(approved, touched);
          // Re-click the save button to trigger the normal save flow
          const saveBtn = payload.modal.querySelector('.btn-primary');
          saveBtn?.click();
        }
      }, 0);
    }
  });

  // ── Hook 2: event:created (non-dialog events, for all_new trigger) ──

  calendar.on('event:created', async ({ event }) => {
    const rules = loadRules(calendar);
    if (rules.length === 0) return;

    // Only process all_new rules here (dialog_only already ran in eventDialog:saving)
    const allNewRules = rules.filter(r => r.trigger === 'all_new' && r.enabled);
    if (allNewRules.length === 0) return;

    const eventData = buildEventData(event);
    const context = { trigger: 'created' };

    const matching = findMatchingRules(allNewRules, eventData, context);
    if (matching.length === 0) return;

    // No _touched context for non-dialog events → only_if_untouched actions are skipped
    const changes = computeChanges(matching, null);
    if (Object.keys(changes).length === 0) return;

    await calendar.updateEvent(event.id, changes);
    await calendar.reloadData();
    log.info(`Applied ${matching.length} rule(s) to non-dialog event "${event.title}"`);
  });
}
