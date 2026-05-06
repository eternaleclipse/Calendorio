/**
 * Rules UI — condition and action builders.
 *
 * Self-contained UI builders that construct the condition/action editing
 * rows for the rule editor dialog. Each returns { element, getConditions/getActions }.
 */

import { el, clearChildren } from '../util/dom.js';
import {
	CONDITION_FIELDS, OPERATORS_BY_TYPE, OPERATOR_LABELS,
	UNARY_OPERATORS, ACTION_FIELDS, TOUCHED_KEY_MAP,
	groupConditionsByOr, isValidRegex,
} from '../util/rules-engine.js';

// ── Condition Builder ─────────────────────────────────────────────────────

export function buildConditionBuilder(initialConditions, calendar) {
	const conditions = (initialConditions || []).map(c => ({ ...c }));
	const container = el('div', { class: 'condition-builder' });

	function fullRender() {
		clearChildren(container);
		const groups = groupConditionsByOr(conditions);

		groups.forEach((group, gi) => {
			if (gi > 0) {
				container.appendChild(el('div', {
					class: 'rule-connector rule-connector-or', textContent: 'OR',
					onClick: () => {
						const condIdx = conditions.indexOf(group[0]);
						if (condIdx > 0) { conditions[condIdx].connector = 'and'; fullRender(); }
					},
				}));
			}

			const groupEl = el('div', { class: 'condition-group' });

			group.forEach((cond, ci) => {
				if (ci > 0) {
					groupEl.appendChild(el('div', {
						class: 'rule-connector rule-connector-and', textContent: 'AND',
						onClick: () => {
							const condIdx = conditions.indexOf(cond);
							if (condIdx > 0) { conditions[condIdx].connector = 'or'; fullRender(); }
						},
					}));
				}
				groupEl.appendChild(buildConditionRow(cond, conditions.indexOf(cond)));
			});

			container.appendChild(groupEl);
		});

		container.appendChild(el('button', {
			class: 'btn btn-sm rule-add-btn', textContent: '+ Add condition',
			onClick: () => {
				conditions.push({ connector: 'and', field: 'title', operator: 'contains', value: '' });
				fullRender();
			},
		}));
	}

	function buildConditionRow(cond, idx) {
		const row = el('div', { class: 'condition-row' });

		function populateRow() {
			clearChildren(row);
			const fieldDef = CONDITION_FIELDS[cond.field];
			const fieldType = fieldDef?.type || 'string';
			const operators = OPERATORS_BY_TYPE[fieldType] || OPERATORS_BY_TYPE.string;

			const fieldSelect = el('select', { class: 'cond-field' });
			for (const [key, def] of Object.entries(CONDITION_FIELDS)) {
				fieldSelect.appendChild(el('option', { value: key, textContent: def.label }));
			}
			fieldSelect.value = cond.field;
			fieldSelect.addEventListener('change', () => {
				const oldType = CONDITION_FIELDS[cond.field]?.type;
				cond.field = fieldSelect.value;
				const newType = CONDITION_FIELDS[cond.field]?.type || 'string';
				const newOps = OPERATORS_BY_TYPE[newType] || OPERATORS_BY_TYPE.string;
				if (!newOps.includes(cond.operator)) cond.operator = newOps[0];
				if (oldType !== newType) cond.value = '';
				if (newType !== 'string') delete cond.case_sensitive;
				populateRow();
				row.querySelector('.cond-value')?.focus();
			});

			const opSelect = el('select', { class: 'cond-op' });
			for (const op of operators) {
				opSelect.appendChild(el('option', { value: op, textContent: OPERATOR_LABELS[op] }));
			}
			opSelect.value = cond.operator;
			opSelect.addEventListener('change', () => {
				const wasUnary = UNARY_OPERATORS.has(cond.operator);
				cond.operator = opSelect.value;
				const isUnary = UNARY_OPERATORS.has(cond.operator);
				if (wasUnary !== isUnary) {
					if (isUnary) cond.value = undefined;
					populateRow();
				}
			});

			const isUnary = UNARY_OPERATORS.has(cond.operator);
			const valueEl = isUnary ? null : buildConditionValueInput(cond, fieldType);

			const csToggle = (fieldType === 'string' && !isUnary)
				? el('button', {
						class: ['btn', 'btn-sm', 'cond-case-toggle', cond.case_sensitive ? 'active' : ''].filter(Boolean).join(' '),
						textContent: 'Aa',
						title: cond.case_sensitive ? 'Case sensitive (click to toggle)' : 'Case insensitive (click to toggle)',
						onClick: () => {
							cond.case_sensitive = !cond.case_sensitive;
							csToggle.classList.toggle('active', cond.case_sensitive);
							csToggle.title = cond.case_sensitive ? 'Case sensitive (click to toggle)' : 'Case insensitive (click to toggle)';
						},
					})
				: null;

			const removeBtn = el('button', {
				class: 'btn btn-sm cond-remove', textContent: '\u00d7',
				onClick: () => {
					conditions.splice(idx, 1);
					if (conditions.length > 0) delete conditions[0].connector;
					fullRender();
				},
			});

			for (const child of [fieldSelect, opSelect, valueEl, csToggle, removeBtn]) {
				if (child) row.appendChild(child);
			}
		}

		populateRow();
		return row;
	}

	function buildConditionValueInput(cond, fieldType) {
		if (fieldType === 'calendar' && calendar) {
			const select = el('select', { class: 'cond-value' });
			select.appendChild(el('option', { value: '', textContent: '(choose)' }));
			for (const cal of calendar.getState('calendars') || []) {
				select.appendChild(el('option', { value: cal.id, textContent: cal.path || cal.name }));
			}
			select.value = cond.value || '';
			select.addEventListener('change', () => { cond.value = select.value; });
			return select;
		}

		if (fieldType === 'boolean') {
			const select = el('select', { class: 'cond-value' });
			select.appendChild(el('option', { value: 'true', textContent: 'yes' }));
			select.appendChild(el('option', { value: 'false', textContent: 'no' }));
			select.value = (cond.value === true || cond.value === 'true') ? 'true' : 'false';
			select.addEventListener('change', () => { cond.value = select.value; });
			return select;
		}

		if (fieldType === 'number') {
			const input = el('input', {
				type: 'number', class: 'cond-value',
				value: cond.value ?? '', placeholder: 'value...',
				onInput: () => { cond.value = input.value; },
			});
			return input;
		}

		const input = el('input', {
			type: 'text', class: 'cond-value',
			value: cond.value ?? '', placeholder: 'value...',
			onInput: () => {
				cond.value = input.value;
				if (cond.operator === 'matches' || cond.operator === 'not_matches') {
					input.classList.toggle('cond-invalid-regex', !isValidRegex(input.value));
				} else {
					input.classList.remove('cond-invalid-regex');
				}
			},
		});
		return input;
	}

	fullRender();
	return { element: container, getConditions: () => conditions.map(c => ({ ...c })) };
}

