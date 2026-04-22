Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's add a new feature!


A way to shift the N-day view anchor.
Currently, the way the anchor for the N-day view is chosen, is a reasonable choice, and we like it.
However, we want to add something on top of it - a way for the user to shift the anchor.
That is, pressing "shift+left/right" moves N days. We'd like a way to move 1 day.
This, of course, will stay "in the RAM", and will not "survive" restart of the app.
Maybe "Ctrl+shift+left/right" would fit.

Notes:

- this would also move the current-selected-day. In fact, it will keep the relative position (e.g. the 2nd day in the view), but since the view shifts by 1, then so is the current-selected-day.
- we'd like it to also apply on a week view, but we're not ready for it yet. This would probably require to "fork" the week view into a custom 7-day view, and shift it instead. And then, for the rest of the session (i.e., still in RAM), to make this temporary-7-day-shifted-view replace the week view.
	- If you think that we're ready for it, please tell me
	- If you think of a more elegant solution, please tell me
	- Otherwise, I'll keep it in mind for when we create the custom views


When you're done, make sure to `git add ...` and `git commit -m "new feature: [1~5 words]"` (note: no multi-line commit messages.)
And update every relevant document: `design/initial_guidelines.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`, keeping their tone and short, technical, and light writing style.
