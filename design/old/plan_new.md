# Plan: Modal Stack Refactor + Rules "Test Rule" Button

## 1. Modal Stack Refactor

### Problem
`openModal()` uses a single shared `#modal-overlay` element. Every call does `clearChildren(overlay)`, destroying any existing modal. This means modals cannot stack — opening a second modal destroys the first.

Current workaround: close the first modal before opening the second, then re-open the first when the second closes. This works but loses ephemeral state (scroll position within the dialog, partially typed search queries that haven't triggered `onFilter` yet).

### Proposed Design

Replace the single overlay with a stack of overlays. Each `openModal` call creates its own overlay `<div>`, appended to a container. Closing removes only that overlay.

```
#modal-container
  ├── .modal-overlay (rules list)     ← first modal
  └── .modal-overlay (rule editor)    ← second modal, on top
```

**Key changes to `modal.js`:**

1. Replace `document.getElementById('modal-overlay')` with `document.createElement('div')` — each modal gets its own overlay.
2. Append the new overlay to a `#modal-container` (or `document.body`).
3. `close()` removes only this overlay, not the container.
4. Tab trapping: only trap within the top-most modal. Check `overlay === container.lastElementChild` before trapping.
5. Escape: only the top-most modal handles Escape. Lower modals ignore it while covered.
6. Click-outside: only the top-most modal's overlay handles backdrop clicks.
7. `keyboard.js` check: currently `keyboard.js` bails when `#modal-overlay` is visible. Change to check `#modal-container` has children, or keep the same ID on the container.

**z-index:** Each stacked overlay gets a higher z-index. `z-index: var(--z-modal) + depth` or just rely on DOM order (later siblings are on top by default with `position: fixed`).

**Backward compatibility:** Existing code that opens a single modal continues to work unchanged. The only visible difference is that opening a second modal no longer destroys the first.

### Impact
- `modal.js` — primary change
- `keyboard.js` — update modal-open check
- All modal consumers — no changes needed (same API)
- Rules extension — can remove the close-and-reopen workaround

### Risk
Low-medium. The main risk is Tab trapping and Escape handling getting confused with multiple overlays. Needs thorough testing of all modal consumers (settings, shortcuts, event dialog, trash, command palette, rules).

---

## 2. "Test Rule" Button

### Concept
A button in the rule editor that lets you test conditions against sample data without creating a real event. Enter a title and description, click "Test," and see which conditions match and what the resulting actions would be.

### UI Design
Add a collapsible "Test" section at the bottom of the rule editor, above the footer:

```
▼ Test this rule
┌──────────────────────────────────────────────┐
│ Title:       [My factorio session________]   │
│ Description: [Playing with friends_______]   │
│ Calendar:    [Local ▾]  Duration: [60]       │
│                                              │
│ [Test]                                       │
│                                              │
│ ✓ Conditions match!                          │
│ Actions would apply:                         │
│   • Set Calendar to "Gaming"                 │
│   • Set Color to "#ef4444" (if unchanged)    │
└──────────────────────────────────────────────┘
```

### Implementation
1. Add a collapsible section in `openRuleEditor` using the existing `.modal-section-header` pattern.
2. Build sample inputs for each condition field (title, description, calendar, duration, is_break, all_day).
3. On "Test" click:
   - Collect the current draft's conditions via `condBuilder.getConditions()`
   - Build event data from the sample inputs
   - Call `evaluateConditions(conditions, eventData)` from the pure engine
   - Display result: green check / red X for each condition, and the overall result
   - If conditions match, show what `computeChanges` would produce
4. Optional: auto-test on every keystroke (debounced) instead of requiring a button click.

### Complexity
Low. All the evaluation logic exists in `rules-engine.js`. The UI is a few input fields and a result display. No data mutations, no hooks — purely cosmetic feedback.
