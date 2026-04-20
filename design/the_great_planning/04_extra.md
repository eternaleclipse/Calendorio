# Phase 4 — Extras

**Read `base.md` first.** These features are independent of the main roadmap. Implement when interest and time align. Interchangeable with Phase 3.

---

## 4.1 iCal Import/Export

### Summary

Support the iCalendar (.ics) standard for importing events from other apps and exporting Calendorio events for use elsewhere.

### Type: Extension

### Design

#### Import

- **Entry points**:
  - Drag-and-drop .ics file onto the app
  - Menu option: "Import .ics file" (opens file picker)
  - CLI: `calendorio --import events.ics`
- **Mapping** (VEVENT → Calendorio event):
  - `SUMMARY` → title
  - `DESCRIPTION` → description
  - `DTSTART` / `DTEND` → start / end (derive duration, set defined_by to start+end)
  - `DURATION` → duration_minutes (if DTSTART + DURATION, set defined_by to start+duration)
  - `RRULE` → recurrence rule (map frequency, interval, count, until)
  - `LOCATION` → location
  - `URL` → web_link
  - `VALARM` → reminders (map trigger duration)
  - `CATEGORIES` → could map to calendar assignment (by name match, or ask user)
- **Conflict handling**: If imported event has same title + same start time as existing event → prompt (keep new / keep old / keep both)
- **All imported events go to a user-chosen calendar** (prompt at import time, or default)

#### Export

- **Entry points**:
  - Right-click event → "Export to .ics"
  - Right-click day → "Export day to .ics"
  - Menu: "Export all events to .ics"
  - After search: "Export search results to .ics" (button in search panel)
  - Multi-selection: "Export selected to .ics"
- **Mapping** (reverse of import — Calendorio event → VEVENT)
- **Recurring events**: Export as single VEVENT with RRULE (not as individual instances)

### iCal Spec Notes

- The iCalendar format (RFC 5545) is complex. Start with basic VEVENT support.
- Defer: VTODO, VJOURNAL, VFREEBUSY, timezone definitions (VTIMEZONE)
- Defer: multi-event .ics files with complex timezone chains
- Consider using a library (e.g., `ical.js`) if the parsing complexity is too high, though this adds a dependency (conflicting with "no frontend dependencies" philosophy). Alternative: write a minimal parser for the subset we support.

### Keyboard Actions

| Action ID | Name | Default | Category |
|-----------|------|---------|----------|
| `ical.import` | Import .ics file | (none) | Import/Export |
| `ical.export-selected` | Export selected events to .ics | (none) | Import/Export |
| `ical.export-all` | Export all events to .ics | (none) | Import/Export |

### Starting Points

- RFC 5545 (iCalendar spec) — focus on VEVENT section
- The event schema (what fields map to which iCal properties)
- The templates extension (for patterns on file I/O and import dialogs)
- Existing conflict resolution in copy-day (for import conflict handling)

### Verification

- Import a .ics file from Google Calendar → events appear in Calendorio
- Import a recurring event → recurrence rule maps correctly
- Export a Calendorio event → import it into Google Calendar → same event
- Export search results → .ics file contains only those events
- Round-trip: export → import → events identical

---

## 4.2 Gmail Calendar Integration

### Summary

Allow viewing and optionally editing Google Calendar events alongside local events. This is the highest-risk feature in the roadmap due to OAuth complexity and tension with the local-first philosophy.

### Type: Extension (explicitly opt-in)

### Design Principles

- **Opt-in only**: Not loaded by default. User must explicitly enable.
- **Read-only by default**: Display Google Calendar events in the grid (different visual style — slightly dimmed or with a "cloud" indicator). Read-write mode is a separate setting per account.
- **No data loss**: Google events are never written to local `events.json`. They're fetched and cached separately. If the extension is disabled, local data is untouched.
- **Graceful degradation**: If network is unavailable, show cached data with a "last synced" indicator.

### Technical Approach

- **OAuth2**: Standard Google OAuth2 flow. On Electron: redirect to localhost. On Android: system browser redirect.
- **API**: Google Calendar API v3 (REST, JSON)
- **Storage**:
  - `google_accounts.json` — OAuth tokens (encrypted at rest? Or rely on OS file permissions)
  - `google_cache/` — Cached calendar events (JSON, one file per calendar)
- **Sync strategy**:
  - Periodic fetch (configurable interval, default 5 minutes)
  - On-demand refresh (pull-to-refresh or keyboard shortcut)
  - For write mode: queue local changes, push on next sync

### Multiple Accounts

- Support multiple Google accounts
- Each account can have multiple calendars
- Each calendar individually toggleable read-only / read-write / hidden
- Calendars appear in the sidebar under an "External" parent group

### Risks & Considerations

- **OAuth token storage**: Security concern. Tokens should be stored encrypted or in OS keychain.
- **Local-first tension**: This feature fundamentally requires network. The app should be 100% functional without it — Google calendars just won't appear.
- **API quota**: Google Calendar API has rate limits. The sync strategy must be respectful.
- **Complexity**: OAuth flows, token refresh, error handling, offline/online states, conflict resolution for write mode. This is a large feature.
- **Alternative**: Consider if iCal import (4.1) with a periodic fetch from a Google Calendar public .ics URL covers 80% of the use case with 10% of the complexity.

### Keyboard Actions

| Action ID | Name | Default | Category |
|-----------|------|---------|----------|
| `google.sync` | Sync Google calendars | (none) | External |
| `google.add-account` | Add Google account | (none) | External |

### Starting Points

- Google Calendar API v3 documentation
- OAuth2 for desktop apps (Google's recommended flow)
- How calendars are rendered in the sidebar (to add "External" section)
- The extension API for custom settings (to store account configuration)

### Verification

- Add Google account → OAuth flow completes → account listed in settings
- Google calendar events appear in the grid (distinct visual style)
- Toggle calendar visibility → Google events show/hide
- Disable extension → all Google events disappear, local data untouched
- No network → cached events still visible, "offline" indicator shown
- (Write mode): Edit Google event in Calendorio → change appears in Google Calendar
