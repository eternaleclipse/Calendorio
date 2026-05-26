/**
 * Settings dialog -- data-driven UI for editing settings.json.
 *
 * Settings are defined declaratively in SETTINGS_SCHEMA. The generic renderer
 * builds the DOM, and save auto-collects values with constraint clamping.
 * Adding a new setting = add one entry to settings-registry.js.
 */

import { el } from '../util/dom.js';
import { openModal } from './modal.js';
import { set, getSettings } from '../state.js';
import { saveSettings } from '../storage.js';
import { getLoadedExtensions, getRegisteredExtensionSettings } from '../core/extensions.js';
import { setLevel } from '../util/logger.js';
import { SETTINGS_SCHEMA } from './settings-schema.js';
import { getDefault } from '../settings-registry.js';
import { showErrorToast } from '../util/toast.js';

// ── Generic renderer ────────────────────────────────────────────────────────

/**
 * Render a single field and return its DOM element + value getter.
 * @param {Object} field - field spec from schema
 * @param {*} value - current setting value
 * @returns {{ element: HTMLElement, getValue: () => any }}
 */
function renderField(field, value) {
  let inputEl;
  let getValue;

  switch (field.type) {
    case 'select': {
      inputEl = el('select', {},
        field.options.map(opt =>
          el('option', { value: String(opt.value), textContent: opt.label })
        )
      );
      inputEl.value = String(value ?? field.options[0]?.value ?? '');
      // Live preview: apply the theme immediately as it's picked (reverted on
      // cancel via the dialog's onClose).
      if (field.key === 'theme') {
        inputEl.addEventListener('change', () => {
          document.documentElement.setAttribute('data-theme', inputEl.value);
        });
      }
      getValue = () => {
        const raw = inputEl.value;
        // Preserve numeric values for select fields with numeric options
        if (field.options.length > 0 && typeof field.options[0].value === 'number') {
          return parseInt(raw);
        }
        return raw;
      };
      break;
    }
    case 'number': {
      const numAttrs = { type: 'number', value: String(value ?? ''), style: { width: '80px' } };
      if (field.min != null) numAttrs.min = String(field.min);
      if (field.max != null) numAttrs.max = String(field.max);
      inputEl = el('input', numAttrs);
      getValue = () => {
        const raw = parseInt(inputEl.value);
        const def = value ?? getDefault(field.key) ?? field.default ?? 0;
        const v = isNaN(raw) ? def : raw;
        const lo = field.min ?? -Infinity;
        const hi = field.max ?? Infinity;
        return Math.max(lo, Math.min(hi, v));
      };
      break;
    }
    case 'checkbox': {
      inputEl = el('input', { type: 'checkbox' });
      inputEl.checked = value ?? false;
      getValue = () => inputEl.checked;
      break;
    }
    case 'text': {
      inputEl = el('input', {
        type: 'text',
        value: value ?? '',
        placeholder: field.placeholder || '',
        style: { width: '100%' },
      });
      getValue = () => inputEl.value.trim();
      break;
    }
  }

  // Build the form-group wrapper
  let element;
  if (field.type === 'checkbox') {
    element = el('div', { class: 'form-group' }, [
      el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
        inputEl,
        el('span', { textContent: field.label }),
      ]),
    ]);
  } else if (field.type === 'number' && field.suffix) {
    element = el('div', { class: 'form-group' }, [
      el('label', { textContent: field.label }),
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
        inputEl,
        el('span', { textContent: field.suffix, style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
      ]),
    ]);
  } else {
    element = el('div', { class: 'form-group' }, [
      el('label', { textContent: field.label }),
      inputEl,
    ]);
  }

  return { element, getValue, inputEl };
}

/**
 * Render a collapsible section with header and fields.
 * Wires up `dependsOn` relationships: when a dependency field's value is falsy,
 * the dependent field is visually dimmed and its input disabled.
 */
