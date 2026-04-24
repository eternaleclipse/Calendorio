Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's go through a code-review session :)

Please remember: every comment I give is a discussion. Don't take it as it is.
Listen to the code, see if it makes sense. See what the code really tells us. And discuss it. Don't follow orders blindly. Don't rush into "check-list execution mode". Always keep thinking. Always keep questioning.

- `cli/calendorio.py` looks pretty out of date
	- it has a constant "config path", rather than resolving it like the js does + allow an argv parameter to set it
	- the data dir should be derived from the config + should get an argv for it
	- the "event = {..." may or may not be up-to-date with the js. We need to find a way to make sure it's up to date.

- `electron/cli-handler.js` may also have an out-of-date event data structure
	- we need to plan some comlex test for it, to make sure that any code section we have which creates/reads/messes with an event, is up-to-date with it's format

