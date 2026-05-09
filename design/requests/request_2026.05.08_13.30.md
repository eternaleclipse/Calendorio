remember to read all your skills and memories. They are crucial. They override default behavior. They are not passive, they are active

I want to improve our logs.

We just had a long session with some bug in the keyboard handler, and I think that a log for each handler would be nice.
Something like:
```
assign_handler(key, my_handler)
...
my_handler {
	log(handler {handler} triggered on {selected event} in {active zone} at {time})
}
```
That's just pseudo code. I'm not even sure these are the right parameters we should log.
But we do have some complex system: some places may call "prevent default", or "stop propagation".
There's the keyboard.js, and the modal system, where the modal "takes priority"
there's different zones
And there's spam - we don't want to log every "the user pressed [one character]". We're not a key-logger.
Bug we do want to ease the debugging process.

Additionally, I think that adding a `npm start -- --debug` would be nice, to auto-set the log level to debug

My point is - I'd like you to design and plan better logging messages.
The pain-point I have is the keyboard shortcut system, but I don't want you to limit yourself to that only.
We can, if you'd like, have the first half of this session focus on keyboard shortcuts, and the other half focused on "all the rest"
but the main point here is that we need better log messages - both with more content, and at more places.
Would you like to design, plan, and improve our logs?
(And make sure to use are skills along every step in the way)
