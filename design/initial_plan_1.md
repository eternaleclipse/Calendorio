# A new calendar app

## Design - Interface

The app will mostly be GUI, but will also have a CLI interface.

The GUI will probably be css, as in either a static html page (firefox: file:///the_file.html), or an `electron` app.
But html-css-javascript is basically the most cross-platform way of having a GUI.

It will work on PC (specifically tested on linux - Arch - Firefox/electorn) and mobile (specifically Android - electron/web-view)

As for the cli - I think a python with argparse can be simple enough, but any programming language is good enough.

## Design - Database

The app will be synced across devices.
The synching is currently planned to be "outsourced" (probably via `syncthing`) - with the point being that the calendar app assumes that an external program handles syncing files between computers.
Thus, the data will be held "on disk".
Additionally, in order to ease syncing and versioning, a text-based format, i.e. json, may be best suited.
Databases (e.g. sqlite) are hard to sync, and we're probably dealing with a low amount of data (how many events does a person have? one per hour? four per hour? for 365 days? that's roughly 1,000. Even if we go to 10,000 we won't have a problem. And once we will have problems, we could simply use folders for "per year" or "ended more than 1 month ago" to ease the data access).
Thus, a simple json-based database is probably best

With, due to the syncing, some hook/thread listening for "file changed" and calling "update calendar" based on it.

(The syncing will probably be slow. The person using will either use the phone or the PC, but probably won't use both at the same time. Thus, for example, the person may update the calendar on the way home, then, once back home, the syncing will have a few minutes at least while the person takes his time to open the computer)

## Design - Basic calendar features

1. Each event should be RGB customizable - with easy color-picking (both "pick whatever you want", "provide hex RGB", "choose from last used", "choose from most common / saved colors")

2. Repeating events - every N days, every N weeks, every week in specific weekdays, every 1st/2nd/... monday/tuesday/... of the month, every year

3. all-day events

4. reminders - mobile push notifications

5. Extra data in the event
- location (link to google maps)
- location (link to web page)
- attached file (this is an extra feature, we won't start with it)
- description (maybe free text, maybe markdown)
- time zone (extra feature: different time zone for start and stop of event, Useful for flights)

6. Calendar groups (not to be confused with "Group events" below) - Having different calendars for different topics.
For example, a "Main" calendar, a "Transportations" calendar which will have a default event color, a "Work" calendar with its own color, a "kids" calendar with its own default color as well as a default notification of half an hour.
This may be reflected as a folder hirarchy in the datastructure, but nontheless, in the interface, it should look "like" folders.
E.g. having a "Health" group, "Health/Sport", "Health/Cooking", and "Kids".

7. Toggle show of Calendar groups
Using the example above, being able to toggle the "Health" group to `hidden` would hide all the events under "Health", "Health/Sport", and "Health/Cooking"

8. Quick event update
- On PC, click-and-hold on the event will start a "drag and drop" for the event, allowing to update the start time, while maintaining the duration
- On PC, click-and-hold on the event's top edge will start a "drag and drop" for that edge, allowing to update the start time, while maintaining the end time (thus it's not really a drag-and-drop, more of a rescale of the length of the event).
- Same thing for the event's bottom edge - changing the end time while maintaining the start time.
- On mobile, click-and-hold will always have a "drag and drop" for changing start time while maintaining duration.
- On mobile, there will be some button which will change the event (the GUI element of it) to some sort of "edit mode", which will then allow to move the whole event (changing start time, keeping duration), the top part (changing start time, keeping end time), or the bottom part (changing end time, keeping start time). The button may be a "click the event, and a few shortcut-buttons will appear", or a "click the event, enter 'edit', and then there'll be a 'quick edit' button". The exact location of the button is not yet decided, but the "edit mode" should not be affected by the button's location.

## Design - non-trivial features

1. Each event will be defined by 2 out of the 3 times: start, stop, duration. For example, a "Study" event can be defined as "from 9:00, for 4 hours". Thus, when a "break" event happens at "from 11:00, for half an hour", the "break" event will "split" the "Study" event.
This will not be a regular "split" (hence the quotes), since the "Study" event will still be a single event.
That is, dragging the "Study" event half an hour into the future will shift it's starting time, and keep it's duration, while also keeping the "break" in the middle.

2. Group events. Just like powerpoint, where you can "CTRL+click" a few events, and select "group"
as well as select a few groups (or a group and a few events) and click "group" yet again,
or select the group and click "ungroup"
and then, the GUI will be decided later, but this grouping would allow to change the whole group or a singular item.
Taking the "study" and "break" example from above, if we group them, we'd want the interface to allow us to either drag the group 1 hour into the future, or drag only one item from the group (e.g. the "break") some time into the future

3. Repeating indexed events - For cases where you'd want numbers in the repeating event (as in: "Diet day %d/10" (an all-day event), or "Course week %d/13" (an event spanning from monday to friday))

4. Multi-day events will have a toggle of "show fully" or "show in all-day" (e.g. an event from 20:00 to 04:00 the day after may be shown either in the all-day-events location over those two days, or in the regular events area)

5. Select start day of the week (Sunday/Monday)

6. Free-scrolling mode: when disabled, scrolling down will stop at 24:00. When enabled, scrolling down will keep scrolling, so that scrolling enough would be like shifting all the days by one

7. Toggle earliest-day on the right or on the left

## Design - Calendar View

- single-day view
- single-week view
- single-month view with only all-day events
- single-month view with all the events
- N-day view (for N between, say, 2 to 14)
- for mobile: support landscape mode (rotate screen)

As well as a few "saved views"
A "saved-view" can be, for example, a 3-day view with the "Health" group set to `hidden` and the `Main` group set to `shown`

each day in the view will include the date (can be "THU 9", can be "Thu 2026/04/09")
and weeks will somewhere show the week number

## Open questions

1. How to integrate with gmail - we'll probably want to have "guests" to an event, or to sync/show a gmail calendar.
Can start as a "read only" version of "subscribe to a google calendar" link
