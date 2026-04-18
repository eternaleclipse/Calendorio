## Patch: add "Search before you write" and "Shared before layer-specific"

Insert these two sections after "Keep similar things expressed similarly":

---

### Search before you write

Before creating any new function, search the codebase for an existing equivalent.
The search must cross layer boundaries — look in frontend, backend, shared, and utilities,
not just the current file.

If an equivalent exists, use it (or move it to shared if multiple layers need it).
If nothing exists, only then write the new function.

**Why:** The `nodeCreateEvent` mistake — writing a Node-side factory that was
identical to the frontend's `createEvent` already in `event-ops.js` — happened
because the search stopped at the current file. Cross-layer duplicates are easy
to miss and expensive to discover later.

**How to apply:**
1. Before writing a new function: `grep -r "functionNameOrConcept" . --include="*.js" --exclude-dir=node_modules`
2. If you find an equivalent: evaluate whether it can be shared (see next principle)
3. Only write new code when the search returns nothing

---

### Shared before layer-specific

Before placing new code in a specific layer (frontend, Node/backend, CLI), ask:
*"Do any other layers also need this?"*
If yes, the code belongs in a shared location, not in any one layer.

This applies to functions, constants, and data structures alike.

**The test:** If you find yourself writing a comment like "mirrors X in Y" or
"must stay in sync with Z", stop — that is the codebase telling you the code
belongs in one shared place, not two synchronized copies.

**Example:** `createEvent` and `nodeCreateEvent` were identical event factories
in two different layers. The "must stay in sync" comment was the signal.
The fix: one `createEvent` in `frontend/js/shared/event-factory.js`, imported
by both layers.

---
