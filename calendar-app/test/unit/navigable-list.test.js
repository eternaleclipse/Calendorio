// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createNavigableList } from '../../frontend/js/components/navigable-list.js';

// Minimal DOM helpers — vitest runs in jsdom
function makeItems(n) {
  const els = [];
  for (let i = 0; i < n; i++) {
    const div = document.createElement('div');
    div.textContent = `item-${i}`;
    els.push(div);
  }
  return els;
}

function pressKey(key, target = document) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
}

describe('createNavigableList', () => {
  let nav;

  afterEach(() => {
    nav?.destroy();
  });

  // ── Basic navigation ──

  it('ArrowDown moves focus forward', () => {
    const items = makeItems(3);
    nav = createNavigableList({ focusClass: 'f' });
    nav.setItems(items);
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(1);
    expect(items[1].classList.contains('f')).toBe(true);
    expect(items[0].classList.contains('f')).toBe(false);
  });

  it('ArrowUp moves focus backward', () => {
    const items = makeItems(3);
    nav = createNavigableList({ focusClass: 'f' });
    nav.setItems(items);
    nav.setFocusedIndex(2);

    pressKey('ArrowUp');
    expect(nav.getFocusedIndex()).toBe(1);
  });

  it('clamps at boundaries without wrap', () => {
    const items = makeItems(3);
    nav = createNavigableList({ wrap: false });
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
    nav = createNavigableList({ wrap: true });
    nav.setItems(items);
    nav.setFocusedIndex(2);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(0);
  });

  it('wraps from first to last with wrap: true', () => {
    const items = makeItems(3);
    nav = createNavigableList({ wrap: true });
    nav.setItems(items);
    nav.setFocusedIndex(0);

    pressKey('ArrowUp');
    expect(nav.getFocusedIndex()).toBe(2);
  });

  // ── Enter / onSelect ──

  it('Enter calls onSelect with focused index', () => {
    const items = makeItems(3);
    const onSelect = vi.fn();
    nav = createNavigableList({ onSelect });
    nav.setItems(items);
    nav.setFocusedIndex(1);

    pressKey('Enter');
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('Enter does nothing when no item is focused', () => {
    const items = makeItems(3);
    const onSelect = vi.fn();
    nav = createNavigableList({ onSelect });
    nav.setItems(items);
    // focusedIdx is -1

    pressKey('Enter');
    expect(onSelect).not.toHaveBeenCalled();
  });

  // ── Escape / onCancel ──

  it('Escape calls onCancel when provided', () => {
    const onCancel = vi.fn();
    nav = createNavigableList({ onCancel });
    nav.setItems(makeItems(2));

    pressKey('Escape');
    expect(onCancel).toHaveBeenCalled();
  });

  it('Escape passes through when onCancel is not provided', () => {
    nav = createNavigableList({});
    nav.setItems(makeItems(2));

    const e = pressKey('Escape');
    // Should not be prevented — onCancel was not provided
    expect(e.defaultPrevented).toBe(false);
  });

  // ── Empty list ──

  it('arrows are no-ops on empty list', () => {
    nav = createNavigableList({});
    nav.setItems([]);

    const e = pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(-1);
    // Should not prevent default on empty list
    expect(e.defaultPrevented).toBe(false);
  });

  // ── setItems ──

  it('setItems clamps focusedIndex when list shrinks', () => {
    const items = makeItems(5);
    nav = createNavigableList({});
    nav.setItems(items);
    nav.setFocusedIndex(4);
    expect(nav.getFocusedIndex()).toBe(4);

    nav.setItems(makeItems(2));
    expect(nav.getFocusedIndex()).toBe(1); // clamped to last
  });

  it('setItems resets to -1 when list becomes empty', () => {
    nav = createNavigableList({});
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(1);

    nav.setItems([]);
    expect(nav.getFocusedIndex()).toBe(-1);
  });

  // ── Focus class management ──

  it('applies and removes focus class correctly', () => {
    const items = makeItems(3);
    nav = createNavigableList({ focusClass: 'selected' });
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
    nav = createNavigableList({ onFocusChange });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);
    onFocusChange.mockClear();

    pressKey('ArrowDown');
    expect(onFocusChange).toHaveBeenCalledWith(1);
  });

  it('calls onFocusChange on programmatic setFocusedIndex', () => {
    const onFocusChange = vi.fn();
    nav = createNavigableList({ onFocusChange });
    nav.setItems(makeItems(3));

    nav.setFocusedIndex(2);
    expect(onFocusChange).toHaveBeenCalledWith(2);
  });

  it('does not call onFocusChange for index -1', () => {
    const onFocusChange = vi.fn();
    nav = createNavigableList({ onFocusChange });
    nav.setItems(makeItems(3));

    nav.setFocusedIndex(-1);
    expect(onFocusChange).not.toHaveBeenCalled();
  });

  // ── destroy ──

  it('destroy removes keydown listener', () => {
    const onSelect = vi.fn();
    nav = createNavigableList({ onSelect });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);
    nav.destroy();

    pressKey('Enter');
    expect(onSelect).not.toHaveBeenCalled();
  });

  // ── yieldToActiveInput ──

  it('yields arrow/Enter to focused inputs when yieldToActiveInput is true', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    const onSelect = vi.fn();
    nav = createNavigableList({ onSelect, yieldToActiveInput: true });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(0); // unchanged — yielded

    pressKey('Enter');
    expect(onSelect).not.toHaveBeenCalled(); // yielded

    document.body.removeChild(input);
  });

  it('does not yield when yieldToActiveInput is false (default)', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    nav = createNavigableList({});
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown');
    expect(nav.getFocusedIndex()).toBe(1); // handled normally

    document.body.removeChild(input);
  });

  it('Escape blurs active input when yieldToActiveInput is true and onCancel is set', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    const onCancel = vi.fn();
    nav = createNavigableList({ onCancel, yieldToActiveInput: true });
    nav.setItems(makeItems(3));

    pressKey('Escape');
    expect(document.activeElement).not.toBe(input);
    expect(onCancel).not.toHaveBeenCalled(); // blur, not cancel

    document.body.removeChild(input);
  });

  // ── Custom keyTarget ──

  it('works with a custom keyTarget', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    nav = createNavigableList({ keyTarget: container, capture: false });
    nav.setItems(makeItems(3));
    nav.setFocusedIndex(0);

    pressKey('ArrowDown', container);
    expect(nav.getFocusedIndex()).toBe(1);

    // Events on document should not be handled
    nav.setFocusedIndex(0);
    pressKey('ArrowDown', document);
    expect(nav.getFocusedIndex()).toBe(0); // unchanged

    document.body.removeChild(container);
  });
});
