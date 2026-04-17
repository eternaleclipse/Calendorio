Hello again :)

Please make sure to sync with `design/guildelines_C.md`.

Then, we have some bugs and features to imeplement :)

Bugs

- The search area is still bugged. It's not shown. CTRL+F / CTRL+P do nothing.
- In the edit-event menu, the last item (background/theme) is hidden behind the delete/cancel/save lower bar. That is, the scrolling of the middle part of the menu doesn't take into account that the lower bar "is on top of it"
- Hovering over an event, pressing "menu" (or right clicking), opens the right-click menu. Then, pressing `esc` doesn't close that menu.
	- in fact, that "esc" loses track on which event is hovered.
	- the expected behavior is: first "esc" = close right-click-menu, keep hover selection. second "esc" -> lose hover selection.
- Hovering over an event, pressing "menu" (or right clicking), opens the right-click menu. Then, pressing up/down doesn't move between selections in that menu. Instead, it changes the hover selection to another event.
- Pressing `esc` while dragging an event (moving it) does nothing. It should "stop everything" and pop the event back at the original location.
- Pressing `esc` while dragging an event's edge (extending it) also does nothing.
- After creating an event, it should be the one selected (to ease quick-editing it, say, by shift+up/down)
- Open shortcut menu -> add a shortcut -> at this point, nothing is in selection -> press enter -> it *does not* save-and-close the shortcuts menu (esc does work though)
- Save for the trash: Using "Tab", I selected some event's "recover" -> press enter -> at this point, nothing is in selection -> press enter -> it *does not* save-and-close the shortcuts menu (esc does work though)
- Sending an item to trash (deleting it) doesn't update the trash view. I need to close and open the entire app to refresh the "Trash (%d)" amount on the side, as well as to refresh the actual items in the trash.

Features

- "ctrl+D" duplicates an event. So does "right click -> duplicate". Let's have "ctrl+shift+D" act as "copy to another date" (thus prompting a "choose date" prompt)
- Let's expose the time-zone to the event-creation dialog.
	- "start time" has a time-zone, and so does "end time", but "duration" does not.
	- for "start time" or "end time", if they appear (which is based on "defined-by"), let's show a "timezone" selection below it.
	- Have a setting, ON by default, for "show time zone below time selection" (boolean)
	- If the time zone is "null", show something like "default (+3 GMT)"
