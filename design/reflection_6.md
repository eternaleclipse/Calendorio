Date: 2026.05.06
Version: 0.4.0

● Honest assessment:

  The codebase

  The architecture is genuinely good. The extension system with its clean API surface, the reactive state store, the bus-based event system — these form a coherent foundation. The separation between core and extensions is maintained with discipline. The settings
  registry as single source of truth, the NavigableList abstraction, the modal system — each is a real abstraction solving a real problem, not premature.

  What impresses me most is the consistency. Every extension follows the same activate(calendar) pattern. Every action registers the same way. Settings flow through one path. This makes the codebase navigable — I can predict where something lives before I find it.

  This session

  It started well (calendar reorder) but the middle was messy. I tried to fix Ctrl+Z by moving DOM focus to calendar items — a patch that broke the fundamental keyboard model. Then I tried removing the acvxzy list — another patch. Each fix created new problems because I
   was treating symptoms, not the design gap.

  The turning point was when you pushed back and asked me to listen to the code. The real answer (interaction zones) was architectural, not incremental. Once we identified the right abstraction, the implementation fell out naturally — 124 actions migrated, workarounds
  retired, dependency direction fixed.

  What I'd praise

  The design principles work. "Fix the system, not the symptom" directly prevented me from shipping three bad patches. "Extension boundary" caught the storageArea dependency leak immediately. "Never degrade" kept me from losing storage shortcut defaults. These aren't
  aspirational — they're load-bearing.

  The zone system itself is solid. Hierarchical naming, addActionZone for clean extension, mirrorOf for shortcut inheritance, the focusin auto-detection — each piece solves one problem cleanly. And it opens the door to touch/gesture without requiring changes.

  What I'd improve

  1. The zone system has no tests. zoneMatches, zonesOverlap, mirrorOf resolution, the handleKeyDown filtering — these are pure logic that should have unit tests. The collision detection change is especially risky without tests.
  2. activeZone is fragile. It depends on focusin auto-detection + explicit setActiveZone calls in toggle-focus handlers. If an extension forgets the setActiveZone call, shortcuts silently fire in the wrong zone. There's no validation — you can setActiveZone('typo') and
   nothing complains.
  3. The addActionZone list in storage_area_keys.js is brittle. It hardcodes 30+ action IDs. If someone adds event.mark-urgent tomorrow and forgets to add it to the list, it won't work in storage. This is the kind of coupling that should be declarative — maybe actions
  could have a category or tag that extensions extend in bulk: calendar.addActionZone({ category: 'Quick Edit' }, 'storageArea').
  4. The plan document doesn't match the implementation. It still says zone: ['mainView', 'storageArea'] as the pattern for shared actions, but we switched to addActionZone. The open questions have inline answers that should be integrated or removed.
  5. I moved too fast on the migration. Launching 6 parallel agents to edit 18 files in one shot was efficient but risky — I couldn't review each agent's work before committing. The collision bug (Shift+Arrow) was a direct result.
