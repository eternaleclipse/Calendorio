Hello again :)

Make sure you recall `design/guidelines_C.md` and `design/new_user_intro_C.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's fix a few bugs :)

- when pressing "enter" in the right-click menu, nothing happens. No matter which action is chosen.
- When hovering over one of multiple recurring events, all events are highlighted. This is great. But we should also "extra highlight" the selected event, because it's not clear which one's hovered.
