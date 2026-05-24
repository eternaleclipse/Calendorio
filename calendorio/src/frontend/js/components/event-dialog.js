/**
 * Event dialog orchestrator — wires form logic, field builders, and extension hooks.
 *
 * Implementation split:
 *   event-dialog-form.js   — form data init, sync, collection, validation
 *   event-dialog-fields.js — UI field builders, action buttons, hamburger menu
 */

import { el } from '../util/dom.js';
import { toLocalISO } from '../util/date.js';
import { openModal } from './modal.js';
import { showContextMenu } from './context-menu.js';
import { createColorPicker } from './color-picker.js';
import { getContrastColor } from '../util/color.js';
import { buildRecurrenceUI } from './recurrence-ui.js';
import { LOCAL_CALENDAR_ID } from '../consts.js';
import { get, getSettings } from '../state.js';
import { resolveCalendarDuration } from '../util/calendar-resolvers.js';
import { updateEvent } from '../storage.js';
import { bus } from '../util/event-bus.js';
import { selectEvent } from '../core/selection.js';

import { buildFormData, syncFormDataFromInputs, syncRecurrenceFromInputs,
         snapshotForm, getDefinedBy, collectFormValues, validateFormValues } from './event-dialog-form.js';
import { buildTimeFields, buildTogglesSection, buildActions,
         buildHamburgerItems, insertExtensionFields, makeRadio } from './event-dialog-fields.js';

/**
 * Show the event create/edit dialog.
 *
 * @param {Object|null} event - existing event to edit, or null for new
 * @param {Object} defaults - { start, end, all_day } defaults for new events
 * @param {Function} onDone - called after save/delete to refresh the view
 */
