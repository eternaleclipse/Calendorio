Hello again :)
Did you miss me :)?

I have a few ideas for new features!

Would you like to recall `design/guidelines_C.md` and `design/new_user_intro_C.md`,
and then dive into:

Next implementations

- `location`/`web_link` as extension

- I think that, in preparation for adding external calendars, we should have all our calendars live under "Local", so that we'd later have all the external ones live under "External".
	- I think that we should also have each new event by default be assigned to the "Local" calendar.

- We don't have reminders for events (this can (and should) be an extension)

- We don't have a way for splitting recurring events.
	- imagine an event recurring for 5 times.
	- right-clicking the middle one should have the following options:
		- "split this single event away from the rest"
		- "delete only this event, and keep the rest"
		- "split the 'event group' to 'all the events before this one' and 'this one and all of the later ones'"



-------------------------


Good points!
  Let's ignore "trash as extension" and "mass edit menu" for now. These need some more thought from my side.
  I'd say the order is:
  1) local calendar (this sounds pretty easy)
  2) Location/web_link (this also sounds kinda easy)
  3) Recurring event splitting (this is important)
  4) reminders (this needs some new code, maybe. I'm not sure how ready the notification system is (I'm thinking of system notification, like `/usr/bin/notify-send`)

  As for the recurring - this is a great point.
  In general, it sounds like an "unrecoverable" operation.
  However, we do have a "ctrl+z" stack for *all* operations. Thus, I think that we do want to be able to "reunite" them, but only in the ctrl+z way, not in the "select this part, and that part, and right-click -> reunite" way.

  If that sounds good, then let's go :)

  oh, and by the way, please update `design/guidelines_C.md` and `design/new_user_intro_C.md` with our new additions after we finish



-----------------

recurring event: we would like an option to "hover over" recurring events.
some way to achieve the same "right click" with the keyboard only, without the mouse.
A "naive" way would be to change the "hover on the first recurring event highlights them all". But that's a good feature.
It's really nice to hover over the first event, and use, say, "shift+up", to shift them all.
Thus, we want a way to preserve the "hovering over one of the recurring events highlights them all, and quick-edits them all" together with "hovering over one of the recurring events and right-clicking it (say, using the Menu button) and splitting it, will split (or forward split) it"
So a mixture of "select an individual event from the recurring ones" with "select them all together".

make sure the reminder supports "minutes_before: integer", "hours_before: integer", "days_before: integer", "weeks_before: integer", "at_time_of_event"
(What about negative time? i.e. notify after the event? I don't find a use for it, but if it's easy to implement, why not)
anyway, have a reasonable limit to each. Say, up to 10,000 minutes ahead (that's about a week), up to 1,000 hours ahead (that's about a month), up to 1,000 days ahead (about 3 years), up to 250 weeks (about 5 years). That should be plenty.

also, make sure we don't "nofity forever" - if we have, say, "15 minutes before" and "30 minutes before", that we notify at 30. Then, we "override" that notification at 15 (if override is possible. Otherwise, add another notification). Also, that the notifications have a time-limit of "up-to-the-event" (which will have a setting - up-to-start-of-event, or up-to-end)

notify on preload.js: that breaks platform support. Just like `storage.js`, we want to support both linux and android, so we need a separate file for it.
