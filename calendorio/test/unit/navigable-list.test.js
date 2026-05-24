// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createNavigableList } from '../../src/frontend/js/components/navigable-list.js';

// Minimal DOM helpers — vitest runs in jsdom
let scopeEl;

function makeScope() {
  scopeEl = document.createElement('div');
  document.body.appendChild(scopeEl);
  return scopeEl;
}

function makeItems(n, parent = scopeEl) {
  const els = [];
  for (let i = 0; i < n; i++) {
    const div = document.createElement('div');
    div.textContent = `item-${i}`;
    if (parent) parent.appendChild(div);
    els.push(div);
  }
  return els;
}

function pressKey(key, target = document, extra = {}) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
  target.dispatchEvent(e);
  return e;
}

describe('createNavigableList', () => {
  let nav;

  beforeEach(() => {
    makeScope();
  });

  afterEach(() => {
    nav?.destroy();
    scopeEl?.remove();
    scopeEl = null;
  });

  // ── Basic navigation ──

  it('ArrowDown moves focus forward', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, focusClass: 'f' });
    nav.setItems(items);
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(1);
    expect(items[1].classList.contains('f')).toBe(true);
    expect(items[0].classList.contains('f')).toBe(false);
  });

  it('ArrowUp moves focus backward', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, focusClass: 'f' });
    nav.setItems(items);
    nav.setFocusedIndex(2);

    pressKey('ArrowUp');
    expect(nav.getFocusedIndex()).toBe(1);
  });

  it('clamps at boundaries without wrap', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, wrap: false });
    nav.setItems(items);
    nav.setFocusedIndex(2);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(2);

    nav.setFocusedIndex(0);
    pressKey('ArrowUp');
    expect(nav.getFocusedIndex()).toBe(0);
  });

  // ── Wrap ──

  it('wraps from last to first with wrap: true', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, wrap: true });
    nav.setItems(items);
    nav.setFocusedIndex(2);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(0);
  });

  it('wraps from first to last with wrap: true', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, wrap: true });
    nav.setItems(items);
    nav.setFocusedIndex(0);

    pressKey('ArrowUp');
    expect(nav.getFocusedIndex()).toBe(2);
  });

  // ── Enter / onSelect ──

  it('Enter calls onSelect with focused index', () => {
    const items = makeItems(3);
    const onSelect = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onSelect });
    nav.setItems(items);
    nav.setFocusedIndex(1);

    pressKey('Enter');
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('Enter does nothing when no item is focused', () => {
    const items = makeItems(3);
    const onSelect = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onSelect });
    nav.setItems(items);
    // focusedIdx is -1

    pressKey('Enter');
    expect(onSelect).not.toHaveBeenCalled();
  });

  // ── Escape / onCancel ──

  it('Escape calls onCancel when provided', () => {
    const onCancel = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onCancel });
    nav.setItems(makeItems(2));

    pressKey('Escape');
    expect(onCancel).toHaveBeenCalled();
  });

  it('Escape passes through when onCancel is not provided', () => {
    nav = createNavigableList({ scope: scopeEl });
    nav.setItems(makeItems(2));

    const e = pressKey('Escape');
    // Should not be prevented — onCancel was not provided
    expect(e.defaultPrevented).toBe(false);
  });

  // ── Empty list ──

  it('arrows are no-ops on empty list', () => {
    nav = createNavigableList({ scope: scopeEl });
    nav.setItems([]);

    const e = pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(-1);
    // Should not prevent default on empty list
    expect(e.defaultPrevented).toBe(false);
  });

  // ── setItems ──

  it('setItems clamps focusedIndex when list shrinks', () => {
    const items = makeItems(5);
    nav = createNavigableList({ scope: scopeEl });
    nav.setItems(items);
    nav.setFocusedIndex(4);
    expect(nav.getFocusedIndex()).toBe(4);

    nav.setItems(makeItems(2));
    expect(nav.getFocusedIndex()).toBe(1); // clamped to last
  });

  it('setItems resets to -1 when list becomes empty', () => {
    nav = createNavigableList({ scope: scopeEl });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(1);

    nav.setItems([]);
    expect(nav.getFocusedIndex()).toBe(-1);
  });

  // ── Focus class management ──

  it('applies and removes focus class correctly', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, focusClass: 'selected' });
    nav.setItems(items);

    nav.setFocusedIndex(0);
    expect(items[0].classList.contains('selected')).toBe(true);

    nav.setFocusedIndex(2);
    expect(items[0].classList.contains('selected')).toBe(false);
    expect(items[2].classList.contains('selected')).toBe(true);

    nav.setFocusedIndex(-1);
    expect(items[2].classList.contains('selected')).toBe(false);
  });

  // ── onFocusChange ──

  it('calls onFocusChange on arrow navigation', () => {
    const onFocusChange = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onFocusChange });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);
    onFocusChange.mockClear();

    pressKey('ArrowDown');
    expect(onFocusChange).toHaveBeenCalledWith(1);
  });

  it('calls onFocusChange on programmatic setFocusedIndex', () => {
    const onFocusChange = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onFocusChange });
    nav.setItems(makeItems(3));

    nav.setFocusedIndex(2);
    expect(onFocusChange).toHaveBeenCalledWith(2);
  });

  it('does not call onFocusChange for index -1', () => {
    const onFocusChange = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onFocusChange });
    nav.setItems(makeItems(3));

    nav.setFocusedIndex(-1);
    expect(onFocusChange).not.toHaveBeenCalled();
  });

  // ── destroy ──

  it('destroy removes keydown listener', () => {
    const onSelect = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onSelect });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);
    nav.destroy();

    pressKey('Enter');
    expect(onSelect).not.toHaveBeenCalled();
  });

  // ── clearFocus ──

  it('clearFocus removes focus class and sets index to -1', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, focusClass: 'f' });
    nav.setItems(items);
    nav.setFocusedIndex(1);
    expect(items[1].classList.contains('f')).toBe(true);

    nav.clearFocus();
    expect(nav.getFocusedIndex()).toBe(-1);
    expect(items[1].classList.contains('f')).toBe(false);
  });

  // ── scope ──

  it('yields when DOM focus is outside scope', () => {
    const outsideBtn = document.createElement('button');
    document.body.appendChild(outsideBtn);
    outsideBtn.focus();

    const onSelect = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onSelect });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(0); // unchanged — yielded

    pressKey('Enter');
    expect(onSelect).not.toHaveBeenCalled(); // yielded

    outsideBtn.remove();
  });

  it('handles keys when DOM focus is on document.body (no explicit focus)', () => {
    document.body.focus();

    nav = createNavigableList({ scope: scopeEl });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(1); // handled — body counts as "inside"
  });

  it('handles keys when DOM focus is inside scope', () => {
    const insideInput = document.createElement('input');
    scopeEl.appendChild(insideInput);
    insideInput.focus();

    // yieldToActiveInput OFF — so keys are handled even though an input is focused
    nav = createNavigableList({ scope: scopeEl });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(1); // handled — input is inside scope
  });

  // ── boundaryExit ──

  it('boundaryExit clears focus on ArrowDown past last item', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, boundaryExit: true });
    nav.setItems(items);
    nav.setFocusedIndex(2);

    const e = pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(-1); // cleared
    expect(items[2].classList.contains('focused')).toBe(false);
    // Event should NOT be prevented — allows browser-native focus movement
    expect(e.defaultPrevented).toBe(false);
  });

  it('boundaryExit clears focus on ArrowUp past first item', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, boundaryExit: true });
    nav.setItems(items);
    nav.setFocusedIndex(0);

    const e = pressKey('ArrowUp');
    expect(nav.getFocusedIndex()).toBe(-1); // cleared
    expect(e.defaultPrevented).toBe(false);
  });

  it('Enter does nothing after boundaryExit cleared focus', () => {
    const onSelect = vi.fn();
    nav = createNavigableList({ scope: scopeEl, boundaryExit: true, onSelect });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(2);

    pressKey('ArrowDown'); // clears focus
    pressKey('Enter');     // should not fire onSelect
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('boundaryExit does not affect mid-list navigation', () => {
    const items = makeItems(3);
    nav = createNavigableList({ scope: scopeEl, boundaryExit: true });
    nav.setItems(items);
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(1); // normal navigation
  });

  // ── yieldToActiveInput ──

  it('yields arrow/Enter to focused inputs when yieldToActiveInput is true', () => {
    const input = document.createElement('input');
    scopeEl.appendChild(input);
    input.focus();

    const onSelect = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onSelect, yieldToActiveInput: true });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(0); // unchanged — yielded

    pressKey('Enter');
    expect(onSelect).not.toHaveBeenCalled(); // yielded
  });

  it('does not yield when yieldToActiveInput is false (default)', () => {
    const input = document.createElement('input');
    scopeEl.appendChild(input);
    input.focus();

    nav = createNavigableList({ scope: scopeEl });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(1); // handled normally
  });

  it('Escape blurs active input when yieldToActiveInput is true and onCancel is set', () => {
    const input = document.createElement('input');
    scopeEl.appendChild(input);
    input.focus();

    const onCancel = vi.fn();
    nav = createNavigableList({ scope: scopeEl, onCancel, yieldToActiveInput: true });
    nav.setItems(makeItems(3));

    pressKey('Escape');
    expect(document.activeElement).not.toBe(input);
    expect(onCancel).not.toHaveBeenCalled(); // blur, not cancel
  });

  // ── Custom keyTarget ──

  it('works with a custom keyTarget', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    nav = createNavigableList({ scope: scopeEl, keyTarget: container, capture: false });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown', container);
    expect(nav.getFocusedIndex()).toBe(1);

    // Events on document should not be handled
    nav.setFocusedIndex(0);
    pressKey('ArrowDown', document);
    expect(nav.getFocusedIndex()).toBe(0); // unchanged

    container.remove();
  });
});
