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
			.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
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

	async function copyStorageToDate(tabId, targetDate) {
		const srcEvents = getStorageEvents(tabId);
		if (srcEvents.length === 0) {
			calendar.showToast('No events to copy', { type: 'info', duration: 2000 });
			return;
		}
		const allEvents = calendar.getState('events') || [];
		const destEvents = eventsForDay(allEvents, targetDate);
		const destTitles = new Set(destEvents.map(e => e.title));
		const label = toDateISO(targetDate);
		let rememberedAction = null;

		calendar.beginUndoGroup(`Copy storage to ${label} (${srcEvents.length} event(s))`);
		try {
			for (const ev of srcEvents) {
				const prepared = stripMeta(ev);
				const { storage, storage_day, ...cleanExtra } = prepared.extra_data || {};
				prepared.extra_data = Object.keys(cleanExtra).length > 0 ? cleanExtra : undefined;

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

				if (destTitles.has(ev.title)) {
					let action;
					if (rememberedAction) {
						action = rememberedAction;
					} else {
						const res = await promptConflict(ev.title, label);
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

				await calendar.addEvent(prepared);
			}
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
		calendar.showToast(`Copied ${srcEvents.length} event(s) to ${label}`, { duration: 2500 });
	}

	async function moveStorageToDate(tabId, targetDate) {
		const srcEvents = getStorageEvents(tabId);
		if (srcEvents.length === 0) {
			calendar.showToast('No events to move', { type: 'info', duration: 2000 });
			return;
		}
		const allEvents = calendar.getState('events') || [];
		const destEvents = eventsForDay(allEvents, targetDate);
		const destTitles = new Set(destEvents.map(e => e.title));
		const label = toDateISO(targetDate);
		let rememberedAction = null;

		calendar.beginUndoGroup(`Move storage to ${label} (${srcEvents.length} event(s))`);
		try {
			for (const ev of srcEvents) {
				if (destTitles.has(ev.title)) {
					let action;
					if (rememberedAction) {
						action = rememberedAction;
					} else {
						const res = await promptConflict(ev.title, label);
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
				await calendar.updateEvent(ev.id, changes);
			}
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
		calendar.showToast(`Moved ${srcEvents.length} event(s) to ${label}`, { duration: 2500 });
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
		const srcEvents = getStorageEvents(sourceTabId);
		if (srcEvents.length === 0) {
			calendar.showToast('No events to copy', { type: 'info', duration: 2000 });
			return;
		}
		const destEvents = getStorageEvents(targetTabId);
		const destTitles = new Set(destEvents.map(e => e.title));
		let rememberedAction = null;

		calendar.beginUndoGroup(`Copy storage tab (${srcEvents.length} event(s))`);
		try {
			for (const ev of srcEvents) {
				const prepared = stripMeta(ev);
				prepared.extra_data = { ...(prepared.extra_data || {}), storage: true, storage_day: targetTabId };

				if (destTitles.has(ev.title)) {
					let action;
					if (rememberedAction) {
						action = rememberedAction;
					} else {
						const res = await promptConflict(ev.title, 'target tab');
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

				await calendar.addEvent(prepared);
			}
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
		calendar.showToast(`Copied ${srcEvents.length} event(s) to tab`, { duration: 2500 });
	}

	async function moveStorageToTab(sourceTabId, targetTabId) {
		const srcEvents = getStorageEvents(sourceTabId);
		if (srcEvents.length === 0) {
			calendar.showToast('No events to move', { type: 'info', duration: 2000 });
			return;
		}
		const destEvents = getStorageEvents(targetTabId);
		const destTitles = new Set(destEvents.map(e => e.title));
		let rememberedAction = null;

		calendar.beginUndoGroup(`Move storage tab (${srcEvents.length} event(s))`);
		try {
			for (const ev of srcEvents) {
				if (destTitles.has(ev.title)) {
					let action;
					if (rememberedAction) {
						action = rememberedAction;
					} else {
						const res = await promptConflict(ev.title, 'target tab');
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

				await calendar.updateEvent(ev.id, {
					extra_data: { ...(ev.extra_data || {}), storage_day: targetTabId },
				});
			}
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
		calendar.showToast(`Moved ${srcEvents.length} event(s) to tab`, { duration: 2500 });
	}

	async function copyEventToTab(eventId, targetTabId) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event?.extra_data?.storage) return;
		const prepared = stripMeta(event);
		prepared.extra_data = { ...(prepared.extra_data || {}), storage: true, storage_day: targetTabId };
		calendar.beginUndoGroup('Copy event to tab');
		try {
			await calendar.addEvent(prepared);
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
	}

	async function moveEventToTab(eventId, targetTabId) {
		const event = (calendar.getState('events') || []).find(e => e.id === eventId);
		if (!event?.extra_data?.storage) return;
		calendar.beginUndoGroup('Move event to tab');
		try {
			await calendar.updateEvent(eventId, {
				extra_data: { ...(event.extra_data || {}), storage_day: targetTabId },
			});
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
	}

	async function copyDayToTab(day, tabId) {
		const allEvents = calendar.getState('events') || [];
		const srcEvents = eventsForDay(allEvents, day);
		if (srcEvents.length === 0) {
			calendar.showToast('No events to copy', { type: 'info', duration: 2000 });
			return;
		}
		const destEvents = getStorageEvents(tabId);
		const destTitles = new Set(destEvents.map(e => e.title));
		const label = toDateISO(day);
		let rememberedAction = null;

		calendar.beginUndoGroup(`Copy day ${label} to storage (${srcEvents.length} event(s))`);
		try {
			for (const ev of srcEvents) {
				const prepared = stripMeta(ev);
				prepared.extra_data = { ...(prepared.extra_data || {}), storage: true, storage_day: tabId };

				if (destTitles.has(ev.title)) {
					let action;
					if (rememberedAction) {
						action = rememberedAction;
					} else {
						const res = await promptConflict(ev.title, 'target tab');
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

				await calendar.addEvent(prepared);
			}
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
		calendar.showToast(`Copied ${srcEvents.length} event(s) to storage`, { duration: 2500 });
	}

	async function moveDayToTab(day, tabId) {
		const allEvents = calendar.getState('events') || [];
		const srcEvents = eventsForDay(allEvents, day);
		if (srcEvents.length === 0) {
			calendar.showToast('No events to move', { type: 'info', duration: 2000 });
			return;
		}
		const destEvents = getStorageEvents(tabId);
		const destTitles = new Set(destEvents.map(e => e.title));
		const label = toDateISO(day);
		let rememberedAction = null;

		calendar.beginUndoGroup(`Move day ${label} to storage (${srcEvents.length} event(s))`);
		try {
			for (const ev of srcEvents) {
				if (destTitles.has(ev.title)) {
					let action;
					if (rememberedAction) {
						action = rememberedAction;
					} else {
						const res = await promptConflict(ev.title, 'target tab');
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

				const existing = ev.extra_data ?? {};
				await calendar.updateEvent(ev.id, {
					extra_data: { ...existing, storage: true, storage_day: tabId },
				});
			}
		} finally {
			calendar.endUndoGroup();
		}
		await calendar.reloadData();
		calendar.showToast(`Moved ${srcEvents.length} event(s) to storage`, { duration: 2500 });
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
