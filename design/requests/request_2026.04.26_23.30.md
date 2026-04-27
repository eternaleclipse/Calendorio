Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's add a new feature!


Let's add a "right click" to the storage area, with options of "copy [this storage day] to [today / tomorrow / select-date]"

Additionally, let's add another feature to the storage!
Let's add "storage tabs"
Currently, the storage has a single day column.
What if we had some way of having differnt days in the storage?
Like planning a "study day", or a "work + workout day", or a "sort of todo list"?
I'm not sure if we should have like a constant amount of "tabs", say 3/5/7, or have a "new tab" + "delete tab" buttons
I'm also not sure how to handle the storage-tab navigation. Maybe we could "borrow" the "ctrl+left/right" behavior that "jumps" views, into "jumping" tabs when the focus is in the storage.

That's a juicy feature, that requires some planning.
It needs to take UI into account, as well as fully supporting keyboard shortcuts for every action.
What do you say? Can we plan those features?

------------

# 1 - keyboard shortcut collision

I get a warning for "keyboard shortcut collision detected, check logs"
the logs say:
```
[2026-04-27 12:19:12.002] [WARN   ] [extensions] Shortcut collision: "Ctrl+ArrowLeft" is bound to: nav.prev, storage.prev-tab
[2026-04-27 12:19:12.002] [WARN   ] [extensions] Shortcut collision: "Ctrl+h" is bound to: nav.prev, storage.prev-tab
[2026-04-27 12:19:12.002] [WARN   ] [extensions] Shortcut collision: "Ctrl+ArrowRight" is bound to: nav.next, storage.next-tab
[2026-04-27 12:19:12.002] [WARN   ] [extensions] Shortcut collision: "Ctrl+l" is bound to: nav.next, storage.next-tab
```
Well, that's to be expected, that's our code.
Nonetheless, the warning is a sign for bad design.
Can we update the keyboard shortcut to be something like:
```
function handle-ctrl-arrow-left(...) {
	if in storage {call the storage's Ctrl+ArrowLeft handler}
	else {call the regular handler}
}
```
What do you say?

# 2 - "auto focus"

in the regular view, if I use the arrow keys to navigate between days, the act of selecting a day has a side effect of auto-selecting an event from that day
(With some logic - either the first event of the day, or an event which starts at a similar time to the last focused events, or some other cases)
For our storage, that's not the case.
I created 2 tabs, and placed a single event in one of them,
Then I used "ctrl+left" then "ctrl+right", and it indeed switched tabs.
But, upon returning to the tab that had an event - that event wasn't focused.
Thus, a subsequent "down arrow" selected the first event of the "current day", thus focusing out of the storage.

This, together with the "smarg-bug-fixing" skill, points at 2 symptoms:
1. "current day", i.e. the selected day, does not reflect our storage tabs
2. we didn't handle auto-focus

# 3 - mis-placed focus

I currently have a single event in some tab, plus events on only a single day of the week.
I get the following bugs:

- when focused on the event in the storage, pressing "up" moves the focus to the last event in the day.
	- the expected behavior is for the focus to stay in that storage-day-column
- similarly, when focused on the event in the storage, pressing "down" moves the focus to the first event in the day.
- when focused on the event in the storage, pressing "p" creates a new event - in the main view.
	- that is, the new event successfully takes the "end time" of the event in the storage, and that event's date, but fails to take the "extra_data.storage" into account.
	- note: I added another comment to your comment in `extensions/navigation.js`, you can learn from it about a future refactor. Please take that into account when fixing this bug.

# 4 - moving event between tabs

"shift + left/right" is used to move events between days.
Can we "hook onto that" (just like we hooked onto ctrl+left/right) to move events in the storage between storage tabs?

# 5 - small semantic

the right-click menu of a tab says "delete (%d events)".
I misunderstood that as "keep the tab but clear all the events inside it"
But it seems that it's "delete this tab and all the events inside it".

Can we rename it to "delete tab (%d events)"

Plus, can we add "scrollwheel-click" to "close tab" (just like in browsers)?

# 6 - keyboard shortcuts

Are there keyboard shortcuts for every new action we added?

- create new tab
- delete selected tab
- delete events in selected tab
- rename tab

Do we support undo for every action we introduced?

- move event into/out-of storage
- move event between storage tabs
- create/delete/rename storage tab
- delete events in storage tab

do we have new settings for our behavior?

- boolean: prompt on "delete tab"
- boolean: prompt on "delete events in tab"

do we have a notion of "selected tab" so that we could right-click it and open its right-click-menu?

# 7 - tab right click menu

the right-click menu of a day-column has a "submenu" for copy/move.
We don't follow that convention. We should follow that convention.


---

Yes, I know, these are a log of comments, and some require some large code modifications.
That's why I entered "plan" mode again.

Let's save all our current work in a commit (we're at session 55 now), then create a new plan (that is, not override the last plan, as it was great, but start a new one addressing those changes)
some of the changes are rather small, others require knowledge of the previous plan and all the other context we accumulated.
This is a large feature, that comes into a mature app - thus needing to "fit into" many existing interfaces.
That's not a small task.
Let's recall our design principles as well.

(That is: commit -> recall design principles -> plan 7 points)
