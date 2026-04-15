/**
 * Reusable searchable/filterable list component.
 *
 * Creates a search input + scrollable list. Items are filtered in real-time
 * on each keystroke. Matching text is highlighted with <mark> tags.
 * Ctrl+F focuses the search box when the container is visible.
 *
 * Usage:
 *   const list = createSearchableList({
 *     container: el,
 *     items: [{ id: '1', label: 'Foo', ... }],
 *     renderItem: (item, highlighter) => DOM element,
 *     matchItem: (item, query) => boolean,
 *     placeholder: 'Search...',
 *   });
 *   list.update(newItems);  // refresh items
 *   list.focus();           // focus search input
 *   list.clear();           // clear search
 */

import { el } from './dom.js';

export function createSearchableList({ container, items, renderItem, matchItem, placeholder = 'Search...', onFilter }) {
  let currentItems = items || [];
  let query = '';

  // Build DOM
  const searchInput = el('input', {
    type: 'text',
    class: 'searchable-list-input',
    placeholder,
    autocomplete: 'off',
  });

  const listEl = el('div', { class: 'searchable-list-items' });
  const noResults = el('div', { class: 'searchable-list-empty', textContent: 'No results' });
  noResults.style.display = 'none';

  const wrapper = el('div', { class: 'searchable-list' }, [searchInput, listEl, noResults]);
  container.appendChild(wrapper);

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    render();
  });

  // Ctrl+F focuses the search box (when a parent captures it)
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (query) {
        searchInput.value = '';
        query = '';
        render();
        e.stopPropagation();
      }
    }
  });

  function highlightText(text, q) {
    if (!q) return document.createTextNode(text);
    const lower = text.toLowerCase();
    const qLower = q.toLowerCase();
    const idx = lower.indexOf(qLower);
    if (idx === -1) return document.createTextNode(text);

    const frag = document.createDocumentFragment();
    if (idx > 0) frag.appendChild(document.createTextNode(text.slice(0, idx)));
    const mark = el('mark', {}, [text.slice(idx, idx + q.length)]);
    frag.appendChild(mark);
    if (idx + q.length < text.length) frag.appendChild(document.createTextNode(text.slice(idx + q.length)));
    return frag;
  }

  function render() {
    listEl.innerHTML = '';
    const q = query.trim();
    const filtered = q ? currentItems.filter(item => matchItem(item, q)) : currentItems;

    noResults.style.display = filtered.length === 0 && q ? '' : 'none';

    for (const item of filtered) {
      const itemEl = renderItem(item, (text) => highlightText(text, q));
      listEl.appendChild(itemEl);
    }

    if (onFilter) onFilter(filtered, q);
  }

  function update(newItems) {
    currentItems = newItems || [];
    render();
  }

  function focus() {
    searchInput.focus();
  }

  function clear() {
    searchInput.value = '';
    query = '';
    render();
  }

  function getQuery() {
    return query;
  }

  // Initial render
  render();

  return { update, focus, clear, getQuery, wrapper, searchInput };
}
