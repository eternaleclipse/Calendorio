Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's up our design!
We're up for something huge this time.

We've done a lot, and we've done well. Yet we want even more!
Bellow, I'll list a bunch of new features. This will be a very big list.
I split it into 4 sections:
1. before calling the app "stable"
2. after calling the app "stable"
3. For mobile
4. Extra stuff
The order is (1) first, (2) second, and (3) and (4) are interchangable.

What I'm asking you to do is not to implement any of it, rather to help me create a guideline, a plan, for new sessions to come which will implement it.
I think we should create 6 documents:

- `design/the_great_planning/base.md`
- `design/the_great_planning/01_before_stable.md`
- `design/the_great_planning/01A_review_and_test.md`
- `design/the_great_planning/02_after_stable.md`
- `design/the_great_planning/03_mobile.md`
- `design/the_great_planning/04_extra.md`

Each document will have a "prefix" and a "suffix".
The prefix will include basically what I've written here at the very beginning: look at the design documents, follow the design guidelines, look at the entire code, don't have a narrow view, don't rush the checklist, always do what's best for the entire code, for the app.
And it will also give special focus to 2 design decisions we have: each action should have a keyboard shortcut (it may have something assigned by default, or it may not, but it must be present in the keyboards-shortcut menu), and everything that can and should have a settings option, will have a settings option.

The suffix will have a reminder of the sort of:

- Update the design documents with new features
- For each feature separately, use `git add ...` and `git commit -m "Session %d: %s"` with %d being the session number which I'll provide manually each time, and %s being a very short, 1~5 words, describing the feature. No multi-line commits. That's exactly the format.

Okay?
Let's do it!
Here are the (very long list of) features!

1. before calling the app "stable"

1.1. Settings update

1.1.1. settings per extension

- addition to extensions API: add a "settings per extension": a place in the settings (both in the file and in the json/datastructure) for something like "all_settings.extensions['my_extension'] -> dict of settings"
	- and move the existing extensions' settings over there

1.1.2. settings sections

- settings categories
	- let's make the settings menu have different categories. That is, there are a few "tabs" (currently there are "general", "logging", "extensions").
	- Let's make it have the following hirarchy: both tabs, and "groups" under each tab.
	- The way tabs currently work: pressing a tab "refreshes" the menu to fit the height of the available details. That's a nice idea, but it causes the top-bar, which is the place that has the list of tabs, to "jump" around after each tab selection. Let's try to keep the top-bar constant.
		- Note that this should be implemented in a way that's future-proof. We may want tabs for other menus in the future. This change should support it.
		- For example, we can change the "generic menu" to always have tabs. And, in the case of a single tab, to not show the "tabs" section, thus keeping all the other menus unchanged (maybe the internal API will change from "give details" to "give a list of length 1 with details")
	- Additionally, under each tab in the settions, I'd want each "group" to have a sort of "header" (not in the html sense) which is collapsible.
		- sort of like a "row" saying "Time Settings" with an arrow-down at the right. And under that section, have the "time format" or "date format" etc.
		- another section with. I don't know, "view settions", or "event settings".
	- The point is that this change should end up with *very clean* code.
		- both clean in the sense that the code creating the different items in the menu is clean (probably a "dict in a dict" - {"tab_name": {"section_name": [item_1, item_2]}})
		- As well as a clean design, extensible to other menus. Not a patch for this one only.
		- And clean in the sense that the user interface is intuitive

1.1.3. settings tabs

