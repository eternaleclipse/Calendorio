Date: 2026.04.27
Version: 0.3.0

  Here's my honest reflection on this session and the codebase:

  What I'd Praise

  The extension architecture is genuinely good. The calendar API object, the bus, the contextMenu:opening pattern, eventDialog:opened/saving hooks — these are well-designed seams. A new extension tomorrow gets undo, keyboard shortcuts, context menus, and dialog
  integration without touching any core file. That's rare for a no-framework app.

  The key interceptor stack we just built is probably the cleanest outcome of this session. It's 15 lines of core code that eliminates an entire class of coupling problems. Any future extension that needs context-specific keys (e.g., a "vim mode" extension, or a search
  panel that wants to intercept arrows) just pushes an interceptor. Nobody else needs to know.

  The extra_data convention is elegant. Extensions store data on events without schema conflicts, and the deep-merge-with-undefined pattern for removal is clever (if non-obvious — it deserves its comment).

  Your design principles pay dividends. The "fix the system, not the symptom" and "listen to the code" rules caught me twice — once on the dialog coupling (3b), once on the scattered delegation. Both times the right fix was smaller, more general, and left fewer traces
  in the codebase.

  What I'd Improve

  The selection.js / getVisibleEventsSorted() boundary. The fact that selectNextEvent has no concept of "the event I'm selecting might not be in my set" feels like a latent design gap. Today we patched it with "return early if idx === -1." But the deeper question is:
  should there be a getNavigableEvents() abstraction that extensions can augment? Storage events, pinned events, sidebar-listed events — anything that's "selectable but not in the time grid" could benefit.

  The buildFormData / collectFormValues round-trip in event-dialog.js. It's fragile — fields added in one must be mirrored in the other, and extra_data was silently dropped for who-knows-how-long. A pattern like "collect what you built, preserve what you didn't" would
  be more robust. The dialog should probably have a _passthrough bag that flows from defaults to save untouched.

  Naming documentation. The action naming convention ("Goto", "selected", imperative verb) lives only in a memory file. It should be in a design doc or CONTRIBUTING.md-style section so a future contributor (or a future me) can find it without memory context.

  The storage_day as tab ID. Using an incrementing integer means tab IDs grow forever. If a user creates and deletes 100 tabs, IDs reach 100+. This is fine functionally, but for storage_tabs.json readability, UUIDs or compacted IDs might be cleaner. Very minor.

  On the Feature Itself

  Storage tabs are a "power-user multiplier" — they don't add complexity for the 1-tab user (it just says "Storage" with a "+" button), but they unlock real workflows for someone planning different day templates. The copy/move-to-date with conflict checking makes it
  practical, not just organizational.

  The key interceptor stack transcends this feature. It's infrastructure that the codebase was missing. That's the best kind of feature work — you go in to add tabs, you come out with a better keyboard system for everyone.
