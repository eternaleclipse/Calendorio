/**
 * goals extension
 *
 * Lets the user flag any event as a "goal" and tick it complete from a
 * checkbox rendered on the event block.
 *
 * Per-event storage (under event.extra_data.goals):
 *   is_goal:     boolean — when true, the checkbox is rendered on the block.
 *   completions: { [YYYY-MM-DD]: ISO timestamp }
 *     Truthy timestamp → that occurrence is complete; absent → incomplete.
 *     For recurring events the key is the instance's _recurrenceDate; for
 *     non-recurring it's toDateISO(event.start). One shape, two cases.
 *
 * activate() is a thin orchestrator — the actual work is split by concern:
 *   helpers.js    — shared closures and pure utilities (setCompletion etc.)
 *   decorator.js  — event-block checkbox + animation consume
 *   dialog.js     — event/calendar dialog hooks + dialog-internal keyboard
 *   behaviors.js  — keyboard actions, context menu, search scopes, copy, settings
 */

import { createGoalsApi } from './helpers.js';
import { registerDecorator } from './decorator.js';
import { registerAnimations } from './animations.js';
import { registerDialogIntegration } from './dialog.js';
import {
  registerActions,
  registerContextMenu,
  registerSearchScopes,
  registerCopyHandler,
  registerSettings,
} from './behaviors.js';

export function activate(calendar) {
  registerSettings(calendar);
  const goalsApi = createGoalsApi(calendar);
  const actionIds = registerActions(calendar, goalsApi);
  registerDecorator(calendar, goalsApi);
  registerAnimations(calendar);
  registerContextMenu(calendar, goalsApi);
  registerSearchScopes(calendar);
  registerCopyHandler(calendar);
  registerDialogIntegration(calendar, actionIds);
}
