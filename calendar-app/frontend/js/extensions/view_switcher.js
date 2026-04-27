/**
 * View switcher extension.
 *
 * Ctrl+Alt+P — open a fuzzy-searchable list of views (default + saved).
 * Includes "Save current as custom view" at the bottom.
 * Press Delete on a focused saved view to remove it.
 *
 * Reuses palette CSS classes and navigable-list for consistency with the
 * command palette.
 */

import { el, clearChildren } from '../util/dom.js';
import { fuzzyMatch, fuzzyScore, highlightFuzzy } from '../util/fuzzy.js';
import { createNavigableList } from '../components/navigable-list.js';
import { buildViewSnapshot, formatViewLabel, defaultViewName } from '../util/saved-views-ops.js';

const DEFAULT_VIEWS = [
  { view: 'day',   label: 'Day view',   actionId: 'view.day' },
  { view: 'nday',  label: 'N-Day view', actionId: 'view.nday' },
  { view: 'week',  label: 'Week view',  actionId: 'view.week' },
  { view: 'month', label: 'Month view', actionId: 'view.month' },
];

export function activate(calendar) {
  calendar.registerAction('view.switcher', {
    name: 'Open view switcher', category: 'Views',
    description: 'Fuzzy-search and switch between default and saved views',
    defaults: ['Ctrl+Alt+p'],
    handler: () => openSwitcher(),
  });

  calendar.registerAction('view.save-current', {
    name: 'Save current as custom view', category: 'Views',
    description: 'Save the current view type and calendar visibility as a named view',
    defaults: [],
    handler: () => openSwitcher({ saveMode: true }),
  });

  function openSwitcher({ saveMode = false } = {}) {
    const overlay = el('div', { class: 'palette-overlay' });
    const dialog = el('div', { class: 'palette-dialog' });

    const input = el('input', {
      type: 'text',
      class: 'palette-input',
      placeholder: 'Switch view…',
      autocomplete: 'off',
      spellcheck: 'false',
    });

    const list = el('div', { class: 'palette-list' });
    dialog.appendChild(input);
    dialog.appendChild(list);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    let currentItems = [];

    const navList = createNavigableList({
      scope: dialog,
      focusClass: 'palette-item-selected',
      scrollIntoView: true,
      wrap: calendar.getSettings('menu_wrap_navigation', false),
      onSelect(idx) {
        const item = currentItems[idx];
        if (!item) return;
        if (item.action) item.action();
      },
      onCancel: close,
    });

    function close() {
      navList.destroy();
      document.removeEventListener('keydown', handleDeleteKey, true);
      document.removeEventListener('keydown', handleSaveKeydown, true);
      overlay.remove();
    }

    function render(query) {
      clearChildren(list);
      currentItems = [];

      const ndayCount = calendar.getState('ndayCount');
      const savedViews = calendar.getSettings('saved_views', []);

      // Build candidate items
      const candidates = [];

      // Default views (not deletable)
      for (const dv of DEFAULT_VIEWS) {
        const displayLabel = dv.view === 'nday' ? `${ndayCount}-Day view` : dv.label;
        const shortcut = calendar.getShortcuts(dv.actionId)?.[0] ?? '';
        candidates.push({
          label: displayLabel,
          sublabel: '',
          shortcut,
          action: () => { close(); calendar.emit('viewChange', { view: dv.view }); },
          searchText: displayLabel,
          savedViewId: null,
        });
      }

      // Saved views (deletable)
      for (const sv of savedViews) {
        const sublabel = formatViewLabel(sv);
        candidates.push({
          label: sv.name,
          sublabel,
          shortcut: '',
          action: () => applySavedView(sv),
          searchText: sv.name + ' ' + sublabel,
          savedViewId: sv.id,
          savedViewName: sv.name,
        });
      }

      // Filter by query
      const filtered = query
        ? candidates.filter(c => fuzzyMatch(c.searchText, query))
            .sort((a, b) => fuzzyScore(a.searchText, query) - fuzzyScore(b.searchText, query))
        : candidates;

      // Build DOM for filtered items
      for (const item of filtered) {
        const row = el('div', { class: 'palette-item' });
        const left = el('div', { class: 'palette-item-left' });

        const nameEl = el('span', { class: 'palette-item-name' });
        if (query) {
          nameEl.innerHTML = highlightFuzzy(item.label, query);
        } else {
          nameEl.textContent = item.label;
        }
        left.appendChild(nameEl);

        if (item.sublabel) {
          left.appendChild(el('span', { class: 'palette-item-sub', textContent: item.sublabel }));
        }
        row.appendChild(left);

        if (item.shortcut) {
          row.appendChild(el('span', { class: 'palette-item-shortcut', textContent: item.shortcut }));
        }

        const itemIdx = currentItems.length;
        row.addEventListener('click', () => item.action());
        row.addEventListener('mouseenter', () => navList.setFocusedIndex(itemIdx));

        currentItems.push(item);
        list.appendChild(row);
      }

      // "Save current" option (always at bottom, not filtered by query)
      const saveRow = el('div', { class: 'palette-item' });
      saveRow.appendChild(el('div', { class: 'palette-item-left' }, [
        el('span', { class: 'palette-item-name', textContent: '+ Save current as custom view' }),
      ]));
      const saveIdx = currentItems.length;
      saveRow.addEventListener('click', () => showSaveForm());
      saveRow.addEventListener('mouseenter', () => navList.setFocusedIndex(saveIdx));
      currentItems.push({ action: () => showSaveForm(), savedViewId: null });
      list.appendChild(saveRow);

      if (currentItems.length === 0) {
        list.appendChild(el('div', { class: 'palette-empty', textContent: 'No matching views' }));
        navList.setItems([]);
        return;
      }

      navList.setItems(list.querySelectorAll('.palette-item'));
      navList.setFocusedIndex(0);
    }

    // ── Delete key handling ─────────────────────────────────────────────────

    function handleDeleteKey(e) {
      if (e.key !== 'Delete') return; // Not Backspace — that's for text editing in the input
      const idx = navList.getFocusedIndex();
      const item = currentItems[idx];
      if (!item) return;

      e.preventDefault();
      e.stopPropagation();

      if (!item.savedViewId) {
        calendar.showToast('Cannot delete default views');
        return;
      }

      if (calendar.getSettings('confirm_delete_custom_view', true)) {
        if (!confirm(`Delete custom view "${item.savedViewName}"?`)) return;
      }

      deleteSavedView(item.savedViewId);
    }

    function deleteSavedView(id) {
      const settings = { ...calendar.getSettings() };
      settings.saved_views = (settings.saved_views ?? []).filter(v => v.id !== id);
      calendar.emit('settings:update', { saved_views: settings.saved_views });
      // Re-render the list to reflect deletion
      render(input.value.trim());
    }

    document.addEventListener('keydown', handleDeleteKey, true);

    // ── Apply saved view ────────────────────────────────────────────────────

    async function applySavedView(view) {
      close();
      if (view.visibleCalendars && view.hiddenCalendars) {
        await calendar.applyCalendarVisibilitySnapshot(view.visibleCalendars, view.hiddenCalendars);
      }
      calendar.emit('viewChange', { view: view.view_type, ndayCount: view.nday_count });
      await calendar.reloadData();
    }

    // ── Save form ───────────────────────────────────────────────────────────

    function showSaveForm() {
      clearChildren(list);
      currentItems = [];

      // Destroy navList so its capture-phase handler doesn't eat Enter/Escape
      navList.destroy();
      document.removeEventListener('keydown', handleDeleteKey, true);

      const currentView = calendar.getState('currentView');
      const ndayCount = calendar.getState('ndayCount');
      const name = defaultViewName(currentView, ndayCount);

      input.value = name;
      input.placeholder = 'View name…';
      input.select();

      // Replace input handler for save mode
      input.removeEventListener('input', handleInput);
      document.addEventListener('keydown', handleSaveKeydown, true);

      const hint = el('div', {
        class: 'palette-empty',
        textContent: 'Enter a name and press Enter to save',
      });
      list.appendChild(hint);
    }

    function handleSaveKeydown(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        doSave();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    }

    async function doSave() {
      const viewName = input.value.trim();
      if (!viewName) return;

      const newView = buildViewSnapshot(
        viewName,
        calendar.getState('currentView'),
        calendar.getState('ndayCount'),
        calendar.getState('calendars') ?? [],
      );

      const settings = { ...calendar.getSettings() };
      if (!settings.saved_views) settings.saved_views = [];
      settings.saved_views.push(newView);
      calendar.emit('settings:update', { saved_views: settings.saved_views });
      close();
    }

    // ── Input handling ──────────────────────────────────────────────────────

    function handleInput() {
      render(input.value.trim());
    }

    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    input.addEventListener('input', handleInput);

    if (saveMode) {
      render('');
      requestAnimationFrame(() => {
        input.focus();
        showSaveForm();
      });
    } else {
      render('');
      requestAnimationFrame(() => input.focus());
    }
  }
}
