Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's add a new feature!

Looking at the shift-right-click to copy (some of the details), shift-left-click to paste.
That's an amazing feature! It's really helpful!
2 things I would add:

1 - An indication. After pressing shift-right-click, let's keep a memory on which was the last event we copied.
Then, "in the middle of shift-left-click", i.e. once shift is held, let's add some highlight (such as a green line around the event, similar to the white line we have for other highlights) around the "source" event (with a fallback to "if it doesn't exist / deleted, don't highlight anything")
This will give a nice indication to "which event did I copy?"

2 - a "reset" for the clipboard: shift-right-click on an empty space will "clear" the "clipboard".


When you're done, make sure to `git add ...` and `git commit -m "new feature: [1~5 words]"` (note: no multi-line commit messages.)
And update every relevant document: `design/initial_guidelines.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`, keeping their tone and short, technical, and light writing style.
