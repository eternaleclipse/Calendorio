Date: 2026.04.30
Version: 0.4.0


  The codebase outside our changes

  The design is genuinely excellent. modal.js is a clean, well-thought shared component — focus trapping, Tab cycling, Enter/Escape, drag, search, tabs, section navigation — all in one place. Any consumer gets correct behavior by default. NavigableList is another
  success: scope-aware, configurable, clean separation between visual focus and DOM focus. The extensions API is solid — eventDialog:saving with a simple payload.changes modification pattern works beautifully for 5+ extensions that never interfere with each other.

  The rules-engine.js split is also good design — pure logic, no DOM, no state. Easy to test, easy to reason about.

  The area we worked on

  showRuleConfirmation() was the odd one out. It was the only prompt-overlay that appears on top of an active modal. Every other prompt-overlay is standalone — no modal beneath, no competing keyboard handler. So the keyboard issues that destroyed this dialog simply
  couldn't exist anywhere else. The code never had to solve "two interactive layers stacked" before.

  The cancel-reclick pattern in rules.js is still architecturally fragile (module-level state, double hook execution), but it works correctly now. A future refactor could make eventDialog:saving async-capable, but that's a different conversation.

  After our fix, the overlay is properly isolated: one stopImmediatePropagation() at the top of the handler, unified focus cycling, Enter that respects the focused button, Space that defers to native checkbox toggle. It belongs now.

  What I'd praise

  Your insistence on stopping and listening. Every time I rushed to patch, you pulled me back to the structural question. The "4 flows" framing cut through my overengineering — that's the clearest articulation of what the feature actually needs.

  What I did wrong

  1. Patched before understanding. My first attempt changed individual resolve values and added arrow handling without understanding why keys leaked to the modal. Classic symptom-fixing.
  2. Over-corrected with architecture. When you pushed back, I proposed payload.confirm — a new primitive in event-dialog.js. That was solving tomorrow's problem instead of today's. The existing flow works; it just needed correct isolation.
  3. Wrote keyboard handling without studying existing patterns. The Tab handler I wrote was a broken copy-paste of modal.js's pattern — wrapping only at boundaries instead of always cycling. I should have studied how modal.js does it, noticed the
  !modal.contains(document.activeElement) check, and realized that check would fail for overlay elements.
  4. Didn't read all the skills. You said "all" and I cherry-picked. dor-coding-style-common has "the patch-on-patch trap" which describes exactly what I was doing.

  The lesson for a skill

  The common thread across all the mistakes: I was reasoning about individual keys and individual bugs instead of asking "what is the relationship between these two layers?" Once the structural question was answered ("the overlay must be completely opaque to the
  modal"), every keyboard issue resolved to one design decision.

  Let me create a skill that captures this.
