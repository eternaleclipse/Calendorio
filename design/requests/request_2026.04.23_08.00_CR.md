Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's go through a code-review session :)

Please remember: every comment I give is a discussion. Don't take it as it is.
Listen to the code, see if it makes sense. See what the code really tells us. And discuss it. Don't follow orders blindly. Don't rush into "check-list execution mode". Always keep thinking. Always keep questioning.

Let's start with a few comments on the "root folder":

- `preload.js`: why do we expose `getDefaultTimezone`?
	- A) It seems like "a tiny detail" to expose in this main file. Shouldn't it be done in a separate file? some utils?
	- B) Why do we expose it at all? Shouldn't it be called like once per startup of the app?
	- C) I didn't find any uses for it. Do we actually need it? where do we get our default time zone from?

- `preload.js`: why does `getExtensionUrls` implement all the logic here, and not in, say, `utils/extensions-loader.js`?

- `server.js` became a very large file. Do you think it's time to export some of it's functions into `utils`?
	- And if so, we need to find a way to distinguish the `utils` folder, as it has 3 different files: utils for electron, utils for server, and utils for both.
