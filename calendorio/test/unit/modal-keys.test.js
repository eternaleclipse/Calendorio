// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createModalKeys, isEditableTarget } from '../../src/frontend/js/components/modal-keys.js';
import { registerModalDefaults } from '../../src/frontend/js/components/modal-behaviors.js';

// Helper: create a minimal event object that eventToCombo can process.
// eventToCombo reads: key, ctrlKey, metaKey, altKey, shiftKey.
function keyEvent(key, { ctrl, meta, alt, shift, target } = {}) {
  return {
    key,
    ctrlKey: !!ctrl,
    metaKey: !!meta,
    altKey: !!alt,
    shiftKey: !!shift,
    target: target || document.body,
    preventDefault: vi.fn(),
  };
}

// ── createModalKeys ──────────────────────────────────────────────────────────

describe('createModalKeys', () => {
  let keys;
  beforeEach(() => { keys = createModalKeys(); });

  it('calls a matching handler', () => {
    const handler = vi.fn();
    keys.on('Escape', handler);
    const e = keyEvent('Escape');
    keys.dispatch(e, {});
    expect(handler).toHaveBeenCalledOnce();
  });

  it('passes event and context to handler', () => {
    const handler = vi.fn();
    keys.on('Escape', handler);
    const e = keyEvent('Escape');
    const ctx = { modal: 'test' };
    keys.dispatch(e, ctx);
    expect(handler).toHaveBeenCalledWith(e, ctx);
  });

  it('returns true when a handler consumes', () => {
    keys.on('Escape', () => true);
    expect(keys.dispatch(keyEvent('Escape'), {})).toBe(true);
  });

  it('returns false when no handler matches', () => {
    expect(keys.dispatch(keyEvent('Escape'), {})).toBe(false);
  });

  it('returns false for bare modifier presses', () => {
    keys.on('Control', () => true);
    expect(keys.dispatch(keyEvent('Control'), {})).toBe(false);
  });

  it('calls preventDefault only after handler consumes', () => {
    keys.on('Escape', () => true);
    const e = keyEvent('Escape');
    keys.dispatch(e, {});
    expect(e.preventDefault).toHaveBeenCalledOnce();
  });

  it('does not call preventDefault when no handler matches', () => {
    const e = keyEvent('Escape');
    keys.dispatch(e, {});
    expect(e.preventDefault).not.toHaveBeenCalled();
  });

  it('does not call preventDefault when handler returns false', () => {
    keys.on('Escape', () => false);
    const e = keyEvent('Escape');
    keys.dispatch(e, {});
    expect(e.preventDefault).not.toHaveBeenCalled();
  });

  it('tries handlers in registration order — first non-false wins', () => {
    const h1 = vi.fn(() => false);
    const h2 = vi.fn(() => true);
    const h3 = vi.fn(() => true);
    keys.on('Enter', h1);
    keys.on('Enter', h2);
    keys.on('Enter', h3);
    keys.dispatch(keyEvent('Enter'), {});
    expect(h1).toHaveBeenCalledOnce();
    expect(h2).toHaveBeenCalledOnce();
    expect(h3).not.toHaveBeenCalled();
  });

  it('matches wildcard * when no specific handler consumes', () => {
    const wildcard = vi.fn(() => true);
    keys.on('*', wildcard);
    keys.dispatch(keyEvent('x'), {});
    expect(wildcard).toHaveBeenCalledOnce();
  });

  it('skips wildcard if specific handler consumed', () => {
    const specific = vi.fn(() => true);
    const wildcard = vi.fn(() => true);
    keys.on('Enter', specific);
    keys.on('*', wildcard);
    keys.dispatch(keyEvent('Enter'), {});
    expect(specific).toHaveBeenCalledOnce();
    expect(wildcard).not.toHaveBeenCalled();
  });

  it('matches Ctrl+f combo', () => {
    const handler = vi.fn();
    keys.on('Ctrl+f', handler);
    keys.dispatch(keyEvent('f', { ctrl: true }), {});
    expect(handler).toHaveBeenCalledOnce();
  });

  it('matches Shift+Tab combo', () => {
    const handler = vi.fn();
    keys.on('Shift+Tab', handler);
    keys.dispatch(keyEvent('Tab', { shift: true }), {});
    expect(handler).toHaveBeenCalledOnce();
  });
});

// ── isEditableTarget ─────────────────────────────────────────────────────────

