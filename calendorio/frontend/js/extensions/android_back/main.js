/**
 * android_back extension
 *
 * Handles the Android hardware back button. Standard chain — each step
 * returns true if it consumed the back press:
 *   1. Close open context menu
 *   2. Close open modal (Escape dispatch — modal-keys handles it)
 *   3. Close open sidebar
 *   4. Deselect event
 *   5. Otherwise, exit the app
 *
 * Listens to Cordova's `backbutton` event, which fires on the deviceready'd
 * document. On non-Android platforms the event never fires, so this is a no-op.
 */

export function activate(calendar) {
  if (calendar.getPlatform() !== 'android') return;

  const log = calendar.createLogger('android_back');

  document.addEventListener('backbutton', (e) => {
    e.preventDefault();

    if (calendar.isContextMenuOpen()) {
      calendar.closeContextMenu();
      return;
    }

    const overlay = document.getElementById('modal-overlay');
    if (overlay && !overlay.classList.contains('hidden')) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return;
    }

    const sidebar = document.getElementById('calendar-panel');
    if (sidebar?.classList.contains('open')) {
      sidebar.classList.remove('open');
      return;
    }

    if (calendar.getState('selectedEventId')) {
      calendar.selectEvent(null);
      return;
    }

    log.info('back button: no UI to close, exiting');
    if (navigator.app?.exitApp) {
      navigator.app.exitApp();
    }
  }, false);
}
