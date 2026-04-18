Hello again :)

Make sure you recall `design/guidelines_C.md` and `design/new_user_intro_C.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's up our design!

I opened the "edit calendar" (specifically for calendar "Local", changed the default-event-duration).
After changing, I pressed "enter", and nothing happened. It didn't close-and-save the menu.
What's bothering me is that this is a sign of bad design across our code.
All of our menus should have uniform infrastructure. We don't need to handle "enter" or "esc" or "tab" or anything specifically for each menu.
This requires some research into our code.
We need to look at all the menus (I remember "shortcuts", "settings", "edit event", "edit calendar", "trash")
and make them use the same code infrastructure.
There's also the "right-click-menu" button, which should have whatever's possible to use similar code.

I trust you to do what's best for the code. To improve our design, and not add a small patch to solve it.
Let's go :)
