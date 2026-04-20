# Review: Settings Overhaul (Feature 1-2)

## What went well

- **Data-driven schema is the clear win.** 693 lines → ~180 lines of rendering logic + ~110 lines of clean declarative data. Adding a setting is now a one-liner in the schema instead of touching 3 places.
- **The `renderField` → `getValue` closure pattern** — no global refs, no DOM queries on save. Each field owns its own value extraction logic including clamping.
- **Extracting tabs into `openModal()`** means any future dialog gets tabs for free. Backward compatible (no tabs = same as before).
- **Extension settings API is minimal and correct** — scoped by closure, no name-passing ceremony. The `createExtensionAPI(name)` change is invisible to callers.
- **Separation of concerns is right:** flat JSON for storage (simple key lookup), hierarchical schema for UI (human organization), separate rendering logic (reusable across core + extension settings). Three independent axes, kept independent.

## Minor concerns

1. **~~PageUp/Down handler uses `.settings-section-header`~~** — Fixed: renamed to generic `.modal-section-header`.

2. **~~Shallow race in `setExtensionSetting`~~** — Fixed: `handleSave` now re-reads `extensions` sub-object fresh and merges form values on top.

3. **~~Inline style on extensions tab divider~~** — Fixed: now uses `.modal-section-divider` CSS class.

## Not adding (and why)

- **"Reset to defaults" button** — deleting `settings.json` achieves this. No need for UI complexity.
- **Conditional field visibility** (e.g., hiding `duplicate_suffix_text` when the checkbox is off) — not a current requirement. Could add a `dependsOn` field to the schema later if many settings become conditional.

## Open question for next feature

The `user_extensions_dir` setting exists in the schema but nothing consumes it yet. Feature 1-3 (Extension Architecture) will wire it into the extension loader.
