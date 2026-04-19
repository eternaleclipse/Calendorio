Hello again :)

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Let's leave our code better than we started :)


Let's up our design!



unused file

I think that `frontend/js/util/searchable-list.js` is not being used.
A) Please conduct a research to tell me if other files are also unused.
B) Please think and plan how to integrate it.
- It may not even need integration, and everything may be fine without it
- It may need to be integrated, and we made a blunder saying all over our design documents "every menu is searchable", while in fact not implementing it.


Code review
note: some files were moved since this CR was done, but I think that most issues still persist even in the new file location

- #design: `utils/consts.js` has a static list of extensions. This is the list that will-be created if no config file exists. Why don't we make this list dynamic? `if no config file: create config file which loads all the [dynamically find all the extensions provided by us, in the core app] extensions`

- #design: `frontend/js/app.js` does 2 things: create functions, and handle the bus. I think it should only handle the bus.
	- similar to the refactor we did on `preload.js` (which I encourage you to find the before-and-after in the git history, see the diff of the file)
	- we'd like to do a similar refactor. Move the functions to other file (or files), and keep `init()` clean
		- we can, for example, split `init` into [`init`, `init_bus`, `init_subscribe`, `init_keyboard`, etc.]

- #naming: some files are named `consts.js`, other `constants.js`. Let's make them all `consts.js` (if that's possible)

- #blunder: `frontend/js/consts.js` defines new groups as `parent_id: null`, while it should be `parent: Local-calendar`

- #blunder: `frontend/js/storage.js` has some functions without `export`, and then exports them at the bottom. Is this a blunder from our ESM migration? Is there a reason not to put the `export` in the function declaration?
	- Additionally, you can see in `frontend/js/consts.js` that it does "imports" followed by "exports" right under (of course, this is just the exports out of the import section). We can follow this convention here.

- #design: `frontend/js/views/time-grid-view.js`: So far, it proved itself as working great. however, in the code, there's one huge function. Can we refactor this file to be more readable? To split it into functions in a clean way?
	- and a similar question to `frontend/js/views/month.js`

- #design: `frontend/js/util/logger.js` has a `BUS_EVENT_LEVELS` constant list. It lists the event bus actions. How can we make sure this list updates when new events appear?
	- the best I can think of is a very hacky test, running on `app.js`, grepping bus-event declarations, and making sure this list has them all. I don't like this solution, so I hope you can come up with something better :)
	- A "place a comment here and there" or a "have a sensible default behavior" are also valid solutions.
	- But, whichever solution you choose, please ask me for confirmation.

- #design: `frontend/js/interaction/drag.js`
	- A) Why is it all alone in this folder? Is this really the right place for it? Maybe other files should be here too?
	- B) This file may need a refactor. It has some long functions. (It may be fine as it is. We need to look and think about it.)

- #design: `frontend/js/extensions/command_palette.js`: It has `onGlobalKey` handling Enter,Up,Down,Esc.
	- You know, I would really like a unified "menu" interface, handling all of those...
	- It would apply to this command palette, to the settings-menu, edit-event-menu, trash-menu, edit-group-menu, even the right-click-menu.
	- This needs some serious planning.


Files that may need refactor
instruction: look at those files, and give me your judgement
- frontend/js/keyboard.js
- frontend/js/state.js



When you're done, make sure to bump our minor-minor version, `git add ...` and `git commit -m "Session 33: refactor"` (note: no multi-line commit messages.)
And update every relevant document: `design/guidelines_C.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`, keeping their tone and short, technical, and light writing style.
