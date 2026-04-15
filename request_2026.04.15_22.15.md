Bugs:

- the highlight around background (transperent) events is a different color. We should use the regular white.
- in "create-event" popup, after typing a title, pressing "enter" does not create the event.
- pressing "undo" doesn't refresh the visual (it says "undid create event", but the event is still there). Pressing View->Reload fixes it.
- with an "all-day" event selected, pressing "shift+up/down" changes its start time. This shouldn't happen. An all-day event starts at 00:00 and end at 23:59.
- the keyboard-shortcuts menu is empty
- pressing "esc" with the trash-view open doesn't close it. It also doesn't close the "settings" view.
- the trash-view doesn't have ctrl+f
- Under "edit-event", pressing "TAB" moves through the different fields UNTIL it reaches the "choose time". Then, it may go to "default js engine" or something, as pressing TAB or SHIFT+TAB moves the selection to some entirely different place.
- Marking an all-day event as "uncertain" (wobbly) makes it invisible. The wobbliness is probably not fit for such narrow event boxes.
- In the search on the side, there are 3 areas: the search box, fuzzy, regex. The regex button is clipped. A) Let's reduce the margin on the left of the search box, B) let's make the fuzzy+regex buttons a bit more narrow.
- free-scroll mode "jumps". It's not a smooth scroll experience.
-- Scrolling up has "00:00" at the top at one point, and a small scroll later and "22:00" is at the bottom and "12:00" at the top.
-- Scrolling down has "03:00" at the bottom at one point, and a small scroll later and "18:00" at the bottom and "08:00 at the top"

Features:

- The search menu has toggles for "Title", "Desc", "Date", "Calendar". Let's toggle them via "CTRL K, CTRL T/S/D/C" (i.e. keeping ctrl held, press-and-realease K, then press-and-release the other one). Additionally, have the respective letter with an underscore in the GUI (i.e. "[T]itle", "De[s]c", "[D]ate", "[C]alendar")
- let's add another toggle: include trash in search results.
- As some toggles have "long names" (such as "Desc" and "include trash in search result"), that's a great idea to call them "Desc", but let's add a hover text with the full details.
- If an event is split via a break, then both "halfs" of the event have the title and their respective duration visible. Let's make this a setting option.
-- option 1: should display event title on all parts of an event
-- option 2: should display the start+end of each part in the part itself, or should have the top part show the final-start and final-end
- Setting: save the last view. When opening the app, open the current day on the last view that was used (day / N-day / week / etc.)
