/**
 * Create a DOM element with optional attributes and children.
 * @param {string} tag
 * @param {Object} [attrs] - { class, id, style, textContent, ...rest }
 * @param {(HTMLElement|string)[]} [children]
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, children = []) {
  const elem = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') {
      if (Array.isArray(value)) {
        elem.classList.add(...value.filter(Boolean));
      } else if (value) {
        elem.className = value;
      }
    } else if (key === 'style' && typeof value === 'object') {
      Object.assign(elem.style, value);
    } else if (key === 'textContent') {
      elem.textContent = value;
    } else if (key === 'innerHTML') {
      elem.innerHTML = value;
    } else if (key.startsWith('on') && typeof value === 'function') {
      elem.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'dataset' && typeof value === 'object') {
      Object.assign(elem.dataset, value);
    } else {
      elem.setAttribute(key, value);
    }
  }
  for (const child of children) {
    if (typeof child === 'string') {
      elem.appendChild(document.createTextNode(child));
    } else if (child) {
      elem.appendChild(child);
    }
  }
  return elem;
}

/**
 * Remove all children from an element.
 */
export function clearChildren(elem) {
  while (elem.firstChild) {
    elem.removeChild(elem.firstChild);
  }
}

/**
 * Reset a modal to its default centered position (undo any dragging).
 * @param {HTMLElement} modal - the modal element to reset
 */
export function resetModalPosition(modal) {
  modal.style.position = '';
  modal.style.left = '';
  modal.style.top = '';
  modal.style.margin = '';
}

/**
 * Make an element draggable by its handle.
 * @param {HTMLElement} modal - the element to move
 * @param {HTMLElement} handle - the drag handle (e.g., title bar)
 */
export function makeDraggable(modal, handle) {
  let offsetX = 0, offsetY = 0;
  let startX = 0, startY = 0;

  handle.style.cursor = 'move';
  handle.style.userSelect = 'none';

  handle.addEventListener('pointerdown', (e) => {
    // Only primary button
    if (e.button !== 0) return;
    // Don't intercept clicks on interactive elements inside the title bar (e.g. buttons)
    if (e.target.closest('button, input, select, a')) return;
    e.preventDefault();

    startX = e.clientX;
    startY = e.clientY;

    // Get current position (modal might be centered via flex)
    const rect = modal.getBoundingClientRect();
    // Switch from flex-centered to absolute positioning
    if (!modal.style.position || modal.style.position !== 'absolute') {
      modal.style.position = 'absolute';
      modal.style.left = rect.left + 'px';
      modal.style.top = rect.top + 'px';
      modal.style.margin = '0';
    }

    offsetX = parseFloat(modal.style.left) || rect.left;
    offsetY = parseFloat(modal.style.top) || rect.top;

    handle.setPointerCapture(e.pointerId);

    function onMove(e) {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      modal.style.left = (offsetX + dx) + 'px';
      modal.style.top = (offsetY + dy) + 'px';
    }

    function onUp() {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    }

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  });
}
