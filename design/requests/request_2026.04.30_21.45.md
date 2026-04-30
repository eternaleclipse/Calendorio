Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's fix a feature!

When taking an existing event and moving it to the storage, it, internally, keeps its date. So that upon returning the event back from the storage, it returns back to the same date.
There's a problem however with events which are created in the storage.
They are created with an internal date of 2000/01/01. So bringing them back from the storage brings them to an unusable place.

I think that we can solve it with 2 additions:

1. Add a way to have "if internal-date is dummy-value -> bring back event to [today]"
(This may keep the dummy-value to be 2000/01/01, or we may use "null" or something)

2. Create another keyboard shortcut.
Currently, we have "bring back from the storage", which can be called "bring back from the storage back to the date from which it was taken"
I think we should add "bring back from the storage to [the selected day]"
And then, removing the keyboard binding from the existing shortcut (keep it with no binding), and assign the bindings to the new shortcut

How does that sound?
