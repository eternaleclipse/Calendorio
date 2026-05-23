/**
 * Behaviors:
 *   - keyboard actions (toggle-complete-selected, toggle-is-goal-selected)
 *   - the event context-menu's Mark / Mark-incomplete items
 *   - search scopes (is_goal, completed, uncompleted)
 *   - copy/paste sanitization via event:beforeCopy
 *   - extension settings + body-class sync
 */

import { occurrenceKey, isComplete } from './helpers.js';

export function registerActions(calendar, goalsApi) {
  const { toggleCompletion } = goalsApi;

  const toggleActionId = 'goals.toggle-complete-selected';
  calendar.registerAction(toggleActionId, {
    name: 'Toggle complete on selected event',
    category: 'Goals',
    zone: ['mainView'],
    defaults: ['Alt+g'],
    handler: async () => {
      await calendar.forEachSelected(async (event) => {
        if (!event.extra_data?.goals?.is_goal) return;
        await toggleCompletion(event);
      }, 'Toggle goal complete');
    },
  });

  const toggleIsGoalActionId = 'goals.toggle-is-goal-selected';
  calendar.registerAction(toggleIsGoalActionId, {
    name: 'Toggle is-goal on selected event',
    category: 'Goals',
    zone: ['mainView'],
    defaults: ['Alt+Shift+g'],
    handler: async () => {
      await calendar.forEachSelected(async (event) => {
        const current = event.extra_data?.goals?.is_goal === true;
        await calendar.updateEventExtData(event.id, 'goals', { is_goal: !current });
      }, 'Toggle is-goal');
    },
  });

  return { toggleActionId, toggleIsGoalActionId };
}

export function registerContextMenu(calendar, goalsApi) {
  const { setCompletion } = goalsApi;

  calendar.on('contextMenu:opening', ({ context, event, recurrenceDate, items }) => {
    if (context !== 'event') return;
    if (!event?.extra_data?.goals?.is_goal) return;

    const occKey = occurrenceKey(event, recurrenceDate);
    const wasComplete = Boolean(event.extra_data.goals.completions?.[occKey]);

    const multiCount = calendar.getMultiSelectedIds()?.length ?? 0;
    const verb = wasComplete ? 'incomplete' : 'complete';
    const label = multiCount > 1
      ? `Mark ${multiCount} selected events ${verb}`
      : `Mark selected event ${verb}`;

    items.push({
      label,
      action: async () => {
        const targetState = !wasComplete;
        const rightClickedId = event.id;
        // For the right-clicked event use its (possibly recurrence-aware)
        // occurrence key; other multi-selected events use their own.
        await calendar.forEachSelected(async (ev) => {
          if (!ev.extra_data?.goals?.is_goal) return;
          const key = (ev.id === rightClickedId) ? occKey : occurrenceKey(ev);
          await setCompletion(ev, key, targetState);
        }, label);
      },
    });
  });
}

// Search scopes — "filter when ON" semantics. The `!active || predicate` wrap
// below handles the "no filter when off" case so each predicate stays simple.
const GOAL_SCOPES = [
  {
    key: 'is_goal', label: '[G]oal',
    hoverText: 'Show only events marked as goals',
    predicate: (event) => event.extra_data?.goals?.is_goal === true,
  },
  {
    key: 'completed', label: 'Compl[e]ted',
    hoverText: 'Show only completed goal occurrences',
    predicate: (event) =>
      event.extra_data?.goals?.is_goal === true && isComplete(event),
  },
  {
    key: 'uncompleted', label: 'U[n]completed',
    hoverText: 'Show only incomplete goal occurrences',
    predicate: (event) =>
      event.extra_data?.goals?.is_goal === true && !isComplete(event),
  },
];

export function registerSearchScopes(calendar) {
  for (const { key, label, hoverText, predicate } of GOAL_SCOPES) {
    calendar.emit('search:registerScope', {
      key, label, hoverText,
      defaultOn: false, shortcuts: [],
      filter: (event, active) => !active || predicate(event),
    });
  }
}

export function registerCopyHandler(calendar) {
  // Listens to the generic event:beforeCopy hook emitted by util/copy-helpers.js
  // (stripMeta). Mutating copyData.extra_data.goals.completions affects every
  // copy path: clipboard, templates, copy-to-day, copy-to-storage, etc.

  calendar.on('event:beforeCopy', ({ copyData }) => {
    if (calendar.getExtensionSetting('copy_completion_on_paste', false)) return;
    if (!copyData.extra_data?.goals?.completions) return;
    copyData.extra_data = {
      ...copyData.extra_data,
      goals: { ...copyData.extra_data.goals, completions: {} },
    };
  });
}

export function registerSettings(calendar) {
  calendar.registerSettings('Goals', [
    {
      key: 'animation_style', label: 'Tick animation', type: 'select', default: 'subtle',
      options: [
        { value: 'off',         label: 'Off (instant)' },
        { value: 'subtle',      label: 'Subtle (bounce + draw)' },
        { value: 'celebratory', label: 'Celebratory (bounce + confetti)' },
      ],
    },
    { key: 'strike_through_title',    label: 'Strike-through completed event titles', type: 'checkbox', default: true },
    { key: 'copy_completion_on_paste', label: 'Preserve completion when copy-pasting events', type: 'checkbox', default: false },
    { key: 'show_checkbox_on_storage', label: 'Show goal checkbox on storage-area events', type: 'checkbox', default: true },
    { key: 'hide_checkbox_on_micro',   label: 'Hide goal checkbox on very small events', type: 'checkbox', default: true },
    { key: 'confirm_uncomplete',       label: 'Confirm before unticking a completed goal', type: 'checkbox', default: false },
  ]);

  function syncBodyClasses() {
    document.body.classList.toggle('goals-no-strike',
      !calendar.getExtensionSetting('strike_through_title', true));
    document.body.classList.toggle('goals-show-on-micro',
      !calendar.getExtensionSetting('hide_checkbox_on_micro', true));
  }
  syncBodyClasses();
  calendar.subscribe('settings', syncBodyClasses);
}
