/**
 * location_link extension
 *
 * Adds location and web_link fields to the event dialog.
 * These fields are stored in event.location and event.web_link.
 */

import { el } from '../util/dom.js';

export function activate(calendar) {
  // Listen for dialog opened
  calendar.on('eventDialog:opened', ({ event, modal, formData, isNew }) => {
    // Initialize formData with current values (always set, even if dialog doesn't render fields)
    formData.location = event?.location || '';
    formData.web_link = event?.web_link || '';

    // Find the description group to insert after it
    const descGroup = modal.querySelector('#evt-desc')?.closest('.form-group');
    if (!descGroup) {
      // Even if we can't insert UI, formData is still initialized above
      return;
    }

    // Create location field
    const locationInput = el('input', {
      type: 'text',
      id: 'evt-location',
      placeholder: 'e.g., Meeting Room A',
      value: formData.location,
    });
    locationInput.addEventListener('input', () => { formData.location = locationInput.value; });
    const locationGroup = el('div', { class: 'form-group' }, [
      el('label', { textContent: 'Location' }),
      locationInput,
    ]);

    // Create web_link field
    const webLinkInput = el('input', {
      type: 'url',
      id: 'evt-web-link',
      placeholder: 'https://example.com',
      value: formData.web_link,
    });
    webLinkInput.addEventListener('input', () => { formData.web_link = webLinkInput.value; });
    const webLinkGroup = el('div', { class: 'form-group' }, [
      el('label', { textContent: 'Web Link' }),
      webLinkInput,
    ]);

    // Insert after description
    descGroup.insertAdjacentElement('afterend', webLinkGroup);
    webLinkGroup.insertAdjacentElement('afterend', locationGroup);
  });

  // Listen for saving
  calendar.on('eventDialog:saving', ({ event, changes, modal, formData, isNew }) => {
    changes.location = formData.location || null;
    changes.web_link = formData.web_link || null;
  });
}
