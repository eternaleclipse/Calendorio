Date: 2026.05.06
Version: 0.4.0

● Honest take, having spent a session deep in the internals:

  What's strong

  The extension boundary is the real deal. This isn't a cosmetic plugin system — search, clipboard, undo, drag, rules, storage area are all extensions. Most projects would have caved and put search in components/ by month two. Session 66 and the architecture is still
  clean. That takes discipline.

  The bus-as-contract pattern works. Extensions don't import each other. contextMenu:opening, eventDialog:buildFields, drag:drop — these are stable seams that let features compose without coupling. The storage area intercepting cross-panel drops via drag:drop without
  drag.js knowing about storage is the kind of thing that validates the whole architecture.

  The design docs are alive. extensions_API.md isn't a stale README — it has real examples from shipped extensions, and it evolves with the code. The 6-canonical-locations settings workflow is the kind of thing most teams write on a wiki and forget. Here it's enforced.

  The test-by-discovery pattern. extensions-activate.test.js auto-discovers every extension and validates it — zero registration cost. css-boundary.test.js now does the same for CSS. These are boundary tests that stay correct as the codebase grows without anyone
  maintaining them.

  What I'd improve

  css_code strings will age poorly. It works, but template-literal CSS in JS has no syntax highlighting, no linting, no IDE support. The event_modifiers one is already 30+ lines. I'd nudge toward css_files as the default and css_code as the escape hatch for 1-3 rules.
  Over time, the larger css_code blocks should migrate to .css files alongside their extension.

  No CSS scoping enforcement. The docs say "namespace your class names" but nothing stops a user extension from defining .btn { } and breaking the app. CSS @layer extensions or a test that flags extension CSS selectors matching core class names would add a real
  guardrail.

  parseExtensionMeta uses regex to parse JS. It works for export const dependencies = ['a', 'b'] but would break on multi-line arrays with comments, template literals, or computed values. Pragmatic for now, but it's a known fragility.

  The shared-infrastructure CSS boundary is fuzzy. prompt-dialog.css is in core but used only by extensions. forms.css has .form-group-row used only by extensions. The INFRASTRUCTURE_CLASSES allowlist in the boundary test is honest about this — but the underlying
  question is whether some of these should be explicitly documented as "extension-available CSS primitives" rather than implicitly shared.

  Browser mode server is minimal. Synchronous reads, no caching headers, no compression. Fine for local-first, but if browser mode is a real deployment target it could use hardening.

  The meta-level

  The strongest thing isn't any single pattern — it's the consistency of principles across 66 sessions. "Everything is a setting", "never degrade", "extensions don't touch core", "batch primitives not loops" — these aren't aspirational, they're enforced. The memory
  system you've built is essentially a constitution for the project, and it works because you treat violations as bugs, not suggestions.



 ------------



  Updates from Session 74 (2026.05.09)

  Two concerns from above were resolved by the folder-based extension refactor:

  css_code — no longer an issue. All extensions moved to folder-based structure. Each extension is now a directory with config.json + main.js + style.css. All inline css_code strings were extracted to proper .css files with full syntax highlighting, linting, and IDE support. Both css_code and css_files exports were eliminated entirely.

  parseExtensionMeta regex — eliminated. Extension metadata now lives in config.json — machine-readable JSON, deterministic, no regex fragility. The refactor also added minCalendorioVersion for compatibility gating, plus human-friendly name, description, and version fields. Helper modules (storage_area_ops.js, rules_ui.js, etc.) now live inside their parent extension's folder as regular imports — no more naming convention hack, no more pseudo-dependency declarations.

