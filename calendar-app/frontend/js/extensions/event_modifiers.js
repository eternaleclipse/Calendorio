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
 *   3. Registers keyboard shortcuts to toggle break/uncertain/theme/all-day
 *      on selected events — also works inside the event edit dialog.
 *
 * For backward compatibility, also checks top-level event.uncertain and
 * event.background (legacy data that predates extra_data).
 *
 * CSS lives in calendar/event-block.css (.uncertain, .background-event).
 */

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

    // Support both extra_data (new) and top-level fields (legacy)
    const uncertain  = mods.uncertain  ?? event.uncertain  ?? false;
    const background = mods.background ?? event.background ?? false;

    if (uncertain) {
      element.classList.add('uncertain');
      element.style.setProperty('--uncertain-bg', color);
    }
    if (background) {
      element.classList.add('background-event');
    }
  });

  // ── Toggle keyboard shortcuts ─────────────────────────────────────────────
  // Work on selected events (no dialog) AND inside the event edit dialog.

  const toggleDefs = [
    { id: 'event.toggle-break',      name: 'Toggle break',       defaults: ['Alt+b'], field: 'is_break',  checkboxId: 'evt-break' },
    { id: 'event.toggle-uncertain',  name: 'Toggle uncertain',   defaults: ['Alt+u'], field: 'uncertain', checkboxId: 'evt-uncertain' },
    { id: 'event.toggle-background', name: 'Toggle background',  defaults: ['Alt+t'], field: 'background', checkboxId: 'evt-background' },
    { id: 'event.toggle-allday',     name: 'Toggle all-day',     defaults: ['Alt+a'], field: 'all_day',   checkboxId: 'evt-allday' },
  ];

  for (const { id, name, defaults, field } of toggleDefs) {
    calendar.registerAction(id, {
      name, category: 'Event Modifiers', defaults,
      handler: async () => {
        const selectedId = calendar.getState('selectedEventId');
        if (!selectedId) return;
        const events = calendar.getState('events');
        const event = events.find(e => e.id === selectedId);
        if (!event) return;
        const current = event[field] ?? false;
        await calendar.updateEvent(event.id, { [field]: !current });
        calendar.emit('data:reload');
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
