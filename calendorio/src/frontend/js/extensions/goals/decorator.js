/**
 * Event-block decorator: injects the goal checkbox into qualifying event
 * blocks. Stateless — the visual animation on completion is handled by the
 * `goals:completed` bus event + the listener in animations.js.
 *
 * Native `<input type="checkbox">` themed via `accent-color: currentColor`.
 * `pointerdown` and `click` both stopPropagation to keep the checkbox
 * interactive without triggering the block's drag or dialog-open.
 */

import { el } from '../../util/dom.js';
import { isComplete, occurrenceKey } from './helpers.js';

export function registerDecorator(calendar, goalsApi) {
  const { setCompletion } = goalsApi;

  calendar.addEventBlockDecorator((element, event) => {
    if (!event.extra_data?.goals?.is_goal) return;
    if (event.extra_data?.storage === true &&
        !calendar.getExtensionSetting('show_checkbox_on_storage', true)) return;

    const complete = isComplete(event);
    if (complete) element.classList.add('goal-completed');

    const input = el('input', { type: 'checkbox', class: 'goal-checkbox' });
    input.checked = complete;
    const wrap = el('label', { class: 'goal-checkbox-wrap' }, [input]);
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

    element.classList.add('has-goal-checkbox');
    element.appendChild(wrap);
  });
}
