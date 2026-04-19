Okay.
That was an amazing session!
Thank you very much!
You were amazing!
The edits, the designs, the hollistic thinking. It was great!
And the neat updates to the documents, matching their tone and writing style. Perfect.

Are you ready to move on to the next session :)? (session 27)

Reminder:
Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

And let's implement some new cool features!

I'd rate them as semi-complex. They aren't a huge deal, but they each require some thinking and desiging.
Give each some proper thought. Don't let those features ruin the code design. Each addition should improve the code.
If you're not sure about something, or you're debating between implementations (e.g. the "simple implementation" which is a bit hacky or a "comlpicated" one that's "clean design"), feel free to ask :)

Are you ready :)?


- when searching, if I search something, and then use the arrows to go through the search results, I'd like each hover over a search result to also place a highlight over the event in the view.
	- this also means that if the day is in, say, a different week, the I want the view to "jump" to that week (same for any other view: day/N-day/week/month)
	- this also means that I want to be able to act on the search result like any other event. press `e`/`enter` to edit, press `menu` or right click it to open the right-click menu (which should open around the search result, not around the event itself)
	- and to future-proof this for future keyboard shortcuts acting on events. This is a big point. This requires clever design.


- pressing "down" when focusing on the last event shown in the current view should auto-jump to the next event (the closes event in the future), and auto-jump the view to that day/N-day/week/month. (and same for pressing "up" on the first event)


- "Reset all popup locations in Settings → Debug."
	- A) It doesn't really exist
	- B) Let's make it "reset all popups has a keyboard shortcut: [something]" (ctrl+r maybe) (and also implement this feature)


- when splitting "from here forwards" a recurring event, we have our hidden "index" variable, to keep the indexing going.
	- let's add a field to the "edit event" menu, which is hidden by default, allowing to change exactly that index.
	- this field will be shown only in such a case after splitting. In other words, the field will be shown if the hidden index is not 1 (or 0, whatever the default value is)


Additionally, please `git commit` each new feature. Use `git add ...` and `git commit -m "Session 27: <short message>"`.
And make sure to update `design/guidelines_C.md`, `design/new_user_intro.md`, `design/technical_user_intro.md` and `design/extensions_API.md` with these new features.
(Update the files only if it's relevant)



----------

Make sure it's not only the arrow keys, but also h/j/k/l