function renderSection(sectionName, fields, settings, fieldRefs) {
  const header = el('button', { class: 'modal-section-header', type: 'button' }, [
    el('span', { class: 'modal-section-chevron', textContent: '\u25bc' }),
    el('span', { textContent: sectionName }),
  ]);
  const content = el('div', { class: 'modal-section-content' });

  // Track rendered elements for dependsOn wiring
  const fieldElements = new Map(); // key -> { element, inputEl }

  for (const field of fields) {
    const { element, getValue, inputEl } = renderField(field, settings[field.key]);
    content.appendChild(element);
    fieldRefs.set(field.key, getValue);
    fieldElements.set(field.key, { element, inputEl });
  }

  // Wire up dependsOn: disable dependent fields when their dependency is falsy
  for (const field of fields) {
    if (!field.dependsOn) continue;
    const dep = fieldElements.get(field.dependsOn);
    const self = fieldElements.get(field.key);
    if (!dep || !self) continue;

    function updateDependency() {
      const enabled = dep.inputEl.type === 'checkbox' ? dep.inputEl.checked : !!dep.inputEl.value;
      self.element.classList.toggle('form-group-disabled', !enabled);
      self.inputEl.disabled = !enabled;
    }
    dep.inputEl.addEventListener('change', updateDependency);
    dep.inputEl.addEventListener('input', updateDependency);
    updateDependency(); // set initial state
  }

  header.addEventListener('click', () => {
    header.classList.toggle('collapsed');
    content.classList.toggle('collapsed');
  });

  return el('div', { class: 'modal-section' }, [header, content]);
}

/**
 * Render a tab panel from its schema sections.
 */
function renderTabFromSchema(panel, sectionDefs, settings, fieldRefs) {
  for (const [sectionName, sectionDef] of Object.entries(sectionDefs)) {
    // Section can be an array of fields or an object with { fields, helpText }
    const fields = Array.isArray(sectionDef) ? sectionDef : sectionDef.fields;
    const helpText = Array.isArray(sectionDef) ? null : sectionDef.helpText;

    panel.appendChild(renderSection(sectionName, fields, settings, fieldRefs));

    if (helpText) {
      const helpEl = el('div', {
        class: 'form-group',
        style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', lineHeight: '1.4' },
      }, helpText.map(text => el('p', { textContent: text })));
      panel.appendChild(helpEl);
    }
  }
}

// ── Dialog ──────────────────────────────────────────────────────────────────

/**
 * Show the settings dialog.
 * @param {Function} onDone - called after saving to refresh the view
 */
export function showSettingsDialog(onDone) {
  const settings = { ...getSettings() };
  const fieldRefs = new Map();       // key -> getValue()
  const extFieldRefs = new Map();    // "extName.key" -> getValue()

  const { modal, close } = openModal({
    title: 'Settings',
    style: { width: '420px' },
    toggleAction: 'ui.settings',
    // Re-sync the live theme preview to the saved value: a no-op after Save
    // (state already holds the new theme), a revert after Cancel/Escape.
    onClose: () => document.documentElement.setAttribute('data-theme', getSettings('theme') || 'midnight'),
    searchable: {
      placeholder: 'Filter settings\u2026 (Ctrl+F)',
      onFilter(q) { filterSettings(modal, q); },
    },
    tabs: [
      {
        label: 'General',
        render(panel) {
          renderTabFromSchema(panel, SETTINGS_SCHEMA['General'], settings, fieldRefs);
        },
      },
      {
        label: 'Logging',
        render(panel) {
          renderTabFromSchema(panel, SETTINGS_SCHEMA['Logging'], settings, fieldRefs);
        },
      },
      {
        label: 'Extensions',
        render(panel) {
          renderExtensionsTab(panel, settings, extFieldRefs);
        },
      },
    ],
  });

  // ── Actions (sticky footer) ──
  modal.appendChild(el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
    el('button', { class: 'btn btn-primary', textContent: 'Save', onClick: handleSave }),
  ]));

  async function handleSave() {
    // Re-read current settings to preserve values not in the schema
    // (saved_colors, keyboard_shortcuts, etc.) and extension settings
    // that may have been written while the dialog was open.
    const updated = { ...getSettings() };

    // Collect core settings from form
    for (const [key, getValue] of fieldRefs) {
      updated[key] = getValue();
    }

    // Merge extension settings from form ON TOP of current values
    // (preserves keys set by setExtensionSetting while dialog was open).
    // We accumulate into updated.extensions[extName] across iterations so that
    // multiple changed fields on the same extension all land in the saved object —
    // earlier code spread currentExt[extName] every iteration, which clobbered
    // previously-iterated field updates for the same extension.
    if (extFieldRefs.size > 0) {
      const currentExt = getSettings()?.extensions || {};
      updated.extensions = { ...currentExt };
      for (const [compositeKey, getValue] of extFieldRefs) {
        const dotIdx = compositeKey.indexOf('.');
        const extName = compositeKey.slice(0, dotIdx);
        const fieldKey = compositeKey.slice(dotIdx + 1);
        const prev = updated.extensions[extName] ?? currentExt[extName] ?? {};
        updated.extensions[extName] = { ...prev, [fieldKey]: getValue() };
      }
    }

    try {
      await saveSettings(updated);
      set('settings', updated);
      set('ndayCount', updated.nday_count);
      setLevel(updated.log_level);
      close();
      onDone?.();
    } catch (err) {
      showErrorToast('Failed to save settings', err);
    }
  }
}

