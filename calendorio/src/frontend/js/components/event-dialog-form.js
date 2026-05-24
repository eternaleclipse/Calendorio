/**
 * Event dialog form logic — data initialization, sync, collection, validation.
 *
 * Pure functions that work with formData and the modal DOM.
 * No UI construction happens here.
 */

import { toLocalISO } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { LOCAL_CALENDAR_ID, DEFINED_BY } from '../consts.js';
import { getSettings } from '../state.js';
import { resolveCalendarDuration } from '../util/calendar-resolvers.js';

export function buildFormData(event, defaults, calendars) {
	if (!event) {
		const calendarId = defaults.calendar_id !== undefined
			? defaults.calendar_id
			: (calendars.find(c => c.id === LOCAL_CALENDAR_ID)?.id ?? calendars[0]?.id ?? null);

		let startDate, endDate, definedBy, durationMinutes;
		if (defaults.all_day) {
			startDate = defaults.start ? new Date(defaults.start) : new Date();
			startDate.setHours(0, 0, 0, 0);
			endDate = defaults.end ? new Date(defaults.end) : new Date(startDate);
			endDate.setHours(23, 59, 59, 999);
			definedBy = defaults.defined_by || DEFINED_BY.START_END;
			durationMinutes = defaults.duration_minutes || Math.round((endDate - startDate) / 60000);
		} else {
			startDate = defaults.start ? new Date(defaults.start) : new Date();
			durationMinutes = defaults.duration_minutes || resolveCalendarDuration(calendarId);
			const settingsDefinedBy = DEFINED_BY[getSettings('default_defined_by')];
			definedBy = defaults.defined_by || settingsDefinedBy;
			endDate = defaults.end ? new Date(defaults.end) : new Date(startDate.getTime() + durationMinutes * 60000);
		}

		const _touched = new Set();
		if (defaults.duration_minutes != null) _touched.add('duration');
		if (defaults.color !== undefined)      _touched.add('color');
		if (defaults.font_color !== undefined) _touched.add('font_color');
		if (defaults.reminders !== undefined)  _touched.add('reminders');
		if (defaults.defined_by != null)       _touched.add('time');
		if (defaults.end != null && !defaults.all_day) _touched.add('time');

		return {
			title: defaults.title || '',
			calendar_id: calendarId,
			start: toLocalISO(startDate),
			end: toLocalISO(endDate),
			duration_minutes: durationMinutes,
			defined_by: definedBy,
			all_day: defaults.all_day || false,
			is_break: defaults.is_break || false,
			color: defaults.color !== undefined ? defaults.color : null,
			font_color: defaults.font_color !== undefined ? defaults.font_color : null,
			description: defaults.description || '',
			reminders: defaults.reminders !== undefined ? defaults.reminders : null,
			recurrence: defaults.recurrence ? { ...defaults.recurrence } : null,
			uncertain: defaults.uncertain || false,
			background: defaults.background || false,
			start_tz: defaults.start_tz || null,
			end_tz: defaults.end_tz || null,
			in_allday_row: defaults.in_allday_row || false,
			location: defaults.location || '',
			web_link: defaults.web_link || '',
			extra_data: defaults.extra_data || null,
			_touched,
		};
	}
	const resolved = resolveTime(event);
	return {
		title: event.title,
		calendar_id: event.calendar_id,
		start: toLocalISO(resolved.start),
		end: toLocalISO(resolved.end),
		duration_minutes: resolved.duration_minutes,
		defined_by: [...event.defined_by],
		all_day: event.all_day,
		is_break: event.is_break || false,
		color: event.color,
		font_color: event.font_color ?? null,
		description: event.description || '',
		recurrence: event.recurrence ? { ...event.recurrence } : null,
		uncertain: event.extra_data?.event_modifiers?.uncertain || false,
		background: event.extra_data?.event_modifiers?.background || false,
		start_tz: event.start_tz || null,
		end_tz: event.end_tz || null,
		in_allday_row: event.in_allday_row || false,
		location: event.location || '',
		web_link: event.web_link || '',
		reminders: event.reminders ?? null,
	};
}

export function getDefinedBy(modal) {
	const val = modal.querySelector('input[name="defined-by"]:checked')?.value;
	const map = {
		'start-end': ['start', 'end'],
		'start-duration': ['start', 'duration'],
		'end-duration': ['end', 'duration'],
	};
	return map[val] || ['start', 'end'];
}

export function syncFormDataFromInputs(modal, formData) {
	const startPicker = modal.querySelector('#evt-start');
	const endPicker = modal.querySelector('#evt-end');
	const durH = modal.querySelector('#evt-dur-h');
	const durM = modal.querySelector('#evt-dur-m');
	if (startPicker?.getValue) formData.start = startPicker.getValue();
	if (endPicker?.getValue) formData.end = endPicker.getValue();
	if (durH && durM) {
		formData.duration_minutes = (parseInt(durH.value) || 0) * 60 + (parseInt(durM.value) || 0);
	}
	const startTzEl = modal.querySelector('#evt-start-tz');
	const endTzEl = modal.querySelector('#evt-end-tz');
	if (startTzEl) formData.start_tz = startTzEl.value || null;
	if (endTzEl) formData.end_tz = endTzEl.value || null;
}

