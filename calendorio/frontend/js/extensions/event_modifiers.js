/**
 * event_modifiers extension (#2)
 *
 * Handles two visual event modifiers stored in event.extra_data.event_modifiers:
 *   uncertain:  true  →  wobbly edges (uses SVG filter #wobbly-edge)
 *   background: true  →  transparent/surface-fill style
 *
 * This extension:
 *   1. Injects the SVG filter into <body> so index.html stays clean.
 *   2. Registers an event block decorator that applies the CSS classes.
 *   3. Registers keyboard shortcuts (Alt+U, Alt+T) to toggle uncertain/background
 *      on selected events — also works inside the event edit dialog.
 *
 * Note: break and all-day toggle shortcuts live in the event_toggles extension.
 *
 * These fields are stored in event.extra_data.event_modifiers (not top-level).
 */

export const css_code = `
/* ── Uncertain event (wobbly edges) ──
   The SVG filter #wobbly-edge is injected by this extension. */

.event-block.uncertain {
  border-style: dashed;
  background: none !important;
}

.event-block.uncertain::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--uncertain-bg);
  border-radius: inherit;
  filter: url(#wobbly-edge);
  z-index: -1;
}

/* All-day uncertain: filter + z-index:-1 makes pseudo-element invisible in all-day row */
.event-block.all-day.uncertain {
  background: var(--uncertain-bg) !important;
}
.event-block.all-day.uncertain::before {
  display: none;
}

/* ── Background/transparent event ── */

.event-block.background-event {
  opacity: 0.45;
  border-left-style: dotted;
}
`;

import { eventToCombo } from '../keyboard.js';

export function activate(calendar) {
  // ── Inject SVG filter ──────────────────────────────────────────────────────

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;pointer-events:none');
  svg.setAttribute('aria-hidden', 'true');

  const defs = document.createElementNS(svgNS, 'defs');
  defs.innerHTML =
    '<filter id="wobbly-edge">' +
      '<feTurbulence type="turbulence" baseFrequency="0.04 0.06" numOctaves="3" seed="2" result="turbulence"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="turbulence" scale="3" xChannelSelector="R" yChannelSelector="G"/>' +
    '</filter>';
  svg.appendChild(defs);
  document.body.appendChild(svg);

  // ── Event block decorator ──────────────────────────────────────────────────

  calendar.addEventBlockDecorator((element, event, { color }) => {
    const mods = event.extra_data?.event_modifiers ?? {};

    if (mods.uncertain) {
      element.classList.add('uncertain');
      element.style.setProperty('--uncertain-bg', color);
    }
    if (mods.background) {
      element.classList.add('background-event');
    }
  });

  // ── Toggle keyboard shortcuts ─────────────────────────────────────────────
  // Work on selected events (no dialog) AND inside the event edit dialog.

  const toggleDefs = [
    { id: 'event.toggle-uncertain',  name: 'Toggle uncertain event',  defaults: ['Alt+u'], field: 'uncertain', checkboxId: 'evt-uncertain' },
    { id: 'event.toggle-background', name: 'Toggle background event', defaults: ['Alt+t'], field: 'background', checkboxId: 'evt-background' },
  ];

  for (const { id, name, defaults, field } of toggleDefs) {
    calendar.registerAction(id, {
      name, category: 'Event Toggles',
      zone: ['mainView', 'storageArea'], defaults,
      handler: async () => {
        const primary = calendar.getSelectedEvent();
        if (!primary) return;
        const mods = primary.extra_data?.event_modifiers ?? {};
        const newValue = !(mods[field] ?? primary[field] ?? false);
        await calendar.forEachSelected(async (event) => {
          await calendar.updateEventExtData(event.id, 'event_modifiers', { [field]: newValue });
        }, `Toggle ${field}`);
      },
    });
  }

  // Handle toggles inside the event edit dialog (modal blocks keyboard.js)
  let dialogKeyHandler = null;
  calendar.on('eventDialog:opened', ({ modal }) => {
    dialogKeyHandler = (e) => {
      const combo = eventToCombo(e);
      if (!combo) return;
      for (const { id, checkboxId } of toggleDefs) {
        if (calendar.getShortcuts(id).includes(combo)) {
          const cb = modal.querySelector(`#${checkboxId}`);
          if (cb) {
            e.preventDefault();
            e.stopPropagation();
            cb.checked = !cb.checked;
            cb.dispatchEvent(new Event('change'));
          }
          return;
        }
      }
    };
    document.addEventListener('keydown', dialogKeyHandler, true);
  });
  calendar.on('popup:closed', () => {
    if (dialogKeyHandler) {
      document.removeEventListener('keydown', dialogKeyHandler, true);
      dialogKeyHandler = null;
    }
  });
}