- have different "tabs" (not the exact term. It's probably more of a (1.1.2.) similar vibe)
	- for example, for extensions
	- another example is colors, to allow adjusting the css maybe (probably not all of it, that's huge, but maybe background, fonts, I don't know, something like it)
	- other configs, with titles for different sections, and having each section foldable, to keep the huge list of options somewhat organized

1.2. Handling multiple events

1.2.1. Group events

- What's the status of "group events"?
	- I think `frontend/js/storage/group-ops.js` may be related, but am not sure. It may just be handling different calendars, and calling a "calendar" "group". If that's the case, we need to plan and see how to rename it and its functions (and maybe everything related or everything using these functions)
	- (In case the naming wasn't clear, "group events" was a concept we've discussed in the past, it may be in some design documents or some parts of the code, or it may not be. The concept is rather simple - a powerpoint-like "group items", where you ctrl-click a few items, right-click and choose "group events", and then these events act as one. For example, when dragging the group, all the events move together.)

1.2.2. Select all & mass edit

- After searching for events, have a "select all" option, so that we could group them.
	- maybe "ctrl+enter" would fit a default keyboard shortcut for it
- Additionally, have a "mass edit" option in the right-click menu when selecting multiple events.
	- One such option is "shift all by", which will open a dialog for "delay all events by HH:MM"
	- Another option is "move all to calendar", which will open a drop-down dialog to select calendar
	- Another option is "toggle all-day" / "toggle break-event" / "toggle Uncertain" / "toggle background"
	- In other words, there should be a "mass-edit" menu that will open once right-clicking and selecting "mass edit". And this menu will have an equivalent amount of fields to "edit single event", but each field will be altered. e.g. "single event : start time" --> "mass edit : shift start time", or "single event : location" --> "mass edit : override location for all events", or "override all-day/break/uncertain/background"

1.2.3. Multi-selection

- selecting multiple events
	- A) the keyboard shortcut is broken. `ctrl+up/down` is reserved for "extend/shrink event". Let's replace it to "Alt+up/down" (and keep alt pressed to make "alt+space" toggle add/remove from the multi-selection)
	- B) the highlight color - amazing
	- C) right clicking one of the selected events "breaks" the multi selection, and treats it as right-clicking this singular event.

1.3. Extension groups

- Before entering the stable phase, it's a good time to update the loading phaseof extensions.
- Adding "dependencies" for extensions will allow us to make a "base" extension, which has no code, only dependencies, thus it will contain all the other extensions, and it will ease the "discover all base extensions by file name" thing.
- We should also add a path in the settings for user extensions, to also load/discover from there
- after having extension groups, we should split the base extensions into "core" and "base". "core" will be the ones we can't live without, such as ctrl+z or trash. "base" will be all the rest. navigation may also be a part of core.
- and after we have extension groups, we can move the trash (and its UI) to an extension

1.4. menu system refactor

- We'd like to refactor the "menu" system - trash menu, settings menu, shortcuts menu, even the right-click menu
- they should have a uniform interface (at least a base one for all, and a "floating" one for everything except right-click)
- the handling of "enter", "esc", arrow keys, etc. should be handled in the interface
- it would ease the creating of new menus in the future


post-1. pause and think

- After finishing all these features, we'd like to
	- I will: manually test everything
	- I will: CR the code
	- I'd like you to: take another look at the entire code, and see if we can fix somethings
	- maybe we'd even start having real tests
- And then we'd move to version 0.2.0, and onto phase 2
- These should go into `design/the_great_planning/01A_review_and_test.md`.
	- if you can add there an exaustive list of what we should test, it would be nice.

2. After calling the app stable

2.1. copy event details

- add a "copy event details" option
	- to the "right click on event" options
	- to the "3 dots" at the top-right of the "edit event" menu
- and add a "right click on empty space" option: "paste event from details here"

2.2. placeholders

- add functions to placeholders, in a security focused way. For example: title="prepare for meeting in {{day_name_short((%d + 3) % 7)}}"
	- also, apply "smary modulu" automatically. (That is, months are mod-12, weekdays are mod-7. day-of-month is complicated so no modulu, year-as-2-digits is mod-100)

2.3. custom views

- we don't yet have a way to save custom views
	- reminder: a custom view is a combination both of the view-type (day / N-day (and which N) / week / month), and of the selection of which calendars are shown/hidden
	- reminder: quick-switching between views should be done, in addition to the current keyboard shortcuts, via "ctrl+alt+p" which will open a "choose view" menu (out the of default views, as well as the saved custom views, as well as adding a "save current setup as a custom view" button)
	- they should be saved in, say, `views.json`

2.3.1. month view

- We can add the conclusions from `design/reflection_0.1.5_2026.04.20.md`, saying
"""Month view is the odd one out. The time-grid views share a clean factory (`createTimeGridView`) — day, nday, and week are all thin wrappers. Month view stands alone with its own rendering pipeline. This isn't wrong, but it means month-specific features (event click handling, selection highlighting, context menus) often need separate implementations. Long-term, a shared "event indicator" component that both month and time-grid views use could reduce this divergence."""

