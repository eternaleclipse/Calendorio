/**
 * Plays the tick animation (bounce + optional confetti) on visible goal-event
 * wraps when a goal occurrence is marked complete.
 *
 * Subscribes once to `goals:completed` (emitted by setCompletion) and queries
 * the DOM at fire-time — fully decoupled from any decorator render path. The
 * old approach queued animations in a Set that the decorator consumed at the
 * next render, but that coupled animation to render timing and broke when a
 * second re-render replaced the wrap before the rAF callback fired.
 *
 * Multiple visible blocks for the same occurrence (e.g. a recurring event
 * shown in multiple views simultaneously) all animate.
 */

const BOUNCE_DURATION_MS = 380; // covers both subtle (260) and celebratory (380)

export function registerAnimations(calendar) {
  calendar.on('goals:completed', ({ event, occKey }) => {
    const style = calendar.getExtensionSetting('animation_style', 'subtle');
    if (style === 'off') return;

    // Wait one frame so the re-render triggered by updateEventExtData has
    // produced the new wrap in the DOM before we query for it.
    requestAnimationFrame(() => {
      for (const wrap of findGoalWraps(event, occKey)) {
        playBounce(wrap, style);
        if (style === 'celebratory') fireConfettiOverlay(wrap);
      }
    });
  });
}

function findGoalWraps(event, occKey) {
  // Recurring instances render with [data-recurrence-date]; non-recurring don't.
  const idSel = `.event-block[data-event-id="${event.id}"]`;
  const dateSel = event._recurrenceDate
    ? `[data-recurrence-date="${occKey}"]`
    : ':not([data-recurrence-date])';
  return [...document.querySelectorAll(idSel + dateSel)]
    .map(block => block.querySelector('.goal-checkbox-wrap'))
    .filter(Boolean);
}

function playBounce(wrap, style) {
  const cls = `goals-anim-${style}`;
  wrap.classList.add(cls);
  setTimeout(() => wrap.classList.remove(cls), BOUNCE_DURATION_MS);
}

function fireConfettiOverlay(wrap) {
  const rect = wrap.getBoundingClientRect();
  if (rect.width === 0) return;  // wrap is hidden (e.g. micro event with default setting)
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
