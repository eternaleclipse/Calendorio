Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's add a new feature!

This is a rather big one :)

I call it "rules".

For now, let's just plan how the feature will look like. I'd like you to help me visualize what the feature can do, what's easy to add, and what's too complicated.
As an example, what I would like to do is to have the calendar do this automatically:
- If I create a new event
- and the event is named "Factorio"
- then move the event to calendar "Gaming"
Similarly
- if the new event is called "my-project" then move to calendar "projects"

Now a bit more in detail:
1. I think that it should trigger on-save of new event, and not on-save of existing events. This is to avoid a loop of "I specifically want this 'factorio' session to be in another calendar, and I don't want any edit to the event to override it"
2. I think that it should apply only if the calendar that's about to be chosen for the new event is the default one, i.e. no choice was done
3. I think that having a prompt for each rule of "apply [rule name]?" after saving can be annoying. But can also be useful. Probably a boolean setting for it would be nice.

And another detailed note:
It feels a bit like programming.
I imagine a
if [choose field] [choose action] [choose value] then [choose field] [choose value]
A sort of
- if [description] [contains] [play] then set [calendar] [Gaming]
- if [title] [doesn't match] [some regex pattern] then set [color] [red]
- if [title] [contains] [my dog's name] then set [duration] [15 minutes]

For actions, we can have:
- contains + doesn't
- is + isn't (i.e. exact match)
- match + doesn't

We may want to combine rules: if [title contains factorio] or [description contains factorio] then ...
And this makes me think of Factorio's UI (how surprising :) )
In the new circuit-logic of factorio, then have a really nice UI for having a [choose item] [choose operation] [choose item or value] and a way to have these patterns each in its own line, and connect them with "and" or "or", as well as a button for "add another line"

That's a big one.
And I'm not sure that I covered everything here, or that it makes sense.
It is crucial though to understand Factorio's UI, so I added a `design/factorio-fff-384-decider-combinator.png` picture of it.

There's also a need for a "show all rules" panel, and "edit rule" button for each.

What do you think? How does that sound?
I think that it needs some more refining, but I think that it can be a phenomenal addition to a calendar.
I'd like to hear your opinion first, and then to work on refining it into a solid plan together :)