// ── Action Builder ────────────────────────────────────────────────────────

export function buildActionBuilder(initialActions, calendar) {
	const actions = (initialActions || []).map(a => ({ ...a }));
	const container = el('div', { class: 'action-builder' });

	function render() {
		clearChildren(container);
		actions.forEach((action, idx) => container.appendChild(buildActionRow(action, idx)));
		container.appendChild(el('button', {
			class: 'btn btn-sm rule-add-btn', textContent: '+ Add action',
			onClick: () => {
				const usedFields = new Set(actions.map(a => a.field));
				const available = Object.keys(ACTION_FIELDS).find(f => !usedFields.has(f));
				actions.push({ field: available || Object.keys(ACTION_FIELDS)[0], value: '' });
				render();
			},
		}));
	}

	function buildActionRow(action, idx) {
		const fieldSelect = el('select', { class: 'action-field' });
		for (const [key, def] of Object.entries(ACTION_FIELDS)) {
			fieldSelect.appendChild(el('option', { value: key, textContent: def.label }));
		}
		fieldSelect.value = action.field;
		fieldSelect.addEventListener('change', () => {
			action.field = fieldSelect.value;
			action.value = '';
			render();
		});

		const eq = el('span', { class: 'action-eq', textContent: '=' });
		const valueEl = buildActionValueInput(action, calendar);
		const removeBtn = el('button', {
			class: 'btn btn-sm cond-remove', textContent: '\u00d7',
			onClick: () => { actions.splice(idx, 1); render(); },
		});

		const hasTouched = action.field in TOUCHED_KEY_MAP;
		const untouchedCheck = hasTouched
			? (() => {
					const cb = el('input', { type: 'checkbox' });
					cb.checked = !!action.only_if_untouched;
					cb.addEventListener('change', () => { action.only_if_untouched = cb.checked; });
					return el('label', {
						class: 'action-untouched-label',
						title: 'Only apply if the user did not manually change this field',
					}, [cb, ' if unchanged']);
				})()
			: null;

		const children = [fieldSelect, eq, valueEl, untouchedCheck, removeBtn].filter(Boolean);
		return el('div', { class: 'action-row' }, children);
	}

	function buildActionValueInput(action, calendar) {
		const fieldDef = ACTION_FIELDS[action.field];
		if (!fieldDef) return el('input', { type: 'text', class: 'action-value', value: '' });

		switch (fieldDef.valueType) {
			case 'calendar': {
				const select = el('select', { class: 'action-value' });
				select.appendChild(el('option', { value: '', textContent: '(choose)' }));
				for (const cal of calendar.getState('calendars') || []) {
					select.appendChild(el('option', { value: cal.id, textContent: cal.path || cal.name }));
				}
				select.value = action.value || '';
				select.addEventListener('change', () => { action.value = select.value; });
				return select;
			}
			case 'color': {
				const wrapper = el('div', { class: 'action-color-wrapper' });
				const swatch = el('div', {
					class: 'action-color-swatch',
					style: { backgroundColor: action.value || 'transparent' },
				});
				const hexInput = el('input', {
					type: 'text', class: 'action-value action-color-hex',
					value: action.value || '', placeholder: '#000000',
					onInput: () => {
						action.value = hexInput.value;
						swatch.style.backgroundColor = hexInput.value || 'transparent';
					},
				});
				wrapper.appendChild(swatch);
				wrapper.appendChild(hexInput);
				return wrapper;
			}
			case 'number': {
				const input = el('input', {
					type: 'number', class: 'action-value',
					value: action.value || '', min: '1', placeholder: 'minutes',
					onInput: () => { action.value = parseInt(input.value, 10) || ''; },
				});
				return input;
			}
			case 'boolean': {
				const select = el('select', { class: 'action-value' });
				select.appendChild(el('option', { value: 'true', textContent: 'yes' }));
				select.appendChild(el('option', { value: 'false', textContent: 'no' }));
				select.value = (action.value === true || action.value === 'true') ? 'true' : 'false';
				select.addEventListener('change', () => { action.value = select.value === 'true'; });
				return select;
			}
			default: {
				const input = el('input', {
					type: 'text', class: 'action-value',
					value: action.value ?? '',
					onInput: () => { action.value = input.value; },
				});
				return input;
			}
		}
	}

	render();
	return { element: container, getActions: () => actions.map(a => ({ ...a })) };
}
