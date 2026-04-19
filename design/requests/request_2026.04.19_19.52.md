Hello again :)

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Let's leave our code better than we started :)

Let's add a new feature!


- in the "search events", add another field for "date range"
	- boolean (when false): search through all events
	- boolean (when true): search through today plus some time around it
		- only when true: show "today +- [%d]", with %d defaults to 7
		- and make it adjustable with the arrow keys when focused (to increase/decrease by 1)
		- and make the whole "today +- [user input area for %d]" gray (or something else to display it as disabled) when the boolean is false
	- and, of course, add keyboard shortcuts around it
		- a toggle for the "all events" or "today +-"
		- a "increase range by 1" (and another for "decrease")
			- and if that shortcut is pressed, it automatically enables the boolean


When you're done, make sure to `git add ...` and `git commit -m "new feature: [1~5 words]"` (note: no multi-line commit messages.)
And update every relevant document: `design/guidelines_C.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`, keeping their tone and short, technical, and light writing style.
