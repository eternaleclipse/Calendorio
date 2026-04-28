Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's fix a feature!

When pressing `p` on an event which is defined-by start+duration, and is split in the middle by a break, the new event that's created is created at the "start-time + duration", that is, it doesn't take the break into account.
It probably also happens to shift+p or ctrl+p


When you're done, make sure to `git add ; git commit`
And update every relevant document: `design/initial_guidelines.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`, keeping their tone and short, technical, and light writing style.
