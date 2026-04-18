# Known Issues - Session 15

## 1. Split Recurrence Numbering (PARTIALLY FIXED)
**Issue**: After splitting, new series gets wrong starting_index
- Original: 5 occurrences "event {{%d + 2}}" → displays as 3,4,5,6,7
- Delete occurrence 3 → displays as 3,4,6,7 (positions 1,2,4,5)
- Split from display position 4 → new series should show as 4,5 but shows as 7,8
- **Fix applied**: Use `recurrenceIndex` (display) instead of `recurrenceAbsoluteIndex` (absolute position) as `starting_index`
- **Status**: Needs testing

## 2. Keyboard Navigation of Recurring Occurrences (BROKEN)
**Issue**: Arrow keys only select first occurrence of recurring events, can't navigate to others
- User should be able to: ArrowDown to next occurrence, ArrowUp to previous
- Currently: ArrowDown just selects the event ID, doesn't track `selectedRecurrenceDate`
- **Required**: Update `selectNextEvent()` / `selectPrevEvent()` to cycle through occurrences when event is recurring
- **State**: `selectedRecurrenceDate` is tracked in state but not used in navigation

## 3. Keyboard Context Menu Navigation (BROKEN)
**Issue**: Menu key opens context menu, but ArrowDown/Enter don't work
- User can: Menu key → opens context menu
- User cannot: ArrowDown → select item, Enter → execute action
- **Required**: Implement keyboard navigation in context-menu.js (up/down arrows, Enter to execute)

## 4. Edit Dialog Not Opening via Keyboard (BROKEN)
**Issue**: Menu → ArrowDown to "Edit" → Enter does nothing
- Related to issue #3 - context menu keyboard navigation not implemented

## 5. Absolute Index Calculation May Be Wrong
**Issue**: New `_recurrenceAbsoluteIndex` field might have incorrect formula
- Current: `absoluteIndex = occurrenceCount + 1 + exceptionsBefore`
- This double-counts exceptions
- **Fix**: Simplify to just `occurrenceCount + 1` since occurrenceCount is already absolute

## Action Items
1. Test split numbering fix (issue #1)
2. Implement keyboard navigation in context-menu.js (issue #3)
3. Implement context menu keyboard support (issues #3, #4)
4. Extend selectNextEvent/selectPrevEvent to handle recurring occurrences (issue #2)
5. Review and fix absoluteIndex calculation (issue #5)
