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



In the storage area, we have 2 things:

1 - the scrolling of the storage area is synced with the scrolling of the main view. However, we have 2 scroll bars. That's unnecessary.
I think we'd want to keep the scroll bar of the main view to stay at the right edge, even when the storage area opens, if that's possible

2 - when click-and-drag to create event in the storage area, there's a weird interaction with the scroll position.
If we're scrolled all the way to the top, it works fine.
If we're scrolled down, then an event is created a few hours below where the mouse is.
For example, when scrolled all the way down, an event is created 7 hours below the mouse location.
