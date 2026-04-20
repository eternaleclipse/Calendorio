# Calendorio — Session Guide

This document is the shared foundation for all implementation sessions. Read it in full before starting work.

---

## Prefix — Before Every Session

### Required Reading

Before implementing anything, read and internalize:

1. `design/new_user_intro.md` — what the user sees
2. `design/technical_user_intro.md` — technical capabilities
3. `design/initial_guidelines.md` — design principles and settings spec
4. `design/extensions_API.md` — the extension contract

### Session Philosophy

1. **Listen to the code.** Before writing a single line, read the files you'll touch AND 2-3 adjacent files. Study existing patterns. Understand why things are the way they are. Don't introduce a new pattern that conflicts with what the codebase already does well.

2. **Fix the system, not the symptom.** If a feature reveals a structural weakness, fix the structure. If a fix would cause a cascade of changes, that cascade is probably the right thing to do. Never patch an outlier to match the majority — fix the layer that should enforce the invariant.

3. **Every action gets a keyboard shortcut.** Any new user-facing operation must be registered via `calendar.registerAction()` with:
   - A unique dot-namespaced ID (e.g., `event.mass-edit`)
   - A descriptive name and category
   - Default shortcut(s) — or empty array `[]` if no natural binding exists
   - The action still appears in the shortcuts dialog and command palette regardless

4. **Every tunable value gets a setting.** If a behavior could reasonably vary between users, add it to the settings. Sensible defaults, but user preference is sovereign. Update the settings dialog, `INITIAL_DATA.settings()`, and documentation.

5. **Ask: should this be an extension?** Self-contained feature that communicates only through the bus and API, and a user might reasonably want to disable → extension. Changes state shape, rendering pipeline, or the extension API itself → core.

6. **Terminology (enforced consistently):**
   - "Calendar" = the hierarchical container (formerly "calendar group"). Operations: addCalendar, deleteCalendar, etc.
   - "Group" = PowerPoint-style linked events (event grouping via `group_event_id`). Operations: groupEvents, ungroupEvents.
   - Never use bare "group" without qualifier when referring to calendars.

7. **The Boy Scout Rule.** If you touch a file and see dead code, unclear names, duplicated logic, or missing documentation — fix it. Leave the code cleaner than you found it.

### Quality Gates

Before marking any feature as done, verify:

- [ ] All new actions registered via `registerAction()` with name, category, description
- [ ] All new settings added to `INITIAL_DATA.settings()`, settings dialog, and docs
- [ ] All new bus events documented in `extensions_API.md`
- [ ] No hardcoded keyboard shortcuts (always use `keyboard.getShortcuts(actionId)`)
- [ ] No direct DOM keyboard listeners without clear justification (use NavigableList or registerAction)
- [ ] Extension API changes reflected in both `core/extensions.js` and `extensions_API.md`

### Dead Code to Remove

The following files are unreferenced (confirmed via import search). Remove them when encountered:

- `frontend/js/actions/quick-edit.js` — superseded by `extensions/quick_edit.js`
- `frontend/js/actions/ui-actions.js` — unreferenced
- `frontend/js/core/context-menu-handler.js` — superseded by `extensions/context_menu.js`

---

## Suffix — After Every Session

### 1. Update Documentation

For each feature you implemented, update the relevant documents while keeping their tone (short, technical, light):

- `design/new_user_intro.md` — user-facing features and shortcuts
- `design/technical_user_intro.md` — technical details and platform notes
- `design/initial_guidelines.md` — design decisions and settings table
- `design/extensions_API.md` — new bus events, API methods, or extension patterns

### 2. Commit Per Feature

For each feature **separately**:

```
git add [specific files for this feature]
git commit -m "Session %d: %s"
```

Where `%d` is the session number (provided by user), and `%s` is 1-5 words describing the feature.
No multi-line commits. That's exactly the format.

### 3. Regression Check

Quick manual verification:

- Create an event, edit it, delete it
- Undo and redo
- Switch between all 4 views (day, nday, week, month)
- Open settings, shortcuts, trash, command palette
- Check browser console for errors

### 4. Cleanup

- Remove any `console.log` debugging left behind
- Remove commented-out exploration code
- Final `git diff` review — read every changed line