export function showEventDialog(event, defaults = {}, onDone) {
	const isNew = !event;
	const calendars = get('calendars');
	const formData = buildFormData(event, defaults, calendars);

	const { modal, body, close, tryClose } = openModal({
		title: isNew ? 'New Event' : 'Edit Event',
		onBeforeClose() {
			if (hasChanges()) {
				if (!confirm('Discard unsaved changes?')) return false;
			}
		},
	});

	// ── Hamburger menu (edit mode only) ──
	if (!isNew) {
		const hamburgerBtn = el('button', {
			class: 'btn btn-icon',
			title: 'More options',
			textContent: '\u22EE',
			style: { fontSize: '18px', lineHeight: '1', padding: '2px 8px' },
		});
		modal.querySelector('.modal-titlebar')?.appendChild(hamburgerBtn);
		hamburgerBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			syncFormDataFromInputs(modal, formData);
			const items = buildHamburgerItems(event, modal, formData, close, onDone);
			const rect = hamburgerBtn.getBoundingClientRect();
			showContextMenu(rect.left, rect.bottom + 4, items);
		});
	}

	// ── Build all field sections ──

	// 1. Title
	const titleGroup = el('div', { class: 'form-group' }, [
		el('label', { textContent: 'Title' }),
		el('input', { type: 'text', id: 'evt-title', value: formData.title, placeholder: 'Event title', dir: 'auto' }),
	]);

	// 2. Time fields
	const timeRow = el('div', { class: 'form-row', id: 'evt-time-row' });
	buildTimeFields(timeRow, formData.defined_by, formData, isNew ? formData._touched : null);

	// 3. Defined-by radio selector
	const radioGroup = el('div', { class: 'form-group' }, [
		el('label', { textContent: 'Define by' }),
		el('div', { class: 'radio-group' }, [
			makeRadio('defined-by', 'start-end', 'Start + End', formData.defined_by.includes('start') && formData.defined_by.includes('end')),
			makeRadio('defined-by', 'start-duration', 'Start + Duration', formData.defined_by.includes('start') && formData.defined_by.includes('duration')),
			makeRadio('defined-by', 'end-duration', 'End + Duration', formData.defined_by.includes('end') && formData.defined_by.includes('duration')),
		]),
	]);

	// 4. Description
	const descGroup = el('div', { class: 'form-group' }, [
		el('label', { textContent: 'Description' }),
		el('textarea', { id: 'evt-desc', placeholder: 'Notes...', textContent: formData.description, dir: 'auto' }),
	]);

	// 5. Toggle fields. Extensions can contribute their own toggles into the
	// same group via the `eventDialog:buildToggles` bus event — keeping all
	// boolean event fields visually unified (label + keyboard hint, same row
	// style as the core toggles).
	const { group: togglesGroup, inAlldayRowCheck, breakCheck } = buildTogglesSection(formData);
	bus.emit('eventDialog:buildToggles', { event, formData, isNew, group: togglesGroup });

	// 6. Calendar selector
	let calendarGroup = null;
	if (calendars.length > 0) {
		calendarGroup = el('div', { class: 'form-group' }, [
			el('label', { textContent: 'Calendar' }),
			el('select', { id: 'evt-calendar' },
				[...calendars].sort((a, b) => a.sort_order - b.sort_order).map(c => el('option', { value: c.id, textContent: c.path || c.name }))
			),
		]);
		calendarGroup.querySelector('select').value = formData.calendar_id || LOCAL_CALENDAR_ID;
	}

	// 7. Color picker
	let currentCalendar = calendars.find(c => c.id === formData.calendar_id);
	const colorFormGroup = el('div', { class: 'form-group' }, [
		el('label', { textContent: 'Color' }),
	]);
	function rebuildColorPicker() {
		const oldPicker = colorFormGroup.querySelector('.color-picker');
		if (oldPicker) oldPicker.remove();
		colorFormGroup.appendChild(createColorPicker({
			currentColor: formData.color,
			allowInherit: true,
			groupColor: currentCalendar?.default_color || null,
			onChange: (c) => {
				formData.color = c;
				if (isNew) formData._touched?.add('color');
			},
		}));
	}
	rebuildColorPicker();

	// 8. Font color (checkbox + picker, like reminders)
	const fontColorGroup = el('div', { class: 'form-group' }, [
		el('label', { textContent: 'Font color' }),
	]);
	const fontInheritRow = el('div', { class: 'form-check' }, [
		el('input', { type: 'checkbox', id: 'evt-font-color-inherit' }),
		el('label', { for: 'evt-font-color-inherit', textContent: 'Inherit from calendar' }),
	]);
	const fontInheritCheckbox = fontInheritRow.querySelector('input');
	fontInheritCheckbox.checked = formData.font_color === null;
	fontColorGroup.appendChild(fontInheritRow);

	const fontPickerContainer = el('div', { id: 'evt-font-color-picker', style: { marginTop: '8px', display: fontInheritCheckbox.checked ? 'none' : 'block' } });
	fontColorGroup.appendChild(fontPickerContainer);

	function rebuildFontColorPicker() {
		fontPickerContainer.innerHTML = '';
		fontPickerContainer.appendChild(createColorPicker({
			currentColor: formData.font_color,
			allowInherit: false,
			onChange: (c) => {
				formData.font_color = c;
				if (isNew) formData._touched?.add('font_color');
			},
		}));
	}
	if (formData.font_color !== null) rebuildFontColorPicker();

	fontInheritCheckbox.addEventListener('change', () => {
		if (isNew) formData._touched?.add('font_color');
		if (fontInheritCheckbox.checked) {
			formData.font_color = null;
			fontPickerContainer.style.display = 'none';
		} else {
			const bgColor = formData.color || currentCalendar?.default_color || '#4a9eff';
			formData.font_color = getContrastColor(bgColor);
			fontPickerContainer.style.display = 'block';
			rebuildFontColorPicker();
		}
	});

	// 9. Recurrence
	const recurrenceGroup = buildRecurrenceUI(formData);

	// ── Append fields in order ──
	const coreFields = [
		{ id: 'title',       element: titleGroup },
		{ id: 'time',        element: timeRow },
		{ id: 'defined-by',  element: radioGroup },
		{ id: 'description', element: descGroup },
		{ id: 'calendar',    element: calendarGroup },
		{ id: 'toggles',     element: togglesGroup },
		{ id: 'color',       element: colorFormGroup },
		{ id: 'font-color',  element: fontColorGroup },
		{ id: 'recurrence',  element: recurrenceGroup },
	];

	const extFields = [];
	bus.emit('eventDialog:buildFields', { event, formData, isNew, fields: extFields });
	const allFields = insertExtensionFields(coreFields, extFields);
	for (const { element } of allFields) if (element) body.appendChild(element);

	// ── Wire event handlers ──

	for (const radio of modal.querySelectorAll('input[name="defined-by"]')) {
		radio.addEventListener('change', () => {
			if (isNew) formData._touched?.add('time');
			syncFormDataFromInputs(modal, formData);
			buildTimeFields(timeRow, getDefinedBy(modal), formData, isNew ? formData._touched : null);
		});
	}

	const allDayCheckbox = modal.querySelector('#evt-allday');
	function updateAllDayVisibility() {
		const isAllDay = allDayCheckbox.checked;
		timeRow.style.display = isAllDay ? 'none' : '';
		radioGroup.style.display = isAllDay ? 'none' : '';
		inAlldayRowCheck.style.display = isAllDay ? 'none' : '';
		breakCheck.style.display = isAllDay ? 'none' : '';
	}
	allDayCheckbox.addEventListener('change', updateAllDayVisibility);
	updateAllDayVisibility();

	if (isNew) {
		const calendarSelectEl = modal.querySelector('#evt-calendar');
		calendarSelectEl?.addEventListener('change', () => {
			const newCalendarId = calendarSelectEl.value;
			formData.calendar_id = newCalendarId;
			formData._touched?.add('calendar_id');
			currentCalendar = calendars.find(c => c.id === newCalendarId);

			if (!formData._touched?.has('color')) {
				formData.color = null;
				rebuildColorPicker();
			}

			if (!formData._touched?.has('font_color')) {
				formData.font_color = null;
				fontInheritCheckbox.checked = true;
				fontPickerContainer.style.display = 'none';
			}

			if (!formData._touched?.has('time') && !formData._touched?.has('duration')) {
				const newDur = resolveCalendarDuration(newCalendarId);
				formData.duration_minutes = newDur;
				if (formData.start) {
					formData.end = toLocalISO(new Date(new Date(formData.start).getTime() + newDur * 60000));
				}
				syncFormDataFromInputs(modal, formData);
				buildTimeFields(timeRow, getDefinedBy(modal), formData);
			}

			if (!formData._touched?.has('reminders')) {
				formData.reminders = null;
				bus.emit('eventDialog:calendarChanged', { modal, formData, calendarId: newCalendarId });
			}
		});
	}

	// ── Actions ──
	modal.appendChild(buildActions(isNew, event, modal, formData, close, onDone, {
		syncFormDataFromInputs, validateFormValues, selectEvent, updateEvent,
	}));

	// Focus title
	requestAnimationFrame(() => modal.querySelector('#evt-title')?.focus());

	// ── Extension hook: dialog opened ──
	bus.emit('eventDialog:opened', { event, modal, formData, isNew });

	// ── Change detection ──
	syncFormDataFromInputs(modal, formData);
	syncRecurrenceFromInputs(modal, formData);
	const initialSnapshot = snapshotForm(modal, formData);

	function hasChanges() {
		syncFormDataFromInputs(modal, formData);
		syncRecurrenceFromInputs(modal, formData);
		return initialSnapshot !== snapshotForm(modal, formData);
	}
}
