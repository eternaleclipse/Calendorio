remember to read all your skills and memories. They are crucial. They override default behavior. They are not passive, they are active

I found a list of bugs/feature-requests I collected not so long ago. I'm not sure if they still exist.

- "shift+s" changes focus to the storage area, and auto-selects an event over there. The next "shift+s" moves the focus back to the main event area, *but*, loses focus, and no event is now selected.

- create event ("c", "space") doesn't work when the focus is in the storage area.
- I see that "p", "shift+p", "ctrl+p" are for "mainView" only.
For both, I think that they, as well as other shortcuts like them, should also trigger inside the storage area.

- after pressing "s" to close the storage area, if we were focused in the storage area, we stay focused there, thus we're focused on a hidden area. "shift+s" fixes it, but the fix should be automatic

- I found that group events "g" and "ctrl+shift+g" act only in mainView.
I think that it should also act in the storage area.
This requires that the "move event from storage area to main view", when acting on a group, shall move the entire group (and vice versa, move the entire group from main view to storage area)

- I think that "t" should also trigger in the storage area, and would automatically shift the focus to the main view.

- I think that it would be nice to make the event toggles (such as alt+b to toggle is-break) act additionally in the search area. So that we could search for events, navigate the search results, and toggle the results.
