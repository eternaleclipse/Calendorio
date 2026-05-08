import { el, clearChildren } from '../util/dom.js';
import { openModal } from './modal.js';
import { createNavigableList } from './navigable-list.js';
import { disable, isCapturing, cancelCapture, enable, formatCombo, getActionsByCategory, removeShortcut, startCapture, addShortcut, resetAction, resetAll, getOverrides } from '../keyboard.js';
import { saveKeyboardShortcuts } from '../storage.js';
import { getSettings } from '../state.js';

/**
 * Show the keyboard shortcuts customization dialog.
 * @param {Function} onClose - called when the dialog closes
 */
export function showShortcutsDialog(onClose) {
  disable();

  let searchQuery = '';
  let navList;

  const { modal, body, close, keys } = openModal({
    title: 'Keyboard Shortcuts',
    className: 'shortcuts-modal',
    style: { maxHeight: '85vh' },
    toggleAction: 'ui.shortcuts',
    searchable: {
      placeholder: 'Filter shortcuts...',
      onFilter(q) { searchQuery = q; renderActions(listContainer); },
    },
    onClose() {
      navList.destroy();
      cancelCapture();
      enable();
      onClose?.();
    },
  });

  // Add reset button into the existing title bar (after the grip)
  const titleBar = modal.querySelector('.modal-titlebar');
  titleBar.appendChild(el('button', {
    class: 'btn btn-danger',
    textContent: 'Reset All',
    onClick: handleResetAll,
  }));

  // No results message (must be declared before renderActions is called)
  const noResults = el('div', { class: 'searchable-list-empty', textContent: 'No matching shortcuts' });
  noResults.style.display = 'none';

  // Actions list
  const listContainer = el('div', { class: 'shortcuts-list', tabindex: '-1' });
  body.appendChild(listContainer);
  body.appendChild(noResults);

  navList = createNavigableList({
    scope: body,
    focusClass: 'shortcut-row-focused',
    scrollIntoView: true,
    boundaryExit: true,
    wrap: getSettings('menu_wrap_navigation'),
    onSelect(idx) {
      // Enter on a shortcut row starts "add shortcut" capture
      const rows = listContainer.querySelectorAll('.shortcut-row');
      rows[idx]?._onAdd?.();
    },
  });

  // Shortcut capture: when capturing, let all keys pass through to the capture system
  keys.on('Delete', (e) => {
    if (isCapturing()) return false;
    const rows = listContainer.querySelectorAll('.shortcut-row');
    const idx = navList.getFocusedIndex();
    if (idx >= 0 && rows[idx]?._onRemoveLast) {
      rows[idx]._onRemoveLast();
    }
  });
  keys.on('Backspace', (e) => {
    if (isCapturing()) return false;
    const rows = listContainer.querySelectorAll('.shortcut-row');
    const idx = navList.getFocusedIndex();
    if (idx >= 0 && rows[idx]?._onRemoveLast) {
      rows[idx]._onRemoveLast();
    }
  });

  renderActions(listContainer);

  // Done button
  const actions = el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn btn-primary', textContent: 'Done', onClick: close }),
  ]);
  modal.appendChild(actions);

  function highlightMatch(text, q) {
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

  function matchesSearch(action, category) {
    if (!searchQuery) return true;
    const q = searchQuery;
    if (action.name.toLowerCase().includes(q)) return true;
    if (action.description && action.description.toLowerCase().includes(q)) return true;
    if (category.toLowerCase().includes(q)) return true;
    if (action.zone?.some(z => z.toLowerCase().includes(q))) return true;
    for (const combo of action.shortcuts) {
      if (formatCombo(combo).toLowerCase().includes(q)) return true;
      if (combo.toLowerCase().includes(q)) return true;
    }
    return false;
  }

  function renderActions(container) {
    clearChildren(container);
    const grouped = getActionsByCategory();
    let totalVisible = 0;

    for (const [category, actionList] of grouped) {
      const filtered = actionList.filter(a => matchesSearch(a, category));
      if (filtered.length === 0) continue;
      totalVisible += filtered.length;

      // Collapsible section per category
      const header = el('button', { class: 'modal-section-header', type: 'button' }, [
        el('span', { class: 'modal-section-chevron', textContent: '\u25bc' }),
        el('span', {}, [highlightMatch(category, searchQuery)]),
      ]);
      const content = el('div', { class: 'modal-section-content' });

      for (const action of filtered) {
        const row = el('div', { class: 'shortcut-row' });

        const nameSpan = el('span', { class: 'shortcut-name' });
        nameSpan.appendChild(highlightMatch(action.name, searchQuery));

        const infoChildren = [nameSpan];
        if (action.description) {
          const descSpan = el('span', { class: 'shortcut-desc' });
          descSpan.appendChild(highlightMatch(action.description, searchQuery));
          infoChildren.push(descSpan);
        }
        // Zone badges
        if (action.zone?.length > 0) {
          const zoneTags = el('span', { class: 'shortcut-zone-tags' },
            action.zone.map(z => el('span', { class: 'shortcut-zone-tag', textContent: z }))
          );
          infoChildren.push(zoneTags);
        }
        // Mirror-of indicator
        if (action.mirrorOf) {
          infoChildren.push(el('span', { class: 'shortcut-mirror', textContent: `mirrors ${action.mirrorOf}` }));
        }

        const info = el('div', { class: 'shortcut-info' }, infoChildren);
        row.appendChild(info);

        const isMirror = !!action.mirrorOf;
        const badges = el('div', { class: 'shortcut-badges' });
        for (const combo of action.shortcuts) {
          const badgeChildren = [el('span', { textContent: formatCombo(combo) })];
          if (!isMirror) {
            badgeChildren.push(el('button', {
              class: 'shortcut-badge-remove',
              textContent: '\u00d7',
              title: 'Remove this shortcut',
              onClick: () => {
                removeShortcut(action.id, combo);
                save();
                renderActions(container);
              },
            }));
          }
          const badge = el('span', { class: `shortcut-badge${isMirror ? ' shortcut-badge-mirror' : ''}` }, badgeChildren);
          badges.appendChild(badge);
        }

        if (!isMirror) {
          const addBtn = el('button', {
            class: 'btn shortcut-add-btn',
            textContent: '+',
            title: 'Add shortcut',
          });
          addBtn.addEventListener('click', () => {
            addBtn.textContent = 'Press a key...';
            addBtn.classList.add('capturing');
            startCapture((combo) => {
              addShortcut(action.id, combo);
              save();
              renderActions(container);
            }, () => {
              renderActions(container);
            });
          });
          badges.appendChild(addBtn);
          row._onAdd = () => addBtn.click();
          row._onRemoveLast = () => {
            if (action.shortcuts.length === 0) return;
            removeShortcut(action.id, action.shortcuts[action.shortcuts.length - 1]);
            save();
            renderActions(container);
          };
        }
        row.appendChild(badges);

        const isCustom = !isMirror && JSON.stringify(action.shortcuts) !== JSON.stringify(action.defaults);
        if (isCustom) {
          row.appendChild(el('button', {
            class: 'btn shortcut-reset-btn',
            textContent: 'Reset',
            title: 'Reset to default',
            onClick: () => {
              resetAction(action.id);
              save();
              renderActions(container);
            },
          }));
        }

        content.appendChild(row);
      }

      header.addEventListener('click', () => {
        header.classList.toggle('collapsed');
        content.classList.toggle('collapsed');
        // Refresh NavigableList with only visible rows
        navList.setItems(container.querySelectorAll('.modal-section-content:not(.collapsed) .shortcut-row'));
      });

      const section = el('div', { class: 'modal-section' }, [header, content]);
      container.appendChild(section);
    }

    navList.setItems(container.querySelectorAll('.modal-section-content:not(.collapsed) .shortcut-row'));
    noResults.style.display = totalVisible === 0 && searchQuery ? '' : 'none';
  }

  async function handleResetAll() {
    resetAll();
    await save();
    renderActions(listContainer);
  }

  async function save() {
    await saveKeyboardShortcuts(getOverrides());
  }
}
