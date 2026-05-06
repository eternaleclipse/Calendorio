/**
 * storage_area keyboard actions and key interceptor.
 *
 * Registers all storage-related keyboard actions and the context-sensitive
 * key interceptor that activates when a storage event is selected.
 */

export function registerStorageActions(calendar, ops, ui) {

	// ── Helpers ────────────────────────────────────────────────────────────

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
		handler: () => { calendar.toggleRightPanel(); persistOpenState(); },
	});

	calendar.registerAction('storage.toggle-focus', {
		name: 'Toggle focus storage/main',
		category: 'Storage',
		zone: ['global'],
		defaults: ['Shift+s'],
		handler: () => {
			const sel = calendar.getSelectedEvent();
			if (sel?.extra_data?.storage) {
				calendar.selectEvent(null);
				calendar.setActiveZone('mainView');
				return;
			}
			ensureOpen();
			const first = ops.getStorageEvents(ui.getActiveTabId())[0];
			if (first) {
				calendar.selectEvent(first.id);
				calendar.setActiveZone('storageArea');
			}
		},
	});

	calendar.registerAction('storage.smart-move', {
		name: 'Move selected event to/from storage',
		category: 'Storage',
		zone: ['mainView', 'storageArea'],
		defaults: [],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel) return;
			if (sel.extra_data?.storage) {
				await calendar.forEachSelected(async (event) => {
					if (event.extra_data?.storage) await ops.restoreFromStorage(event.id);
				}, 'Restore from storage');
			} else {
				ensureOpen();
				await calendar.forEachSelected(async (event) => {
					if (!event.extra_data?.storage) await ops.moveToStorage(event.id, ui.getActiveTabId());
				}, 'Move to storage');
			}
		},
	});

	calendar.registerAction('storage.smart-move-to-day', {
		name: 'Move selected event to/from storage (to selected day)',
		category: 'Storage',
		zone: ['mainView', 'storageArea'],
		defaults: ['Ctrl+Shift+s'],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel) return;
			if (sel.extra_data?.storage) {
				const selectedDay = calendar.getState('currentDate');
				await calendar.forEachSelected(async (event) => {
					if (event.extra_data?.storage) await ops.moveFromStorageToDay(event.id, selectedDay, 0);
				}, 'Restore from storage to selected day');
			} else {
				ensureOpen();
				await calendar.forEachSelected(async (event) => {
					if (!event.extra_data?.storage) await ops.moveToStorage(event.id, ui.getActiveTabId());
				}, 'Move to storage');
			}
		},
	});

	calendar.registerAction('storage.move-to', {
		name: 'Move selected event to storage',
		category: 'Storage',
		zone: ['mainView'],
		defaults: [],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel || sel.extra_data?.storage) return;
			ensureOpen();
			await calendar.forEachSelected(async (event) => {
				if (!event.extra_data?.storage) await ops.moveToStorage(event.id, ui.getActiveTabId());
			}, 'Move to storage');
		},
	});

	calendar.registerAction('storage.move-from', {
		name: 'Move selected event from storage',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: async () => {
			const sel = calendar.getSelectedEvent();
			if (!sel?.extra_data?.storage) return;
			await calendar.forEachSelected(async (event) => {
				if (event.extra_data?.storage) await ops.restoreFromStorage(event.id);
			}, 'Restore from storage');
		},
	});

	calendar.registerAction('storage.focus', {
		name: 'Focus storage panel',
		category: 'Storage',
		zone: ['global'],
		defaults: [],
		handler: () => {
			ensureOpen();
			const first = ops.getStorageEvents(ui.getActiveTabId())[0];
			if (first) {
				calendar.selectEvent(first.id);
				calendar.setActiveZone('storageArea');
			}
		},
	});

	calendar.registerAction('storage.focus-back', {
		name: 'Focus main view',
		category: 'Storage',
		zone: ['storageArea'],
		defaults: [],
		handler: () => {
			const sel = calendar.getSelectedEvent();
			if (sel?.extra_data?.storage) calendar.selectEvent(null);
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
			const events = ops.getStorageEvents(ui.getActiveTabId());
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
			const events = ops.getStorageEvents(ui.getActiveTabId());
			if (events.length === 0) return;
			const currentId = calendar.getState('selectedEventId');
			const idx = events.findIndex(e => e.id === currentId);
			if (idx > 0) calendar.selectEvent(events[idx - 1].id);
		},
	});

	calendar.registerAction('search.scope-storage', {
		name: 'Toggle Storage search scope',
		category: 'Search',
		zone: ['sidebar/searchPanel'],
		defaults: ['Alt+Shift+o'],
		handler: () => {
			const scopeCheckbox = document.querySelector('#scope-storage');
			if (scopeCheckbox) {
				scopeCheckbox.checked = !scopeCheckbox.checked;
				scopeCheckbox.dispatchEvent(new Event('change'));
			}
		},
	});

	// ── Extend core actions into storageArea zone ────────────────────────
	// Core extensions register their actions with zone: ['mainView']. The storage
	// extension adds 'storageArea' so they fire here too — without core depending
	// on storage. See design/plan_interaction_zones.md § "Design flaw".

	const extendToStorage = [
		// event_ops
		'event.edit', 'event.delete', 'event.duplicate', 'event.copy-to-date',
		'event.move-to-date', 'event.mass-edit',
		// event_navigation
		'event.deselect',
		// clipboard
		'event.copy', 'event.cut', 'event.paste',
		'event.copy-calendar', 'event.cut-calendar', 'event.paste-calendar',
		// quick_edit (all 16)
		'event.move-later', 'event.move-earlier', 'event.extend-end', 'event.shrink-end',
		'event.extend-start', 'event.shrink-start', 'event.move-next-day', 'event.move-prev-day',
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
