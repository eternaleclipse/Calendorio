/**
 * storage_area keyboard actions and key interceptor.
 *
 * Registers all storage-related keyboard actions and the context-sensitive
 * key interceptor that activates when a storage event is selected.
 */

import { isSameDay } from '../../util/date.js';

export function registerStorageActions(calendar, ops, ui) {

	// ── Helpers ────────────────────────────────────────────────────────────

	// Snapshot of main-view state (event + day) captured when leaving for storage.
	// Both are saved so restore can put the view exactly where it was — even in the
	// rare case where a global action shifts currentDate while in storage.
	let _lastMainViewSnapshot = null;

	function captureMainViewSnapshot() {
		_lastMainViewSnapshot = {
			eventId: calendar.getState('selectedEventId'),
			date: calendar.getState('currentDate'),
		};
	}

	function restoreMainViewFocus() {
		// If a non-storage event is already selected (e.g. user clicked one
		// while activeZone was still stuck in storage), keep it — don't override
		// the user's recent action with the saved snapshot.
		const currentSel = calendar.getSelectedEvent();
		if (currentSel && !currentSel.extra_data?.storage) return;

		const snap = _lastMainViewSnapshot;
		if (snap?.date && !isSameDay(snap.date, calendar.getState('currentDate'))) {
			calendar.emit('navigate', { date: snap.date });
		}
		const events = calendar.getState('events') || [];
		const prev = snap?.eventId && events.find(e => e.id === snap.eventId && !e.extra_data?.storage);
		calendar.selectEvent(prev ? prev.id : null);
	}

	function persistOpenState() {
		if (calendar.getExtensionSetting('remember_open', true)) {
			calendar.setExtensionSetting('panel_open', calendar.isRightPanelOpen());
		}
	}

	function ensureOpen() {
		if (!calendar.isRightPanelOpen()) {
			calendar.showRightPanel();
			persistOpenState();
		}
	}

	// ── Panel actions ─────────────────────────────────────────────────────

	calendar.registerAction('storage.toggle', {
		name: 'Toggle storage panel',
		category: 'Storage',
		zone: ['global'],
		defaults: ['s'],
		handler: () => {
			const wasInStorage = calendar.getState('activeZone') === 'storageArea';
			calendar.toggleRightPanel();
			persistOpenState();
			if (wasInStorage && !calendar.isRightPanelOpen()) {
				restoreMainViewFocus();
				calendar.setActiveZone('mainView');
			}
		},
	});

	calendar.registerAction('storage.toggle-focus', {
		name: 'Toggle focus storage/main',
		category: 'Storage',
		zone: ['global'],
		defaults: ['Shift+s'],
		handler: () => {
			if (calendar.getState('activeZone') === 'storageArea') {
				restoreMainViewFocus();
				calendar.setActiveZone('mainView');
				return;
			}
			captureMainViewSnapshot();
			ensureOpen();
			calendar.setActiveZone('storageArea');
			const first = ops.getStorageEventsSorted(ui.getActiveTabId())[0];
			if (first) calendar.selectEvent(first.id);
		},
	});

	calendar.registerAction('storage.move-to', {
		name: 'Move selected event to storage',
		category: 'Storage',
		zone: ['mainView'],
		defaults: ['Ctrl+Shift+s'],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel || sel.extra_data?.storage) return;
			ensureOpen();
			const allEvents = calendar.getState('events') || [];
			const ids = new Set(calendar.getMultiSelectedIds());
			for (const id of [...ids]) {
				const ev = allEvents.find(e => e.id === id);
				if (ev?.group_event_id) {
					for (const sib of allEvents) {
						if (sib.group_event_id === ev.group_event_id) ids.add(sib.id);
					}
				}
			}
			calendar.beginUndoGroup('Move to storage');
			try {
				for (const id of ids) {
					const event = allEvents.find(e => e.id === id);
					if (event && !event.extra_data?.storage) await ops.moveToStorage(event.id, ui.getActiveTabId());
				}
			} finally {
				calendar.endUndoGroup();
			}
		},
	});

	calendar.registerAction('storage.move-from', {
		name: 'Move selected event from storage to selected day',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: ['Ctrl+Shift+s'],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel?.extra_data?.storage) return;
			const selectedDay = calendar.getState('currentDate');
			const allEvents = calendar.getState('events') || [];
			const ids = new Set(calendar.getMultiSelectedIds());
			for (const id of [...ids]) {
				const ev = allEvents.find(e => e.id === id);
				if (ev?.group_event_id) {
					for (const sib of allEvents) {
						if (sib.group_event_id === ev.group_event_id) ids.add(sib.id);
					}
				}
			}
			calendar.beginUndoGroup('Restore from storage');
			try {
				for (const id of ids) {
					const event = allEvents.find(e => e.id === id);
					if (event?.extra_data?.storage) await ops.moveFromStorageToDay(event.id, selectedDay, 0);
				}
			} finally {
				calendar.endUndoGroup();
			}
		},
	});

	calendar.registerAction('storage.focus', {
		name: 'Focus storage panel',
		category: 'Storage',
		zone: ['global'],
		defaults: [],
		handler: () => {
			ensureOpen();
			calendar.setActiveZone('storageArea');
			const first = ops.getStorageEventsSorted(ui.getActiveTabId())[0];
			if (first) calendar.selectEvent(first.id);
		},
	});

	calendar.registerAction('storage.focus-back', {
		name: 'Focus main view',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: () => {
			restoreMainViewFocus();
			calendar.setActiveZone('mainView');
		},
	});

	calendar.registerAction('storage.clear', {
		name: 'Clear events in selected storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: () => ops.clearStorage(ui.getActiveTabId(), ui.getActiveTab().name),
	});

	// ── Tab actions ────────────────────────────────────────────────────────

	calendar.registerAction('storage.prev-tab', {
		name: 'Goto previous storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: ['Ctrl+ArrowLeft', 'Ctrl+h'],
		handler: () => {
			const allTabs = ui.tabs();
			const idx = allTabs.findIndex(t => t.id === ui.getActiveTabId());
			if (idx > 0) ui.switchTab(allTabs[idx - 1].id);
		},
	});

	calendar.registerAction('storage.next-tab', {
		name: 'Goto next storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: ['Ctrl+ArrowRight', 'Ctrl+l'],
		handler: () => {
			const allTabs = ui.tabs();
			const idx = allTabs.findIndex(t => t.id === ui.getActiveTabId());
			if (idx < allTabs.length - 1) ui.switchTab(allTabs[idx + 1].id);
		},
	});

	calendar.registerAction('storage.cycle-next-tab', {
		name: 'Cycle to next storage tab',
		category: 'Storage',
		zone: 'global',
		defaults: ['Ctrl+Tab'],
		handler: () => {
			const allTabs = ui.tabs();
			if (allTabs.length < 2) return;
			const idx = allTabs.findIndex(t => t.id === ui.getActiveTabId());
			const select = calendar.getState('activeZone') === 'storageArea';
			ui.switchTab(allTabs[(idx + 1) % allTabs.length].id, { select });
		},
	});

	calendar.registerAction('storage.cycle-prev-tab', {
		name: 'Cycle to previous storage tab',
		category: 'Storage',
		zone: 'global',
		defaults: ['Ctrl+Shift+Tab'],
		handler: () => {
			const allTabs = ui.tabs();
			if (allTabs.length < 2) return;
			const idx = allTabs.findIndex(t => t.id === ui.getActiveTabId());
			const select = calendar.getState('activeZone') === 'storageArea';
			ui.switchTab(allTabs[(idx - 1 + allTabs.length) % allTabs.length].id, { select });
		},
	});

	calendar.registerAction('storage.move-to-next-tab', {
		name: 'Move selected event to next storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: ['Shift+ArrowRight', 'Shift+l'],
		handler: async () => {
			const allTabs = ui.tabs();
			const idx = allTabs.findIndex(t => t.id === ui.getActiveTabId());
			if (idx >= allTabs.length - 1) return;
			const targetTabId = allTabs[idx + 1].id;
			await calendar.forEachSelected(async (event) => {
				if (!event.extra_data?.storage) return;
				const existing = event.extra_data ?? {};
				await calendar.updateEvent(event.id, {
					extra_data: { ...existing, storage_day: targetTabId },
				});
			}, 'Move to next storage tab');
		},
	});

	calendar.registerAction('storage.move-to-prev-tab', {
		name: 'Move selected event to previous storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: ['Shift+ArrowLeft', 'Shift+h'],
		handler: async () => {
			const allTabs = ui.tabs();
			const idx = allTabs.findIndex(t => t.id === ui.getActiveTabId());
			if (idx <= 0) return;
			const targetTabId = allTabs[idx - 1].id;
			await calendar.forEachSelected(async (event) => {
				if (!event.extra_data?.storage) return;
				const existing = event.extra_data ?? {};
				await calendar.updateEvent(event.id, {
					extra_data: { ...existing, storage_day: targetTabId },
				});
			}, 'Move to previous storage tab');
		},
	});

	calendar.registerAction('storage.new-tab', {
		name: 'Create storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: () => ui.promptAndAddTab(),
	});

	calendar.registerAction('storage.rename-tab', {
		name: 'Rename selected storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: () => ui.handleRenameTab(ui.getActiveTabId()),
	});

	calendar.registerAction('storage.copy-to-tab', {
		name: 'Copy selected event to another storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel?.extra_data?.storage) return;
			const targetTabId = await ui.promptTab('Copy event to tab', sel.extra_data.storage_day);
			if (targetTabId == null) return;
			const ids = [...calendar.getMultiSelectedIds()];
			calendar.beginUndoGroup(`Copy ${ids.length} event(s) to tab`);
			try {
				for (const id of ids) {
					await ops.copyEventToTab(id, targetTabId);
				}
			} finally {
				calendar.endUndoGroup();
			}
			await calendar.reloadData();
		},
	});

	calendar.registerAction('storage.move-to-tab', {
		name: 'Move selected event to another storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel?.extra_data?.storage) return;
			const targetTabId = await ui.promptTab('Move event to tab', sel.extra_data.storage_day);
			if (targetTabId == null) return;
			const ids = [...calendar.getMultiSelectedIds()];
			calendar.beginUndoGroup(`Move ${ids.length} event(s) to tab`);
			try {
				for (const id of ids) {
					await ops.moveEventToTab(id, targetTabId);
				}
			} finally {
				calendar.endUndoGroup();
			}
			await calendar.reloadData();
		},
	});

	calendar.registerAction('storage.copy-event-to-storage', {
		name: 'Copy selected event to storage tab',
		category: 'Storage',
		zone: ['mainView'],
		defaults: [],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel || sel.extra_data?.storage) return;
			const targetTabId = await ui.promptTab('Copy event to storage', -1);
			if (targetTabId == null) return;
			ensureOpen();
			const ids = [...calendar.getMultiSelectedIds()];
			calendar.beginUndoGroup(`Copy ${ids.length} event(s) to storage`);
			try {
				for (const id of ids) {
					await ops.copyToStorage(id, targetTabId);
				}
			} finally {
				calendar.endUndoGroup();
			}
			await calendar.reloadData();
		},
	});

	calendar.registerAction('storage.move-event-to-storage', {
		name: 'Move selected event to storage tab',
		category: 'Storage',
		zone: ['mainView'],
		defaults: [],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel || sel.extra_data?.storage) return;
			const targetTabId = await ui.promptTab('Move event to storage', -1);
			if (targetTabId == null) return;
			ensureOpen();
			const ids = [...calendar.getMultiSelectedIds()];
			calendar.beginUndoGroup(`Move ${ids.length} event(s) to storage`);
			try {
				for (const id of ids) {
					await ops.moveToStorage(id, targetTabId);
				}
			} finally {
				calendar.endUndoGroup();
			}
		},
	});

	calendar.registerAction('storage.delete-tab', {
		name: 'Delete selected storage tab',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: () => ui.handleDeleteTab(ui.getActiveTabId()),
	});

	calendar.registerAction('storage.tab-menu', {
		name: 'Open selected storage tab menu',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: () => {
			const tabBtn = ui.tabBar.querySelector(`.storage-tab[data-tab-id="${ui.getActiveTabId()}"]`);
			if (!tabBtn) return;
			const rect = tabBtn.getBoundingClientRect();
			ui.showTabContextMenu(rect.left, rect.bottom, ui.getActiveTabId());
		},
	});

	// ── Storage-local navigation ──────────────────────────────────────────

	calendar.registerAction('storage.next-event', {
		name: 'Select next event in storage',
		category: 'Storage',
		zone: ['storageArea'],
		mirrorOf: 'event.next',
		defaults: [],
		handler: () => {
			const events = ops.getStorageEventsSorted(ui.getActiveTabId());
			if (events.length === 0) return;
			const currentId = calendar.getState('selectedEventId');
			const idx = events.findIndex(e => e.id === currentId);
			if (idx < events.length - 1) calendar.selectEvent(events[idx + 1].id);
		},
	});

	calendar.registerAction('storage.prev-event', {
		name: 'Select previous event in storage',
		category: 'Storage',
		zone: ['storageArea'],
		mirrorOf: 'event.prev',
		defaults: [],
		handler: () => {
			const events = ops.getStorageEventsSorted(ui.getActiveTabId());
			if (events.length === 0) return;
			const currentId = calendar.getState('selectedEventId');
			const idx = events.findIndex(e => e.id === currentId);
			if (idx > 0) calendar.selectEvent(events[idx - 1].id);
		},
	});

	calendar.registerAction('storage.goto-today', {
		name: 'Goto today (from storage)',
		category: 'Storage',
		zone: ['storageArea'],
		mirrorOf: 'nav.today',
		defaults: [],
		handler: () => {
			restoreMainViewFocus();
			calendar.setActiveZone('mainView');
			calendar.fireAction('nav.today');
		},
	});

	// ── Event provider for zone-aware sorted-event queries ───────────────
	calendar.registerEventProvider('storageArea', () => ops.getStorageEventsSorted(ui.getActiveTabId()));

	// ── Extend core actions into storageArea zone ────────────────────────
	// Core extensions register their actions with zone: ['mainView']. The storage
	// extension adds 'storageArea' so they fire here too — without core depending
	// on storage. See design/plan_interaction_zones.md § "Design flaw".

	const extendToStorage = [
		// event_ops
		'event.edit', 'event.delete', 'event.duplicate', 'event.copy-to-date',
		'event.move-to-date', 'event.mass-edit',
		'event.group', 'event.ungroup',
		// create actions (storage context mechanism auto-tags new events as storage)
		'event.create', 'event.create-today', 'event.create-tomorrow',
		'event.create-after', 'event.create-before',
		// event_navigation
		'event.deselect',
		// clipboard
		'event.copy', 'event.cut', 'event.paste',
		'event.copy-calendar', 'event.cut-calendar', 'event.paste-calendar',
		// quick_edit (14 of 16 — move-next-day and move-prev-day are excluded because
		// Shift+Arrow Left/Right is used for storage.move-to-prev/next-tab in this zone)
		'event.move-later', 'event.move-earlier', 'event.extend-end', 'event.shrink-end',
		'event.extend-start', 'event.shrink-start',
		'event.move-next-period', 'event.move-prev-period',
		'event.move-later-5', 'event.move-earlier-5', 'event.extend-end-5', 'event.shrink-end-5',
		'event.extend-start-5', 'event.shrink-start-5',
		// toggles
		'event.toggle-break', 'event.toggle-allday',
		'event.toggle-uncertain', 'event.toggle-background',
		// context menu
		'event.context-menu',
	];
	for (const id of extendToStorage) calendar.addActionZone(id, 'storageArea');

	// Keep activeZone in sync when a storage event is selected via click/search
	// (not via toggle-focus action).
	calendar.subscribe('selectedEventId', () => {
		const sel = calendar.getSelectedEvent();
		if (sel?.extra_data?.storage) {
			calendar.setActiveZone('storageArea');
		}
	});
}
