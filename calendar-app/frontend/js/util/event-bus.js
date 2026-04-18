/**
 * Simple pub/sub event bus for lifecycle events.
 *
 * Separate from state.js (which handles reactive data).
 * This is for cross-component communication: lifecycle events,
 * extension hooks, and loose coupling between modules.
 *
 * Usage:
 *   bus.on('event:created', ({ event }) => { ... })
 *   bus.emit('event:created', { event })
 *   const off = bus.on('view:rendered', handler); off(); // unsubscribe
 */

export function createEventBus() {
  const listeners = new Map();
  let _debug = false;

  function on(event, callback) {
    if (!listeners.has(event)) listeners.set(event, []);
    listeners.get(event).push(callback);
    return () => {
      const list = listeners.get(event);
      if (list) {
        const idx = list.indexOf(callback);
        if (idx !== -1) list.splice(idx, 1);
      }
    };
  }

  function emit(event, data) {
    if (_debug) console.log(`[bus] emit "${event}"`, data ? Object.keys(data) : '(no data)');
    const list = listeners.get(event);
    if (!list) return;
    for (const cb of [...list]) {
      try {
        cb(data);
      } catch (err) {
        console.error(`[bus] Listener threw on "${event}":`, err);
      }
    }
  }

  function off(event, callback) {
    if (!callback) {
      listeners.delete(event);
      return;
    }
    const list = listeners.get(event);
    if (list) {
      const idx = list.indexOf(callback);
      if (idx !== -1) list.splice(idx, 1);
    }
  }

  function setDebug(enabled) { _debug = enabled; }

  return { on, emit, off, setDebug };
}

export const bus = createEventBus();
