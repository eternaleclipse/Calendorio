Hello :)

We've just finished `design/the_great_planning/01_before_stable.md`. Yay!
Now we're going through all the available features, and are preparing to release 0.2.0 - the first stable release!

Basically, this is going to be a list of plenty of bugs.
Let's squash them together!

Please remember to look at the big picture. Don't just add patches blindly, with short-term sight.
Go slow, don't rush. Remember your skills. Read them again and again every few commits if you need.

And, as a guideline, please commit every single bug separately (unless some bugs come together) as `git commit -m "Session 40: post-1-bug-fix: %s`

Let's go :)

# CLI

1. the `cli` supports `npm start -- --list-files`, but that's knowledge only I have. We don't have `npm start -- --help` (or `-h`)

2. the `cli`'s `npm start -- --list-files` command is not formatted well. It would be best to have it as "%{N}s: %s", with `N` being the largest string, so that all the file-paths will be aligned

# Config

3. The config doesn't support `Data directory: ~/.config/calendorio/data`, that is, doesn't support expanding `~`.

# Events

4. There's no border separating 2 different events which go one after another (one's end time is exactly the other's start time)

5. `ctrl+shift+d` -> it opens a "select date" menu, but arrow up/down don't shift the day by +-1 (I don't think we implemented it, but it feels missing.)
5.1. I think that instead of having a textbox for "\d{4}/\d{2}/\d{2}", we should split it into 3 textboxes (and their order goes according to the settings of course). The right-left arrows will move between boxes, and the up-down will increase/decrease by 1.

6. There's a weird separation between `c`,`n`, and `space`. They basically all do the same thing. The confusing part is that `c` and `n` default to `today`, while `space` defaults to the selected day.
How about we change it so that `c`,`n`,and `space` all default to the selected day, and `shift+c`,`shift+n`,`shift+space` default to today?
And keep the nice description to `space`. We should have it for the entire "create new event at selected day" shortcuts, and have something similar for the "create new event today".
Maybe also add "create new event tomorrow" (which can start with no shortcut assigned) while we're at it.

7. `ctrl+g` is assigned both to "goto date" and to "group events". "goto date" is what actually happens. How about we set `g` as the default `group events`?

8. In response to (7): It's a mistake on our side that we let duplicate shortcuts slip like that.
- We must have a test verifying that the default shortcuts don't override each other
- As well as a verification on startup, making sure that the loaded user-configured shortcuts don't override each other.
	- and if they do, we should log it, as well as post a toast notification about it.

9. Weird group behavior: After selecting multiple events, and right-click -> group events, they behave as a group when I drag them with the mouse, but behave separately when I shift+up-arrow them.
I do understand the confusion, as "shift+up/down" or "ctrl+left/right" move events without changing their duration, whereas ctrl+[shift]+up/down change the duration. So it's "hard" to tell which shortcut should act on individuals and which on the group. But I think that it should be intuitive that the duration-preserving shortcuts should act on the group.

10. Group visual indication: We have multiple well thought-out visual indications.
- When selecting a single event, it is highlighted with a white border.
- When selecting multiple events, they are all hightlighted with a dashed white border.
- When hovering an event, it is highlighted with a faded blue border.
- However, when we select a single event, which is a part of a group, we have no visual indication on it's group.
	- We would like a sort of "highlight the single event with a white border, as usual, and maybe highlight its group with an 'even more dashed' white border" ('even more dashes' means that if white-border is 100% white, dashed is, say, 50% white 50% space, so 'even more dashed' may be 33% white 67% space, maybe)

11. Group unicode: after selecting "group 2 events", each event got a "u{1F415}" text on the top-right. That's probably something we tried to do, which "rendered" badly. What were we trying to do? And how will we fix it?

12. Mass-edit dialog: This time, this dialog has ['+', '-'] as a dropdown menu, and a textbox for "HH:MM".
Man, how many times do we need to re-invent the wheel as to how the user selects duration?
That's crazy.
We MUST go through EVERY user input, and make sure they're all consistent. As well as MAKING SURE they will be consistent in the future.

13. Inconsistent mass-edit shortcuts: We have `alt+a`, `alt+b` etc. toggle event flags. These act both in the regular view and in the edit-event menu. So they should also work in the mass-edit menu.

