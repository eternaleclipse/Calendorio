Amazing work!
Here are a few things :)

Bugs

- Multi-day events are rendered incorrectly.
	- as an example, picking some start time, and a duration of 30 hours, the event is only rendered from that start time until midnight.
	- Additionally, we wanted an option to have multi-day events have a toggle of "show inline across all of the event's duration" or "show in the all-day area". This toggle currently doesn't exist.
- the 3-dots in the top-right of edit-event menu, do nothing.
- when right-clicking an event, "copy to another date" appears twice. both under "duplicate" and under "copy to tomorrow"
- If the event is too narrow, the display of "hh:mm - hh:mm" is cropped.

Features

- I haven't seen it in the code, but it may exist somewhere:
	- we have some inheritance from an event to its calendar, such as `event.color = null` means "choose the color from the calendar"
	- but I don't think that we have calendar hirarchy inheritance.
	- For example, an event under "Health/Sport/Yoga" should have `color = event.color ?? Yoga.color ?? Sport.color ?? Health.color ?? default_color`

Security

- `frontend/js/util/placeholders.js` contains `const value = Function(`'use strict'; return (${substituted})`)();`. That's basically `eval`.
	- while we do want to support `{{%d + 3}}` and such, we also want to keep security in mind.
	- let's create a helper function that will verify:
		- A) The structure is `{{[whitespace]%d[whitespace][op][whitespace][+-int][whitespace]}}`
		- B) The only allowed operations are plus, minus, multiply (\*), divide (/), module (%).
		- C) allow `%d+3` and `3+%d`
		- D) allow multiple operations, e.g. `%d * 2 + 3`
		- E) support brackets, e.g. `(%d + 3) % 7`
