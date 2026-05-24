/**
 * storage_area extension
 *
 * A persistent "parking lot" for events — a day-column on the right side of
 * the app that is not bound to any date. Events keep their real date+time
 * in storage; only the visual rendering normalizes them to a reference date.
 *
 * Events are flagged with extra_data.storage = true and extra_data.storage_day.
 * They live in the regular events array so all existing interactions (undo,
 * quick edit, drag, resize, selection) work automatically.
 *
 * Supports multiple named tabs — each tab maps to a different storage_day value.
 * Tab metadata is persisted in storage_tabs.json.
 *
 * Implementation split:
 *   ops.js  — data operations (move, copy, clear)
 *   ui.js   — UI rendering, tab management, day column
 *   keys.js — keyboard actions and key interceptor
 */

import { createStorageOps } from './ops.js';
import { createStorageUI } from './ui.js';
import { registerStorageActions } from './keys.js';
import { addDays, toDateISO } from '../../util/date.js';
import { promptDate } from '../../util/copy-helpers.js';

export function activate(calendar) {

	// ── Settings ──────────────────────────────────────────────────────────

	calendar.registerSettings('Storage Area', [
		{ key: 'panel_width', label: 'Panel width (px)', type: 'number', min: 120, max: 600, default: 280, suffix: 'px' },
		{ key: 'remember_open', label: 'Remember open/closed across restarts', type: 'checkbox', default: true },
		{ key: 'remember_active_tab', label: 'Remember active tab across restarts', type: 'checkbox', default: true },
		{ key: 'confirm_delete_tab', label: 'Confirm before deleting tab', type: 'checkbox', default: true },
		{ key: 'confirm_clear_tab', label: 'Confirm before clearing tab', type: 'checkbox', default: true },
	]);

	function applyWidth() {
		const w = calendar.getExtensionSetting('panel_width', 280);
		document.documentElement.style.setProperty('--right-panel-width', w + 'px');
	}
	applyWidth();
	calendar.subscribe('settings', applyWidth);

	if (calendar.getExtensionSetting('remember_open', true) &&
		calendar.getExtensionSetting('panel_open', false)) {
		calendar.showRightPanel();
	}

	// ── Core pieces ───────────────────────────────────────────────────────

	const ops = createStorageOps(calendar);
	const ui = createStorageUI(calendar, ops);

	// ── Panel registration ────────────────────────────────────────────────

	calendar.registerRightPanel(ui.wrapper);
	calendar.registerZone('storageArea', () => document.getElementById('right-panel'));
	calendar.subscribe('events', () => ui.refresh());

	// ── Drag integration ──────────────────────────────────────────────────

	calendar.on('drag:drop', (payload) => {
		if (payload.mode !== 'move') return;
		const toStorage = payload.targetColumn?.closest('#right-panel');
		const fromStorage = payload.originColumn?.closest('#right-panel');

		if (toStorage && !fromStorage) {
			payload.handled = true;
			ops.moveToStorageAtTime(payload.eventId, payload.snappedDelta, ui.getActiveTabId());
		} else if (!toStorage && fromStorage) {
			payload.handled = true;
			const targetDay = new Date(payload.targetColumn.dataset.date);
			ops.moveFromStorageToDay(payload.eventId, targetDay, payload.snappedDelta);
		}
	});

	// ── Dialog hooks: propagate storage context to new events ─────────────

	calendar.on('eventDialog:opened', ({ event, modal, formData, isNew }) => {
		if (!isNew || formData.extra_data?.storage) return;
		const sel = calendar.getSelectedEvent();
		if (sel?.extra_data?.storage) {
			formData._storageContext = { storage: true, storage_day: ui.getActiveTabId() };
		}
	});

	calendar.on('eventDialog:saving', ({ changes, formData }) => {
		if (formData._storageContext) {
			changes.extra_data = { ...(changes.extra_data || {}), ...formData._storageContext };
		}
	});

	// ── Context menu: copy/move targets ──────────────────────────────────

	calendar.on('contextMenu:buildCopyMove', ({ context, event, day, multiSelectedIds, dateTargets, storageTargets }) => {
		const allTabs = ui.tabs();
		const activeTabId = ui.getActiveTabId();
		const activeTab = allTabs.find(t => t.id === activeTabId);

		if (context === 'event') {
			if (event?.extra_data?.storage) {
				// Storage event → date targets + other-tab targets
				pushStorageEventDateTargets(dateTargets, event);
				pushStorageEventTabTargets(storageTargets, event, allTabs);
			} else {
				// Main-view event → storage tab targets
				pushMainEventTabTargets(storageTargets, event, allTabs, activeTab, multiSelectedIds);
			}
		}

		if (context === 'day' && day) {
			pushDayTabTargets(storageTargets, day, allTabs, activeTab);
		}
	});

	function pushStorageEventDateTargets(dateTargets, event) {
		const today = new Date(); today.setHours(0, 0, 0, 0);
		const tomorrow = addDays(today, 1);
		const selectedDay = new Date(calendar.getState('currentDate'));
		selectedDay.setHours(0, 0, 0, 0);
		const todayYMD = toDateISO(today);
		const tomorrowYMD = toDateISO(tomorrow);
		const selectedYMD = toDateISO(selectedDay);
		const showSelected = selectedYMD !== todayYMD && selectedYMD !== tomorrowYMD;

		function copyTo(target, label) {
			return async () => {
				calendar.beginUndoGroup(`Copy "${event.title || '(no title)'}" to ${label}`);
				try { await calendar.addEvent(ops.prepareForDate(event, target)); }
				finally { calendar.endUndoGroup(); }
				await calendar.reloadData();
			};
		}

		function moveTo(target, label) {
			return async () => {
				calendar.beginUndoGroup(`Move "${event.title || '(no title)'}" to ${label}`);
				try { await calendar.updateEvent(event.id, ops.changesForDate(event, target)); }
				finally { calendar.endUndoGroup(); }
				await calendar.reloadData();
			};
		}

		dateTargets.copy.push({ label: 'Today', action: copyTo(today, 'today') });
		dateTargets.copy.push({ label: 'Tomorrow', action: copyTo(tomorrow, 'tomorrow') });
		if (showSelected) dateTargets.copy.push({ label: 'Selected day', action: copyTo(selectedDay, selectedYMD) });
		dateTargets.copy.push({
			label: 'Choose date\u2026',
			action: async () => {
				const target = await promptDate('Copy event to date', today);
				if (target) await copyTo(target, toDateISO(target))();
			},
		});

		dateTargets.move.push({ label: 'Today', action: moveTo(today, 'today') });
		dateTargets.move.push({ label: 'Tomorrow', action: moveTo(tomorrow, 'tomorrow') });
		if (showSelected) dateTargets.move.push({ label: 'Selected day', action: moveTo(selectedDay, selectedYMD) });
		dateTargets.move.push({
			label: 'Choose date\u2026',
			action: async () => {
				const target = await promptDate('Move event to date', today);
				if (target) await moveTo(target, toDateISO(target))();
			},
		});
	}

	function pushStorageEventTabTargets(storageTargets, event, allTabs) {
		const eventTabId = event.extra_data.storage_day;
		const activeTabId = ui.getActiveTabId();
		const activeTab = allTabs.find(t => t.id === activeTabId);
		const otherTabs = allTabs.filter(t => t.id !== eventTabId);

		// Direct action: copy/move to active tab (if it's not the event's own tab)
		if (activeTab && activeTabId !== eventTabId) {
			storageTargets.copy.push({
				label: activeTab.name,
				action: async () => { await ops.copyEventToTab(event.id, activeTabId); calendar.reloadData(); },
			});
			storageTargets.move.push({
				label: activeTab.name,
				action: async () => { await ops.moveEventToTab(event.id, activeTabId); calendar.reloadData(); },
			});
		}

		// Nested sub-menu: choose from other tabs
		const tabsForMenu = otherTabs.filter(t => t.id !== activeTabId);
		if (tabsForMenu.length > 0) {
			storageTargets.copy.push({
				label: 'Storage tab\u2026', children: tabsForMenu
					.map(t => ({ label: t.name, action: async () => { await ops.copyEventToTab(event.id, t.id); calendar.reloadData(); } })),
			});
			storageTargets.move.push({
				label: 'Storage tab\u2026', children: tabsForMenu
					.map(t => ({ label: t.name, action: async () => { await ops.moveEventToTab(event.id, t.id); calendar.reloadData(); } })),
			});
		}
	}

	function pushMainEventTabTargets(storageTargets, event, allTabs, activeTab, multiSelectedIds) {
		const isMulti = multiSelectedIds.size >= 2;

		function copyAction(tabId) {
			if (isMulti) {
				return async () => {
					const ids = [...multiSelectedIds];
					for (const id of ids) await ops.copyToStorage(id, tabId);
					calendar.reloadData();
				};
			}
			return async () => { await ops.copyToStorage(event.id, tabId); calendar.reloadData(); };
		}

		function moveAction(tabId) {
			if (isMulti) {
				return async () => {
					const ids = [...multiSelectedIds];
					for (const id of ids) await ops.moveToStorage(id, tabId);
					calendar.reloadData();
				};
			}
			return async () => { await ops.moveToStorage(event.id, tabId); calendar.reloadData(); };
		}

		// Direct action: copy/move to active tab
		if (activeTab) {
			storageTargets.copy.push({ label: activeTab.name, action: copyAction(activeTab.id) });
			storageTargets.move.push({ label: activeTab.name, action: moveAction(activeTab.id) });
		}

		// Nested sub-menu: choose from other tabs
		const otherTabs = allTabs.filter(t => t.id !== activeTab?.id);
		if (otherTabs.length > 0) {
			storageTargets.copy.push({
				label: 'Storage tab\u2026', children: otherTabs
					.map(t => ({ label: t.name, action: copyAction(t.id) })),
			});
			storageTargets.move.push({
				label: 'Storage tab\u2026', children: otherTabs
					.map(t => ({ label: t.name, action: moveAction(t.id) })),
			});
		}
	}

	function pushDayTabTargets(storageTargets, day, allTabs, activeTab) {
		// Direct action: copy/move day to active tab
		if (activeTab) {
			storageTargets.copy.push({
				label: activeTab.name,
				action: () => ops.copyDayToTab(day, activeTab.id),
			});
			storageTargets.move.push({
				label: activeTab.name,
				action: () => ops.moveDayToTab(day, activeTab.id),
			});
		}

		// Nested sub-menu: choose from other tabs
		const otherTabs = allTabs.filter(t => t.id !== activeTab?.id);
		if (otherTabs.length > 0) {
			storageTargets.copy.push({
				label: 'Storage tab\u2026', children: otherTabs
					.map(t => ({ label: t.name, action: () => ops.copyDayToTab(day, t.id) })),
			});
			storageTargets.move.push({
				label: 'Storage tab\u2026', children: otherTabs
					.map(t => ({ label: t.name, action: () => ops.moveDayToTab(day, t.id) })),
			});
		}
	}

	// Copy/Move to storage items are now in contextMenu:buildCopyMove above.

	// ── Search integration ────────────────────────────────────────────────

	calendar.emit('search:registerScope', {
		key: 'storage',
		label: 'S[t]orage',
		hoverText: 'Include storage events',
		defaultOn: false,
		shortcuts: ['Ctrl+o'],
		// "Filter when OFF" semantics — storage events are excluded unless the
		// scope is active. Goes through the same dynamic-filter path as every
		// other scope (no special-case in the search panel).
		filter: (event, active) => active || !event.extra_data?.storage,
	});

	// ── Keyboard ──────────────────────────────────────────────────────────

	registerStorageActions(calendar, ops, ui);

	// ── Orphan recovery ───────────────────────────────────────────────────

	calendar.on('event:restored', ({ event }) => {
		if (!event.extra_data?.storage) return;
		const tabExists = ui.tabs().some(t => t.id === event.extra_data.storage_day);
		if (!tabExists) {
			calendar.updateEvent(event.id, {
				extra_data: { ...event.extra_data, storage_day: ui.getActiveTabId() },
			});
		}
	});
}
