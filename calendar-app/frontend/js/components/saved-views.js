/**
 * Saved Views dropdown -- save, switch, and delete custom view configurations.
 *
 * Each saved view stores:
 *   { id, name, view_type, nday_count?, visibleCalendars: [ids], hiddenCalendars: [ids] }
 * Stored in settings.saved_views[].
 */

import { el, clearChildren } from '../util/dom.js';
import { get, set, getSettings, subscribe } from '../state.js';
import { saveSettings, applyCalendarVisibilitySnapshot, load } from '../storage.js';
import { buildViewSnapshot, isCurrentViewMatch, formatViewLabel, defaultViewName } from '../util/saved-views-ops.js';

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
    const settings = getSettings();
    const views = settings.saved_views ?? [];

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
      onClick: (e) => { e.stopPropagation(); promptSaveView(); },
    }, [
      el('span', { textContent: '+ Save current view' }),
    ]));
  }

  async function applyView(view) {
    // Apply calendar visibility first (if the view has it)
    if (view.visibleCalendars && view.hiddenCalendars) {
      await applyCalendarVisibilitySnapshot(view.visibleCalendars, view.hiddenCalendars);
      const data = await load();
      set('calendars', data.calendars);
    }
    set('currentView', view.view_type);
    if (view.view_type === 'nday' && view.nday_count) {
      set('ndayCount', view.nday_count);
    }
    closePanel();
    onApply?.();
  }

  async function deleteView(id) {
    const settings = getSettings();
    settings.saved_views = (settings.saved_views ?? []).filter(v => v.id !== id);
    set('settings', settings);
    await saveSettings(settings);
    renderPanel();
  }

  function promptSaveView() {
    // Replace panel content with an inline name input
    clearChildren(panel);

    const currentView = get('currentView');
    const ndayCount = get('ndayCount');
    const name = defaultViewName(currentView, ndayCount);

    const input = el('input', {
      type: 'text',
      class: 'saved-views-name-input',
      placeholder: 'View name...',
      value: name,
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
      const inputName = input.value.trim();
      if (!inputName) return;

      const newView = buildViewSnapshot(
        inputName,
        get('currentView'),
        get('ndayCount'),
        get('calendars'),
      );

      const settings = getSettings();
      if (!settings.saved_views) settings.saved_views = [];
      settings.saved_views.push(newView);
      set('settings', settings);
      await saveSettings(settings);
      renderPanel();
    }
  }

  // Update trigger star: filled if current view matches a saved view
  function updateTrigger() {
    const settings = getSettings();
    const views = settings.saved_views ?? [];
    const currentView = get('currentView');
    const ndayCount = get('ndayCount');
    const calendars = get('calendars') ?? [];
    const isMatch = views.some(v => isCurrentViewMatch(v, currentView, ndayCount, calendars));
    trigger.textContent = isMatch ? '\u2605' : '\u2606'; // ★ vs ☆
  }

  subscribe('currentView', updateTrigger);
  subscribe('ndayCount', updateTrigger);
  subscribe('settings', updateTrigger);
  subscribe('calendars', updateTrigger);
  updateTrigger();

  return wrapper;
}
