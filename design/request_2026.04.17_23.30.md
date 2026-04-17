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
