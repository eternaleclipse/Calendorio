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
import { createNavigableList } from '../../components/navigable-list.js';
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
		const selectedDay = calendar.getState('currentDate');
		const dayAfter = addDays(selectedDay, 1);

		const children = [
			{ label: 'Copy to selected day', action: () => ops.copyStorageToDate(tabId, selectedDay) },
			{ label: 'Copy to day after selected', action: () => ops.copyStorageToDate(tabId, dayAfter) },
			{ label: 'Copy to Another Date\u2026', action: async () => {
				const target = await promptDate(`Copy "${name}" to date`, selectedDay);
				if (target) await ops.copyStorageToDate(tabId, target);
			}},
			'separator',
			{ label: 'Move to selected day', action: () => ops.moveStorageToDate(tabId, selectedDay) },
			{ label: 'Move to day after selected', action: () => ops.moveStorageToDate(tabId, dayAfter) },
			{ label: 'Move to Another Date\u2026', action: async () => {
				const target = await promptDate(`Move "${name}" to date`, selectedDay);
				if (target) await ops.moveStorageToDate(tabId, target);
			}},
		];

		if (tabs.length >= 2) {
			children.push('separator');
			children.push({ label: 'Copy to Tab\u2026', action: async () => {
				const targetTabId = await promptTab(`Copy "${name}" to tab`, tabId);
				if (targetTabId != null) await ops.copyStorageToTab(tabId, targetTabId);
			}});
			children.push({ label: 'Move to Tab\u2026', action: async () => {
				const targetTabId = await promptTab(`Move "${name}" to tab`, tabId);
				if (targetTabId != null) await ops.moveStorageToTab(tabId, targetTabId);
			}});
		}

		items.push({ label: `Copy / Move "${name}"\u2026`, children });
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

	// ── Tab picker dialog ─────────────────────────────────────────────────

	function promptTab(title, excludeTabId) {
		const available = tabs.filter(t => t.id !== excludeTabId);

		const d = makeDialog();
		const h = document.createElement('h3');
		h.textContent = title;

		const list = el('div', { class: 'prompt-tab-list' });
		const allChoices = [];

		const items = available.map(t => {
			const count = ops.getStorageEvents(t.id).length;
			const item = el('button', {
				class: 'prompt-tab-item',
				textContent: `${t.name} (${count})`,
			});
			allChoices.push({ type: 'existing', tabId: t.id });
			return item;
		});

		const newTabItem = el('button', {
			class: 'prompt-tab-item prompt-tab-new',
			textContent: '+ New tab\u2026',
		});
		items.push(newTabItem);
		allChoices.push({ type: 'new' });

		for (const item of items) list.appendChild(item);

		const row = el('div', { class: 'prompt-actions' });
		const cancel = document.createElement('button');
		cancel.textContent = 'Cancel';
		cancel.className = 'btn';

		return new Promise(resolve => {
			let navList;
			const finish = (v) => { navList?.destroy(); d.close(); resolve(v); };

			async function handleSelect(idx) {
				const choice = allChoices[idx];
				if (!choice) return;
				if (choice.type === 'existing') {
					finish(choice.tabId);
				} else {
					navList?.destroy();
					d.close();
					const id = nextTabId();
					const nameResult = await promptNewTabName();
					if (!nameResult) { resolve(null); return; }
					tabs.push({ id, name: nameResult });
					await saveTabs();
					renderTabBar();
					resolve(id);
				}
			}

			navList = createNavigableList({
				scope: d.el,
				focusClass: 'focused',
				scrollIntoView: true,
				wrap: calendar.getSettings('menu_wrap_navigation'),
				onSelect: handleSelect,
				onCancel: () => finish(null),
			});
			navList.setItems(items);
			navList.setFocused(0);

			for (let i = 0; i < items.length; i++) {
				const idx = i;
				items[i].addEventListener('click', () => handleSelect(idx));
			}

			cancel.addEventListener('click', () => finish(null));

			row.appendChild(cancel);
			d.el.appendChild(h);
			d.el.appendChild(list);
			d.el.appendChild(row);
			d.open();
		});
	}

	function promptNewTabName() {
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

		return new Promise(resolve => {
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
		promptTab,
		handleRenameTab,
		handleDeleteTab,
		showTabContextMenu,
	};
}
