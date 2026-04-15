import { el, clearChildren } from '../util/dom.js';
import { openModal } from './modal.js';
import { keyboard } from '../keyboard.js';
import { storage } from '../storage.js';
import { state } from '../state.js';

/**
 * Show the keyboard shortcuts customization dialog.
 * @param {Function} onClose - called when the dialog closes
 */
export function showShortcutsDialog(onClose) {
  keyboard.disable();

  let searchQuery = '';

  const { modal, close } = openModal({
    title: 'Keyboard Shortcuts',
    className: 'shortcuts-modal',
    style: { width: '600px', maxHeight: '85vh' },
    onKeyDown(e) {
      if (keyboard.isCapturing()) return false;
      const combo = keyboard.eventToCombo(e);
      if (combo === 'Shift+?' || combo === 'Ctrl+/') {
        e.preventDefault();
        e.stopPropagation();
        close();
        return false;
      }
      // Ctrl+F focuses search
      if (combo === 'Ctrl+f') {
        e.preventDefault();
        e.stopPropagation();
        searchInput.focus();
        return false;
      }
      e.stopPropagation();
      if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const scrollAmount = e.key === 'ArrowDown' ? 60 : -60;
        listContainer.scrollBy({ top: scrollAmount, behavior: 'smooth' });
        return false;
      }
    },
    onClose() {
      keyboard.cancelCapture();
      keyboard.enable();
      onClose?.();
    },
  });

  // Header row with title + reset button
  const header = modal.querySelector('h2');
  const headerRow = el('div', {
    style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' },
  }, [
    header,
    el('button', {
      class: 'btn btn-danger',
      textContent: 'Reset All',
      onClick: handleResetAll,
    }),
  ]);
  header.style.marginBottom = '0';
  modal.prepend(headerRow);

  // Search input
  const searchInput = el('input', {
    type: 'text',
    class: 'searchable-list-input',
    placeholder: 'Filter shortcuts...',
    autocomplete: 'off',
  });
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value.trim().toLowerCase();
    renderActions(listContainer);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && searchQuery) {
      searchInput.value = '';
      searchQuery = '';
      renderActions(listContainer);
      e.stopPropagation();
    }
  });
  modal.appendChild(searchInput);

  // Actions list
  const listContainer = el('div', { class: 'shortcuts-list', tabindex: '-1' });
  renderActions(listContainer);
  modal.appendChild(listContainer);

  // No results message
  const noResults = el('div', { class: 'searchable-list-empty', textContent: 'No matching shortcuts' });
  noResults.style.display = 'none';
  modal.appendChild(noResults);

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
    for (const combo of action.shortcuts) {
      if (keyboard.formatCombo(combo).toLowerCase().includes(q)) return true;
      if (combo.toLowerCase().includes(q)) return true;
    }
    return false;
  }

  function renderActions(container) {
    clearChildren(container);
    const grouped = keyboard.getActionsByCategory();
    let totalVisible = 0;

    for (const [category, actionList] of grouped) {
      const filtered = actionList.filter(a => matchesSearch(a, category));
      if (filtered.length === 0) continue;
      totalVisible += filtered.length;

      container.appendChild(el('div', { class: 'shortcuts-category' }, [
        el('h3', {}, [highlightMatch(category, searchQuery)]),
      ]));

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

        const info = el('div', { class: 'shortcut-info' }, infoChildren);
        row.appendChild(info);

        const badges = el('div', { class: 'shortcut-badges' });
        for (const combo of action.shortcuts) {
          const badge = el('span', { class: 'shortcut-badge' }, [
            el('span', { textContent: keyboard.formatCombo(combo) }),
            el('button', {
              class: 'shortcut-badge-remove',
              textContent: '\u00d7',
              title: 'Remove this shortcut',
              onClick: () => {
                keyboard.removeShortcut(action.id, combo);
                save();
                renderActions(container);
              },
            }),
          ]);
          badges.appendChild(badge);
        }

        const addBtn = el('button', {
          class: 'btn shortcut-add-btn',
          textContent: '+',
          title: 'Add shortcut',
        });
        addBtn.addEventListener('click', () => {
          addBtn.textContent = 'Press a key...';
          addBtn.classList.add('capturing');
          keyboard.startCapture((combo) => {
            keyboard.addShortcut(action.id, combo);
            save();
            renderActions(container);
          });
        });
        badges.appendChild(addBtn);
        row.appendChild(badges);

        const isCustom = JSON.stringify(action.shortcuts) !== JSON.stringify(action.defaults);
        if (isCustom) {
          row.appendChild(el('button', {
            class: 'btn shortcut-reset-btn',
            textContent: 'Reset',
            title: 'Reset to default',
            onClick: () => {
              keyboard.resetAction(action.id);
              save();
              renderActions(container);
            },
          }));
        }

        container.appendChild(row);
      }
    }

    noResults.style.display = totalVisible === 0 && searchQuery ? '' : 'none';
  }

  async function handleResetAll() {
    keyboard.resetAll();
    await save();
    renderActions(listContainer);
  }

  async function save() {
    const settings = state.get('settings');
    settings.keyboard_shortcuts = keyboard.getOverrides();
    state.set('settings', settings);
    await storage.saveSettings(settings);
  }
}
