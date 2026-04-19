Hello again :)

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's add a new feature!


- "jump to date" should support a day format according to the setting, and not force yyyy/mm/dd.
- And make sure that other areas that use date format also follow the settings.

When you're done, make sure to `git add ...` and `git commit -m "new feature: [1~5 words]"` (note: no multi-line commit messages.)
And update every relevant document: `design/guidelines_C.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`, keeping their tone and short, technical, and light writing style.

------------

Can we add support for "MM/DD" or "DD/MM" (according to settings order), and also for "DD"
That is: if 2 digits (not counting separators): day only
if 4 digits (not counting separators): day+month
if 8 digits (...): day+month+year
How hard would it be?
Please give it a well though-out answer. It's quite a design, we need to listen to the code and see what it tells us
