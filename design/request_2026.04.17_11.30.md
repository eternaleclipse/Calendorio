Hello again :)

Please make sure to sync with `design/guildelines_C.md`.
And also add a memory to look for the latest `design/guildelines*.md` and sync with it.

Then, we have some bugs and features to imeplement :)

Bugs

- If I right-click a day with 2 events, select "copy to tomorrow", it works fine. If I then press "undo", it says "undid create 2 events", but only deletes one.
- If I hover/select an all-day event, it bumps up the scrolling of the hours. In the case of having 2 all day events, and selecting them one after the other (that is, pressing up-down-up-down-...), it has the effect of scrolling up until 00:00.
- If I hover over an event, and press "delete", it deletes it. However, afterwards, no event is being selected.
	- Plus, I'm not sure that it went to the trash.
- The search view is missing
- ctrl+p does nothing
- ctrl+f does nothing
- ctrl+g does nothing
- The setting of "break event display", when choosing "show only time", it removes the title from the 1st splitted part.

Features

- Let's replace right-arrow with shift-right-arrow. Having up/down select different events makes left/right select nearby events makes more sense than shifting views
- Let's add a setting for whether we ask for confirmation on deletion (pressing "delete" while hovering over an event)
- Let's find a place to show all extensions. Maybe a tab under "settings"?
- The "menu key", the key that does the "right click", doesn't do anything in our calendar. Let's make it act like a right click. Say, when some event is focused, clicking it should open the right-click menu.
- When right-clicking an event and choosing "duplicate", it creates a new event with a " (copy)" suffix. That's great, but let's have it as a boolean setting option.
- When right-clicking an event, we have multiple options (copy, duplicate, ...). However, when editing an event, we only have "copy" (as well as delete, cancel, and save).
	- Let's move all the right-click options to a hamburger menu at the top-right of the edit-event menu. That is, "delete","cancel","save" should stay where they are, "copy" should move to the new menu, and "duplicate","copy to tomorrow", etc. should also appear in the new menu.
- I think that after selecting a day via shift+right/left, pressing spacebar should open the "create new event" prompt on that day.
- I think that after selecting a day via shift+right/left, it should reset the currently-selected-event to the first event in that day.
- we're missing a "scroll view" shortcut. And, since up/down, shift+up/down, ctrl+up/down, j/k, shift+j/k are taken, how about ctrl+j/k?

- I couldn't find where the keyboard shortcuts are stored on disk. Do we have such a config file? If not, I'd like us to create it.
- I'd like to have 2 new "modes" of "starting" the app.
	- some argv telling "list locations of important files, and exit" (just print to screen the full path to the settings.json, events.json, and so on. Print the paths that would be used if the app would start.)
	- some argv telling "list all keyboard shortcuts, and exit"

- When updating the duration of an event of start+duration, if the duration is "01:58", and the focus is on the minutes, and I press "up", it bumps to "01:59". Great. However, I'd like another "up" to bump it to "02:00" (it currently does nothing).

