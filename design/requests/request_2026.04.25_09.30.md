Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's add a new feature!

Let's make `p` do "create an avent right after ([P]ost) the currently selected event", and `shift+p` create an event right before.
Right after : new event start time = selected event end time
Right before : new event stop time = selected event start time (thus, respecting the default calendar's default duration)


When you're done, make sure to `git add ...` and `git commit -m "new feature: [1~5 words]"` (note: no multi-line commit messages.)
And update every relevant document: `design/initial_guidelines.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`, keeping their tone and short, technical, and light writing style.
