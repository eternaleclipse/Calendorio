/**
 * Command palette extension.
 *
 * Ctrl+Shift+P — open palette showing all registered actions (fuzzy-searchable).
 * Ctrl+G       — open palette pre-focused in "goto date" mode.
 *
 * Goto date syntax (prefix with ":"):
 *   Full date     — uses date_format_order + date_format_sep from settings
 *   Partial dates — DD (day only), DD/MM or MM/DD (per settings order)
 *   No separator  — 2 digits (day), 4 digits (day+month), 8 digits (full date)
 *   ISO week      — YYYY-Www-DayName (e.g. 2026-W16-Tue)
 */

import { el, clearChildren } from '../../util/dom.js';
import { parseDateByFormat } from '../../util/date.js';
import { getDateFormat } from '../../util/date-format.js';
import { fuzzyMatch, fuzzyScore, highlightFuzzy } from '../../util/fuzzy.js';
import { createNavigableList } from '../../components/navigable-list.js';
import { getSettings } from '../../state.js';

export function activate(calendar) {
  calendar.registerAction('palette.open', {
    name: 'Open command palette', category: 'UI',
    description: 'Open the command palette to search and run any action',
    zone: ['global'],
    defaults: ['Ctrl+Shift+p'],
    handler: () => openPalette({ mode: 'actions' }),
  });

  calendar.registerAction('palette.gotoDate', {
    name: 'Goto date', category: 'Navigation',
    description: 'Jump to a specific date (uses date format from settings)',
    zone: ['global'],
    defaults: ['Ctrl+g'],
    handler: () => openPalette({ mode: 'date' }),
  });

  function openPalette({ mode = 'actions' } = {}) {
    // Build overlay
    const overlay = el('div', { class: 'palette-overlay' });
    const palette = el('div', { class: 'palette-dialog' });

    const dateFmt = getDateFormat();
    const dateSep = dateFmt.replace(/[YMD]/g, '').charAt(0) || '/';
    const shortFmt = shortOrder(dateFmt).join(dateSep);
    const input = el('input', {
      type: 'text',
      class: 'palette-input',
      placeholder: mode === 'date' ? `Go to date: :${dateFmt} (or type action name)` : 'Type an action or :date…',
      autocomplete: 'off',
      spellcheck: 'false',
    });

    const list = el('div', { class: 'palette-list' });
    palette.appendChild(input);
    palette.appendChild(list);
    overlay.appendChild(palette);
    document.body.appendChild(overlay);

    if (mode === 'date') {
      input.value = ':';
    }

    let currentItems = [];

    const navList = createNavigableList({
      scope: palette,
      focusClass: 'palette-item-selected',
      scrollIntoView: true,
      wrap: getSettings('menu_wrap_navigation'),
      onSelect(idx) {
        const item = currentItems[idx];
        if (!item) return;
        if (item.actionId) { close(); calendar.fireAction(item.actionId); }
        else if (item.action) { item.action(); close(); }
      },
      onCancel() {
        close();
      },
    });

    function close() {
      navList.destroy();
      overlay.remove();
    }

    function render(query) {
      clearChildren(list);
      currentItems = [];

      // Detect goto-date mode
      if (query.startsWith(':')) {
        const dateStr = query.slice(1);
        const date = parseGotoDate(dateStr, dateFmt);
        currentItems.push({
          label: date ? `Go to ${date.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}` : `Go to date: ${dateStr || '…'}`,
          sublabel: date ? '' : `Format: ${dateFmt} or ${shortFmt} or DD`,
          action: date ? () => {
            calendar.emit('navigate', { date });
          } : null,
          isDate: true,
          dateValid: !!date,
        });
      } else {
        // List all registered actions, fuzzy-filtered
        const byCategory = calendar.getActions();
        const allActions = [];
        for (const [category, actions] of byCategory) {
          for (const action of actions) {
            allActions.push({ ...action, category });
          }
        }

        const filtered = query
          ? allActions.filter(a => fuzzyMatch(a.name, query) || fuzzyMatch(a.category, query))
              .sort((a, b) => {
                const sa = Math.min(fuzzyScore(a.name, query), fuzzyScore(a.category, query));
                const sb = Math.min(fuzzyScore(b.name, query), fuzzyScore(b.category, query));
                return sa - sb;
              })
          : allActions.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

        currentItems = filtered.map(action => ({
          label: action.name,
          sublabel: action.category,
          shortcut: action.shortcuts?.[0] || '',
          actionId: action.id,
          query,
        }));
      }

      if (currentItems.length === 0) {
        list.appendChild(el('div', { class: 'palette-empty', textContent: 'No matching actions' }));
        navList.setItems([]);
        return;
      }

      currentItems.forEach((item, i) => {
        const row = el('div', { class: 'palette-item' });

        const left = el('div', { class: 'palette-item-left' });
        const nameEl = el('span', { class: 'palette-item-name' });
        if (item.query) {
          nameEl.innerHTML = highlightFuzzy(item.label, item.query);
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

        if ((!item.actionId && !item.action) || (item.isDate && !item.dateValid)) {
          row.classList.add('palette-item-disabled');
        }

        row.addEventListener('click', () => {
          if (item.actionId) { close(); calendar.fireAction(item.actionId); }
          else if (item.action) { item.action(); close(); }
        });
        row.addEventListener('mouseenter', () => navList.setFocusedIndex(i));

        list.appendChild(row);
      });

      navList.setItems(list.querySelectorAll('.palette-item'));
      navList.setFocusedIndex(0);
    }

    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    input.addEventListener('input', () => render(input.value.trim()));

    // Initial render
    render(input.value.trim());
    requestAnimationFrame(() => {
      input.focus();
      navList.setFocusedIndex(0);
    });
  }
}

// ── Goto date parsing ──

const DAY_ABBR = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tuesday: 2,
  wed: 3, wednesday: 3,
  thu: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

/**
 * Derive the day+month component order from the full format.
 * E.g. 'DD-MM-YYYY' → ['DD', 'MM'], 'YYYY/MM/DD' → ['MM', 'DD'].
 */
function shortOrder(dateFmt) {
  const sep = dateFmt.replace(/[YMD]/g, '').charAt(0) || '/';
  return dateFmt.split(sep).filter(p => p !== 'YYYY');
}

function parseGotoDate(str, dateFmt) {
  if (!str) return null;
  str = str.trim();

  // Full format (3-part with separators)
  const byFmt = parseDateByFormat(str, dateFmt);
  if (byFmt) return byFmt;

  const now = new Date();
  const sep = dateFmt.replace(/[YMD]/g, '').charAt(0) || '/';

  // 1–2 raw digits → day only (current month+year)
  const mDay = str.match(/^(\d{1,2})$/);
  if (mDay) {
    const d = parseInt(mDay[1]);
    if (d < 1 || d > 31) return null;
    const date = new Date(now.getFullYear(), now.getMonth(), d);
    return isValidDate(date) ? date : null;
  }

  // 2-part with separator → day+month per settings order (current year)
  const sepParts = str.split(sep);
  if (sepParts.length === 2 && sepParts.every(p => /^\d{1,2}$/.test(p))) {
    const order = shortOrder(dateFmt);
    const vals = {};
    order.forEach((comp, i) => { vals[comp] = parseInt(sepParts[i]); });
    if (vals.DD < 1 || vals.DD > 31 || vals.MM < 1 || vals.MM > 12) return null;
    const date = new Date(now.getFullYear(), vals.MM - 1, vals.DD);
    return isValidDate(date) ? date : null;
  }

  // 4 raw digits → day+month per settings order (current year)
  const m4 = str.match(/^(\d{2})(\d{2})$/);
  if (m4) {
    const order = shortOrder(dateFmt);
    const vals = {};
    order.forEach((comp, i) => { vals[comp] = parseInt([m4[1], m4[2]][i]); });
    if (vals.DD < 1 || vals.DD > 31 || vals.MM < 1 || vals.MM > 12) return null;
    const date = new Date(now.getFullYear(), vals.MM - 1, vals.DD);
    return isValidDate(date) ? date : null;
  }

  // 8 raw digits → full date per settings order (no separator)
  if (/^\d{8}$/.test(str)) {
    const components = dateFmt.split(sep);
    let pos = 0;
    const vals = {};
    for (const comp of components) {
      const width = comp === 'YYYY' ? 4 : 2;
      vals[comp] = parseInt(str.slice(pos, pos + width));
      pos += width;
    }
    if (vals.MM < 1 || vals.MM > 12 || vals.DD < 1 || vals.DD > 31) return null;
    const date = new Date(vals.YYYY, vals.MM - 1, vals.DD);
    return isValidDate(date) ? date : null;
  }

  // YYYY-Www-DayName (e.g. 2026-W16-Tue)
  const m3 = str.match(/^(\d{4})-W(\d{1,2})-(\w+)$/i);
  if (m3) {
    const year = parseInt(m3[1]);
    const week = parseInt(m3[2]);
    const dayName = m3[3].toLowerCase();
    const dow = DAY_ABBR[dayName];
    if (dow === undefined) return null;
    // ISO week: week 1 is the week with the first Thursday
    const jan4 = new Date(year, 0, 4);
    const startOfW1 = new Date(jan4);
    startOfW1.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7)); // Monday of week 1
    const target = new Date(startOfW1);
    target.setDate(startOfW1.getDate() + (week - 1) * 7 + ((dow + 6) % 7));
    return isValidDate(target) ? target : null;
  }

  // Named dates: today, tomorrow, yesterday
  const lower = str.toLowerCase();
  if (lower === 'today') return now;
  if (lower === 'tomorrow') { const d = new Date(now); d.setDate(d.getDate() + 1); return d; }
  if (lower === 'yesterday') { const d = new Date(now); d.setDate(d.getDate() - 1); return d; }

  // Bare day name (fuzzy): "sun", "thursday" → nearest occurrence this week (or next)
  const dayMatch = Object.entries(DAY_ABBR).find(([name]) => name.startsWith(lower));
  if (dayMatch) {
    const targetDow = dayMatch[1];
    const diff = (targetDow - now.getDay() + 7) % 7 || 7; // next occurrence (1-7 days ahead)
    const d = new Date(now); d.setDate(d.getDate() + diff); return d;
  }

  // "next/prev" + day name: "next sun", "prev wednesday"
  const relMatch = lower.match(/^(next|prev|previous)\s+(.+)$/);
  if (relMatch) {
    const dir = relMatch[1] === 'next' ? 1 : -1;
    const dayEntry = Object.entries(DAY_ABBR).find(([name]) => name.startsWith(relMatch[2].trim()));
    if (dayEntry) {
      const targetDow = dayEntry[1];
      const diff = dir === 1
        ? (targetDow - now.getDay() + 7) % 7 || 7
        : -((now.getDay() - targetDow + 7) % 7 || 7);
      const d = new Date(now); d.setDate(d.getDate() + diff); return d;
    }
  }

  return null;
}

function isValidDate(d) {
  return d instanceof Date && !isNaN(d.getTime());
}
