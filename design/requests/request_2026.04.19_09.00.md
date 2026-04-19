Hello again :)

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's up our design!
I call it: "The Great Settings Update 1"

First of all, I think it's time to wrap each session with a bump to our version. In other words, we'll start this session with the first feature we're implementing also bumping us to 0.1.1. Woohoo!

Next, I'd like you to conduct an extensive research as to which settings we expose.
Which features we ship with user control.
A few examples are

- for multi-day events, (boolean): add a suffix "(day X/Y)"
- when using the arrow keys to navigate between events, (boolean): stay confined to the current view, and do/don't jump between views
- time format (12h/24h)
- date format (yyyy/mm/dd , yyyy-mm-dd . dd-mm-yyyy)
- (boolean): confirm before delete
- (hour:minute): Quick-edit step size
- (boolean): Add "(copy)" suffix on duplicate

And so on.

What I'd like you to do is split to 2 parts:

- Keep our documentations updated and up to standard.
	- some settings include (default [default value]), others don't. Please add defaults whereever it's applicable.
- Some features we expose have a setting parameter, others don't. I think we're really inconsistent here.
	- please present a thorough recommendation on which parameters we should create. At this point - the more, the merrier.

Additionally

- Please update our guidelines and our philosophy with a distilled note about "our philosophy is to let the user as much control" or something

Spoilers: why is it called "the great settings update 1"?
because "2" is in the making.
Don't worry about it at all here.
I'll only tell you to keep it in mind. But please do nothing about it. We'll worry about it soon enough.
In update 2, we'll restructure the "settings menu" to have tabs and sections in each tab, sort the settings by sections, each section collapsible, all the settings searchable. Make all of the plenty of settings we have more organized.
But that's for a later date :)


Additionally, please `git commit` each new feature. Use `git add ...` and `git commit -m "Session 27: <short message>"`.
And please, in the first commit of the first feature we're implementing, bump our minor-minor version, what a joy!
And make sure to update `design/guidelines_C.md`, `design/new_user_intro.md`, `design/technical_user_intro.md` and `design/extensions_API.md` with these new features.
(Update the files only if it's relevant)


---------------

That was a very impressive work. Well done!

Please distill your conclusions into a memory :)
- New settings / updating defaults -> in `calendar-app/frontend/js/consts.js`
- List settings in [place document name here]
- Recall settings philosophy in [place document name here]
- and all the other impressive conclusion you reached here

Also, is `get("settings")` being used frequently? why not wrap it in `get_settings()`, to remove the constant-string appearing everywhere?


---------------

I think that `getSetting` would be even cleaner if it got a parameter.
We call `getSettings()?.something`, why not `getSettings('something')`?
What do you think?
Please use your knowledge about the settings, everything we talked about so far, and also "listen to the code" and see what's best for the code

---------------

Also, let's do another extensive research:
research usage of `||` and `??` - are we consistent? Which hidden defaults do we have?
Is there something else we should add in our plan? in this great settings update we're doing?
