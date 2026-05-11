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

	// ── Context menu: copy/move to storage tab ───────────────────────────

	calendar.on('contextMenu:opening', ({ context, event, day, items }) => {
		if (context === 'event') {
			if (event?.extra_data?.storage) {
				// Storage event → copy/move to another storage tab
				const allTabs = ui.tabs();
				if (allTabs.length < 2) return;
				const otherTabs = allTabs.filter(t => t.id !== event.extra_data.storage_day);
				if (otherTabs.length === 0) return;
				items.push({
					label: 'Copy to Tab\u2026', children: otherTabs
						.map(t => ({ label: t.name, action: async () => { await ops.copyEventToTab(event.id, t.id); calendar.reloadData(); } })),
				});
				items.push({
					label: 'Move to Tab\u2026', children: otherTabs
						.map(t => ({ label: t.name, action: async () => { await ops.moveEventToTab(event.id, t.id); calendar.reloadData(); } })),
				});
			} else {
				// Main-view event → copy/move to storage tab
				const allTabs = ui.tabs();
				const tabItems = allTabs
					.map(t => ({ label: t.name, action: async () => { await ops.copyToStorage(event.id, t.id); calendar.reloadData(); } }));
				items.push({ label: 'Copy to Storage\u2026', children: tabItems });
				const moveItems = allTabs
					.map(t => ({ label: t.name, action: async () => { await ops.moveToStorage(event.id, t.id); calendar.reloadData(); } }));
				items.push({ label: 'Move to Storage\u2026', children: moveItems });
			}
		}

		if (context === 'day' && day) {
			// Day → copy/move all events to storage tab
			const allTabs = ui.tabs();
			items.push({
				label: 'Copy day to Storage\u2026', children: allTabs
					.map(t => ({ label: t.name, action: () => ops.copyDayToTab(day, t.id) })),
			});
			items.push({
				label: 'Move day to Storage\u2026', children: allTabs
					.map(t => ({ label: t.name, action: () => ops.moveDayToTab(day, t.id) })),
			});
		}
	});

	// ── Search integration ────────────────────────────────────────────────

	calendar.emit('search:registerScope', {
		key: 'storage',
		label: 'S[t]orage',
		hoverText: 'Include storage events',
		defaultOn: false,
		shortcuts: ['Ctrl+o'],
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
