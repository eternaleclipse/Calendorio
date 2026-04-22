Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)

Let's up our design!
It's time to add a real testing framework to our code!

## What does it include?

- unit tests
- e2e tests -> in the `electron` side
- e2e tests -> in the `serve` side, using firefox.

## What should we look?

- for pure js (i.e. unit tests) -> I don't know, up to you.
- for electron -> probably Playwright
- for firefix -> probably selenium

## headless

The tests should have a flag: "run_all_tests --headless" or "run_all_tests --GUI".
Those are bad naming on my side, but the point is to have some control whether the tests will actually open a window or not.

## platform

- We're aiming at testing linux at the moment, but keep windows in mind
- We're using firefox, but keep chrome in mind
- We're using X-server, but keep wayland in mind
- We're using PC, but keep android in mind.

That is, stick to what we're using, but make it easily extensible.

## Unit tests

Basically, we don't need much.
Don't go overboard here. Don't even go "on board" here. "under board" is what we're aiming for.

A few examples:

- "placeholders" uses really complicated logic. That's an obvious "test me"
- most things are not that complicated, and basically I don't want the tests to slow us down.
- extensions: it's a gray area: is it a unit test or an e2e test? but anyway, say, loading each extension separately and making sure it loads fine, and loads well with only the dependencies it needs and nothing else, is a fine test. Loading all the extensions is another fine test.

## e2e tests

Focus mostly on electron, but also give firefox and the server some love.

Basically, I'd say the "new_user_intro.md" file can be converted to a test for each feature described over there.
And, in addition to that, I'd do a "playground" test - a test that creates a few events, moves between them, moves them, in other words - imitates a full user experience, not just a few single actions

## Existing tests

There are a few existing tests scattered around.
Basically, we don't want to keep any of them. We'll probably refactor them all, or even remove some, into our new testing system.

---

How does that sound?
