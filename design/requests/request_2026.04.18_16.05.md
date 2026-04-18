Hello again :)

Make sure you recall `design/guidelines_C.md` and `design/new_user_intro_C.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's squash some bugs!

- `utils/consts.js`
	- `createWelcomeEvent` defines both start,end,duration. It should only define 2 of them. That's the core principle of the calendar. Please change it to be "defined-by:start+duration ; duration=15minutes ; start=now() rounded down to the nearest 15 mintues"
	- `'groups.json'` create a `Local` calendar. That's the backbone of all other local calendars. It's name should not be hardcoded, rather a constant (may be in `shared` folder, to be shared between electron and the app itself)
- Changing the "Local" calendar's "default event duration", and then creating a new event, still create it as a 1-hour event.
	- Note that this requires some complex behavior:
		- if the "create new event" menu is "fresh", no edits were made yet. The "new event" should default to the "Local" calendar's defaults.
		- If then the user changes which calendar the event belogs to, then the "create new event" menu should update.
		- For example, if "Local" defaults to 1 hours, and "Local/Sport" defauls to 30 minutes, then once the "change calendar to 'Sport'" is selected, the color, reminders, duration, etc. should "automatically" change in that menu.
		- however, if the user first set a duration, and then changed a calendar, then the color and reminders should change, but the duration should not.
		- The same applies if the user changed the "defined-by", even without changing the duration. or the start/stop times. That is - any manual change to the time of the event should stop the "change calendar" from setting the calendar's defaults.
		- Similarly, choosing a color should override calendar's defaults.
	- Additionally, please make sure that at the "create new event" menu creation, the defaults values which can be inherited from a calendar, are indeed inherited from a calendar. A double-safety would be to "remove" them / the default value of "null", thus not allowing silent errors of failed inheritance, at the creation of the menu and of the field values.
	
