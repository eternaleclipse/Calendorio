Amazing work!
That was one tough refactor.

Here are a few points

first and formost, the whole UI is messed up. something's wrong with the css.

- consts.js
	- under `SEED_FILES`, we use `version=1` rather than having a `const VERSION = 1` and using that, thus making it easier to update version.
	- on the same note, we should have 2 versions: calendorio version, and data format version. (we also have `VERSION` under `frontend/js/consts.js`, which adds to the confusion)
	- under `SEED_FILES`, there are 2 long jsons. one is defined as a static string, the other as JSON.stringify. Let's make them A) follow the same convention, and B) I think that either JSON.stringify or a multi-line json are the prefered options, as they are readable.

- maybe both `consts.js` and `lock.js` sit under a "utils" directory of some sort? to keep the root folder as clean as we can.

- frontend/js/util/recurrence.js : `expandRecurrence` : is a rather long function. Maybe we can split it up.
- frontend/js/core/context-menu-handler.js : also has long functions.
- frontend/js/components/day-column.js : also has long functions.
- frontend/js/components/event-block.js : also has long functions.
- frontend/js/components/event-dialog.js : also has long functions, and is a very large file in general. It may need to be large, but we can split it to functions somewhat better.
- frontend/js/components/group-panel.js : also has long functions.
- and a few more files under `frontend/js/components/` can have some cleanup.

but the UI being messed up is the most important thing.

Thanks!
