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