describe('isEditableTarget', () => {
  it('returns true for INPUT', () => {
    expect(isEditableTarget(document.createElement('input'))).toBe(true);
  });
  it('returns true for TEXTAREA', () => {
    expect(isEditableTarget(document.createElement('textarea'))).toBe(true);
  });
  it('returns true for SELECT', () => {
    expect(isEditableTarget(document.createElement('select'))).toBe(true);
  });
  it('returns true for BUTTON', () => {
    expect(isEditableTarget(document.createElement('button'))).toBe(true);
  });
  it('returns false for DIV', () => {
    expect(isEditableTarget(document.createElement('div'))).toBe(false);
  });
  it('returns false for null', () => {
    expect(isEditableTarget(null)).toBe(false);
  });
});

// ── registerModalDefaults ────────────────────────────────────────────────────

describe('registerModalDefaults', () => {
  let keys, modal, ctx;

  beforeEach(() => {
    keys = createModalKeys();
    registerModalDefaults(keys);
    modal = document.createElement('div');
    document.body.appendChild(modal);
    ctx = { modal, body: modal, searchInput: null, tabBar: null, tryClose: vi.fn(), opts: {} };
  });

  afterEach(() => {
    modal.remove();
  });

  // ── escapeClose ──

  describe('escapeClose', () => {
    it('calls tryClose on Escape', () => {
      keys.dispatch(keyEvent('Escape'), ctx);
      expect(ctx.tryClose).toHaveBeenCalledOnce();
    });
  });

  // ── enterSubmit ──

  describe('enterSubmit', () => {
    it('clicks .btn-primary on Enter', () => {
      const btn = document.createElement('button');
      btn.classList.add('btn-primary');
      btn.click = vi.fn();
      modal.appendChild(btn);
      keys.dispatch(keyEvent('Enter'), ctx);
      expect(btn.click).toHaveBeenCalledOnce();
    });

    it('passes through when target is TEXTAREA', () => {
      const textarea = document.createElement('textarea');
      const result = keys.dispatch(keyEvent('Enter', { target: textarea }), ctx);
      expect(ctx.tryClose).not.toHaveBeenCalled(); // didn't fall through to Escape
      // Enter handler returns false → Escape doesn't match Enter → no handler consumes
      expect(result).toBe(false);
    });

    it('passes through when target is SELECT', () => {
      expect(keys.dispatch(keyEvent('Enter', { target: document.createElement('select') }), ctx)).toBe(false);
    });

    it('passes through when target is BUTTON', () => {
      expect(keys.dispatch(keyEvent('Enter', { target: document.createElement('button') }), ctx)).toBe(false);
    });

    it('passes through when target is searchInput', () => {
      const searchInput = document.createElement('input');
      ctx.searchInput = searchInput;
      expect(keys.dispatch(keyEvent('Enter', { target: searchInput }), ctx)).toBe(false);
    });

    it('respects opts.enterSubmits === false', () => {
      ctx.opts.enterSubmits = false;
      expect(keys.dispatch(keyEvent('Enter'), ctx)).toBe(false);
    });
  });

  // ── searchFocus ──

  describe('searchFocus', () => {
    it('focuses searchInput on Ctrl+F', () => {
      const searchInput = document.createElement('input');
      searchInput.focus = vi.fn();
      ctx.searchInput = searchInput;
      keys.dispatch(keyEvent('f', { ctrl: true }), ctx);
      expect(searchInput.focus).toHaveBeenCalledOnce();
    });

    it('passes through when no searchInput', () => {
      expect(keys.dispatch(keyEvent('f', { ctrl: true }), ctx)).toBe(false);
    });

    it('works with Meta+F (Mac)', () => {
      const searchInput = document.createElement('input');
      searchInput.focus = vi.fn();
      ctx.searchInput = searchInput;
      keys.dispatch(keyEvent('f', { meta: true }), ctx);
      expect(searchInput.focus).toHaveBeenCalledOnce();
    });
  });

  // ── tabSwitch ──

  describe('tabSwitch', () => {
    function setupTabs(activeIdx = 0) {
      const tabBar = document.createElement('div');
      const btns = [0, 1, 2].map(i => {
        const btn = document.createElement('button');
        btn.classList.add('modal-tab-btn');
        if (i === activeIdx) btn.classList.add('active');
        btn.click = vi.fn();
        tabBar.appendChild(btn);
        return btn;
      });
      ctx.tabBar = tabBar;
      return btns;
    }

    it('switches to next tab on ArrowRight', () => {
      const btns = setupTabs(0);
      keys.dispatch(keyEvent('ArrowRight'), ctx);
      expect(btns[1].click).toHaveBeenCalledOnce();
    });

    it('switches to previous tab on ArrowLeft', () => {
      const btns = setupTabs(1);
      keys.dispatch(keyEvent('ArrowLeft'), ctx);
      expect(btns[0].click).toHaveBeenCalledOnce();
    });

    it('wraps around (last → first)', () => {
      const btns = setupTabs(2);
      keys.dispatch(keyEvent('ArrowRight'), ctx);
      expect(btns[0].click).toHaveBeenCalledOnce();
    });

    it('passes through when no tabBar', () => {
      expect(keys.dispatch(keyEvent('ArrowRight'), ctx)).toBe(false);
    });

    it('passes through when focus is on editable element', () => {
      setupTabs(0);
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();
      const result = keys.dispatch(keyEvent('ArrowRight'), ctx);
      expect(result).toBe(false);
      input.remove();
    });
  });

  // ── sectionHeaderNav ──

  describe('sectionHeaderNav', () => {
    function setupHeaders(count) {
      const headers = [];
      for (let i = 0; i < count; i++) {
        const h = document.createElement('div');
        h.classList.add('modal-section-header');
        h.tabIndex = -1;
        h.scrollIntoView = vi.fn();
        modal.appendChild(h);
        headers.push(h);
      }
      return headers;
    }

    it('moves focus to next header on ArrowDown', () => {
      const headers = setupHeaders(3);
      headers[0].focus(); // set activeElement (real focus)
      vi.spyOn(headers[1], 'focus');
      keys.dispatch(keyEvent('ArrowDown'), ctx);
      expect(headers[1].focus).toHaveBeenCalled();
    });

    it('moves focus to previous header on ArrowUp', () => {
      const headers = setupHeaders(3);
      headers[2].focus();
      vi.spyOn(headers[1], 'focus');
      keys.dispatch(keyEvent('ArrowUp'), ctx);
      expect(headers[1].focus).toHaveBeenCalled();
    });

    it('clamps at boundaries', () => {
      const headers = setupHeaders(2);
      headers[0].focus();
      vi.spyOn(headers[0], 'focus');
      keys.dispatch(keyEvent('ArrowUp'), ctx);
      expect(headers[0].focus).toHaveBeenCalled();
    });

    it('passes through when focus is not on a header', () => {
      setupHeaders(2);
      // focus stays on body — not a header
      expect(keys.dispatch(keyEvent('ArrowDown'), ctx)).toBe(false);
    });
  });

  // ── trapFocus ──

  describe('trapFocus', () => {
    function setupFocusable(count) {
      const inputs = [];
      for (let i = 0; i < count; i++) {
        const input = document.createElement('input');
        modal.appendChild(input);
        inputs.push(input);
      }
      return inputs;
    }

    it('wraps to first element on Tab at last element', () => {
      const inputs = setupFocusable(3);
      inputs[2].focus();
      vi.spyOn(inputs[0], 'focus');
      const result = keys.dispatch(keyEvent('Tab'), ctx);
      expect(inputs[0].focus).toHaveBeenCalled();
      expect(result).toBe(true);
    });

    it('wraps to last element on Shift+Tab at first element', () => {
      const inputs = setupFocusable(3);
      inputs[0].focus();
      vi.spyOn(inputs[2], 'focus');
      const result = keys.dispatch(keyEvent('Tab', { shift: true }), ctx);
      expect(inputs[2].focus).toHaveBeenCalled();
      expect(result).toBe(true);
    });

    it('passes through in the middle (lets browser handle native Tab)', () => {
      const inputs = setupFocusable(3);
      inputs[1].focus(); // real focus — activeElement is now inputs[1]
      const result = keys.dispatch(keyEvent('Tab'), ctx);
      expect(result).toBe(false);
    });

    it('returns false when no focusable elements', () => {
      expect(keys.dispatch(keyEvent('Tab'), ctx)).toBe(false);
    });

    it('wraps to first when focus is outside modal', () => {
      const inputs = setupFocusable(2);
      vi.spyOn(inputs[0], 'focus');
      // focus is on body (outside modal)
      const result = keys.dispatch(keyEvent('Tab'), ctx);
      expect(inputs[0].focus).toHaveBeenCalled();
      expect(result).toBe(true);
    });
  });
});
