/**
 * Log file I/O for the Node.js (preload) side.
 *
 * Handles log directory creation and append-only writes to daily log files.
 * Level filtering is NOT done here — the frontend logger decides what to write.
 * This module is pure file I/O.
 *
 * Log files: `calendorio-YYYY-MM-DD.log` (one per day, natural rotation).
 *
 * ES module.
 */

import fs from 'fs';
import path from 'path';

let logDir = null;

// ── Formatting helpers ───────────────────────────────────────────────────────

function timestamp() {
  return new Date().toISOString().replace('T', ' ').slice(0, 23);
}

/**
 * Format a log line as `[timestamp] [LEVEL  ] [module] message`.
 * Matches the frontend logger format so all log lines share one shape.
 */
export function formatLine(levelTag, module, message) {
  return `[${timestamp()}] [${levelTag.padEnd(7)}] [${module}] ${message}`;
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Resolve the log directory from settings.json in `dataDir`.
 * Falls back to `<dataDir>/logs` if settings don't exist or have no log_dir.
 * Pure function — no side effects.
 * @param {string} dataDir
 * @returns {string} Absolute path to the log directory
 */
export function resolveLogDir(dataDir) {
  let dir = path.join(dataDir, 'logs');
  try {
    const settingsPath = path.join(dataDir, 'settings.json');
    if (fs.existsSync(settingsPath)) {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
      if (settings.log_dir) {
        dir = path.isAbsolute(settings.log_dir)
          ? settings.log_dir
          : path.join(dataDir, settings.log_dir);
      }
    }
  } catch { /* use default */ }
  return dir;
}

/**
 * Resolve the full path to today's log file for a given dataDir.
 * Pure function — reads settings but has no side effects.
 * @param {string} dataDir
 * @returns {string}
 */
export function resolveLogFilePath(dataDir) {
  const date = new Date().toISOString().slice(0, 10);
  return path.join(resolveLogDir(dataDir), `calendorio-${date}.log`);
}

/**
 * Initialize logging for the current session.
 *
 * Reads `settings.json` from `dataDir` for `log_dir` (falls back to
 * `<dataDir>/logs`), creates the directory, writes a session separator
 * and the first boot line.
 *
 * @param {string} dataDir - Absolute path to the data directory
 */
export function initLog(dataDir) {
  logDir = resolveLogDir(dataDir);

  try {
    fs.mkdirSync(logDir, { recursive: true });
  } catch {
    logDir = null;
    return;
  }

  // Visual separator between runs
  appendLog('');
  appendLog('════════════════════════════════════════════════════════════════════');
  appendLog(formatLine('INFO', 'preload', `Calendorio starting — dataDir: ${dataDir}`));
}

/**
 * Return the path to today's log file.
 * @returns {string}
 */
function getLogFilePath() {
  const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  return path.join(logDir, `calendorio-${date}.log`);
}

/**
 * Append a pre-formatted line to today's log file.
 * @param {string} line - The fully formatted log line (no trailing newline needed)
 */
export function appendLog(line) {
  if (!logDir) return;
  try {
    fs.appendFileSync(getLogFilePath(), line + '\n', 'utf-8');
  } catch {
    // Swallow — can't log about failing to log.
  }
}

/** @returns {string|null} The current log directory, or null if not initialized. */
export function getLogDir() {
  return logDir;
}
