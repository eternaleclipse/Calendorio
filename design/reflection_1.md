Date: 2026.04.20
Version: 0.1.5

# Code & Design Assessment — Post-Refactor Review

This is a reflective assessment, not an implementation plan.

---

## What's genuinely good

**state.js is a gem.** 182 lines, does exactly one thing, does it perfectly. The cascading `resolve*` functions (`resolveEventColor`, `resolveEventReminders`, `resolveGroupDuration`) are elegant — they walk the group hierarchy with null-coalescing, and the pattern is immediately obvious when reading any of them. `batchSet()` has change detection to avoid redundant notifications. This file doesn't need to be touched — it's the kind of code you write once and forget about because it just works.

**The extension architecture is mature for a 0.1.x app.** The `calendar` API object is a clean, stable surface — extensions can't import each other or reach into core internals. The bus is the contract. `extra_data` namespacing prevents extensions from clobbering each other. Dialog hooks (`eventDialog:opened`, `eventDialog:saving`) let extensions inject UI without modifying core. This is genuinely well-designed, not just functional.

**The 2-of-3 time model is a standout design decision.** Most calendars do start+end, period. The break event concept that naturally follows from duration-defined events is creative and practical. "Study for 4 hours with breaks" is a real use case that most calendars handle poorly. The `defined_by` field making this explicit in the data model is clean.

**Keyboard-first is genuine, not bolted on.** The shortcut system (registration, capture mode, collision detection, undo stack for shortcut changes) is thorough. Every action goes through `registerAction()` — there are no backdoor hardcoded shortcuts. The chord system (`Ctrl+B` then `T`) shows attention to power users.

**The shared/ folder pattern** — single source of truth for constants between frontend and backend, no duplication, no "must stay in sync" comments. The ESM migration was done right.

**The preload.js pattern** — pure bridge file, zero logic. Imports and wires. This is the right level of abstraction for a platform boundary.

**The guidelines document** — thorough, opinionated in the right ways. "Factorio-style GUIs" as a design principle is distinctive and gives concrete guidance. The settings table is exhaustive without being overwhelming because each entry has a clear default.

---

## What I'd improve

**No test coverage visible.** The codebase is well-structured enough that unit tests for `state.js`, `recurrence.js`, `time-calc.js`, and `storage/event-ops.js` would be straightforward and high-value. The pure functions (date math, recurrence expansion, color resolution) are the easiest wins. Integration tests that boot the app and verify basic flows would catch regressions from refactors like this session's.

**The bus event catalog is implicit.** Events are documented in comments across `storage/event-ops.js`, `storage/group-ops.js`, `core/extensions.js`, and `extensions_API.md` — but there's no single source of truth in code. You have to grep to know what events exist. The `BUS_EVENT_LEVELS` list in logger.js is the closest thing, but it's a subset. A `bus-events.js` that exports string constants (not a registry, just named constants) would make typos impossible and give IDE autocomplete. Though I acknowledge this adds coupling, so it's a tradeoff.

**Month view is the odd one out.** The time-grid views share a clean factory (`createTimeGridView`) — day, nday, and week are all thin wrappers. Month view stands alone with its own rendering pipeline. This isn't wrong, but it means month-specific features (event click handling, selection highlighting, context menus) often need separate implementations. Long-term, a shared "event indicator" component that both month and time-grid views use could reduce this divergence.

**Some files are facade-heavy.** `storage.js` re-exports from 3 sub-modules. `consts.js` re-exports from `shared/consts.js`. These are useful for API consumers, but they add indirection when tracing code. Not a problem at this scale, but worth watching as the codebase grows.

---

## What I'd add (future sessions)

**1. The unified "navigable list" component** (already planned). The duplication of ↑↓/Enter/Esc handling across command palette, context menu, and modal search is the most obvious code smell remaining. A shared component with pluggable rendering and filtering would reduce ~100 lines of duplicated interaction logic.

**2. Extension dependency manifests.** The guidelines already call this out. With auto-discovery now in place, the next step is letting extensions declare dependencies so the loader can resolve order automatically instead of relying on `EXTENSION_LOAD_ORDER`.

**3. A "dry run" test harness.** Something that loads the app in a headless Electron context, creates an event, edits it, deletes it, undoes, and verifies state. This would catch the kind of breakage that the `constants.js` rename caused — import path issues that only surface at runtime.

**4. Event clipboard.** `new_user_intro.md` marks this as "not implemented yet" but the design is already there (Ctrl+C/Ctrl+V for events). The undo extension already handles the hard part (tracking mutations). This would be a clean, self-contained extension.

---

## Overall impression

The codebase is in good shape for its maturity level. The architecture is sound — the extension system, reactive state, and platform abstraction are the right abstractions at the right boundaries. The code is readable, functions are reasonably sized (after this session's refactors), and the design documents are thorough enough to guide future work without being prescriptive.

The strongest quality is **consistency of vision**. The Factorio-style GUIs, keyboard-first design, 2-of-3 time model, and maximum-user-control philosophy all reinforce each other. This isn't an app that bolted on features — it has a coherent point of view about what a calendar should be.

The main risk is **settings proliferation** — 50+ settings is a lot to maintain, document, and test. Each new feature adds more. A settings validation layer (schema + migration) would help catch drift before it becomes a problem.
