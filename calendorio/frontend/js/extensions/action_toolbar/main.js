/**
 * action_toolbar extension
 *
 * Obsidian-style horizontally scrollable strip of action buttons above the
 * bottom bar. Each button calls calendar.fireAction(actionId). The list and
 * order is the `action_toolbar_items` setting.
 *
 * The configure dialog (action `toolbar.configure`) shows all registered
 * actions with a toggle + up/down reorder; saves to the setting.
 */

import { openModal } from '../../components/modal.js';
import { el, clearChildren } from '../../util/dom.js';

export function activate(calendar) {
  const isAndroid = calendar.getPlatform() === 'android';
  if (!isAndroid && !calendar.getSettings('touch_input_force_enable')) return;

  const log = calendar.createLogger('action_toolbar');

  // ── DOM ─────────────────────────────────────────────────────────────────

  const toolbar = document.createElement('div');
  toolbar.className = 'action-toolbar';

  function getActionMap() {
    const map = new Map();
    for (const [, actions] of calendar.getActions()) {
      for (const a of actions) map.set(a.id, a);
    }
    return map;
  }

  function abbreviate(name) {
    const stripped = name.replace(/^(Select|Toggle|Open|Goto|Edit|Show)\s+/i, '');
    const first = stripped.split(/\s+/)[0];
    return first.slice(0, 8);
  }

  function render() {
    clearChildren(toolbar);
    const items = calendar.getSettings('action_toolbar_items') ?? [];
    const map = getActionMap();
    for (const id of items) {
      const action = map.get(id);
      if (!action) continue;
      const btn = el('button', {
        class: 'action-toolbar-btn',
        title: action.name,
        textContent: abbreviate(action.name),
        onclick: () => calendar.fireAction(id),
      });
      toolbar.appendChild(btn);
    }
  }

  // Position above bottom bar (if present), else append to app
  const bottomBar = document.querySelector('.bottom-bar');
  const app = document.getElementById('app');
  if (bottomBar) app.insertBefore(toolbar, bottomBar);
  else app.appendChild(toolbar);

  render();
  calendar.subscribe('settings', render);

  // ── Configure dialog ────────────────────────────────────────────────────

  function openConfigure() {
    const map = getActionMap();
    const current = [...(calendar.getSettings('action_toolbar_items') ?? [])];

    const { modal, body, close } = openModal({ title: 'Configure action toolbar' });

    const enabledSection = el('div', { class: 'at-config-section' });
    const enabledTitle = el('h3', { textContent: 'In toolbar (in order)' });
    const enabledList = el('div', { class: 'at-config-list' });
    enabledSection.appendChild(enabledTitle);
    enabledSection.appendChild(enabledList);

    const disabledSection = el('div', { class: 'at-config-section' });
    const disabledTitle = el('h3', { textContent: 'Available' });
    const disabledList = el('div', { class: 'at-config-list' });
    disabledSection.appendChild(disabledTitle);
    disabledSection.appendChild(disabledList);

    function renderLists() {
      clearChildren(enabledList);
      clearChildren(disabledList);

      current.forEach((id, idx) => {
        const action = map.get(id);
        if (!action) return;
        const row = el('div', { class: 'at-config-row' }, [
          el('span', { class: 'at-config-name', textContent: action.name }),
          el('button', { class: 'at-config-btn', textContent: '↑', disabled: idx === 0,
            onclick: () => { [current[idx-1], current[idx]] = [current[idx], current[idx-1]]; renderLists(); } }),
          el('button', { class: 'at-config-btn', textContent: '↓', disabled: idx === current.length - 1,
            onclick: () => { [current[idx], current[idx+1]] = [current[idx+1], current[idx]]; renderLists(); } }),
          el('button', { class: 'at-config-btn at-config-remove', textContent: '✕',
            onclick: () => { current.splice(idx, 1); renderLists(); } }),
        ]);
        enabledList.appendChild(row);
      });

      const enabledSet = new Set(current);
      const available = [...map.values()]
        .filter(a => !enabledSet.has(a.id))
        .sort((a, b) => a.name.localeCompare(b.name));
      for (const action of available) {
        const row = el('div', { class: 'at-config-row' }, [
          el('span', { class: 'at-config-name', textContent: action.name }),
          el('button', { class: 'at-config-btn at-config-add', textContent: '+',
            onclick: () => { current.push(action.id); renderLists(); } }),
        ]);
        disabledList.appendChild(row);
      }
    }

    renderLists();
    body.appendChild(enabledSection);
    body.appendChild(disabledSection);

    const saveBtn = el('button', { class: 'btn-primary', textContent: 'Save',
      onclick: () => {
        calendar.emit('settings:update', { action_toolbar_items: current });
        close();
      } });
    const cancelBtn = el('button', { textContent: 'Cancel', onclick: close });
    const actions = el('div', { class: 'modal-actions' }, [saveBtn, cancelBtn]);
    modal.appendChild(actions);
  }

  calendar.registerAction('toolbar.configure', {
    name: 'Configure action toolbar',
    category: 'Mobile',
    defaults: [],
    handler: openConfigure,
  });

  log.info('action toolbar enabled');
}
