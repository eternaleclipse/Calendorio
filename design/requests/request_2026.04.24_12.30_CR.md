Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's go through a code-review session :)

Please remember: every comment I give is a discussion. Don't take it as it is.
Listen to the code, see if it makes sense. See what the code really tells us. And discuss it. Don't follow orders blindly. Don't rush into "check-list execution mode". Always keep thinking. Always keep questioning.

- `browser/api.js`: I think that a helper util wrapping `if request == 'GET' and page == '/something' ... return 'content type'`.
	- say, `attempt_handle_request(type="GET", route="/file", optional={"content_type"="text/plain"}, callback=...)`

- `utils/config.js`:
	- `loadConfig` can be simplifies by moving `if !found` before `if found`, thus not needing the `if found`, and just do `configPath=found`
	- Additionally, maybe add a `_configPath=null` to the "catch" section, since if we "found" it, but it ain't working, then it's not the actual config file. Although I'm not sure what the implications of it is, it may be a bad idea, I'm not sure

- `frontend/js/app.js`
	- why does `app.js` handle the open/collaped of the sidebar ('calendar-panel'), and `frontend/js/core/extensions.js` handles the same for right panel ('right-panel')? Both panels are defined "together" in index.html. So I believe that both should be handled somewhere close-by in the code as well. Is there a problem with having them both in `app.js`? Or should they both be in `extensions.js`?
	- `app.js` was once a huge file. Then we exported most of its logic to other files, and kept it as slim as possible, with the minimal `init` that really needs to be in *this* file. You can see it in the way `initBusHandlers` is implemented. Thus, I think that:
		- `loadAllExtensions` should move to a `util/something` file
		- the "on soft-undo" stuff belong in the undo extension, not here, I think
		- the content in `initSubscriptions` (zoom, currentView, currentDate) may, I'm not sure, move to a util file
		- `getPlatform` can be in-lined to the `console.log` that uses it.
		- there are other mulit-line initializations in `init`. I don't like it. I think that `init` should just have one-word calls, such as `startWatching();`, `setupBusLogging(bus);`, or `initPlatform();`. Not that long init-keyboard section, for example

- `frontend/js/consts.js`
	- do we have a test verifying that the list of constant settings under `settings:      () => ({` is synced with the list of settings created in other places throughout our code?

- `frontend/js/http-backend.js`
	- what's this file? Is it used by something? I think we may be able to remove it

- `frontend/js/keyboard.js`
	- I honestly don't have anything against this file. But I will ask you a question: do you think that this file got more and more "additions" over time, and do you think that you can re-organize it in a cleaner way?

- `frontend/js/state.js`
	- where does `ndayCount: 5,` come from? I saw `ndayCount: s.nday_count ?? (isNarrowScreen() ? 3 : 5)` in `app.js`. Why do we have 2 different ways of doing this? This is inconsistent, which goes against our design principles.
	- Why are [`resolveEventColor`, `resolveEventReminders`, `resolveCalendarDuration`] defined here? Don't you think they fit better in another file?

- `frontend/js/storage.js`
	- nice! That's a really nice file! We should strive for other files to also be so clean :)
