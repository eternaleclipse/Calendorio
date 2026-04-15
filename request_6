Bugs
- right click on event brings the right-click-menu. Then, a left-click on the event opens its edit-menu, BUT keeps the right-click-menu open.
- opening an event for edit, and then clicking away, brings up the "discard changes?" prompt. But there were no changes made.
- The shortcut menu is empty
- free-scroll is bugged.
A) it doesn't apply when scrolling up
B) when scrolling down "too much", the view suddenly jumps back, and changes "selected day" to the next day. This is not the intended behavior.
The intended behavior is for the time to behave as a cilinder. Scrolling down "too much" will "shift" the days. Keeping the week/N-day view with the same amount of days, but shifting the days. In fact, it works nice for N-day, doesn't work for "week". Maybe it should stay that way.

Additions:
- Add to the plan support for reapeat-events with %d. For example: repeat daily, end after 10 occurences, event name "SomeEvent %d", would place the event-number, 1-based
This will have a problematic interaction with "edit an event" when editing an event from the middle of a repeating sequence (e.g. editing event 5, and choosing "keep the previous events as is, and apply the change for this one onwards"), thus we need a hidden "starting index" variable (or not so hidden, maybe a flag in the "apply changes onwards?" prompt)
Also, write this addition to `guideline_B`.
