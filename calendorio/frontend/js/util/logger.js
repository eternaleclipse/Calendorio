/**
 * Structured logging for the renderer (frontend) side.
 *
 * Usage:
 *   import { log, createLogger, initLogger, setupBusLogging, captureGlobalErrors } from './util/logger.js';
 *
 *   initLogger(settings);                    // call once at boot with settings object
 *   log.info('App started');                 // default logger (module = 'app')
 *   const myLog = createLogger('my-module'); // scoped logger
 *   myLog.warn('Something odd', { detail }); // writes to file + console
 *
 * Log levels (numeric):
 *   0 = off, 1 = minimal, 2 = normal, 3 = verbose, 4 = debug
 *   Errors are always logged unless level is 'off'.
 *
 * Log format:
 *   [2026-04-18 15:30:00.123] [INFO]    [module] message {optional data}
 */

// ── Level definitions ────────────────────────────────────────────────────────

const LEVELS = { off: 0, minimal: 1, normal: 2, verbose: 3, debug: 4 };

/** Configured log level (numeric). Updated by initLogger / setLevel. */
let currentLevel = LEVELS.normal;

// ── Backend bridge ───────────────────────────────────────────────────────────

function appendToFile(line) {
  window.storageBackend?.appendLog?.(line);
}

// ── Formatting ───────────────────────────────────────────────────────────────