export function syncRecurrenceFromInputs(modal, formData) {
	const type = modal.querySelector('#evt-recur-type')?.value;
	if (!type) { formData.recurrence = null; return; }

	const rec = {
		type,
		interval: parseInt(modal.querySelector('#evt-recur-interval')?.value) || 1,
		end_type: modal.querySelector('#evt-recur-end-type')?.value || 'never',
		exceptions: formData.recurrence?.exceptions || [],
	};

	if (type === 'weekly') {
		const dayBtns = modal.querySelectorAll('.recurrence-day-btn.active');
		rec.days_of_week = Array.from(dayBtns).map(b => parseInt(b.dataset.day));
	}
	if (rec.end_type === 'count') {
		rec.end_count = parseInt(modal.querySelector('#evt-recur-count')?.value) || 10;
	} else if (rec.end_type === 'date') {
		rec.end_date = modal.querySelector('#evt-recur-end-date')?.getValue?.() || null;
	}

	const startIdxInput = modal.querySelector('#evt-recur-starting-index');
	if (startIdxInput) {
		rec.starting_index = Math.max(1, parseInt(startIdxInput.value) || 1);
	} else {
		const existing = formData.recurrence?.starting_index;
		if (existing != null && existing !== 1) rec.starting_index = existing;
	}

	formData.recurrence = rec;
}

export function collectFormValues(modal, formData) {
	syncRecurrenceFromInputs(modal, formData);
	const db = getDefinedBy(modal);
	let start = formData.start || null;
	let end = formData.end || null;
	const duration_minutes = formData.duration_minutes || null;

	if (start && db.includes('start') && db.includes('duration') && duration_minutes) {
		end = toLocalISO(new Date(new Date(start).getTime() + duration_minutes * 60000));
	} else if (end && db.includes('end') && db.includes('duration') && duration_minutes) {
		start = toLocalISO(new Date(new Date(end).getTime() - duration_minutes * 60000));
	}

	const uncertain = modal.querySelector('#evt-uncertain')?.checked || false;
	const background = modal.querySelector('#evt-background')?.checked || false;

	const result = {
		title: modal.querySelector('#evt-title').value,
		all_day: modal.querySelector('#evt-allday').checked,
		is_break: modal.querySelector('#evt-break').checked,
		in_allday_row: modal.querySelector('#evt-in-allday-row')?.checked || false,
		defined_by: db,
		start,
		end,
		duration_minutes,
		calendar_id: modal.querySelector('#evt-calendar')?.value || LOCAL_CALENDAR_ID,
		color: formData.color,
		font_color: formData.font_color,
		description: modal.querySelector('#evt-desc').value,
		recurrence: formData.recurrence,
		reminders: formData.reminders !== undefined ? formData.reminders : null,
		start_tz: formData.start_tz || null,
		end_tz: formData.end_tz || null,
	};
	result.extra_data = { ...(formData.extra_data || {}), event_modifiers: { uncertain, background } };
	return result;
}

export function validateFormValues(values) {
	if (!values.all_day) {
		const db = values.defined_by;
		if (db.includes('start') && !values.start) return 'Start time is required.';
		if (db.includes('end') && !values.end) return 'End time is required.';
		if (db.includes('duration') && (!values.duration_minutes || values.duration_minutes < 0)) {
			return 'Duration must be a positive number.';
		}
		if (values.start && values.end) {
			const s = new Date(values.start);
			const e = new Date(values.end);
			if (s >= e) return 'End time must be after start time.';
		}
	}
	if (values.recurrence) {
		const r = values.recurrence;
		if (r.interval < 1) return 'Recurrence interval must be at least 1.';
		if (r.end_type === 'count' && (!r.end_count || r.end_count < 1)) {
			return 'Recurrence count must be at least 1.';
		}
		if (r.end_type === 'date' && !r.end_date) {
			return 'Recurrence end date is required.';
		}
	}
	return null;
}

export function snapshotForm(modal, formData) {
	return JSON.stringify({
		title: modal.querySelector('#evt-title')?.value ?? '',
		start: formData.start,
		end: formData.end,
		duration_minutes: formData.duration_minutes,
		defined_by: getDefinedBy(modal),
		all_day: modal.querySelector('#evt-allday')?.checked ?? false,
		is_break: modal.querySelector('#evt-break')?.checked ?? false,
		in_allday_row: modal.querySelector('#evt-in-allday-row')?.checked ?? false,
		color: formData.color,
		font_color: formData.font_color,
		description: modal.querySelector('#evt-desc')?.value ?? '',
		calendar_id: modal.querySelector('#evt-calendar')?.value || LOCAL_CALENDAR_ID,
		location: formData.location ?? '',
		web_link: formData.web_link ?? '',
		uncertain: modal.querySelector('#evt-uncertain')?.checked ?? false,
		background: modal.querySelector('#evt-background')?.checked ?? false,
		recurrence: formData.recurrence,
		reminders: formData.reminders ?? null,
		start_tz: formData.start_tz,
		end_tz: formData.end_tz,
	});
}
