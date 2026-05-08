# Calendorio - The Calendar for Power Users

This is, first and formost, a calendar.
It allows creating, editing, and viewing events.

What's special about this calendar?

## Break Events

Each event is defined by 2 out of the 3 properties: [start time , end time , duration].
Duration-based events (start+duration or end+duration) may be split by "break" events.

This allows for cases like "study for 6 hours starting at 9:00 + 1-hour food break from 12:00 to 13:00".
This will automatically split the "study" event into "09:00 - 12:00" and "13:00 - 16:00".
This "split" is only visual. Meaning, for example, that upon deleting the "break" event, the "study" event would automaticall revert to "09:00 - 15:00".

TODO: GIF

## Storage Area

Have you ever wished for more than 7 days a week?
Then here you go - a storage area. An extra day for the week.

The storage area is another "day column" in which you can store events.
When you feel like "I planned on doing X today, but I won't get to it. And I don't know when will I get to it, but I don't want to forget it." - You can just move the event to the storage! And move it back from the storage to any other day at any time you want!

The storage area comes with multiple tabs, and it can be collapsed (toggle hidden/shown) at will.

TODO: GIF

## Rules

Ever wanted to apply email-like-rules to calendar events?
Well, now you can!

A few examples:

- if [event title] [contains] ["Play Factorio"] [case sensitive: False] : then set [Calendar] to ["Gaming"]
- if [event description] [contains] ["important"] [case sensitive: False] AND [event title] [is not] ["daily meeting"] [case sensitive: True] : then set [Color] to ["red"]

Todo: Pictures

Note: The idea behind the UI for the logic is based off the game "factorio".

## Keyboard-shortcuts

Every action is accessible via the keyboard. (The mouse is entirely optional :D ).
A few examples:

- Event navigation: the arrow keys select different events
- Quick edit:
	- `shift+up/down` to shift the event 15 minutes earlier/later
	- (the "15 minutes" is configurable in the settings)
	- `ctrl+up/down` to extend/shrink the event (alter end time)
	- `ctrl+shift+up/down` to extend/shrink the event (alter start time)
	- `shift+left/right` to move the event to a different day
	- `ctrl+shift+s` to move the event into / out-of the storage area
- copy-paste: `ctrl+x`, `ctrl+c`, `ctrl+v`
- copy details: use `ctrl+shift+c` and `ctrl+shift+v` to copy only the assigned calendar and the color of an event, thus "quickly coloring" a different event with the same color
	- note: this is inspired by Factorio's `shift+right click` to copy details, `shift+left click` to paste. These key-bindings are equivalent to `ctrl+shift+c`, `ctrl+shift+v`

---

## AI Usage

The code design, UI, UX, and the ideas, are all mine - a human.
The code was written by AI - claude code.
The code went CR by me - a human.
I also kept track of (most of) the requests I sent to claude. They can be found under `design/requests`. They are kept here both for clarity and transparency, and for helping you create AI-assisted pull requests while keeping with the spirit of this claude.

