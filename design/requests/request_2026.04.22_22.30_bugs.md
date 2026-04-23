Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)



Let's squash some bugs!

Every bug we find is not something to be ashamed of. It's something to learn from!
It's a sign that we need to improve.
Maybe the API we made wasn't clear enough, or wasn't generic enough. Maybe our design documents, or our skills/memories weren't strict enough.
Maybe they were too strict, and narrowed our thinking, instead of promoting exploration of the code and "bare" listening to the code.

- click-and-drag to create an event shows the visualization of how long the event will take, but doesn't open the "create event" dialog
- shift-left-click and shift-right-click copies the calendar, but doesn't copy the color. This works as designe, but now we want it to also copy the color :)
- drag to storage doesn't work
