/**
 * Settings dialog -- data-driven UI for editing settings.json.
 *
 * Settings are defined declaratively in SETTINGS_SCHEMA. The generic renderer
 * builds the DOM, and save auto-collects values with constraint clamping.
 * Adding a new setting = add to INITIAL_DATA.settings() + add to the schema.
 */

import { el } from '../util/dom.js';
import { openModal } from './modal.js';
import { set, getSettings } from '../state.js';
import { saveSettings } from '../storage.js';
import { getLoadedExtensions, getRegisteredExtensionSettings } from '../core/extensions.js';
import { setLevel } from '../util/logger.js';
import { SETTINGS_SCHEMA } from './settings-schema.js';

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
        const def = value ?? 0;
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

  return { element, getValue };
}

/**
 * Render a collapsible section with header and fields.
 */
function renderSection(sectionName, fields, settings, fieldRefs) {
  const header = el('button', { class: 'settings-section-header', type: 'button' }, [
    el('span', { class: 'settings-section-chevron', textContent: '\u25bc' }),
    el('span', { textContent: sectionName }),
  ]);
  const content = el('div', { class: 'settings-section-content' });

  for (const field of fields) {
    const { element, getValue } = renderField(field, settings[field.key]);
    content.appendChild(element);
    fieldRefs.set(field.key, getValue);
  }

  header.addEventListener('click', () => {
    header.classList.toggle('collapsed');
    content.classList.toggle('collapsed');
  });

  return el('div', { class: 'settings-section' }, [header, content]);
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
    const updated = { ...getSettings() };

    // Collect core settings
    for (const [key, getValue] of fieldRefs) {
      updated[key] = getValue();
    }

    // Collect extension settings
    if (extFieldRefs.size > 0) {
      if (!updated.extensions) updated.extensions = {};
      for (const [compositeKey, getValue] of extFieldRefs) {
        const dotIdx = compositeKey.indexOf('.');
        const extName = compositeKey.slice(0, dotIdx);
        const fieldKey = compositeKey.slice(dotIdx + 1);
        if (!updated.extensions[extName]) updated.extensions[extName] = {};
        updated.extensions[extName][fieldKey] = getValue();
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
      console.error('Failed to save settings:', err);
    }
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
    const header = el('button', { class: 'settings-section-header', type: 'button' }, [
      el('span', { class: 'settings-section-chevron', textContent: '\u25bc' }),
      el('span', { textContent: registration.displayName || ext.name }),
    ]);
    const content = el('div', { class: 'settings-section-content' });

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

    panel.appendChild(el('div', { class: 'settings-section' }, [header, content]));
  }

  // Render extensions without settings as a simple list
  if (withoutSettings.length > 0) {
    if (withSettings.length > 0) {
      panel.appendChild(el('div', {
        style: { marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--color-border)' },
      }));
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
