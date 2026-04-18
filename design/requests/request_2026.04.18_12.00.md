Let's up our design!

I see that some menus handle the "esc" key themselves. I don't really like it.

Although there are some different menus, and they have slightly different behaviors for "esc", "enter", and "left-click somewhere else", those behaviors are relatively similar.
I think that we should unify our "menu" API:
- esc: closes it
- enter: accept changes and close
- click elsewhere: closes it.
Both close operations: if a change occured: prompt "discard changes?". Otherwise, just close.

the different menus I remember:

- trash
- settings
- edit event

There's also the "right click menu", which is a bit different, it's "esc", "enter", "click elsewhere" behavior is similar, although it doesn't have stuff to discard.

Additionally, you can see that all the menus, except the right click menu, have some common behavior - searchable, draggable (a top-bar area to allow dragging and moving the menu). Let's make it also a unify API.

Important: note that we want to keep the exact same behavior, only unify the API "behind the scenes". Only improve the design. Only make it easy to add new menus.
Please look at the code, see the big picture, think of what would be best, and let's see what we can do :)



-----------



Amazing work! Looks fantastic!

Is `frontend/js/components/settings-dialog.js` having `toggleCombos: ['Ctrl+,'],` not something that goes against the design principle of the app? That every keyboard shortcut is customizable?
This should never happen. The design principle should never be broken. Make sure it never happens again. Create a memory if you need.
Same for shortcuts-dialog
