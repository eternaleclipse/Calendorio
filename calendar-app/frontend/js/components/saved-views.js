/**
 * Saved Views dropdown -- save, switch, and delete custom view configurations.
 *
 * Each saved view stores: { id, name, view_type, nday_count }.
 * Stored in settings.saved_views[].
 */

import { el, clearChildren } from '../util/dom.js';
import { state } from '../state.js';
import { storage } from '../storage.js';

/**
 * Create the saved views dropdown button + panel.
 *
 * @param {Function} onApply - called after switching to a saved view
 * @returns {HTMLElement} the dropdown container element
 */
export function createSavedViewsDropdown(onApply) {
  const wrapper = el('div', { class: 'saved-views-dropdown' });

  const trigger = el('button', {
    class: 'btn btn-icon saved-views-trigger',
    textContent: '\u2606', // ☆
    title: 'Saved views',
    onClick: togglePanel,
  });
  wrapper.appendChild(trigger);

  const panel = el('div', { class: 'saved-views-panel' });
  wrapper.appendChild(panel);

  let open = false;

  function togglePanel(e) {
    e?.stopPropagation();
    open ? closePanel() : openPanel();
  }

  function openPanel() {
    open = true;
    renderPanel();
    panel.classList.add('open');
    // Close on outside click
    requestAnimationFrame(() => {
      document.addEventListener('click', handleOutsideClick);
      document.addEventListener('keydown', handleEscape);
    });
  }

  function closePanel() {
    open = false;
    panel.classList.remove('open');
    document.removeEventListener('click', handleOutsideClick);
    document.removeEventListener('keydown', handleEscape);
  }

  function handleOutsideClick(e) {
    if (!wrapper.contains(e.target)) closePanel();
  }

  function handleEscape(e) {
    if (e.key === 'Escape') closePanel();
  }

  function renderPanel() {
    clearChildren(panel);
    const settings = state.get('settings');
    const views = settings.saved_views || [];

    if (views.length === 0) {
      panel.appendChild(el('div', {
        class: 'saved-views-empty',
        textContent: 'No saved views yet',
      }));
    } else {
      for (const view of views) {
        const viewLabel = formatViewLabel(view);
        const item = el('div', { class: 'saved-views-item' }, [
          el('span', {
            class: 'saved-views-item-name',
            textContent: view.name,
            title: viewLabel,
            onClick: () => applyView(view),
          }),
          el('span', {
            class: 'saved-views-item-type',
            textContent: viewLabel,
          }),
          el('button', {
            class: 'saved-views-item-delete',
            textContent: '\u00D7',
            title: 'Delete',
            onClick: (e) => { e.stopPropagation(); deleteView(view.id); },
          }),
        ]);
        panel.appendChild(item);
      }
    }

    // Separator
    panel.appendChild(el('div', { class: 'saved-views-separator' }));

    // Save current view
    panel.appendChild(el('div', {
      class: 'saved-views-item saved-views-save',
      onClick: () => promptSaveView(),
    }, [
      el('span', { textContent: '+ Save current view' }),
    ]));
  }

  function formatViewLabel(view) {
    if (view.view_type === 'nday') return `${view.nday_count}-day`;
    return view.view_type.charAt(0).toUpperCase() + view.view_type.slice(1);
  }

  function applyView(view) {
    state.set('currentView', view.view_type);
    if (view.view_type === 'nday' && view.nday_count) {
      state.set('ndayCount', view.nday_count);
    }
    closePanel();
    onApply?.();
  }

  async function deleteView(id) {
    const settings = state.get('settings');
    settings.saved_views = (settings.saved_views || []).filter(v => v.id !== id);
    state.set('settings', settings);
    await storage.saveSettings(settings);
    renderPanel();
  }

  function promptSaveView() {
    // Replace panel content with an inline name input
    clearChildren(panel);

    const currentView = state.get('currentView');
    const ndayCount = state.get('ndayCount') || 3;
    const defaultName = currentView === 'nday'
      ? `${ndayCount}-Day View`
      : currentView.charAt(0).toUpperCase() + currentView.slice(1) + ' View';

    const input = el('input', {
      type: 'text',
      class: 'saved-views-name-input',
      placeholder: 'View name...',
      value: defaultName,
    });

    const saveBtn = el('button', {
      class: 'btn btn-primary',
      textContent: 'Save',
      style: { fontSize: 'var(--font-size-sm)', padding: '4px 10px' },
      onClick: () => doSave(),
    });

    const cancelBtn = el('button', {
      class: 'btn',
      textContent: 'Cancel',
      style: { fontSize: 'var(--font-size-sm)', padding: '4px 10px' },
      onClick: () => renderPanel(),
    });

    panel.appendChild(el('div', { class: 'saved-views-save-form' }, [
      input,
      el('div', { style: { display: 'flex', gap: '4px', marginTop: '6px' } }, [cancelBtn, saveBtn]),
    ]));

    input.focus();
    input.select();

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doSave();
      if (e.key === 'Escape') renderPanel();
      e.stopPropagation();
    });

    async function doSave() {
      const name = input.value.trim();
      if (!name) return;

      const newView = {
        id: crypto.randomUUID(),
        name,
        view_type: currentView,
        nday_count: currentView === 'nday' ? ndayCount : undefined,
      };

      const settings = state.get('settings');
      if (!settings.saved_views) settings.saved_views = [];
      settings.saved_views.push(newView);
      state.set('settings', settings);
      await storage.saveSettings(settings);
      renderPanel();
    }
  }

  // Update trigger star: filled if current view matches a saved view
  function updateTrigger() {
    const settings = state.get('settings');
    const views = settings.saved_views || [];
    const currentView = state.get('currentView');
    const ndayCount = state.get('ndayCount');
    const isMatch = views.some(v =>
      v.view_type === currentView &&
      (v.view_type !== 'nday' || v.nday_count === ndayCount)
    );
    trigger.textContent = isMatch ? '\u2605' : '\u2606'; // ★ vs ☆
  }

  state.subscribe('currentView', updateTrigger);
  state.subscribe('ndayCount', updateTrigger);
  state.subscribe('settings', updateTrigger);
  updateTrigger();

  return wrapper;
}
