/**
 * Shared keyboard-navigable list component.
 *
 * Manages ArrowUp/Down focus movement, Enter to select, and Escape to cancel
 * across any list of DOM elements. Does NOT handle rendering — the caller
 * builds the DOM, NavigableList adds keyboard behavior.
 *
 * @param {Object} opts
 * @param {HTMLElement}  opts.scope                    - container element; keys are only handled when
 *                                                       activeElement is inside scope (or on document.body)
 * @param {string}      [opts.focusClass='focused']    - CSS class toggled on focused item
 * @param {boolean}     [opts.wrap=false]               - wrap around at list ends
 * @param {boolean}     [opts.boundaryExit=false]       - at list boundary, clear focus and let the event
 *                                                       propagate (so browser-native focus can move on)
 * @param {boolean}     [opts.scrollIntoView=false]     - auto-scroll focused item into view
 * @param {EventTarget} [opts.keyTarget=document]       - element to attach keydown listener to
 * @param {boolean}     [opts.capture=true]             - use capture phase for keydown
 * @param {function(number):void} [opts.onSelect]       - called on Enter with focused index
 * @param {function():void}       [opts.onCancel]       - called on Escape (only intercepted if provided)
 * @param {function(number):void} [opts.onFocusChange]  - called after focus changes
 * @param {boolean}     [opts.yieldToActiveInput=false]  - yield arrow/Enter keys when an input/select/textarea is focused
 * @returns {{ setItems, setFocusedIndex, getFocusedIndex, clearFocus, destroy }}
 */
export function createNavigableList(opts = {}) {
  const {
    scope,
    focusClass = 'focused',
    wrap = false,
    boundaryExit = false,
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

  function isInsideScope() {
    if (!scope) return true;
    const active = document.activeElement;
    return !active || active === document.body || scope.contains(active);
  }

  // When DOM focus moves inside scope to a non-item element (e.g., a section
  // header after PageDown), clear virtual focus so the stale CSS highlight is
  // removed and the next ArrowDown/Up starts from the correct DOM position.
  function onScopeFocusIn(e) {
    if (focusedIdx < 0) return;
    if (items.some(item => item.contains(e.target))) return;
    applyFocus(-1);
  }

  // Find the first item that follows `ref` in document order, or -1 if none.
  function findFirstItemAfter(ref) {
    if (!ref || ref === document.body) return 0;
    for (let i = 0; i < items.length; i++) {
      if (ref.compareDocumentPosition(items[i]) & Node.DOCUMENT_POSITION_FOLLOWING) return i;
    }
    return -1;
  }

  // Find the last item that precedes `ref` in document order, or -1 if none.
  function findLastItemBefore(ref) {
    if (!ref || ref === document.body) return items.length > 0 ? items.length - 1 : -1;
    for (let i = items.length - 1; i >= 0; i--) {
      if (ref.compareDocumentPosition(items[i]) & Node.DOCUMENT_POSITION_PRECEDING) return i;
    }
    return -1;
  }

  function onKeyDown(e) {
    // Yield when DOM focus is outside our scope
    if (!isInsideScope()) return;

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
      if (focusedIdx < 0) {
        const idx = findFirstItemAfter(document.activeElement);
        if (idx < 0) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        applyFocus(idx);
        return;
      }
      if (wrap) {
        e.preventDefault();
        e.stopImmediatePropagation();
        applyFocus((focusedIdx + 1) % items.length);
      } else if (focusedIdx < items.length - 1) {
        e.preventDefault();
        e.stopImmediatePropagation();
        applyFocus(focusedIdx + 1);
      } else if (boundaryExit) {
        // At the last item — clear our focus and let the event propagate
        // so browser-native focus handling can move to the next tabbable element
        applyFocus(-1);
      } else {
        // Clamp: stay on last item
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    } else if (e.key === 'ArrowUp') {
      if (items.length === 0) return;
      if (focusedIdx < 0) {
        const idx = findLastItemBefore(document.activeElement);
        if (idx < 0) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        applyFocus(idx);
        return;
      }
      if (wrap) {
        e.preventDefault();
        e.stopImmediatePropagation();
        applyFocus((focusedIdx - 1 + items.length) % items.length);
      } else if (focusedIdx > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        applyFocus(focusedIdx - 1);
      } else if (boundaryExit) {
        applyFocus(-1);
      } else {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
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
  if (scope) scope.addEventListener('focusin', onScopeFocusIn);

  return {
    setItems(nodeListOrArray) {
      // Remove class from old item (may be detached from DOM after re-render)
      if (focusedIdx >= 0 && focusedIdx < items.length) {
        items[focusedIdx].classList.remove(focusClass);
      }
      items = Array.from(nodeListOrArray);
      if (focusedIdx >= items.length) {
        focusedIdx = items.length > 0 ? items.length - 1 : -1;
      }
      // Re-apply class to new item at the (possibly clamped) index
      if (focusedIdx >= 0 && focusedIdx < items.length) {
        items[focusedIdx].classList.add(focusClass);
      }
    },
    setFocusedIndex(i) {
      applyFocus(Math.max(-1, Math.min(i, items.length - 1)));
    },
    getFocusedIndex() {
      return focusedIdx;
    },
    clearFocus() {
      applyFocus(-1);
    },
    destroy() {
      keyTarget.removeEventListener('keydown', onKeyDown, capture);
      if (scope) scope.removeEventListener('focusin', onScopeFocusIn);
      items = [];
      focusedIdx = -1;
    },
  };
}
