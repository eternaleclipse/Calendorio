/**
 * Config file loading and saving.
 * Remembers which config file was loaded so saveConfig writes back to the same path.
 * CommonJS — used by main.js and preload.js.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { getConfigCandidates, getDefaultConfigPath, getDefaultInitialConfig, DATA_DIR_ENV_VAR, getDefaultDataDir } = require('./consts');

/** Path of the config file found (or created) this session. */
let _configPath = null;

/**
 * Find the first existing config file, or null if none exists.
 * @returns {string|null}
 */
function findConfigPath() {
  for (const candidate of getConfigCandidates()) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Load config from the first existing candidate file.
 * Remembers the path so saveConfig writes back to the same file.
 * @returns {Object}
 */
function loadConfig() {
  const found = findConfigPath();
  if (found) _configPath = found;
  if (!found) return {};
  try {
    return JSON.parse(fs.readFileSync(found, 'utf-8'));
  } catch (e) {
    console.warn('Failed to read config file:', e.message);
    return {};
  }
}

/**
 * Write config to the previously loaded path, or the default path if never loaded.
 * @param {Object} config
 */
function saveConfig(config) {
  const configPath = _configPath ?? getDefaultConfigPath();
  const configDir = path.dirname(configPath);
  if (!fs.existsSync(configDir)) fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
  _configPath = configPath;
}

/**
 * Create a default config file if none exists, then load and return the config.
 * Call once at startup.
 * @returns {Object}
 */
function initConfig() {
  if (!findConfigPath()) saveConfig(getDefaultInitialConfig());
  return loadConfig();
}

/**
 * Resolve the data directory from the priority chain:
 *   1. CALENDAR_DATA_DIR env var
 *   2. config.data_dir
 *   3. getDefaultDataDir()
 * @param {Object} config
 * @returns {string}
 */
function resolveDataDir(config) {
  return process.env[DATA_DIR_ENV_VAR] || config.data_dir || getDefaultDataDir();
}

module.exports = { findConfigPath, loadConfig, saveConfig, initConfig, resolveDataDir };
