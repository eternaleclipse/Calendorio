/**
 * location_link extension
 *
 * Adds location and web_link fields to the event dialog.
 * These fields are stored in event.location and event.web_link.
 */

import { el } from '../../util/dom.js';

export function activate(calendar) {
  // Contribute fields to the event dialog
  calendar.on('eventDialog:buildFields', ({ event, formData, isNew, fields }) => {
    formData.location = event?.location || '';
    formData.web_link = event?.web_link || '';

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

    fields.push({ id: 'web-link', after: 'description', element: webLinkGroup });
    fields.push({ id: 'location', after: 'web-link', element: locationGroup });
  });

  // Listen for saving
  calendar.on('eventDialog:saving', ({ event, changes, modal, formData, isNew }) => {
    changes.location = formData.location || null;
    changes.web_link = formData.web_link || null;
  });
}
