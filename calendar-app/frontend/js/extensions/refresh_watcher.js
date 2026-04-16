/**
 * refresh_watcher extension (#1)
 *
 * Starts watching data files for external changes (e.g. from Syncthing)
 * and shows a dismissable notification banner when a change is detected.
 *
 * Injects the sync-banner DOM into #app so index.html stays clean.
 * CSS lives in components/sync-banner.css.
 */

export function activate(calendar) {
  // ── Create and inject sync banner ──────────────────────────────────────────

  const banner = document.createElement('div');
  banner.id = 'sync-banner';
  banner.className = 'sync-banner hidden';
  banner.innerHTML =
    '<span>External changes detected</span>' +
    '<button id="sync-refresh-btn">Refresh</button>' +
    '<button id="sync-dismiss-btn">Dismiss</button>';

  const app = document.getElementById('app');
  const header = document.getElementById('header-bar');
  // Insert before the header so it appears at the very top of #app
  app.insertBefore(banner, header);

  // ── Wire up buttons ────────────────────────────────────────────────────────

  document.getElementById('sync-refresh-btn').addEventListener('click', async () => {
    banner.classList.add('hidden');
    await calendar.reloadData();
    calendar.emit('navigate:refresh');
  });

  document.getElementById('sync-dismiss-btn').addEventListener('click', () => {
    banner.classList.add('hidden');
  });

  // Re-hide banner after a successful programmatic reload too
  calendar.on('data:reloaded', () => {
    // Don't auto-hide here — the user may have clicked Refresh themselves.
    // The Refresh button handler already hides it explicitly.
  });

  // ── Start watching and register change callback ─────────────────────────────

  calendar.startWatching();

  calendar.onExternalChange(() => {
    banner.classList.remove('hidden');
  });
}
