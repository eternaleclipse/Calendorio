In N-day view, the first day is always the selected day.
That is, left/right arrows move both the selected day AND the start-of-view day.
That's not the intended behavior.

The intended behavior is that there's some anchor, say, "today()" as of the time of initially starting the app.
Then, the N-day has views which are that anchor plus or minus multiples of N
(e.g. [anchor , anchor + N , anchor + 2*N] etc.)
Then, the left/right arrows should only shift the selected day, not the entire view.
Except, of course, if the arrows act on the edge day, in which case, the shift in focus should also "flip a page" in the view.

Note, additionally, that we have a keyboard shortcut (I forgot its name) exactly for the other operation - shift the anchor day.
That's useful if, say, we're looking at the N-day view in which the 1st day is "today", and we want to view "yesterday , today , ... , today + (N-2)".
This shortcut should function well, as it complements the behavior of the "left/right don't shift anchor".
