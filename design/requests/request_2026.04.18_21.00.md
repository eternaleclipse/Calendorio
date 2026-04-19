Hello again :)

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

I have a few ideas for new features!


- keyboard shortcuts for event "marks": "toggle break", "toggle uncertain", "toggle theme", "toggle all-day" (which will activate both when hovering over an event, and when in the edit-event menu)

- If I "ctrl z" a "delete event" (i.e. revive the event), I'd want that event to "grab" the focus, and be the one highlighted.

- If a multi-day event is shown in the "all-day" area, add a suffix to its title: "{title} (day %d/%d)"
	- add this suffix regardless if it's a "regular" event or an "all-day" event.
	- Add a setting to "add day index suffix to events in the all-day section", and "add suffix ... in regular section". (2 different settings, both are boolean)


- Look at this table:
| Shortcut | Action |
|----------|--------|
| `Shift+←` / `h` | Previous (view unit — day/week/month) |
| `Shift+→` / `l` | Next (view unit — day/week/month) |
| `←` / `Shift+H` | Previous day (also selects first event) |
| `→` / `Shift+L` | Next day (also selects first event) |
	- A) let's make `h,l` match the arrows. That is, `h` should become `shift+h`, and `shift+h` should become `h`.
	- B) the 'shift' actions currently don't auto-select the first event in that view

- how comes, under `design/new_user_intro_C.md`, there's a keyboard shortcut for each scope-toggle of the search, except for "trash events". Please fix it. Add a keyboard shortcut for it, and update the document.

- change "max undo stack" from 100 to a setting parameter (which will default to 1,000)

- remove "default event duration" from the settings. This now should be in the "Local" calendar, and events should inherit from it.
	- and take a look around the code. Make sure the code is nice, neat, and works well with the "inherit from Local ; Local is the default calendar" features. 

- In the search extension, highlight the date if it matches today (maybe use a different font color)


Please make sure to update
- `design/new_user_intro.md`
- `design/technical_user_intro.md`
- `design/guidelines_C.md`
- `design/extensions_API.md`
if relevant, after adding each feature.

Additionally, please `git commit` each new feature. Use `git add ...` and `git commit -m "Session 26: <short message>"`.
(For example: `git commit -m "Session 26: ctrl+z auto-focus restored event"`)

Thanks!
Let's go :)


----------------------

oops. I meant `design/guidelines_C.md`

More importantly:
How does the code design work?
On the one hand, I thought that `calendar-app/frontend/js/extensions/event_modifiers.js` is responsible only for "uncertain" and "theme".
So it should add the keyboard shortcut for those, and the main/core should add the keyboard shortcuts for the rest.
On the other hand, it is nice that all the keyboard shortcuts appear in the same place.
What do you think? What should we do? What's the best design?
I think that splitting the "break" and "all-day" functionality from the core app to an extension is also on the table, although I'm not sure how big of a refactor that will be.
Can you please do an extensive research on what's the best design here?
