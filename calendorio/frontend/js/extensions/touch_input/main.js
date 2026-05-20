/**
 * touch_input extension
 *
 * Adds touch gestures for Android (and any platform when force-enabled):
 *   - Long-press: dispatches a synthetic `contextmenu` event so the existing
 *     context_menu extension opens its menu. Haptic feedback via navigator.vibrate.
 *   - Horizontal swipe: navigates prev/next. With screen_third_gestures_enabled,
 *     the Y-origin chooses the action speed:
 *       top third    → prev-day / next-day
 *       middle third → prev / next (one view unit)
 *       bottom third → shift-prev / shift-next
 *   - Pull-down from top: fires a configurable action (default: palette.open).
 *   - Auto-scroll inputs into view when virtual keyboard appears.
 *
 * All thresholds and timings are core settings — see settings-registry.js
 * section "Touch Input". Read via calendar.getSettings(key).
 */

const REGION_ACTIONS = {
  'left-top':     'nav.next-day',
  'right-top':    'nav.prev-day',
  'left-middle':  'nav.next',
  'right-middle': 'nav.prev',
  'left-bottom':  'nav.shift-next',
  'right-bottom': 'nav.shift-prev',
};

export function activate(calendar) {
  const isAndroid = calendar.getPlatform() === 'android';
  if (!isAndroid && !calendar.getSettings('touch_input_force_enable')) return;

  const log = calendar.createLogger('touch_input');

  // ── Long-press → contextmenu ────────────────────────────────────────────

  function enableLongPress(container) {
    if (!container) return;
    let timer = null;
    let startPos = null;
    let fired = false;

    container.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      startPos = { x: e.clientX, y: e.clientY };
      fired = false;
      timer = setTimeout(() => {
        fired = true;
        const vib = calendar.getSettings('haptic_vibration_ms');
        if (vib > 0 && navigator.vibrate) navigator.vibrate(vib);
        const target = document.elementFromPoint(e.clientX, e.clientY) || e.target;
        target.dispatchEvent(new PointerEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: e.clientX,
          clientY: e.clientY,
          pointerType: 'touch',
        }));
      }, calendar.getSettings('long_press_delay_ms'));
    });

    container.addEventListener('pointermove', (e) => {
      if (!startPos || e.pointerType !== 'touch') return;
      const tol = calendar.getSettings('long_press_move_tolerance_px');
      if (Math.abs(e.clientX - startPos.x) > tol || Math.abs(e.clientY - startPos.y) > tol) {
        clearTimeout(timer);
        timer = null;
      }
    });

    container.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch') return;
      clearTimeout(timer);
      timer = null;
      if (fired) e.preventDefault();
      startPos = null;
    });

    container.addEventListener('pointercancel', () => {
      clearTimeout(timer);
      timer = null;
      startPos = null;
    });
  }

  // ── Swipe navigation ─────────────────────────────────────────────────────

  function regionOf(clientY) {
    const third = window.innerHeight / 3;
    if (clientY < third) return 'top';
    if (clientY < third * 2) return 'middle';
    return 'bottom';
  }

  function enableSwipe(container) {
    if (!container) return;
    let start = null;

    container.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      start = { x: e.clientX, y: e.clientY, t: Date.now() };
    });

    container.addEventListener('pointerup', (e) => {
      if (!start || e.pointerType !== 'touch') return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const dt = Date.now() - start.t;
      const sy = start.y;
      start = null;

      if (dt > calendar.getSettings('swipe_max_time_ms')) return;
      if (Math.abs(dx) < calendar.getSettings('swipe_threshold_px')) return;
      if (Math.abs(dx) < Math.abs(dy)) return;  // mostly vertical → not a swipe

      let actionId;
      if (calendar.getSettings('screen_third_gestures_enabled')) {
        const dir = dx > 0 ? 'right' : 'left';
        actionId = REGION_ACTIONS[`${dir}-${regionOf(sy)}`];
      } else {
        actionId = dx > 0 ? 'nav.prev' : 'nav.next';
      }
      if (actionId) calendar.fireAction(actionId);
    });

    container.addEventListener('pointercancel', () => { start = null; });
  }

  // ── Pull-down from top → configurable action ────────────────────────────

  function enablePullDown(container) {
    if (!container) return;
    let pullStart = null;

    container.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      if (container.scrollTop <= 0) {
        pullStart = { y: e.clientY };
      }
    });

    container.addEventListener('pointerup', (e) => {
      if (!pullStart || e.pointerType !== 'touch') return;
      const dy = e.clientY - pullStart.y;
      pullStart = null;
      if (dy > calendar.getSettings('pull_down_threshold_px')) {
        calendar.fireAction(calendar.getSettings('pull_down_action'));
      }
    });

    container.addEventListener('pointercancel', () => { pullStart = null; });
  }

  // ── Virtual keyboard: scroll focused input into view ────────────────────

  document.addEventListener('focusin', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      setTimeout(() => {
        try {
          e.target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch { /* ignore */ }
      }, 300);
    }
  });

  // ── Bind to containers ──────────────────────────────────────────────────

  enableLongPress(document.getElementById('calendar-container'));
  enableLongPress(document.getElementById('right-panel'));
  enableSwipe(document.getElementById('calendar-container'));
  enablePullDown(document.getElementById('calendar-container'));

  log.info('touch gestures enabled');
}
