/**
 * Settings-aware date format helpers.
 *
 * Separated from date.js so that date.js remains a pure leaf module
 * with no state dependency (avoiding circular imports).
 */

import { getSettings } from '../state.js';

/**
 * Build the full date format string from settings (e.g. "DD-MM-YYYY").
 * Reads date_format_order and date_format_sep via getSettings().
 */
export function getDateFormat() {
	const order = getSettings('date_format_order');
	const sep = getSettings('date_format_sep');
	return order.replace(/\//g, sep);
}
