Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)



Let's up our design!

I see that under "edit event", under "repeat", under "until date", the "select date" uses mm/dd/yyyy format.
That's a very bad sign, since it means that our UI is not uniform.
We have a setting for which dd/mm/yyyy or yyyy/mm/dd to use, and this one bypasses it.
How could this happen?
We must investigate!
We must make sure EVERY date input location is uniform.
Are you up for the task, detective?
