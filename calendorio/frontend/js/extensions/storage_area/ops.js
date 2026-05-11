/**
 * storage_area data operations.
 *
 * Pure-ish functions for moving events to/from storage, clearing tabs,
 * and copying/moving storage contents to calendar dates.
 * Receives `calendar` once via factory; mutable state (activeTabId) is
 * passed at call time.
 */

import { resolveTime } from '../../util/time-calc.js';
import { minutesSinceMidnight, toLocalISO, toDateISO } from '../../util/date.js';
import { promptConflict, stripMeta } from '../../util/copy-helpers.js';

export const STORAGE_REFERENCE_DATE = new Date(2000, 0, 1);
const STORAGE_REFERENCE_YMD = '2000-01-01';

export function createStorageOps(calendar) {

	function getStorageEvents(storageDay) {
		return (calendar.getState('events') || [])
			.filter(e => e.extra_data?.storage && (e.extra_data.storage_day ?? 0) === storageDay);
	}

	function getStorageEventsSorted(storageDay) {
		return getStorageEvents(storageDay)
			.sort((a, b) => minutesSinceMidnight(resolveTime(a).start) - minutesSinceMidnight(resolveTime(b).start));
	}

	function hasReferenceDate(event) {
		return event.start?.slice(0, 10) === STORAGE_REFERENCE_YMD;
	}

	function stripStorageFlags(extraData) {
		const { storage, storage_day, ...rest } = extraData || {};
		return { ...rest, storage: undefined, storage_day: undefined };
	}

	function eventsForDay(allEvents, day) {
		const ymd = toDateISO(day);
		return allEvents.filter(ev => ev.start && ev.start.slice(0, 10) === ymd && !ev.extra_data?.storage);
	}

	async function copyToStorage(eventId, tabId) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event || event.extra_data?.storage) return;
		const prepared = stripMeta(event);
		prepared.extra_data = { ...(prepared.extra_data || {}), storage: true, storage_day: tabId };
		await calendar.addEvent(prepared);
	}

	async function moveToStorage(eventId, tabId) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event || event.extra_data?.storage) return;
		const existing = event.extra_data ?? {};
		await calendar.updateEvent(eventId, {
			extra_data: { ...existing, storage: true, storage_day: tabId },
		});
	}

	async function moveToStorageAtTime(eventId, deltaMinutes, tabId) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event) return;
		const resolved = resolveTime(event);
		const startMin = minutesSinceMidnight(resolved.start) + deltaMinutes;
		const clampedStart = Math.max(0, Math.min(startMin, 24 * 60));
		const dur = resolved.duration_minutes;

		const newStart = new Date(resolved.start);
		newStart.setHours(0, 0, 0, 0);
		newStart.setMinutes(clampedStart);
		const newEnd = new Date(newStart.getTime() + dur * 60000);

		const existing = event.extra_data ?? {};
		await calendar.updateEvent(eventId, {
			start: toLocalISO(newStart),
			end: toLocalISO(newEnd),
			duration_minutes: dur,
			extra_data: { ...existing, storage: true, storage_day: tabId },
		});
	}

	async function restoreFromStorage(eventId) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event || !event.extra_data?.storage) return;
		// Events created in storage have the dummy reference date (2000-01-01).
		// Redirect them to today so they don't appear at an unusable date.
		if (hasReferenceDate(event)) {
			const today = new Date();
			today.setHours(0, 0, 0, 0);
			return moveFromStorageToDay(eventId, today, 0);
		}
		await calendar.updateEvent(eventId, {
			extra_data: stripStorageFlags(event.extra_data),
		});
	}

	async function moveFromStorageToDay(eventId, targetDay, deltaMinutes) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event || !event.extra_data?.storage) return;
		const resolved = resolveTime(event);
		const startMin = minutesSinceMidnight(resolved.start) + (deltaMinutes || 0);
		const clampedStart = Math.max(0, Math.min(startMin, 24 * 60));
		const dur = resolved.duration_minutes;

		const newStart = new Date(targetDay);
		newStart.setHours(0, 0, 0, 0);
		newStart.setMinutes(clampedStart);
		const newEnd = new Date(newStart.getTime() + dur * 60000);

		await calendar.updateEvent(eventId, {
			start: toLocalISO(newStart),
			end: toLocalISO(newEnd),
			duration_minutes: dur,
			extra_data: stripStorageFlags(event.extra_data),
		});
	}

	async function clearStorage(tabId, tabName) {
		const storageEvents = getStorageEvents(tabId);
		if (storageEvents.length === 0) {
			calendar.showToast('No events in this tab', { type: 'info', duration: 2000 });
			return;
		}
		if (calendar.getExtensionSetting('confirm_clear_tab', true)) {
			if (!confirm(`Delete all ${storageEvents.length} event(s) in "${tabName}"?`)) return;
		}

		calendar.beginUndoGroup(`Clear storage tab "${tabName}" (${storageEvents.length} events)`);
		for (const event of storageEvents) {
			await calendar.deleteEvent(event.id);
		}
		calendar.endUndoGroup();
		calendar.reloadData();
	}

	// ── Batch transfer with conflict resolution ──────────────────────────

	async function batchTransfer({ srcEvents, destEvents, label, undoLabel, toastLabel, applyOne }) {
		if (srcEvents.length === 0) {
			calendar.showToast('No events to transfer', { type: 'info', duration: 2000 });
			return;
		}
		const destTitles = new Set(destEvents.map(e => e.title));
		let rememberedAction = null;

		calendar.beginUndoGroup(`${undoLabel} (${srcEvents.length} event(s))`);
		try {
			for (const ev of srcEvents) {
				if (destTitles.has(ev.title)) {
					let action;
					if (rememberedAction) {
						action = rememberedAction;
					} else {
						const res = await promptConflict(ev.title, label);
						if (!res) break;
						if (res.remember) rememberedAction = res.action;
						action = res.action;
					}
					if (action === 'old') continue;
					if (action === 'new') {
						for (const existing of destEvents.filter(e => e.title === ev.title)) {
							await calendar.deleteEvent(existing.id);
						}
					}
				}
				await applyOne(ev);
			}
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
		calendar.showToast(`${toastLabel} ${srcEvents.length} event(s)`, { duration: 2500 });
	}

	function prepareForDate(ev, targetDate) {
		const prepared = stripMeta(ev);
		prepared.extra_data = stripStorageFlags(prepared.extra_data);

		const resolved = resolveTime(ev);
		const startMin = minutesSinceMidnight(resolved.start);
		const newStart = new Date(targetDate);
		newStart.setHours(0, 0, 0, 0);
		newStart.setMinutes(startMin);
		prepared.start = toLocalISO(newStart);
		if (ev.end && !ev.all_day) {
			const endMin = minutesSinceMidnight(resolved.end);
			const newEnd = new Date(targetDate);
			newEnd.setHours(0, 0, 0, 0);
			newEnd.setMinutes(endMin);
			prepared.end = toLocalISO(newEnd);
		}
		return prepared;
	}

	function changesForDate(ev, targetDate) {
		const resolved = resolveTime(ev);
		const startMin = minutesSinceMidnight(resolved.start);
		const newStart = new Date(targetDate);
		newStart.setHours(0, 0, 0, 0);
		newStart.setMinutes(startMin);
		const changes = {
			start: toLocalISO(newStart),
			extra_data: stripStorageFlags(ev.extra_data),
		};
		if (ev.end && !ev.all_day) {
			const endMin = minutesSinceMidnight(resolved.end);
			const newEnd = new Date(targetDate);
			newEnd.setHours(0, 0, 0, 0);
			newEnd.setMinutes(endMin);
			changes.end = toLocalISO(newEnd);
		}
		return changes;
	}

	// ── Batch operations ──────────────────────────────────────────────────

	async function copyStorageToDate(tabId, targetDate) {
		const label = toDateISO(targetDate);
		const allEvents = calendar.getState('events') || [];
		await batchTransfer({
			srcEvents: getStorageEvents(tabId),
			destEvents: eventsForDay(allEvents, targetDate),
			label, undoLabel: `Copy storage to ${label}`, toastLabel: `Copied`,
			applyOne: async (ev) => calendar.addEvent(prepareForDate(ev, targetDate)),
		});
	}

	async function moveStorageToDate(tabId, targetDate) {
		const label = toDateISO(targetDate);
		const allEvents = calendar.getState('events') || [];
		await batchTransfer({
			srcEvents: getStorageEvents(tabId),
			destEvents: eventsForDay(allEvents, targetDate),
			label, undoLabel: `Move storage to ${label}`, toastLabel: `Moved`,
			applyOne: async (ev) => calendar.updateEvent(ev.id, changesForDate(ev, targetDate)),
		});
	}

	function makeEventsProvider(storageDay, referenceDate) {
		return () => {
			const events = getStorageEvents(storageDay);
			const timedEvents = [];
			const allDayEvents = [];

			for (const event of events) {
				if (event.all_day) {
					allDayEvents.push(event);
					continue;
				}
				const resolved = resolveTime(event);
				const startMin = minutesSinceMidnight(resolved.start);
				const endMin = minutesSinceMidnight(resolved.end);

				const newStart = new Date(referenceDate);
				newStart.setHours(0, 0, 0, 0);
				newStart.setMinutes(startMin);
				const newEnd = new Date(referenceDate);
				newEnd.setHours(0, 0, 0, 0);
				newEnd.setMinutes(endMin);

				timedEvents.push({ ...event, start: newStart, end: newEnd });
			}

			return { timedEvents, allDayEvents };
		};
	}

	async function copyStorageToTab(sourceTabId, targetTabId) {
		await batchTransfer({
			srcEvents: getStorageEvents(sourceTabId),
			destEvents: getStorageEvents(targetTabId),
			label: 'target tab', undoLabel: 'Copy storage tab', toastLabel: 'Copied',
			applyOne: async (ev) => {
				const prepared = stripMeta(ev);
				prepared.extra_data = { ...(prepared.extra_data || {}), storage: true, storage_day: targetTabId };
				await calendar.addEvent(prepared);
			},
		});
	}

	async function moveStorageToTab(sourceTabId, targetTabId) {
		await batchTransfer({
			srcEvents: getStorageEvents(sourceTabId),
			destEvents: getStorageEvents(targetTabId),
			label: 'target tab', undoLabel: 'Move storage tab', toastLabel: 'Moved',
			applyOne: async (ev) => {
				await calendar.updateEvent(ev.id, {
					extra_data: { ...(ev.extra_data || {}), storage_day: targetTabId },
				});
			},
		});
	}

	async function copyEventToTab(eventId, targetTabId) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event?.extra_data?.storage) return;
		const prepared = stripMeta(event);
		prepared.extra_data = { ...(prepared.extra_data || {}), storage: true, storage_day: targetTabId };
		await calendar.addEvent(prepared);
	}

	async function moveEventToTab(eventId, targetTabId) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event?.extra_data?.storage) return;
		await calendar.updateEvent(eventId, {
			extra_data: { ...(event.extra_data || {}), storage_day: targetTabId },
		});
	}

	async function copyDayToTab(day, tabId) {
		const allEvents = calendar.getState('events') || [];
		const label = toDateISO(day);
		await batchTransfer({
			srcEvents: eventsForDay(allEvents, day),
			destEvents: getStorageEvents(tabId),
			label: 'target tab', undoLabel: `Copy day ${label} to storage`, toastLabel: 'Copied',
			applyOne: async (ev) => {
				const prepared = stripMeta(ev);
				prepared.extra_data = { ...(prepared.extra_data || {}), storage: true, storage_day: tabId };
				await calendar.addEvent(prepared);
			},
		});
	}

	async function moveDayToTab(day, tabId) {
		const allEvents = calendar.getState('events') || [];
		const label = toDateISO(day);
		await batchTransfer({
			srcEvents: eventsForDay(allEvents, day),
			destEvents: getStorageEvents(tabId),
			label: 'target tab', undoLabel: `Move day ${label} to storage`, toastLabel: 'Moved',
			applyOne: async (ev) => {
				await calendar.updateEvent(ev.id, {
					extra_data: { ...(ev.extra_data ?? {}), storage: true, storage_day: tabId },
				});
			},
		});
	}

	return {
		getStorageEvents,
		getStorageEventsSorted,
		stripStorageFlags,
		copyToStorage,
		moveToStorage,
		moveToStorageAtTime,
		restoreFromStorage,
		moveFromStorageToDay,
		clearStorage,
		prepareForDate,
		changesForDate,
		copyStorageToDate,
		moveStorageToDate,
		copyStorageToTab,
		moveStorageToTab,
		copyEventToTab,
		moveEventToTab,
		copyDayToTab,
		moveDayToTab,
		makeEventsProvider,
	};
}