14. If `ctrl+left/right` moves a day, I think that `ctrl+shift+left/right` should move a week.
In fact, it should be toggled (boolean setting) whether it will move a week, or move "a view" (a single day in day-view, N days in N-day view, a week in week-view, and a full month in month view) (for month view, I'd say that an event in the 24th would move to the next 24th, and, say, round down events in the 31th to the latest-day-of-the-month)

15. If I open edit-event, "tab" all the way to the color hex, type "#ff0000", and press "enter" -> nothing happens. It doesn't change color.

16. I see that we can have events as "all-day" plus as "break". That's unintentional, but I think that's also harmless. All-day events are defined-by start+end, and break events don't affect those.
However, we should update the visual edit-event menu, just like it hides the start/stop/duration fields of all-day events, I think that it should also hide the "is break" field.

17. With 2 events selected, "right-click" -> "copy to tomorrow" : copies only the right-clicked event.
I think that the right-click menu should react to the selection.
With only a single event selected, the right click menu has
["edit", "duplicate", "copy to tomorrow", "copy to another date", "save as template", "delete"], and that's amazing.
And when multiple events are selected, we have
["edit", "duplicate", "group %d events", "mass edit %d", "duplicate all", "delete all", "copy to tomorrow", "copy to another date", "save as template", "delete"]
I think that "edit" should be removed, as it is replaced with "mass edit"
"duplicate" should also be removed, and so is "delete", as they are replaced with "duplicate all" and "delete all"
"group %d events" should stay
and as for ["copy to tomorrow", "copy to another date", "save as template"], I think that they should all be removed and replaced with a "... %d" version.

## Split events

18. split error:
- I created "event %d", repeat daily 3 times.
- Then I searched "event 2"
- Then I right-clicked it in the search menu
- Then I selected "split: this event stands alone"
The error: it made "event 1" alone, and "event 2" plus "event 3" together.

19. No hidden-index edit option after split:
After the example from (18), the 2nd group has "event 2" and "event 3", both called "event %d" in the edit-event menu, but that same menu has no user-input for the hidden-index that keeps the indices as "2,3" after the split
(and good job on keeping them "2,3". That's some well thought-out feature).

20. ctrl+click on repeated event select/deselects the entire repeated group, rather than the individual.
Maybe we should just document it for now. It's not that easy to have an intutitive solution for it.
In the documentation, add something like "if all the multi-selected evets are occurences of a repeated event, maybe have a 'split all of those together, keep all the rest together' option"
But, as you can see, that's too much for now.

21. I tried to do:
"Navigate away from a recurring event, then Ctrl+Z a change to it → does it navigate back to the right instance?"
And the answer is no. After ctrl+z, the focus stayed on the event into which I "navigated away".

# Menus

## Command palette

22. Command pallette (ctrl+shift+p) still has no visual indication on which action is hovered when using the arrow-keys

## Shortcuts menu

23. `shift+?` (open shortcut menu) -> `ctrl+f` "side" -> right arrow (hover on the "toggle sidebar" shortcut) -> `Enter` (add new shortcut) -> `Esc` : it registers `esc` as the new shortcut, rather then disabling the "add shortcut" action

24. `shift+?` (open shortcut menu) -> `ctrl+f` "side" -> right arrow (hover on the "toggle sidebar" shortcut) -> There's no option using the keyboard to remove one of the existing shortcuts. That goes agains our everything-can-be-done-with-the-keyboard design

## Search

25. We have both `/`, `ctrl+f`, and `ctrl+p` all do the same thing. Why is `ctrl+p` marked as a different shortcut?

26. searching for events, while including "trash" results, shows those events from the trash (great!), but there's no right-click menu for those trashed events. I think that such a right-click menu should have "restore" and "permanently delete" bottons

27. Weird arrow-key behavior:
- If I "ctrl f" then "something" then "arrow-key" -> it cycles the search results. Great.
- I can't use `ctrl+b -> r` while in the search text-box, so I use "tab", and then "ctrl+b -> r" (to enable "find search results from trash") -> so far so good.
- Then, using the arrow keys changes event selections! It doesn't cycle between search results!
- And after doing "ctrl f" -> "something" -> "tab" -> "ctrl+b -> r" -> "down" : now the focus is lost, and "tab" or "shift-tab" cycle between events in the same day.
We need a clever idea as to how to fix it.
Please, don't solve anything without approval for this bug. Just think about it, and present options of how to solve it.

28. Let's change some defaults:
- default to have "title" and "description" on, all the rest off
- add default "alt+[key]" to all, in addition to the "ctrl+b -> [key]" we have

29. `ctrl+enter` doesn't work. It doesn't "select all search results", it is like "enter" on a singular selected event, unreleated to the search.

## goto-date

30. goto date should add support for ":sun", ":sunday", and any fuzzy-find for the day names, presenting the days of the current week.
31. Additionally, goto date should add support for ":today", ":tomorrow", and ":yesterday"
32. Additionally, goto date should support fuzzy find for "next sun", "next thursday", "prev wednesday", etc.

## side-bar

33. Pressing `esc` de-selects an event. As we expect.
Pressing `esc` again toggles the side-bar

# Views

34. Why is the defautl N-day view is only 1-day?
I think that it should default to 5-days on wide-screens or 3-days on narrow ones.
If that's difficult to do, then we can have 5-day default for PC and 3-day for mobile.

35. In N-day view, pressing "right/left" shifts all the days in the view by 1.
This should be a settings options - whether to have the current behavior, or to have a "week-view" like behavior, in which the selected-day will shift, but the N-days present will stay as they are, unless the selected-day goes to the "next/previous group of N-days", which will then have a behavior similar to "shift+right/left", i.e. "jump" to the next/previous view.

# Extensions

36. undo age-prompt defaults to 0 minutes. It should default to 5.
37. Also, max undo stack size was supposed to be 10,000. It is 10...

38. I was asked to
"Make a change → switch to a different view (e.g. week → month) → Ctrl+Z → does it undo AND navigate back?"
and the answer is no, it doesn't navigate back

# Additions

39. Add "mass rename" to the mass-edit menu (useful for events with a typo -> search with regex -> select all -> fix naming)
(And document this feature

