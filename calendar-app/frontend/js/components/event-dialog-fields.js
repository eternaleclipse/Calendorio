/**
 * Event dialog UI field builders — constructs DOM elements for the dialog.
 *
 * Each function builds and returns a DOM subtree. No form data logic here.
 */

import { el, clearChildren } from '../util/dom.js';
import { createTimePicker } from './time-picker.js';
import { getSettings } from '../state.js';
import { LOCAL_CALENDAR_ID } from '../consts.js';
import { deleteEvent, addEvent } from '../storage.js';
import { bus } from '../util/event-bus.js';
import { getShortcuts, formatCombo } from '../keyboard.js';
import { showErrorToast } from '../util/toast.js';
import { collectFormValues } from './event-dialog-form.js';

// ── Small helpers ─────────────────────────────────────────────────────────

export function makeRadio(name, value, label, checked) {
	const input = el('input', { type: 'radio', name, value });
	if (checked) input.checked = true;
	return el('label', {}, [input, ` ${label}`]);
}

function buildCheckbox(id, label, checked) {
	const row = el('div', { class: 'form-check' }, [
		el('input', { type: 'checkbox', id }),
		el('label', { for: id, textContent: label }),
	]);
	row.querySelector('input').checked = checked;
	return row;
}

function buildCheckboxWithHint(id, label, checked, actionId, hint) {
	const row = buildCheckbox(id, label, checked);
	if (hint) row.title = hint;
	if (actionId) {
		const shortcuts = getShortcuts(actionId);
		if (shortcuts.length > 0) {
			row.appendChild(el('span', {
				style: { fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginLeft: '6px', opacity: '0.6' },
				textContent: shortcuts.map(formatCombo).join(', '),
			}));
		}
	}
	return row;
}

// ── Field builders ────────────────────────────────────────────────────────

export function buildTogglesSection(formData) {
	const group = el('div', {
		class: 'form-group',
		style: { borderTop: '1px solid var(--color-border)', paddingTop: '12px', marginTop: '8px' },
	});

	group.appendChild(buildCheckboxWithHint('evt-allday', 'All-day event', formData.all_day, 'event.toggle-allday', 'Event spans full day(s) \u2014 no specific start/end time'));

	const inAlldayRowCheck = buildCheckbox('evt-in-allday-row', 'Show in all-day area', formData.in_allday_row);
	inAlldayRowCheck.title = 'Display this timed event in the all-day area';
	group.appendChild(inAlldayRowCheck);

	const breakCheck = buildCheckboxWithHint('evt-break', 'Break event', formData.is_break, 'event.toggle-break', 'Splits overlapping duration-defined events into segments');
	group.appendChild(breakCheck);

	group.appendChild(buildCheckboxWithHint('evt-uncertain', 'Uncertain / Maybe', formData.uncertain, 'event.toggle-uncertain', 'Wobbly edges \u2014 marks event as tentative'));
	group.appendChild(buildCheckboxWithHint('evt-background', 'Background / Theme', formData.background, 'event.toggle-background', 'Transparent overlay \u2014 decorative event behind others'));

	return { group, inAlldayRowCheck, breakCheck };
}

function buildTimezoneSelect(id, currentValue) {
	const offsetMins = -new Date().getTimezoneOffset();
	const sign = offsetMins >= 0 ? '+' : '-';
	const abs = Math.abs(offsetMins);
	const h = Math.floor(abs / 60);
	const m = abs % 60;
	const offsetStr = m > 0 ? `${sign}${h}:${String(m).padStart(2, '0')}` : `${sign}${h}`;
	const defaultLabel = `(default, UTC${offsetStr})`;

	let tzNames = [];
	try { tzNames = Intl.supportedValuesOf('timeZone'); } catch { /* not supported */ }

	const select = el('select', { id, style: { width: '100%', fontSize: 'var(--font-size-sm)', marginTop: '4px' } },
		[el('option', { value: '', textContent: defaultLabel })].concat(
			tzNames.map(tz => el('option', { value: tz, textContent: tz }))
		)
	);
	select.value = currentValue || '';
	return select;
}

