remember to read all your skills and memories. They are crucial. They override default behavior. They are not passive, they are active

There's a bug in the storage area.
You can look at the events I extracted using `cat [path to events.json] | jq '.events[-3:] > ~/tmp/claude_questions/some_events.json`
The creation order was [earliest, latest, middle]
I'm not sure if it's really related to the creation order, but the navigation order is bugged.
with the latest selected, arrow-down moves the selection to the middle (and all the other bugged navigations you can imagine from the creation order)
the navigation order in a specific storage area tab should only take the time-of-event into account, not the date, as they all live in a fake day column.
