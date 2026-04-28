# Session 56 — What Went Wrong

## The Task
Add keyboard access to the calendar panel sidebar: focus filter, navigate calendars, toggle visibility (Space), edit calendar (Enter).

## What went wrong

### 1. Didn't study existing patterns before writing

The codebase has 5+ navigable lists (trash, rules, shortcuts, search, command palette). Each follows the same pattern: DOM structure, CSS focus class, keyboard hints on focused items, focus management. I wrote the calendar panel's keyboard navigation from scratch without reading any of them first.

**Consequence:** Missing keyboard hints (`↵ edit`, `Space toggle`) that trash and rules both show. Missing CSS for the focus class entirely — the feature appeared broken because there was no visual feedback, even though NavigableList was actually working.

**The skill that should have applied:** "Listen to the Code" — study 2-3 existing examples of the same pattern before writing. The pattern exists; I just didn't look.

### 2. Created unnecessary branching (>3 / ≤3 calendars)

The original code had a conditional: only render the filter input when >3 calendars exist. I preserved this branch and tried to make it work with two keyTarget strategies (INPUT vs DIV). The DIV path was fundamentally broken because keyboard.js intercepts arrow keys before they reach a non-INPUT element.

**Consequence:** ≤3 calendars had no working keyboard navigation. The fix was to always render the filter input — simpler code, one path, works everywhere.

**The lesson:** When existing code has a branch that complicates a new feature, question whether the branch is load-bearing. A filter input that filters nothing is harmless. Two code paths that each need their own keyboard strategy is not.

### 3. Didn't test the happy path end-to-end

After implementing, I verified the code "looked correct" by tracing the event propagation in my head. I didn't identify that the missing CSS would make the feature invisible to the user, or that `render()` destroying the searchInput would lose focus.

**Consequence:** Both features (focus-filter and focus-list) were unreachable. The user found this immediately.

### 4. Didn't think about focus lifecycle

When Space toggles visibility, `render()` is called (via state subscription), which destroys and recreates the DOM. Focus was on the old searchInput — now detached. The modal system (`openModal`) didn't save/restore focus either.

**Consequence:** Every interaction (Space, Enter+Esc) lost focus, making the feature one-shot instead of continuous.

**The fix:** Two changes at the right layer:
- `modal.js`: save `document.activeElement` before opening, restore on `close()`. Fixes ALL modals.
- `calendar-panel.js`: detect focus before `render()`, restore after.

This is "fix the system, not the symptom" — modal focus restore benefits every modal consumer, not just the calendar panel.

## Root cause pattern

All four issues share a root cause: **execution autopilot**. I had a plan, followed it step-by-step, and didn't stop to ask what the code already knew. The plan said "add NavigableList + Space + Enter" — I added exactly that, without checking how every other NavigableList consumer does it.

## Preventive measures

1. **Before adding any UI pattern, read 2-3 existing instances first.** Not just the component API — the full integration: DOM, CSS, hints, focus management.
2. **When a branch complicates a feature, question the branch.** Is it load-bearing? Would removing it simplify the code?
3. **After implementing, trace one full user interaction end-to-end.** Not just "does the event reach the handler?" but "what happens to focus, DOM, and visual state after the handler returns and the re-render fires?"
4. **When touching focus, think about the full lifecycle.** Focus is not a point-in-time — it's a lifecycle: gain → interaction → re-render → restore. Every re-render is a focus hazard.
