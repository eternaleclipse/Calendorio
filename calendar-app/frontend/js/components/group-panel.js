import { el, clearChildren } from '../util/dom.js';
import { DEFAULT_COLOR } from '../util/color.js';
import { showTrashDialog } from './trash-panel.js';
import { showGroupDialog } from './group-dialog.js';
import { state } from '../state.js';
import { storage } from '../storage.js';

// ── Pure tree helpers (no closure state needed) ──────────────────────────────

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

// ── Group panel component ────────────────────────────────────────────────────

/**
 * Render the group panel (sidebar) with group tree and visibility toggles.
 *
 * @param {HTMLElement} container - #group-panel
 * @param {Function} onGroupsChanged - called after add/edit/delete/toggle
 * @returns {{ update }}
 */
export function createGroupPanel(container, onGroupsChanged) {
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
        return matchesTree(node, searchQuery);
      }, () => { visibleCount++; });
      listWrapper.appendChild(list);

      if (searchQuery && visibleCount === 0) {
        listWrapper.appendChild(el('div', { class: 'searchable-list-empty', textContent: 'No matching calendars' }));
      }
    }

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

  function renderTreeItems(list, nodes, depth, filterFn, onVisible) {
    for (const node of nodes) {
      if (filterFn && !filterFn(node)) continue;
      const g = node.group;

      const nameSpan = el('span', { class: 'group-name', onClick: () => showGroupDialog(g, refresh) });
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
          onClick: (e) => { e.stopPropagation(); showGroupDialog(g, refresh); },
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
      setTimeout(() => { if (blurSubmit) submit(); }, 100);
    }

    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', onBlur);
  }

  function handleChangeColor(group, dotEl) {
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

  render();

  // Re-render trash button text when deleted items change
  state.subscribe('deletedEvents', render);
  state.subscribe('deletedGroups', render);

  return { update: render };
}
