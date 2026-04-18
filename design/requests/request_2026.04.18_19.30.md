Amazing work!

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's up our design!

Let's do a quality check on each extension.

1. Make sure there are no "unexposed APIs". no unwanted unwanted imports. That all the calls are legit.
2. Make sure the app can live without any single extension.
3. And that the keyboard shortcuts each extension registers are assigned in a non destructive way (e.g. via placing a 'action_name : key' in some setting file, which will crash the startup of the app when the 'action_name' will be non-existent)
4. make sure each extension is well written, clean, up to standard
