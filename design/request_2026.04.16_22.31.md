Hello there :)
Please recall `design/guidelines_C.md`
Then, please fix the following bugs:

- The calendar opens with "Failed to load extension command pallette.". It points to the console logs, but all it does is say `loadAllExtensions	@	app.js:63`, which doesn't help.
	- A) Let's try to add some better logs. Maybe print the exception / stack trace?
	- B) Let's fix the loading of this extension.
- Under "Edit -> Select all" (ctrl+a), it just selects the raw text. I expected it to select all events. Let's just remove this option. There's no need to select all.
	- but this may be some electron thing. If it is, then we need to design this whole panel.
- right click event -> copy to another date
	- A) It doesn't work
	- B) It presents the time as MM/DD/YYYY, whereas events show YYYY/MM/DD
	- C) I don't find the setting to determine how dates are represented in the settings.
		- C.1) We should add this setting to the settings menu
		- C.2) We should use this setting both for the "edit event" menu, and for this "copy to another date" menu.
- There's some event, which is start+duration. I create another event, which is a break, which splits the first event. Then, if I try to edit the first event, or rather the top half of the first event, then
	- A) the dialog shows it as start+end
	- B) the dialog shows the times of that first half, rather than of the entire event.
- The "transperent" option now has the events as "sort of transperenty black" on a black background. I think we previously had it be the same color, only the opacity changed.
- If I select an event, and "shift+down arrow" it all the way to the next day, it works flawlessly!
	- the downside is that when the event moves to the next day, the calendar scrolls as far up as it can. However, the "day" and "all-day events" areas, I assume, are hiding the top part of the hours, thus hiding 00:00 and 01:00, thus having 02:00 be the top-most shown hour.
- If I enter the settings, and try to update some field. I left-mouse-button-down at the start of the text, drag the mouse all over the text, and, a bit extra, so that when I release-left-mouse-button, the mouse is outside the settings menu. This causes a "Discard changes" prompt.
	- A) That shouldn't happen. I understand why the app can think of this as clicking outside the menu, but it's not the case.
	- B) No matter what I answer in the prompt, a second prompt appears. (And that's it, no third prompt)
	- C) No matter if I answer "discard" or "cancel" (answering the same twice), the settings menu closes (and discards everything).
- If I edit some field in the settings menu, and press "enter", it doesn't "save and close" the settings menu.
- In the "edit-event" menu, cycling fields with "TAB", and hovering over the "all day" or "break" checkboxes, highlights these boxes in orange. That's great. However, the same highlight doesn't happen for the "uncertain" or "background" checkboxes.
	- If this is something that happened because "these are checkboxes created by the extension", than that's not a good excuse. We need to solve it properly, and not rely on future-extensions remembering to highlight their fields
- Additionally, the highlight for the "defined-by" radio buttons, and the something that's between "choose calendar dropdown" and "enter hex color" (I'm not sure if it's the "inherit color from group" or the "color picker") are not highlighted (and thus I'm not sure what the second one is)
- If I right click an event, so that now the right-click menu is open, and then I left-click somewhere else, specifically in an empty spot, that should close the right-click menu, instead of the current behavior which is both closing the right click menu, and opening the "create new event" menu.
- If I take an existing event, edit it, and mark "all-day event", and save, then the "defined by", as well as the start time and duration, are kept for the event.
	- When thinking about it, I think that it's not entirely bad, since it will help reverting it back to non-all-day event.
	- however, the UI is confusing. Thus, I think that when "all-day event" is selected, the "defined by" and the "start/stop/duration time" in the edit-event menu should be hidden.
	- Plus, note that a new all-day event (created by clicking on an empty spot in the all-day-events area) defaults to "defined-by start+duration", "start 00:00", "duration 1hour", while I think that it should default to "start+end, from 00:00 to 23:59"
- the "keyboard shortcuts" menu is too wide again
- the "keyboard shortcuts" menu is empty. No shortcut is shown.
