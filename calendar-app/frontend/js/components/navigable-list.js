/**
 * Shared keyboard-navigable list component.
 *
 * Manages ArrowUp/Down focus movement, Enter to select, and Escape to cancel
 * across any list of DOM elements. Does NOT handle rendering — the caller
 * builds the DOM, NavigableList adds keyboard behavior.
 *
 * @param {Object} opts
 * @param {string}      [opts.focusClass='focused']  - CSS class toggled on focused item
 * @param {boolean}     [opts.wrap=false]             - wrap around at list ends
 * @param {boolean}     [opts.scrollIntoView=false]   - auto-scroll focused item into view
 * @param {EventTarget} [opts.keyTarget=document]     - element to attach keydown listener to
 * @param {boolean}     [opts.capture=true]           - use capture phase for keydown
 * @param {function(number):void} [opts.onSelect]     - called on Enter with focused index
 * @param {function():void}       [opts.onCancel]     - called on Escape (only intercepted if provided)
 * @param {function(number):void} [opts.onFocusChange] - called after focus changes
 * @param {boolean}     [opts.yieldToActiveInput=false] - yield arrow/Enter keys when an input/select/textarea is focused
 * @returns {{ setItems, setFocusedIndex, getFocusedIndex, destroy }}
 */
export function createNavigableList(opts = {}) {
  const {
    focusClass = 'focused',
    wrap = false,
    scrollIntoView = false,
    keyTarget = document,
    capture = true,
    onSelect = null,
    onCancel = null,
    onFocusChange = null,
    yieldToActiveInput = false,
  } = opts;

  let items = [];
  let focusedIdx = -1;

  function applyFocus(idx) {
    if (focusedIdx >= 0 && focusedIdx < items.length) {
      items[focusedIdx].classList.remove(focusClass);
    }
    focusedIdx = idx;
    if (focusedIdx >= 0 && focusedIdx < items.length) {
      items[focusedIdx].classList.add(focusClass);
      if (scrollIntoView) items[focusedIdx].scrollIntoView({ block: 'nearest' });
    }
    if (focusedIdx >= 0) onFocusChange?.(focusedIdx);
  }

  function onKeyDown(e) {
    // When yieldToActiveInput is on, let focused inputs handle their own
    // arrow/Enter keys (e.g. number spinners, select dropdowns). Escape
    // blurs back to list navigation instead of closing the container.
    if (yieldToActiveInput) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          document.activeElement.blur();
        }
        return;
      }
    }

    if (e.key === 'ArrowDown') {
      if (items.length === 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const next = wrap
        ? (focusedIdx + 1) % items.length
        : Math.min(focusedIdx + 1, items.length - 1);
      applyFocus(next);
    } else if (e.key === 'ArrowUp') {
      if (items.length === 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const next = wrap
        ? (focusedIdx - 1 + items.length) % items.length
        : Math.max(focusedIdx - 1, 0);
      applyFocus(next);
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey) {
      if (focusedIdx < 0 || focusedIdx >= items.length) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onSelect?.(focusedIdx);
    } else if (e.key === 'Escape' && onCancel) {
      e.preventDefault();
      e.stopImmediatePropagation();
      onCancel();
    }
  }

  keyTarget.addEventListener('keydown', onKeyDown, capture);

  return {
    setItems(nodeListOrArray) {
      items = Array.from(nodeListOrArray);
      if (focusedIdx >= items.length) {
        focusedIdx = items.length > 0 ? items.length - 1 : -1;
      }
    },
    setFocusedIndex(i) {
      applyFocus(Math.max(-1, Math.min(i, items.length - 1)));
    },
    getFocusedIndex() {
      return focusedIdx;
    },
    destroy() {
      keyTarget.removeEventListener('keydown', onKeyDown, capture);
      items = [];
      focusedIdx = -1;
    },
  };
}