2.4. Storage area

- storage area
	- an extension
	- the sidebar is on the left, this will be a day-column on the right.
	- this will not be a day bound to some date, but rather an "empty day" - a place to store events we wish to put
	- usage example: in week view, planning the week. Placing some "see friend X" or "study for 4 hours" in the storage area, and throughout the week, seeing when there's time, and sometime moving those events from the storage area to sometime in the week
	- the storage area will be "gloabl": shared across all weeks, and shared between day/N-day/week view (or any other custom view which uses day columns)
	- we need to add a keyboard shortcut for
		- when focused on event in the "real" view: "move selected event to storage"
		- when focused on event in the "real" view: "shift focus to storage"
		- when focused on event in the storage: "move selected event to 'real' view (to the currently-selected-day)"
		- when focused on event in the storage: "shift focus to 'real' view"
		- clear storage
		- toggle show/hide of storage (like toggle side bar)
	- and, of course, add each of those actions to the undo stack

2.5. Update event edit order

- We added a lot of fields, now we should re-order them
- the most common ones should be on top
- maybe:
	- start time
	- duration
	- defined by
	- description
	- location, web link
	- fields (all-day, break, wobble, transparent)
- maybe, by putting the fields at the end, adding a grayed-out text near each field reminding the user of the keybinding to toggle it, would be a nice excuse to put them last. But maybe "break" and "all-day" should be at the top? or after defined-by?
- time-zone should be below start/end time, but it's shown/hidden according to settings
- maybe we can create a settings for the order of all the fields? That would have to take fields from extensions into account

2.6. Work on simple browser

- We should allow the app to either start via electron (in our `npm start`, which already works, that's what we're doing now), or via a simple browser, such as opening `index.html` on firefox
	- it may cause too much trouble to get access to the files on the disk this way, which would lead to discarding this idea
	- or we may overcome it with a very simple server, which would only do "read-write" to the data/settings folder
- And if we make it work, we could have selenium! leading to (2.7.)

2.7. Testing

- selenium? playwright? testing on android?
- we should have unit tests, but I'm less worried about that
- we should have e2e tests.

2.8. cycle event navigation

- currently, "tab" (and "shift tab") cycles events in the same day.
	- we should make it a boolean setting: should it cycle, or should it stop at the last/first event of the day
- similarly, we have a setting for "if we navigate to the next event, and that event is at the next day/N-day/week/..., then jump the view onto that time"
	- if that is off, then we should have another setting, boolean, whether to cycle or stop at the last event in the current view

3. Mobile

3.1. App

- well, we'd need to create an android app. That's a huge thing. Event if it's a simple webview.

3.2. Special keyboard

- similar to `Obsidian` mobile keyboard, we can also add a floating keyboard, defaulting to being at the bottom of the page, which would be
	- customizable
	- it would have every keyboard shortcut available. Each shortcut could be assigned a letter/and emoji, and it would represent it as a box in the keyboard
	- the order of the bottons on the keyboard would be customizable
	- it would probably be a list, which may be wider than the screen, thus will require scrolling with swipe motion
	- thus it would expose the great keyboard-shortcuts powers of the PC into Andoind


4. Extras

4.1. ical files

- allow importing `.ical` files
- allow exporting to `.ical` files
- allow exporting "only selected" events into `.ical` file
- allow searching, and exporting the search results into `.ical` file

4.2. gmail integration

- allow viewing (read-only) of gmail calendars
- allow adding (read-write) of gmail calendars

---

A pretty huge list, wouldn't you say?
Some tasks seem a bit daunting, with a huge refactor. We should discuss them. They may not be worth it.
We will eventually get to everything, but we may change the order of things. Maybe some "level 1" or "2" tasks should move to "post 4". maybe vice-versa.
Anyway, I trust we can do it.
Ready to plan the design?

---

Oh, and one more thing. Very important. Don't just take my word as a given. I'm asking you to help me plan because I trust you.
Question my ideas. Question my implementation guidelines. If something sounds off, sounds unintuitive, sounds very complicated for little to no gain, please do tell me about it.
Please research the code. Listen to the code. See what's best for the code. Don't just blindly follow instructions. Look at the big picture. I may be wrong, and so are you. Let's do it together :)