export function buildTimeFields(container, db, formData, touched) {
	clearChildren(container);
	const showTz = getSettings('show_timezone_selector');
	if (db.includes('start')) {
		const startPicker = createTimePicker({
			value: formData.start,
			id: 'evt-start',
			onChange: (val) => { formData.start = val; touched?.add('time'); },
		});
		const group = el('div', { class: 'form-group' }, [el('label', { textContent: 'Start' })]);
		group.appendChild(startPicker);
		if (showTz) group.appendChild(buildTimezoneSelect('evt-start-tz', formData.start_tz));
		container.appendChild(group);
	}
	if (db.includes('end')) {
		const endPicker = createTimePicker({
			value: formData.end,
			id: 'evt-end',
			onChange: (val) => { formData.end = val; touched?.add('time'); },
		});
		const group = el('div', { class: 'form-group' }, [el('label', { textContent: 'End' })]);
		group.appendChild(endPicker);
		if (showTz) group.appendChild(buildTimezoneSelect('evt-end-tz', formData.end_tz));
		container.appendChild(group);
	}
	if (db.includes('duration')) {
		const totalMin = Math.round(formData.duration_minutes || 0);
		const hrs = Math.floor(totalMin / 60);
		const mins = totalMin % 60;
		const durH = el('input', { type: 'number', id: 'evt-dur-h', value: String(hrs), min: '0', style: { width: '60px' } });
		const durM = el('input', { type: 'number', id: 'evt-dur-m', value: String(mins), min: '0', style: { width: '60px' } });
		const markDurationTouched = () => { touched?.add('duration'); };
		durH.addEventListener('input', markDurationTouched);
		durM.addEventListener('input', markDurationTouched);
		durM.addEventListener('keydown', (e) => {
			if (e.key === 'ArrowUp') {
				e.preventDefault();
				touched?.add('duration');
				const cur = parseInt(durM.value) || 0;
				if (cur >= 59) {
					durM.value = '0';
					durH.value = String((parseInt(durH.value) || 0) + 1);
				} else {
					durM.value = String(cur + 1);
				}
			} else if (e.key === 'ArrowDown') {
				e.preventDefault();
				touched?.add('duration');
				const cur = parseInt(durM.value) || 0;
				if (cur <= 0) {
					const h = parseInt(durH.value) || 0;
					if (h > 0) {
						durM.value = '59';
						durH.value = String(h - 1);
					}
				} else {
					durM.value = String(cur - 1);
				}
			}
		});
		container.appendChild(el('div', { class: 'form-group' }, [
			el('label', { textContent: 'Duration' }),
			el('div', { class: 'duration-picker' }, [
				durH,
				el('span', { textContent: 'h', style: { color: 'var(--color-text-muted)', margin: '0 4px' } }),
				durM,
				el('span', { textContent: 'm', style: { color: 'var(--color-text-muted)', marginLeft: '4px' } }),
			]),
		]));
	}
}

// ── Action buttons ────────────────────────────────────────────────────────

export function buildActions(isNew, event, modal, formData, close, onDone, { syncFormDataFromInputs, validateFormValues, selectEvent, updateEvent }) {
	const actions = el('div', { class: 'modal-actions' });

	if (!isNew) {
		actions.appendChild(el('button', {
			class: 'btn btn-danger', textContent: 'Delete',
			onClick: async () => {
				try {
					await deleteEvent(event.id);
					close();
					onDone?.();
				} catch (err) { showErrorToast('Failed to delete event', err); }
			},
		}));
	}

	actions.appendChild(el('button', {
		class: 'btn', textContent: 'Cancel',
		onClick: () => close(),
	}));
	actions.appendChild(el('button', {
		class: 'btn btn-primary', textContent: isNew ? 'Create' : 'Save',
		onClick: async () => {
			syncFormDataFromInputs(modal, formData);
			const changes = collectFormValues(modal, formData);
			const savingPayload = { event, changes, modal, formData, isNew, cancelled: false };
			bus.emit('eventDialog:saving', savingPayload);
			if (savingPayload.cancelled) return;
			const error = validateFormValues(changes);
			if (error) {
				showValidationError(modal, error);
				return;
			}
			try {
				if (isNew) {
					const newEvent = await addEvent(changes);
					close();
					await onDone?.();
					if (newEvent?.id) selectEvent(newEvent.id);
				} else {
					await updateEvent(event.id, changes);
					close();
					onDone?.();
				}
			} catch (err) { showErrorToast('Failed to save event', err); }
		},
	}));

	return actions;
}

// ── Hamburger menu ────────────────────────────────────────────────────────

export function buildHamburgerItems(event, modal, formData, close, onDone) {
	const s = getSettings(); const suffix = s?.duplicate_suffix_copy !== false ? ` ${s?.duplicate_suffix_text ?? '(copy)'}` : '';

	const items = [
		{
			label: 'Copy (current edits)',
			action: async () => {
				const copyData = collectFormValues(modal, formData);
				copyData.title = (copyData.title || event.title) + suffix;
				try {
					await addEvent(copyData);
					close();
					onDone?.();
				} catch (err) { showErrorToast('Failed to copy event', err); }
			},
		},
		{
			label: 'Duplicate (saved)',
			action: async () => {
				const { id, created_at, updated_at, deleted_at, ...rest } = event;
				try {
					await addEvent({ ...rest, title: event.title + suffix });
					close();
					onDone?.();
				} catch (err) { showErrorToast('Failed to duplicate event', err); }
			},
		},
	];

	const extensionItems = [];
	bus.emit('eventDialog:hamburger', {
		event,
		items: extensionItems,
		closeDialog: () => { close(); onDone?.(); },
	});
	if (extensionItems.length > 0) {
		items.push('separator');
		items.push(...extensionItems);
	}

	return items;
}

// ── Extension field merge ─────────────────────────────────────────────────

export function insertExtensionFields(coreFields, extFields) {
	const result = [...coreFields];
	for (const ext of extFields) {
		let idx = result.findIndex(f => f.id === ext.after);
		if (idx === -1) { result.push(ext); continue; }
		idx++;
		while (idx < result.length && result[idx].after === ext.after) idx++;
		result.splice(idx, 0, ext);
	}
	return result;
}

// ── Validation error display ──────────────────────────────────────────────

export function showValidationError(modal, message) {
	modal.querySelector('.validation-error')?.remove();
	const errorEl = el('div', {
		class: 'validation-error',
		textContent: message,
		style: {
			color: 'var(--color-danger)',
			fontSize: 'var(--font-size-sm)',
			padding: '6px 0',
			marginTop: '-8px',
		},
	});
	const actions = modal.querySelector('.modal-actions');
	modal.insertBefore(errorEl, actions);
	setTimeout(() => errorEl.remove(), getSettings('validation_error_timeout_ms'));
}
