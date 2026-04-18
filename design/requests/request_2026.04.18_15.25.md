Hello again :)

Make sure you recall `design/guidelines_C.md` and `design/new_user_intro_C.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's up our design!

We don't have real logs!
Let's make a logs folder (or use /tmp, let's make the logs folder a settings parameter)
and let's start logging EVERYTHING
it's frustrating to see the app start "empty", with only the index.html, and no logs, no debug info, not even the option to open the dev-tools.
Let's start logging pretty much everything that's going on.
Of course, we should have some verbosity settings.
On the low end, it's a "starting, [list of loaded extensions]"
another step is "created event, edited event, 'undo' for [details] action"
another is crash details


--------

Yep, it's working! Amazing!

- make sure to update the extensions API, or the new_user_intro documents, if relevant.
- I don't like the patch we added to `calendar-app/preload.js`. Note how clean and simple and pretty that file was before. Can't we move that patch to the log-ops.js file? Some "init log" function?
- Is there a way to add a message to electron's "> calendorio@0.1.0 start", "> electron ." messages, a "now using log <full file path>"

--------

- It would be nice to add a separator between different runs. It may be a few empty lines, or a `log("-----------")`
- the `npm` message doesn't appear. It doesn't show the "logging to ...".
