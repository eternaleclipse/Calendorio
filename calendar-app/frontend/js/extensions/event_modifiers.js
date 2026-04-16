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
 *
 * For backward compatibility, also checks top-level event.uncertain and
 * event.background (legacy data that predates extra_data).
 *
 * CSS lives in calendar/event-block.css (.uncertain, .background-event).
 */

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
}
