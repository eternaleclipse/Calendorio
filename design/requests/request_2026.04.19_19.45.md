Hello again :)

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's squash some bugs!

- If I use the arrow keys to navigate between events, and I end up navigating to the next week, then when navigating back to the previous week, I get "stuck" in some way.
	I think that may be because of some weird interaction. You can see under `/home/me/.calendorio/data/events.json` that the last event is on a separate week. And the event before it is a part of a recurrence event. Thus, I think that when going back from the next week, the navigation is being confused, trying to pick the first, maybe, event from the two recurring, even though the second one is the one previous to the next week event
- shift+left/right indeed changes to the prev/next view, however, even with the "auto select first event on day/week navigation" turned on, it doesn't auto-select the first event
- copy-to-another-date (ctrl+shift+d) is mm/dd/yyyy. The settings say day order is yyyy/mm/dd.
- pressing ctrl+f opens search. ctrl+shift+f opens search and turns on regex. then, the regex is stuck on, and ctrl+f is stuck as regex instead of fuzzy.

And a new feature:

- pressing tab iterates event in the same day. That's good. However, pressing tab on the last event in the day cycles back to the first event (and vice versa for shift+tab). That's nice, however, we do need a boolean settings option for it.


---------------

Woah, man, slow down.
There are many things that digress from our design principles.
Please, we have to make sure we never do it again. Let's first fix everything up, and then, by understanding what we ignored, let's create a memory about it.

- `calendar-app/frontend/js/extensions/navigation.js` used `(calendar.getState('settings')?.auto_select_event_on_nav ?? true`. Are you sure we can't use `getSettings`?
- And the bug isn't fixed. Pressing "up" while hovering "test" (at 2026/04/21) moves the focus to the first event in the recurence, not the second. "Event 3" at 2026/04/17. If that's still happening, what exactly did we fix?

- in `calendar-app/frontend/js/util/date.js` you introduced `settings?.date_format_order || 'YYYY/MM/DD'`. That's a very grave design mistake. How comes `getSettings` wasn't used? This must be fixed. Must be made into a memory. And also to a skill (write some `skill_name.md` file and I'll place it as a skill later). We must understand why it happened. This is crucial.
We introduce a convention, refactor our code, plan our design, and then some little bug fix or a small feature just implements whatever it wants and ruins our code design?

- `calendar-app/frontend/js/extensions/event_navigation.js` also uses `(calendar.getState('settings')?.tab_wraps_in_day ?? true)`

