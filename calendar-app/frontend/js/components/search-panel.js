import { el, clearChildren } from '../util/dom.js';
import { state } from '../state.js';
import { formatTime } from '../util/date.js';

/**
 * Create the search panel for the sidebar.
 *
 * @param {HTMLElement} container - element to render into
 * @param {Object} callbacks - { onEventClick, onSearchChange }
 * @returns {{ focus, focusRegex, clear, update }}
 */
export function createSearchPanel(container, callbacks = {}) {
  let query = '';
  let useRegex = false;
  let results = [];

  const wrapper = el('div', { class: 'search-panel' });

  const header = el('div', { class: 'search-panel-header' }, [
    el('h3', { textContent: 'Search' }),
  ]);
  wrapper.appendChild(header);

  const inputRow = el('div', { class: 'search-input-row' });
  const input = el('input', {
    type: 'text',
    class: 'search-input',
    placeholder: 'Search events...',
  });
  const regexBtn = el('button', {
    class: 'btn search-regex-btn',
    textContent: '.*',
    title: 'Toggle regex search (Ctrl+Shift+F)',
    type: 'button',
  });
  inputRow.appendChild(input);
  inputRow.appendChild(regexBtn);
  wrapper.appendChild(inputRow);

  const resultsList = el('div', { class: 'search-results' });
  wrapper.appendChild(resultsList);

  container.appendChild(wrapper);

  regexBtn.addEventListener('click', () => {
    useRegex = !useRegex;
    regexBtn.classList.toggle('active', useRegex);
    onQueryChange();
  });

  input.addEventListener('input', onQueryChange);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      input.value = '';
      query = '';
      performSearch();
      callbacks.onSearchChange?.('', []);
      input.blur();
      e.stopPropagation();
    }
  });

  function onQueryChange() {
    query = input.value.trim();
    performSearch();
    callbacks.onSearchChange?.(query, results);
  }

  function matchEvent(event) {
    const title = event.title || '';
    const desc = event.description || '';
    if (useRegex) {
      try {
        const re = new RegExp(query, 'i');
        return re.test(title) || re.test(desc);
      } catch {
        return false; // invalid regex, no match
      }
    } else {
      const q = query.toLowerCase();
      return title.toLowerCase().includes(q) || desc.toLowerCase().includes(q);
    }
  }

  function performSearch() {
    clearChildren(resultsList);
    results = [];

    if (!query) {
      removeHighlights();
      return;
    }

    const events = state.get('events');
    const matchingIds = new Set();

    for (const event of events) {
      if (matchEvent(event)) {
        results.push(event);
        matchingIds.add(event.id);
      }
    }

    results.sort((a, b) => new Date(b.start) - new Date(a.start));

    const shown = results.slice(0, 20);
    for (const event of shown) {
      const color = state.resolveEventColor(event);
      const startDate = new Date(event.start);
      const dateStr = startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const timeStr = event.all_day ? 'all-day' : formatTime(startDate);

      const item = el('div', { class: 'search-result-item', dataset: { eventId: event.id } }, [
        el('span', {
          class: 'search-result-dot',
          style: { backgroundColor: color },
        }),
        el('div', { class: 'search-result-info' }, [
          el('div', { class: 'search-result-title', innerHTML: highlightText(event.title || '(no title)', query) }),
          el('div', { class: 'search-result-date', textContent: `${dateStr} ${timeStr}` }),
        ]),
      ]);

      item.addEventListener('click', () => {
        callbacks.onEventClick?.(event);
      });

      resultsList.appendChild(item);
    }

    if (results.length > 20) {
      resultsList.appendChild(el('div', {
        class: 'search-result-more',
        textContent: `+ ${results.length - 20} more results`,
      }));
    }

    if (results.length === 0) {
      resultsList.appendChild(el('div', {
        class: 'search-result-empty',
        textContent: useRegex && query ? 'No matches (check regex syntax)' : 'No events found',
      }));
    }

    highlightMatching(matchingIds);
  }

  function highlightText(text, q) {
    if (!q) return escapeHTML(text);
    const escaped = escapeHTML(text);
    try {
      const pattern = useRegex ? q : escapeRegex(q);
      const regex = new RegExp(`(${pattern})`, 'gi');
      return escaped.replace(regex, '<mark>$1</mark>');
    } catch {
      return escaped;
    }
  }

  function highlightMatching(matchingIds) {
    removeHighlights();
    for (const id of matchingIds) {
      document.querySelectorAll(`.event-block[data-event-id="${id}"]`).forEach(block => {
        block.classList.add('search-highlight');
      });
    }
  }

  function removeHighlights() {
    document.querySelectorAll('.event-block.search-highlight').forEach(block => {
      block.classList.remove('search-highlight');
    });
  }

  function focus() {
    input.focus();
  }

  function focusRegex() {
    useRegex = true;
    regexBtn.classList.add('active');
    input.focus();
  }

  function clear() {
    input.value = '';
    query = '';
    useRegex = false;
    regexBtn.classList.remove('active');
    performSearch();
  }

  function update() {
    if (query) performSearch();
  }

  return { focus, focusRegex, clear, update };
}

function escapeHTML(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
