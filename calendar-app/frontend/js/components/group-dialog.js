/**
 * Group edit dialog.
 *
 * Extracted from group-panel.js to keep each file focused.
 */

import { el } from '../util/dom.js';
import { DEFAULT_COLOR } from '../util/color.js';
import { openModal } from './modal.js';
import { createColorPicker } from './color-picker.js';
import { get, resolveGroupDuration } from '../state.js';
import { updateGroup, deleteGroup } from '../storage.js';

/**
 * Show the group edit dialog.
 *
 * @param {Object} group - the group to edit
 * @param {Function} onDone - called after save/delete to refresh the panel
 */
export function showGroupDialog(group, onDone) {
  let selectedColor = group.default_color || DEFAULT_COLOR;
  const groups = get('groups');

  const { modal, body, close } = openModal({ title: 'Edit Calendar Group' });

  // Name
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Name' }),
    el('input', { type: 'text', id: 'grp-name', value: group.name }),
  ]));

  // Parent group
  const otherGroups = groups.filter(g => g.id !== group.id);
  if (otherGroups.length > 0) {
    const parentSelect = el('div', { class: 'form-group' }, [
      el('label', { textContent: 'Parent group' }),
      el('select', { id: 'grp-parent' },
        [el('option', { value: '', textContent: '(none - top level)' })].concat(
          otherGroups.map(g => el('option', { value: g.id, textContent: g.path || g.name }))
        ),
      ),
    ]);
    parentSelect.querySelector('select').value = group.parent_id || '';
    body.appendChild(parentSelect);
  }

  // Default color
  const colorGroup = el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Default color' }),
  ]);
  colorGroup.appendChild(createColorPicker({
    currentColor: selectedColor,
    allowInherit: false,
    groupColor: null,
    onChange: (c) => { selectedColor = c; },
  }));
  body.appendChild(colorGroup);

  // Default duration (resolve from parent hierarchy if not set on this group)
  const defDur = group.default_duration_minutes ?? resolveGroupDuration(group.parent_id);
  const defH = Math.floor(defDur / 60);
  const defM = defDur % 60;
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Default event duration' }),
    el('div', { class: 'duration-picker' }, [
      el('input', { type: 'number', id: 'grp-dur-h', value: String(defH), min: '0', style: { width: '60px' } }),
      el('span', { textContent: 'h', style: { color: 'var(--color-text-muted)', margin: '0 4px' } }),
      el('input', { type: 'number', id: 'grp-dur-m', value: String(defM), min: '0', max: '59', style: { width: '60px' } }),
      el('span', { textContent: 'm', style: { color: 'var(--color-text-muted)', marginLeft: '4px' } }),
    ]),
  ]));

  // Actions
  const actions = el('div', { class: 'modal-actions' });
  actions.appendChild(el('button', { class: 'btn btn-danger', textContent: 'Delete', onClick: handleDelete }));
  actions.appendChild(el('button', { class: 'btn', textContent: 'Cancel', onClick: close }));
  actions.appendChild(el('button', { class: 'btn btn-primary', textContent: 'Save', onClick: handleSave }));
  modal.appendChild(actions);

  requestAnimationFrame(() => modal.querySelector('#grp-name')?.focus());

  async function handleSave() {
    const name = modal.querySelector('#grp-name').value.trim();
    if (!name) return;
    const durH = parseInt(modal.querySelector('#grp-dur-h').value) || 0;
    const durM = parseInt(modal.querySelector('#grp-dur-m').value) || 0;
    const changes = {
      name,
      default_color: selectedColor,
      parent_id: modal.querySelector('#grp-parent')?.value || null,
      default_duration_minutes: durH * 60 + durM,
    };
    try {
      await updateGroup(group.id, changes);
      close();
      onDone?.();
    } catch (err) {
      console.error('Failed to update group:', err);
    }
  }

  async function handleDelete() {
    try {
      await deleteGroup(group.id);
      close();
      onDone?.();
    } catch (err) {
      console.error('Failed to delete group:', err);
    }
  }
}
