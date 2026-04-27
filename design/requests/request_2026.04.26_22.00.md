Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's fix a missing feature :)

There's no keyboard shortcut to reach the "calendars" menu on the sidebar, and no keyboard shortcut to "click" on the "edit calendar".
More explicitly:
- there's no way to reach the "filter calendars"
	- and, from there, we'd want "arrow down" to start selecting calendars. This should go hand in hand with the "session 54" refactor to NavigableList
- there's no way to reach a calendar
	- it can be done via "reach filter-calendars -> arrow down", but maybe a keyboard shortcut for reaching the calendars directly would be better
- there's no keyboard shortcut to "open edit-calendar menu" (maybe "enter" on selected calendar?)
- there's no keyboard shortcut to "toggle calendar visibility" (maybe "space" on selected calendar?)
