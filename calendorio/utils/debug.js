/**
 * Debug mode flag.
 *
 * Single source of truth for whether the app is running in debug mode.
 * Set via environment variable before starting: CALENDORIO_DEBUG=1 npm start
 */

export const debugMode = process.env.CALENDORIO_DEBUG === '1';
