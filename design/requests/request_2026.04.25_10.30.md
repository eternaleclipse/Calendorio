Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


May I ask you to put on your User Interface Designer hat?
We have a tiny problem to solve: regarding tiny events :)

Events shorted than 30 minutes have their text sort of hidden.

Especially, for example, I have an event for a few hours until 09:10, then 09:10 -> 09:20, then 09:20 -> 10:00.
That middle one is almost completely hidden. The last event goes on top of it, it seems like.

Additionally, a 30-minute event has it's title visible, but it's duration cut in the middle.
That's with zoom setting of hour-height=48 pixels. After a single zoom-in, that event fixes itself.

What can we do for such cases? How would you handle them?
Do you have all the data you need? do you need me to take a screenshot?
