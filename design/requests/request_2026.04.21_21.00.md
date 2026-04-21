Hello again :)

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's add a new feature!


Let's make it so that click-and-drag on an empty area will create a new event.
The new event will start at the time of the "click", and will end at the time of the "release".
(Align both times to "align" time from the settings (which should be 15-minute by default) )
Also, make it visual: show a box which will be the new event, and resize it along with the dragging.


When you're done, make sure to `git add ...` and `git commit -m "new feature: [1~5 words]"` (note: no multi-line commit messages.)
And update every relevant document: `design/guidelines_C.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`, keeping their tone and short, technical, and light writing style.
