Hello again :)

Make sure you recall `design/new_user_intro.md` and `design/technical_user_intro.md`, as well as `design/initial_guidelines.md` and `design/extensions_API.md`.
Remember that we're here to improve the code. Don't just add patches blindly, with short-term sight.
Look at the big picture. See what's best for the code. "Ask" the code what's right. Look if, at each task, what we're doing is similar/also used in some other place.
We're here to make the entire code-base better. Not to solve one simple thing, and leave with 2 new problems and another spaghetti.

Additionally, make sure to always conduct a thorough review of our code before planning. It's important to "listen to the code" and see what's best for the code. Of course, that means that we're not limiting to the single file we're editing, but to the entire code. Let's leave our code better than we started :)


Let's go through a code-review session :)

Please remember: every comment I give is a discussion. Don't take it as it is.
Listen to the code, see if it makes sense. See what the code really tells us. And discuss it. Don't follow orders blindly. Don't rush into "check-list execution mode". Always keep thinking. Always keep questioning.

under `calendar-app/frontend/js`

- `views/nday.js`
	- I think the `getDays` function became a bit too cluttered. It's not easy and intuitive to read what it's doing. Maybe split into functions with indicative naming? Maybe add some whitespace?
	- Also there's some duplicate code between `getDays` and `getCornerLabels`. Sounds like, together with the above comment, we can improve the readability here
- `views/week.js`
	- could also get some love, with similar comments to `nday.js`
- `views/time-grid-view.js`
	- this file is working. And is working very well. So I'm not sure what I think about it. But it is looking rather long. It may be due to html-css stuff, but it may be a call for "refactor me".
- `views/month.js`
	- why does it define `const WEEKDAY_*`? It is already defined in other places in our code, multiple times. We need to move all the namings to a single file.
	- This file looks a lot different from the other ones. It does achieve a "day-box" rather than a "day-column", so it's reasonable that it has some differences, but I still think that the differences are a bit too large. Our design principles guide us towards striving for trying to make the whole "view" code as similar as possible. Both by trying to make a "common class" or "common constructor", if the code tells us that it can fit, but also by assisting in reading the code via making the files look similar, and follow similar "construction order" and similar function names


