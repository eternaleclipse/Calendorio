import { el } from '../util/dom.js';
import { state } from '../state.js';

const DEFAULT_PALETTE = [
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981',
  '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899',
  '#78716c', '#4a9eff',
];

/**
 * Create a color picker component.
 *
 * @param {Object} options - { currentColor, allowInherit, groupColor, onChange }
 * @returns {HTMLElement}
 */
export function createColorPicker({ currentColor, allowInherit = false, groupColor = null, onChange }) {
  const container = el('div', { class: 'color-picker' });

  let selected = currentColor;

  // "Inherit" swatch (null = inherit from group)
  if (allowInherit) {
    const inheritRow = el('div', { class: 'color-picker-row' });
    const inheritSwatch = el('div', {
      class: ['color-swatch', 'inherit', selected === null ? 'selected' : ''].filter(Boolean).join(' '),
      title: groupColor ? `Inherit from group (${groupColor})` : 'Inherit from group',
      onClick: () => select(null),
    });
    if (groupColor) {
      inheritSwatch.style.background = `repeating-conic-gradient(${groupColor} 0% 25%, var(--color-bg) 0% 50%) 50% / 12px 12px`;
    }
    inheritRow.appendChild(inheritSwatch);
    inheritRow.appendChild(el('span', {
      textContent: 'Inherit from group',
      style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', alignSelf: 'center' },
    }));
    container.appendChild(inheritRow);
  }

  // Saved + default palette
  const settings = state.get('settings');
  const savedColors = settings.saved_colors || [];
  const recentColors = settings.recent_colors || [];

  if (savedColors.length > 0) {
    container.appendChild(el('label', { textContent: 'Saved', style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' } }));
    container.appendChild(renderSwatchRow(savedColors, selected, select));
  }

  container.appendChild(el('label', { textContent: 'Palette', style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' } }));
  container.appendChild(renderSwatchRow(DEFAULT_PALETTE, selected, select));

  if (recentColors.length > 0) {
    container.appendChild(el('label', { textContent: 'Recent', style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' } }));
    container.appendChild(renderSwatchRow(recentColors, selected, select));
  }

  // Hex input + native picker
  const hexInput = el('input', {
    type: 'text',
    value: selected || '',
    placeholder: '#hex',
  });
  const nativePicker = el('input', {
    type: 'color',
    value: selected || '#4a9eff',
  });

  hexInput.addEventListener('change', () => {
    const val = hexInput.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(val)) {
      select(val);
    }
  });

  nativePicker.addEventListener('input', () => {
    hexInput.value = nativePicker.value;
    select(nativePicker.value);
  });

  container.appendChild(el('div', { class: 'color-picker-input' }, [nativePicker, hexInput]));

  function select(color) {
    selected = color;
    // Update selected states
    container.querySelectorAll('.color-swatch').forEach(sw => {
      const swColor = sw.dataset.color || null;
      sw.classList.toggle('selected', swColor === color || (swColor === undefined && color === null));
    });
    hexInput.value = color || '';
    if (color) nativePicker.value = color;
    onChange?.(color);
  }

  return container;
}

function renderSwatchRow(colors, selected, onSelect) {
  const row = el('div', { class: 'color-picker-row' });
  for (const color of colors) {
    const swatch = el('div', {
      class: ['color-swatch', color === selected ? 'selected' : ''].filter(Boolean).join(' '),
      style: { backgroundColor: color },
      dataset: { color },
      onClick: () => onSelect(color),
    });
    row.appendChild(swatch);
  }
  return row;
}
