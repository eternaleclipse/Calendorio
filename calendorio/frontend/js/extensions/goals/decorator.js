/**
 * Event-block decorator: injects the goal checkbox into qualifying event
 * blocks and consumes the per-toggle animation queue on each render.
 *
 * The checkbox uses a custom visual (hidden native input + styled span +
 * SVG checkmark) so we can drive the stroke-draw and the bounce animation
 * via CSS. Both `pointerdown` and `click` stopPropagation to keep the
 * checkbox interactive without triggering the block's drag or dialog-open.
 */

import { el } from '../../util/dom.js';
import { isComplete, occurrenceKey, animKey } from './helpers.js';

/**
 * Fire a burst of confetti particles from the wrap's screen position. The
 * particles live on a body-attached overlay so they're not clipped by the
 * event-block's `overflow: hidden`. Angles are randomized around evenly-
 * spaced directions; the wrap's text color becomes the particle color.
 */
function fireConfettiOverlay(wrap) {
  const rect = wrap.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const color = getComputedStyle(wrap).color;

  const PARTICLES = 10;
  for (let i = 0; i < PARTICLES; i++) {
    const angle = (i / PARTICLES) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const distance = 30 + Math.random() * 24;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;

    const p = document.createElement('div');
    p.className = 'goal-confetti-particle';
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.color = color;
    p.style.setProperty('--dx', `${dx}px`);
    p.style.setProperty('--dy', `${dy}px`);
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 700);
  }
}

export function registerDecorator(calendar, goalsApi) {
  const { pendingAnimations, setCompletion } = goalsApi;

  calendar.addEventBlockDecorator((element, event) => {
    if (!event.extra_data?.goals?.is_goal) return;
    if (event.extra_data?.storage === true &&
        !calendar.getExtensionSetting('show_checkbox_on_storage', true)) return;

    const complete = isComplete(event);
    if (complete) element.classList.add('goal-completed');

    const input = el('input', { type: 'checkbox', class: 'goal-checkbox' });
    input.checked = complete;

    const visual = el('span', { class: 'goal-checkbox-visual' });
    visual.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">
      <path class="goal-checkmark" d="M3 8 L7 12 L13 4"/>
    </svg>`;

    const wrap = el('label', { class: 'goal-checkbox-wrap' }, [input, visual]);
    wrap.addEventListener('pointerdown', (e) => e.stopPropagation());
    wrap.addEventListener('click', (e) => e.stopPropagation());

    input.addEventListener('change', async () => {
      const willComplete = input.checked;
      // Re-read latest stored event in case state has shifted since render;
      // preserve _recurrenceDate from the rendered instance.
      const events = calendar.getState('events') ?? [];
      const stored = events.find(ev => ev.id === event.id) ?? event;
      const target = event._recurrenceDate
        ? { ...stored, _recurrenceDate: event._recurrenceDate }
        : stored;
      const key = occurrenceKey(target);
      const applied = await setCompletion(target, key, willComplete);
      if (!applied) input.checked = !willComplete;
    });

    // Consume any pending animation queued by setCompletion. Fires for every
    // toggle path (checkbox, Alt+g, context menu) on the freshly-rendered DOM.
    const renderKey = animKey(event.id, occurrenceKey(event));
    if (complete && pendingAnimations.has(renderKey)) {
      pendingAnimations.delete(renderKey);
      const style = calendar.getExtensionSetting('animation_style', 'subtle');
      if (style !== 'off') {
        const animClass = `goals-anim-${style}`;
        requestAnimationFrame(() => {
          wrap.classList.add(animClass);
          // 380ms covers both the subtle (260ms) and celebratory (380ms) bounces.
          setTimeout(() => wrap.classList.remove(animClass), 380);
          if (style === 'celebratory') fireConfettiOverlay(wrap);
        });
      }
    }

    element.classList.add('has-goal-checkbox');
    element.appendChild(wrap);
  });
}
