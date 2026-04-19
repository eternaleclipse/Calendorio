Hello again :)

Make sure you recall `design/guidelines_C.md`, `design/new_user_intro.md` and `design/technical_user_intro.md`. (And make sure to update `design/new_user_intro_C.md` if we changed something that should be reflected there).
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Let's up our design!

After all the amazing knowledge and understanding you gained about our extensions system, I'd like you to conduct a thorough and expressive research about which parts of our code can also be exported as extensions!
What do you say?

-------------

Amazing findings!
Let's go for it!

First, let's create `design/plan_N_more_extensions.md`, and describe our findings.

Then, let's start implementing :)
Remember to keep `design/guidelines_C.md`, `design/extensions_API.md`, `design/new_user_intro.md` and `design/technical_user_intro.md` updated after each change. It's very important to keep those documents clean, short, concise, but technical, up-to-date, and correct.
Additionally, finish each feature with a `git add ...` and `git commit -m "Session 29: [short message]"`

Tier 1: sounds good! let's do them all

- quick_edit
- navigation
- drag

Tier 2: Amazing findings! let's do them all

- context_menu
- view_shortcuts
- event_crud (but please find a different name)
- event_navigation
- event_toggles
- onto search_panel
- ui_shortcuts

Tier 3: Indeed requires some thought.

- selection.js: indeed coupled to DOM. Additionally, I don't like it's coupling to the specific views we have, and not generic to new views that can be made in the future. Let's keep it as it is for now.
- view-callbacks.js: yea, sounds like it's a part of `app.js`. Let's keep it as it is.
- RLT: that sounds like it can be an extension. It only appends a direction to an element in some menus. Don't you think it's possible, and rather/somewhat easy?
- placeholders: yea, I want to refactor it sometime. I'll keep in mind that it may be interesting to split it (or event the recurrence stuff) to an extension. But, for now, let's not touch it.

Ready to go at it :)
