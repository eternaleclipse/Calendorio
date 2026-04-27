Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's up our design!

I found yet another bug in the "rules" menu.
The bug is the following:
If we open the rules menu, and press the down arrow to cycle between the different rules, the down-arrow "gets stuck" on the last rule, and doesn't go down further to "new rule"
Thus, I used "tab" to cycle between the clickable elements, until I reached "new rule"
then, pressing "enter" brings the "edit rule" of the selected rule (which down-arrow got stuck on)
Thus, that's 2 bugs: down-arrow not reaching "new rule", and having the selected rule override the "enter".

Now, I don't want us to fix those bugs.
There were way too many bugs regarding the handling of this menu and keyboard navigation inside it.
(You can find mutltiple changes to that in the git history)
I want to understand why it happens. Not the bug, but the failure to fix it.
It is a sign that our code is messed up. It's patches upon patches.
This behavior shouldn't happen.
We probably entered "let's fix this bug" mode, or "let's add this single feature and not look around" mode something in the past.
These are really bad modes.
What I want us to do now is not to fix the 2 bugs, but to understand the design of the entire codebase, the "modal" object, and the keyboard "hooks"
and see how we failed to implement the "rules" menu properly.

Good code design, good "modal" design, good keyboard shortcuts design, should guide every new feature to effortlessly capture all the behaviors our design principles dictate. And we failed misserably here.
We have to see how to improve our code design.
And for that, we have to understand what's going on at this point in time.
In the entire code base. Not just in the "rules" menu.
Because we can't have every menu care for itself. That's bad design.

What do you say?
Can you investigate what went wrong in our code design that led to failing to create the "rules" menu according to our design principles?
