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
        // Pick a duration that covers the LONGEST animation in the class.
        // (animationend + { once: true } fires when the FIRST animation ends —
        //  for celebratory the wrap bounce finishes before the confetti
        //  pseudo-elements, which would strip the class and cut them off.)
        const animDurationMs = style === 'celebratory' ? 640 : 320;
        requestAnimationFrame(() => {
          wrap.classList.add(animClass);
          setTimeout(() => wrap.classList.remove(animClass), animDurationMs);
        });
      }
    }

    element.classList.add('has-goal-checkbox');
    element.appendChild(wrap);
  });
}
