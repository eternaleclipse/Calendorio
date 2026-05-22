remember to read all your skills and memories. They are crucial. They override default behavior. They are not passive, they are active

Let's add a new feature :)
An extension
a "is this event a goal" flag
If set to false, then nothing is changed, and the event stays as it is now
But if set to true, then a checkbox appears in the event-box in the mainView :)
So that we could, after finishing this task, press the checkbox, and get a nice satisfying accomplishement feeling :)

Technically, it means that each event, under the extension's data (I think that's the extra_data dict, but am not sure) we'll 
have the data for this extension, which is merely 2 booleans
"is this event a goal": true/false
"is this goal complete": true/false (maybe 'null' as well, if there's a good implementation reason for it)
optional: a "when was this goal complete": null/date

Visually, if we could make the click-on-checkbox do some nice animation of spawning a checkmark, that would be fantastic
But this should be a boolean setting: should do animation

How does that sound?
Is it clear? Do we have questions about it? Do we need to refine this idea a bit further?

Some interactions:
- repeat events: I think the checkbox should be for each individual event
- copy-paste: I'm not sure if the pasted event should copy the is-complete status. Maybe a setting for it will be best (and I'm not sure which default is best)
- storage area: I'm not sure if there's a point to checkmark events in the storage area. But just in case, let's add it (i.e. treat events in the storage as normal events. This should be the simpler implementation). And maybe also add a setting for that? Something like "should show goal check-box for events in the storage?"
- search: should we add search filters such as "search only completed events" / "un-completed" / "events which are goals" / "events which are not goals"
- inherit from calendar: should we add a flag for a calendar that says "is this event a goal", so that when an event is created from that calendar, it will automatically inherit that flag and will have, by default, the same value for its "is this event a goal" flag?
- right click: "mark as complete" / "mark as un-complete" (incomplete? not-complete? un-mark?)
- undo: ctrl+z should undo a mark/un-mark
- drag: clicking on any place in the event aside from the checkbox should behave as normal. Clicking on the checkbox should probably be different. We need to think about this behavior. Please present a few options if you can :)
- small events: for small events, we may show only the title, not the time, since the area they take is too small. Will it affect the checkbox placement? We need to take it into account. It may be all right, but it may need some special care. 