// ── Search/filter ───────────────────────────────────────────────────────────

/**
 * Filter settings by query — hides non-matching form groups, collapses empty
 * sections, and switches to the tab containing matches.
 */
function filterSettings(modal, query) {
  const panels = modal.querySelectorAll('.modal-tab-panel');
  const tabBtns = modal.querySelectorAll('.modal-tab-btn');
  let firstMatchPanel = -1;

  panels.forEach((panel, panelIdx) => {
    const sections = panel.querySelectorAll('.modal-section');
    let panelHasMatch = false;

    sections.forEach(section => {
      const header = section.querySelector('.modal-section-header');
      const content = section.querySelector('.modal-section-content');
      if (!content) return;

      // When filtering, expand all sections so we can search their contents
      // (collapsed sections would hide matches otherwise)
      if (query) {
        header?.classList.remove('collapsed');
        content.classList.remove('collapsed');
      }

      const groups = content.querySelectorAll('.form-group');
      let sectionHasMatch = false;

      groups.forEach(group => {
        const label = group.textContent.toLowerCase();
        const matches = !query || label.includes(query);
        group.style.display = matches ? '' : 'none';
        if (matches) sectionHasMatch = true;
      });

      // Hide sections with no matches; collapse them visually
      section.style.display = sectionHasMatch ? '' : 'none';
      if (sectionHasMatch) panelHasMatch = true;
    });

    // Track which tab has the first match
    if (panelHasMatch && firstMatchPanel < 0) firstMatchPanel = panelIdx;
  });

  // Switch to the tab with matches (if current tab has none)
  if (query && firstMatchPanel >= 0 && tabBtns.length > 0) {
    const activeIdx = [...tabBtns].findIndex(b => b.classList.contains('active'));
    const activePanel = panels[activeIdx];
    const activeHasVisible = activePanel?.querySelector('.modal-section[style=""], .modal-section:not([style])');
    if (!activeHasVisible) {
      tabBtns[firstMatchPanel]?.click();
    }
  }

  // When query is cleared, restore everything (show all, preserve user collapse state)
  if (!query) {
    panels.forEach(panel => {
      panel.querySelectorAll('.modal-section').forEach(s => { s.style.display = ''; });
      panel.querySelectorAll('.form-group').forEach(g => { g.style.display = ''; });
    });
  }
}

// ── Extensions tab ──────────────────────────────────────────────────────────

function renderExtensionsTab(panel, settings, extFieldRefs) {
  const loadedExts = getLoadedExtensions();
  const registeredSettings = getRegisteredExtensionSettings();

  if (loadedExts.length === 0) {
    panel.appendChild(el('div', { class: 'extensions-empty', textContent: 'No extensions loaded.' }));
    return;
  }

  // Extensions with registered settings get collapsible sections
  const withSettings = [];
  const withoutSettings = [];

  for (const ext of loadedExts) {
    const registration = registeredSettings.get(ext.name);
    if (registration && registration.fields.length > 0) {
      withSettings.push({ ext, registration });
    } else {
      withoutSettings.push(ext);
    }
  }

  // Render extensions with settings
  for (const { ext, registration } of withSettings) {
    const extSettings = settings.extensions?.[ext.name] || {};
    const header = el('button', { class: 'modal-section-header', type: 'button' }, [
      el('span', { class: 'modal-section-chevron', textContent: '\u25bc' }),
      el('span', { textContent: registration.displayName || ext.name }),
    ]);
    const content = el('div', { class: 'modal-section-content' });

    for (const field of registration.fields) {
      const value = extSettings[field.key] ?? field.default;
      const { element, getValue } = renderField(field, value);
      content.appendChild(element);
      extFieldRefs.set(`${ext.name}.${field.key}`, getValue);
    }

    header.addEventListener('click', () => {
      header.classList.toggle('collapsed');
      content.classList.toggle('collapsed');
    });

    panel.appendChild(el('div', { class: 'modal-section' }, [header, content]));
  }

  // Render extensions without settings as a simple list
  if (withoutSettings.length > 0) {
    if (withSettings.length > 0) {
      panel.appendChild(el('div', { class: 'modal-section-divider' }));
    }
    const list = el('div', { class: 'extensions-list' });
    for (const ext of withoutSettings) {
      list.appendChild(el('div', { class: 'extension-row' }, [
        el('span', { class: 'extension-status', title: 'Active' }),
        el('span', { textContent: ext.name || '(unknown)' }),
      ]));
    }
    panel.appendChild(list);
  }
}
