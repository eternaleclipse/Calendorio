import { el, clearChildren } from '../util/dom.js';
import { DEFAULT_COLOR } from '../util/color.js';
import { openModal } from './modal.js';
import { showTrashDialog } from './trash-panel.js';
import { createColorPicker } from './color-picker.js';
import { state } from '../state.js';
import { storage } from '../storage.js';

/**
 * Render the group panel (sidebar) with group tree and visibility toggles.
 *
 * @param {HTMLElement} container - #group-panel
 * @param {Function} onGroupsChanged - called after add/edit/delete/toggle
 * @returns {{ update }}
 */
export function createGroupPanel(container, onGroupsChanged) {
  // Own wrapper so we don't clear sibling panels (search, etc.)
  const wrapper = el('div', { class: 'group-panel-wrapper' });
  container.appendChild(wrapper);

  let searchQuery = '';

  function render() {
    clearChildren(wrapper);

    const header = el('div', { class: 'group-panel-header' }, [
      el('h3', { textContent: 'Calendars' }),
      el('button', {
        class: 'btn btn-icon',
        textContent: '+',
        title: 'Add calendar group',
        onClick: handleAddGroup,
      }),
    ]);
    wrapper.appendChild(header);

    // Search input for filtering groups
    const groups = state.get('groups');
    if (groups.length > 3) {
      const searchInput = el('input', {
        type: 'text',
        class: 'searchable-list-input',
        placeholder: 'Filter calendars...',
        autocomplete: 'off',
        value: searchQuery,
        style: { margin: '4px 16px 0' },
      });
      searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value.trim().toLowerCase();
        renderList();
      });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && searchQuery) {
          searchInput.value = '';
          searchQuery = '';
          renderList();
          e.stopPropagation();
        }
      });
      wrapper.appendChild(searchInput);
    }

    const listWrapper = el('div', { class: 'group-list-wrapper' });
    wrapper.appendChild(listWrapper);

    renderList();

    function renderList() {
      clearChildren(listWrapper);
      const tree = buildTree(groups);
      const list = el('ul', { class: 'group-list' });
      let visibleCount = 0;
      renderTreeItems(list, tree, 0, (node) => {
        if (!searchQuery) return true;
        // Show if this group or any descendant matches
        return matchesTree(node, searchQuery);
      }, () => { visibleCount++; });
      listWrapper.appendChild(list);

      if (searchQuery && visibleCount === 0) {
        listWrapper.appendChild(el('div', { class: 'searchable-list-empty', textContent: 'No matching calendars' }));
      }
    }

    // Trash button at bottom of sidebar
    const trashCount = (state.get('deletedEvents') || []).length + (state.get('deletedGroups') || []).length;
    const trashBtn = el('div', { class: 'group-panel-footer' }, [
      el('button', {
        class: 'btn trash-btn',
        textContent: `Trash${trashCount > 0 ? ` (${trashCount})` : ''}`,
        onClick: () => showTrashDialog(async () => {
          await refresh();
        }),
      }),
    ]);
    wrapper.appendChild(trashBtn);
  }

  function buildTree(groups) {
    const roots = [];
    const childMap = new Map();

    for (const g of groups) {
      if (!childMap.has(g.id)) childMap.set(g.id, []);
    }
    for (const g of groups) {
      if (g.parent_id && childMap.has(g.parent_id)) {
        childMap.get(g.parent_id).push(g);
      } else {
        roots.push(g);
      }
    }

    // Sort by sort_order
    roots.sort((a, b) => a.sort_order - b.sort_order);
    for (const [, children] of childMap) {
      children.sort((a, b) => a.sort_order - b.sort_order);
    }

    function toNode(g) {
      return { group: g, children: (childMap.get(g.id) || []).map(toNode) };
    }
    return roots.map(toNode);
  }

  function matchesTree(node, q) {
    if (node.group.name.toLowerCase().includes(q)) return true;
    if (node.group.path && node.group.path.toLowerCase().includes(q)) return true;
    return node.children.some(child => matchesTree(child, q));
  }

  function highlightName(text, q) {
    if (!q) return document.createTextNode(text);
    const lower = text.toLowerCase();
    const idx = lower.indexOf(q);
    if (idx === -1) return document.createTextNode(text);
    const frag = document.createDocumentFragment();
    if (idx > 0) frag.appendChild(document.createTextNode(text.slice(0, idx)));
    frag.appendChild(el('mark', {}, [text.slice(idx, idx + q.length)]));
    if (idx + q.length < text.length) frag.appendChild(document.createTextNode(text.slice(idx + q.length)));
    return frag;
  }

  function renderTreeItems(list, nodes, depth, filterFn, onVisible) {
    for (const node of nodes) {
      if (filterFn && !filterFn(node)) continue;
      const g = node.group;

      const nameSpan = el('span', { class: 'group-name', onClick: () => showGroupDialog(g) });
      nameSpan.appendChild(highlightName(g.name, searchQuery));

      const item = el('li', {
        class: ['group-item', `depth-${depth}`, !g.visible ? 'hidden-group' : ''].filter(Boolean).join(' '),
      }, [
        el('div', {
          class: 'group-color-dot',
          style: { backgroundColor: g.default_color, cursor: 'pointer' },
          title: 'Change color',
          onClick: (e) => { e.stopPropagation(); handleChangeColor(g, e.target); },
        }),
        nameSpan,
        el('button', {
          class: 'group-edit-btn',
          textContent: '\u2699',
          title: 'Edit group',
          onClick: (e) => { e.stopPropagation(); showGroupDialog(g); },
        }),
        el('button', {
          class: 'group-visibility-btn',
          textContent: g.visible ? '\u{1F441}' : '\u{1F441}\u{200D}\u{1F5E8}',
          title: g.visible ? 'Hide' : 'Show',
          onClick: () => handleToggleVisibility(g),
        }),
      ]);
      list.appendChild(item);
      if (onVisible) onVisible();

      if (node.children.length > 0) {
        renderTreeItems(list, node.children, depth + 1, filterFn, onVisible);
      }
    }
  }

  function handleAddGroup() {
    // Show inline input at the bottom of the group list
    const list = container.querySelector('.group-list') || container;
    const existing = container.querySelector('.group-inline-input');
    if (existing) { existing.querySelector('input')?.focus(); return; }

    const row = el('li', { class: 'group-item group-inline-input' }, [
      el('div', { class: 'group-color-dot', style: { backgroundColor: DEFAULT_COLOR } }),
    ]);
    const input = el('input', {
      type: 'text',
      placeholder: 'Group name...',
      style: { flex: '1', padding: '2px 6px', background: 'var(--color-bg)', color: 'var(--color-text)', border: '1px solid var(--color-accent)', borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-sm)', outline: 'none' },
    });
    row.appendChild(input);
    list.appendChild(row);
    input.focus();

    async function submit() {
      const name = input.value.trim();
      cleanup();
      if (!name) return;
      try {
        await storage.addGroup({ name });
        await refresh();
      } catch (err) {
        console.error('Failed to add group:', err);
      }
    }

    function cleanup() {
      input.removeEventListener('keydown', onKey);
      input.removeEventListener('blur', onBlur);
      row.remove();
    }

    function onKey(e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      if (e.key === 'Escape') { cleanup(); }
    }

    let blurSubmit = true;
    function onBlur() {
      // Slight delay to allow Escape to cancel before blur fires
      setTimeout(() => { if (blurSubmit) submit(); }, 100);
    }

    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', onBlur);
  }

  function showGroupDialog(group) {
    let selectedColor = group.default_color || DEFAULT_COLOR;
    const groups = state.get('groups');

    const { modal, close } = openModal({ title: 'Edit Calendar Group' });

    // Name
    modal.appendChild(el('div', { class: 'form-group' }, [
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
      modal.appendChild(parentSelect);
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
    modal.appendChild(colorGroup);

    // Default duration
    const defDur = group.default_duration_minutes || 60;
    const defH = Math.floor(defDur / 60);
    const defM = defDur % 60;
    modal.appendChild(el('div', { class: 'form-group' }, [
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
        await storage.updateGroup(group.id, changes);
        close();
        await refresh();
      } catch (err) {
        console.error('Failed to update group:', err);
      }
    }

    async function handleDelete() {
      try {
        await storage.deleteGroup(group.id);
        close();
        await refresh();
      } catch (err) {
        console.error('Failed to delete group:', err);
      }
    }
  }

  function handleChangeColor(group, dotEl) {
    // Use a hidden native color input for quick picking
    const picker = el('input', {
      type: 'color',
      value: group.default_color || DEFAULT_COLOR,
      style: { position: 'absolute', opacity: '0', pointerEvents: 'none' },
    });
    container.appendChild(picker);
    picker.addEventListener('input', () => {
      dotEl.style.backgroundColor = picker.value;
    });
    picker.addEventListener('change', async () => {
      try {
        await storage.updateGroup(group.id, { default_color: picker.value });
        await refresh();
      } catch (err) {
        console.error('Failed to change group color:', err);
      }
      picker.remove();
    });
    // If cancelled (blur without change), clean up
    picker.addEventListener('blur', () => {
      setTimeout(() => picker.remove(), 200);
    });
    picker.click();
  }

  async function handleToggleVisibility(group) {
    try {
      await storage.toggleGroupVisibility(group.id, !group.visible);
      await refresh();
    } catch (err) {
      console.error('Failed to toggle visibility:', err);
    }
  }

  async function refresh() {
    const data = await storage.load();
    state.set('groups', data.groups);
    render();
    onGroupsChanged?.();
  }

  function update() {
    render();
  }

  render();

  return { update };
}