function timestamp() {
  const d = new Date();
  const pad2 = n => String(n).padStart(2, '0');
  const pad3 = n => String(n).padStart(3, '0');
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} `
       + `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`;
}

function formatLine(levelTag, module, message, data) {
  const tag = levelTag.padEnd(7);
  let line = `[${timestamp()}] [${tag}] [${module}] ${message}`;
  if (data !== undefined) {
    try {
      const serialized = typeof data === 'string' ? data : JSON.stringify(data);
      if (serialized && serialized !== '{}') line += ' ' + serialized;
    } catch { /* circular refs etc — skip data */ }
  }
  return line;
}

// ── Logger factory ───────────────────────────────────────────────────────────

/**
 * Create a logger scoped to a module name.
 * @param {string} module - Module/component name shown in log lines
 * @returns {{ info, warn, error, debug }}
 */
export function createLogger(module) {
  return {
    /** Level 1+ (minimal). App lifecycle, major milestones. */
    info(message, data) {
      if (currentLevel < LEVELS.minimal) return;
      const line = formatLine('INFO', module, message, data);
      appendToFile(line);
      console.log(`[${module}]`, message, data !== undefined ? data : '');
    },

    /** Level 2+ (normal). Noteworthy but not critical. */
    warn(message, data) {
      if (currentLevel < LEVELS.minimal) return;
      const line = formatLine('WARN', module, message, data);
      appendToFile(line);
      console.warn(`[${module}]`, message, data !== undefined ? data : '');
    },

    /** Always logged (unless off). Errors and crashes. */
    error(message, data) {
      if (currentLevel === 0) return;
      const line = formatLine('ERROR', module, message, data);
      appendToFile(line);
      console.error(`[${module}]`, message, data !== undefined ? data : '');
    },

    /** Level 3 (verbose). Internal lifecycle, timing, state transitions. */
    verbose(message, data) {
      if (currentLevel < LEVELS.verbose) return;
      const line = formatLine('DETAIL', module, message, data);
      appendToFile(line);
      console.log(`[${module}]`, message, data !== undefined ? data : '');
    },

    /** Level 4 (debug). Detailed tracing. */
    debug(message, data) {
      if (currentLevel < LEVELS.debug) return;
      const line = formatLine('DEBUG', module, message, data);
      appendToFile(line);
      console.debug(`[${module}]`, message, data !== undefined ? data : '');
    },

    /** Log at a specific numeric level. */
    at(level, message, data) {
      if (currentLevel < level) return;
      const tag = level <= 1 ? 'INFO' : level <= 2 ? 'INFO' : level <= 3 ? 'DETAIL' : 'DEBUG';
      const line = formatLine(tag, module, message, data);
      appendToFile(line);
      console.log(`[${module}]`, message, data !== undefined ? data : '');
    },
  };
}

/** Default app-level logger. */
export const log = createLogger('app');

// ── Configuration ────────────────────────────────────────────────────────────

/**
 * Initialize the logger from settings.
 * @param {{ log_level?: string, log_dir?: string }} settings
 */
export function initLogger(settings) {
  setLevel(settings?.log_level ?? 'normal');
}

/**
 * Update the log level at runtime (e.g. when settings change).
 * @param {string} level - 'off' | 'minimal' | 'normal' | 'verbose' | 'debug'
 */
export function setLevel(level) {
  currentLevel = LEVELS[level] ?? LEVELS.normal;
}

/** @returns {number} Current numeric log level */
export function getLevel() {
  return currentLevel;
}

/** @returns {boolean} True when log level is debug (useful for guarding expensive debug-only work) */
export function isDebug() {
  return currentLevel >= LEVELS.debug;
}

// ── Bus integration ──────────────────────────────────────────────────────────

/**
 * Map of bus event names to their log level.
 * Events not listed here default to level 4 (debug) — they are still logged,
 * just only visible when log_level is set to 'debug'. This is intentional:
 * new events are safe by default (never lost), and only need to be added here
 * if they should appear at a lower log level.
 */
const BUS_EVENT_LEVELS = {
  // Level 2 (normal) — user-facing actions
  'event:created':    2,
  'event:updated':    2,
  'event:deleted':    2,
  'event:restored':   2,
  'calendar:created':    2,
  'calendar:updated':    2,
  'calendar:deleted':    2,
  'calendar:restored':   2,
  'navigate':         2,

  // Level 3 (verbose) — internal lifecycle
  'event:willUpdate': 3,
  'event:willDelete': 3,
  'calendar:willUpdate': 3,
  'calendar:willDelete': 3,
  'popup:created':    3,
  'popup:closed':     3,
  'data:reload':      3,
  'data:reloaded':    3,
  'navigate:refresh': 3,
  'selection:changed': 3,
  'view:rendered':    3,
  'viewChange':       3,
};

/** Summarize bus event data for the log line. */
function summarizeBusData(eventName, data) {
  if (!data) return '';
  if (data.event?.title) return `"${data.event.title}" (${data.event.id ?? '?'})`;
  if (data.eventId) return `id: ${data.eventId}`;
  if (data.calendar?.name) return `"${data.calendar.name}" (${data.calendar.id ?? '?'})`;
  if (data.calendarId) return `id: ${data.calendarId}`;
  if (data.selectedId) {
    const multi = data.multiSelectedIds?.size > 1 ? ` (+${data.multiSelectedIds.size - 1} multi)` : '';
    return `selected: ${data.selectedId.slice(0, 8)}${multi}`;
  }
  if (data.viewType) return `view: ${data.viewType}`;
  if (data.date) return `date: ${data.date}`;
  if (data.title !== undefined) return `"${data.title}"`;
  if (data.description) return data.description;
  return '';
}

const busLog = createLogger('bus');

/**
 * Subscribe to all bus events and log them at appropriate levels.
 * Call once after the bus and logger are initialized.
 * @param {Object} bus - The event bus instance (must have onAny)
 * @returns {function(): void} Unsubscribe function
 */
export function setupBusLogging(bus) {
  return bus.onAny((eventName, data) => {
    const level = BUS_EVENT_LEVELS[eventName] ?? 4;
    if (currentLevel < level) return;

    const summary = summarizeBusData(eventName, data);
    const message = summary ? `${eventName} — ${summary}` : eventName;

    if (level <= 2) {
      busLog.at(level, message);
    } else if (level <= 3) {
      busLog.at(level, message);
    } else {
      busLog.debug(message, data);
    }
  });
}

// ── Global error capture ─────────────────────────────────────────────────────

const errorLog = createLogger('error');

/**
 * Install global error handlers (window.onerror, unhandledrejection).
 * Call once at app startup.
 */
export function captureGlobalErrors() {
  window.addEventListener('error', (e) => {
    const msg = e.message || String(e);
    const loc = e.filename ? ` at ${e.filename}:${e.lineno}:${e.colno}` : '';
    errorLog.error(`Uncaught: ${msg}${loc}`);
    if (e.error?.stack) errorLog.error('Stack: ' + e.error.stack);
  });

  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason;
    const msg = reason?.message || String(reason);
    errorLog.error(`Unhandled rejection: ${msg}`);
    if (reason?.stack) errorLog.error('Stack: ' + reason.stack);
  });
}
