  Fixed:

  1. Event margin (#1) -- Only the rightmost column in an overlap group gets the 12px right gap. Inner columns use full width with just a 2px inset between them.
  2. Break event toggle (#2) -- Added "Break event" checkbox to the event dialog with explanatory text. is_break field added to the event factory in storage.js. Saved to storage on create/edit.
  3. Group color picker (#3) -- Clicking the color dot opens a native color picker. Live preview updates the dot while picking.
  4. Adaptive resize handles (#7) -- Events <=30min get 5px handles; longer events keep 12px. Drag detection now uses the actual handle elements (class-based) instead of pixel math, so they always match.
  5. Click vs drag (#8) -- Dragging an event and releasing it back in its original position is now a no-op (no edit dialog). Only true clicks (no significant movement) open the editor. Added a 4px movement threshold before drag starts.
  6. All-day nav order (#10) -- Keyboard navigation (j/k) now sorts all-day events before timed events on the same day, with alphabetical ordering among all-day events.
  7. Click all-day row (#11) -- Clicking empty space in the all-day row opens the event dialog with "All-day" pre-checked.
  8. Arrow keys in shortcuts dialog (#12) -- Arrow keys no longer scroll the background calendar. They scroll the shortcuts list instead (60px per press).
  9. Group edit dialog (your suggestion) -- Clicking a group name or the gear icon (appears on hover) opens a full edit dialog with: name, parent group selector, color picker (the full palette), default event duration (h+m picker), and a delete button.

  Not yet implemented (noted for future):
  - #5: Recurrence (Phase 2)
  - #9: Cross-day dragging + auto-scroll to next week/day (significant feature, needs design)
  - Notifications API (saved to memory for Phase 3)

  Ready for your next round of testing!
