/**
 * storage_area UI — tab bar, day column, context menus, tab dialogs.
 *
 * createStorageUI() returns a UI controller with the panel DOM element
 * and methods for tab switching, refresh, etc.
 */

import { el, clearChildren } from '../../util/dom.js';
import { addDays, toDateISO } from '../../util/date.js';
import { createDayColumn } from '../../components/day-column.js';
import { makeDialog, promptDate } from '../../util/copy-helpers.js';
import { STORAGE_REFERENCE_DATE } from './ops.js';

export function createStorageUI(calendar, ops) {

	// ── Tab state ─────────────────────────────────────────────────────────

	const TABS_FILE = 'storage_tabs.json';

	let tabs = loadTabs();
	let activeTabId = calendar.getExtensionSetting('remember_active_tab', true)
		? (calendar.getExtensionSetting('active_tab_id', tabs[0].id))
		: tabs[0].id;
	if (!tabs.find(t => t.id === activeTabId)) activeTabId = tabs[0].id;

	function loadTabs() {
		const data = calendar.readDataFile(TABS_FILE);
		return data?.tabs ?? [{ id: 0, name: 'Storage' }];
	}

	async function saveTabs() {
		await calendar.writeDataFile(TABS_FILE, { tabs });
	}

	function nextTabId() { return Math.max(...tabs.map(t => t.id)) + 1; }
	function getActiveTab() { return tabs.find(t => t.id === activeTabId); }

	function persistActiveTab() {
		if (calendar.getExtensionSetting('remember_active_tab', true)) {
			calendar.setExtensionSetting('active_tab_id', activeTabId);
		}
	}

	// ── Reference date & provider ─────────────────────────────────────────

	const referenceDate = STORAGE_REFERENCE_DATE;
	let currentProvider = ops.makeEventsProvider(activeTabId, referenceDate);

	// ── Tab bar ───────────────────────────────────────────────────────────

	const tabBar = el('div', { class: 'storage-tab-bar' });
	const countBadge = el('span', { class: 'storage-count' });
	const clearBtn = el('button', {
		class: 'btn storage-clear-btn',
		textContent: 'Clear',
		title: 'Clear events in active tab',
		onClick: () => ops.clearStorage(activeTabId, getActiveTab().name),
	});

	const header = el('div', { class: 'storage-panel-header' }, [tabBar, countBadge, clearBtn]);
	header.addEventListener('contextmenu', (e) => {
		if (e.target.closest('.storage-tab') || e.target.closest('.storage-tab-add')) return;
		e.preventDefault();
		e.stopPropagation();
		showCopyMoveMenu(e.clientX, e.clientY);
	});

	function renderTabBar() {
		clearChildren(tabBar);
		for (const tab of tabs) {
			const count = ops.getStorageEvents(tab.id).length;
			const badge = count > 0 ? ` (${count})` : '';
			const tabBtn = el('button', {
				class: 'storage-tab' + (tab.id === activeTabId ? ' active' : ''),
				textContent: tab.name + badge,
				title: tab.name,
				dataset: { tabId: String(tab.id) },
			});
			tabBtn.addEventListener('click', () => switchTab(tab.id));
			tabBtn.addEventListener('auxclick', (e) => {
				if (e.button === 1 && tabs.length > 1) {
					e.preventDefault();
					handleDeleteTab(tab.id);
				}
			});
			tabBtn.addEventListener('contextmenu', (e) => {
				e.preventDefault();
				e.stopPropagation();
				showTabContextMenu(e.clientX, e.clientY, tab.id);
			});
			tabBar.appendChild(tabBtn);
		}
		const addBtn = el('button', {
			class: 'storage-tab-add',
			textContent: '+',
			title: 'New tab',
		});
		addBtn.addEventListener('click', () => promptAndAddTab());
		tabBar.appendChild(addBtn);
	}

	// ── Context menus ─────────────────────────────────────────────────────

	function showTabContextMenu(x, y, tabId) {
		const items = [
			{ label: 'Rename', action: () => handleRenameTab(tabId) },
		];
		if (tabs.length > 1) {
			const evtCount = ops.getStorageEvents(tabId).length;
			items.push({
				label: evtCount > 0 ? `Delete tab (${evtCount} events)` : 'Delete tab',
				danger: true,
				action: () => handleDeleteTab(tabId),
			});
		}
		items.push('separator');
		addCopyMoveItems(items, tabId);
		calendar.showContextMenu(x, y, items);
	}

	function showCopyMoveMenu(x, y) {
		const items = [];
		addCopyMoveItems(items, activeTabId);
		if (items.length > 0) calendar.showContextMenu(x, y, items);
	}

	function addCopyMoveItems(items, tabId) {
		const tab = tabs.find(t => t.id === tabId);
		const name = tab?.name || 'Storage';
		const today = new Date(); today.setHours(0, 0, 0, 0);
		const tomorrow = addDays(today, 1);

		items.push({ label: `Copy / Move "${name}"\u2026`, children: [
			{ label: 'Copy to Today', action: () => ops.copyStorageToDate(tabId, today) },
			{ label: 'Copy to Tomorrow', action: () => ops.copyStorageToDate(tabId, tomorrow) },
			{ label: 'Copy to Another Date\u2026', action: async () => {
				const target = await promptDate(`Copy "${name}" to date`, today);
				if (target) await ops.copyStorageToDate(tabId, target);
			}},
			'separator',
			{ label: 'Move to Today', action: () => ops.moveStorageToDate(tabId, today) },
			{ label: 'Move to Tomorrow', action: () => ops.moveStorageToDate(tabId, tomorrow) },
			{ label: 'Move to Another Date\u2026', action: async () => {
				const target = await promptDate(`Move "${name}" to date`, today);
				if (target) await ops.moveStorageToDate(tabId, target);
			}},
		]});
	}

	// ── Tab management dialogs ────────────────────────────────────────────

	async function promptAndAddTab() {
		const d = makeDialog();
		const h = document.createElement('h3');
		h.textContent = 'New storage tab';
		const input = document.createElement('input');
		input.type = 'text';
		input.className = 'input prompt-input';
		input.placeholder = 'Tab name';
		const row = document.createElement('div');
		row.className = 'prompt-actions';
		const cancel = document.createElement('button');
		cancel.textContent = 'Cancel';
		cancel.className = 'btn';
		const ok = document.createElement('button');
		ok.textContent = 'Create';
		ok.className = 'btn btn-primary';

		const result = await new Promise(resolve => {
			const finish = (v) => { d.close(); resolve(v); };
			cancel.addEventListener('click', () => finish(null));
			ok.addEventListener('click', () => {
				const v = input.value.trim();
				if (!v) return;
				finish(v);
			});
			input.addEventListener('keydown', e => {
				if (e.key === 'Enter') ok.click();
				if (e.key === 'Escape') cancel.click();
			});
			row.appendChild(cancel);
			row.appendChild(ok);
			d.el.appendChild(h);
			d.el.appendChild(input);
			d.el.appendChild(row);
			d.open();
			input.focus();
		});

		if (!result) return;
		const id = nextTabId();
		tabs.push({ id, name: result });
		await saveTabs();
		switchTab(id);
	}

	async function handleRenameTab(tabId) {
		const tab = tabs.find(t => t.id === tabId);
		if (!tab) return;

		const d = makeDialog();
		const h = document.createElement('h3');
		h.textContent = 'Rename tab';
		const input = document.createElement('input');
		input.type = 'text';
		input.className = 'input prompt-input';
		input.value = tab.name;
		const row = document.createElement('div');
		row.className = 'prompt-actions';
		const cancel = document.createElement('button');
		cancel.textContent = 'Cancel';
		cancel.className = 'btn';
		const ok = document.createElement('button');
		ok.textContent = 'Rename';
		ok.className = 'btn btn-primary';

		const result = await new Promise(resolve => {
			const finish = (v) => { d.close(); resolve(v); };
			cancel.addEventListener('click', () => finish(null));
			ok.addEventListener('click', () => {
				const v = input.value.trim();
				if (!v) return;
				finish(v);
			});
			input.addEventListener('keydown', e => {
				if (e.key === 'Enter') ok.click();
				if (e.key === 'Escape') cancel.click();
			});
			row.appendChild(cancel);
			row.appendChild(ok);
			d.el.appendChild(h);
			d.el.appendChild(input);
			d.el.appendChild(row);
			d.open();
			input.select();
		});

		if (!result || result === tab.name) return;
		tab.name = result;
		await saveTabs();
		renderTabBar();
	}

	async function handleDeleteTab(tabId) {
		if (tabs.length <= 1) return;
		const tab = tabs.find(t => t.id === tabId);
		if (!tab) return;

		const evtCount = ops.getStorageEvents(tabId).length;
		if (calendar.getExtensionSetting('confirm_delete_tab', true)) {
			const msg = evtCount > 0
				? `Delete tab "${tab.name}" and its ${evtCount} event(s)?`
				: `Delete tab "${tab.name}"?`;
			if (!confirm(msg)) return;
		}
		if (evtCount > 0) {
			calendar.beginUndoGroup(`Delete storage tab "${tab.name}" (${evtCount} events)`);
			for (const ev of ops.getStorageEvents(tabId)) {
				await calendar.deleteEvent(ev.id);
			}
			calendar.endUndoGroup();
		}

		tabs = tabs.filter(t => t.id !== tabId);
		await saveTabs();

		if (activeTabId === tabId) {
			switchTab(tabs[0].id);
		} else {
			renderTabBar();
		}
		calendar.reloadData();
	}

	// ── Tab switching ─────────────────────────────────────────────────────

	function switchTab(tabId, { select = true } = {}) {
		if (!tabs.find(t => t.id === tabId)) return;
		activeTabId = tabId;
		currentProvider = ops.makeEventsProvider(tabId, referenceDate);
		storageCol.column.dataset.storageDay = String(tabId);
		storageCol.update();
		renderTabBar();
		updateCountBadge();
		persistActiveTab();
		if (select) {
			const first = ops.getStorageEventsSorted(tabId)[0];
			if (first) calendar.selectEvent(first.id);
		}
	}

	// ── Day column ────────────────────────────────────────────────────────

	const wrapper = el('div', { class: 'storage-panel' });
	const columnContainer = el('div', { class: 'storage-column-container' });
	wrapper.appendChild(header);
	wrapper.appendChild(columnContainer);

	const storageCol = createDayColumn(referenceDate, {
		onEventClick: (event) => {
			const baseEvent = (calendar.getState('events') || []).find(e => e.id === event.id) || event;
			calendar.selectEvent(baseEvent.id);
			calendar.showEventDialog(baseEvent, {}, () => calendar.reloadData());
		},
		onSlotClick: (_day, minutes) => {
			const start = new Date(referenceDate);
			start.setHours(0, 0, 0, 0);
			start.setMinutes(minutes);
			calendar.selectEvent(null);
			calendar.showEventDialog(null, {
				start,
				extra_data: { storage: true, storage_day: activeTabId },
			}, () => calendar.reloadData());
		},
		onAllDayClick: () => {
			const start = new Date(referenceDate);
			start.setHours(0, 0, 0, 0);
			calendar.selectEvent(null);
			calendar.showEventDialog(null, {
				start, all_day: true,
				extra_data: { storage: true, storage_day: activeTabId },
			}, () => calendar.reloadData());
		},
	}, {
		eventsProvider: () => currentProvider(),
	});

	storageCol.column.dataset.storageDay = String(activeTabId);
	columnContainer.appendChild(storageCol.allDayCell);
	columnContainer.appendChild(storageCol.column);

	function updateCountBadge() {
		const count = ops.getStorageEvents(activeTabId).length;
		countBadge.textContent = count > 0 ? `(${count})` : '';
	}

	function refresh() {
		storageCol.update();
		renderTabBar();
		updateCountBadge();
	}

	// Initial render
	renderTabBar();
	updateCountBadge();

	// ── Scroll sync ───────────────────────────────────────────────────────

	const mainContainer = document.getElementById('calendar-container');
	let syncing = false;

	function syncScroll(source, target) {
		if (syncing) return;
		syncing = true;
		target.scrollTop = source.scrollTop;
		syncing = false;
	}

	if (mainContainer) {
		mainContainer.addEventListener('scroll', () => syncScroll(mainContainer, columnContainer));
		columnContainer.addEventListener('scroll', () => syncScroll(columnContainer, mainContainer));
	}

	// ── Public API ────────────────────────────────────────────────────────

	return {
		wrapper,
		tabBar,
		tabs: () => tabs,
		getActiveTabId: () => activeTabId,
		getActiveTab,
		switchTab,
		refresh,
		promptAndAddTab,
		handleRenameTab,
		handleDeleteTab,
		showTabContextMenu,
	};
}
