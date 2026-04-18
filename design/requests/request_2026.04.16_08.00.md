Hey there :)
A major refactor ahead. Are you ready? :)

Please recall `guidelines_C.md`

Refactor:

- main.js
	- the `config path` is too static. Let's follow `nano`'s way of finding config: "either from ~/.nanorc or from $XDG_CONFIG_HOME/nano/nanorc or from ~/.config/nano/nanorc, whichever is encountered first." (of course we'll be `~/.calendorio.config.json` or `.../calendorio/config.json`)
- preload.js
	- the chosen config path, of "~/.config/calendorio/config.json", is great. Just make it, as well as the options from `main.js` comment above, appear in some `consts.js` file.
	- right after `function saveConfig`, we call `saveConfig`. Let's put that one in `consts.js` as well. Maybe as `default_initial_config` or something.
	- default data_dir location -> also to consts.js
	- name of env-var for data_dir -> also to consts.js
	- seedFiles -> also to consts.js

	- Why is `acquireLock` and `releaseLock` implemented in `preload.js`? Shouldn't they be a part of `storage.js`, as a part of platform abstraction?

	- (#1) Why is `startWatching` implemented in `preload.js`? It indeed sounds like it should be something that happens on startup, i.e. before the user gets to engage with the system. But I think that it can be implemented as as extension instead. How about an extension named "auto_refresh" or "refresh_watcher"? Have `preload.js` (or, better yet, `consts.js`) export to extensions the file names (['events.json', 'groups.json', 'settings.json']) and the commonly called `path.join(dataDir, file)`, or some APIs from `storage.js` 

- frontend/css/
	- every file there, especially `calendar.css` and `components.css`, became quite long. How about we split them up? Maybe, for example, split `calendar.css` into files under a `frontend/css/calendar` folder? And if needed, "import" all of those into `frontend/css/calendar.css` or `frontend/css/calendar/main.css`

- frontend/index.html
	- Why do we import all 4 css files? Can't we import a single one, and have it import the others?
	- Why do we import `mobile.css`? Can't we have some sort of "detect OS" on initialization, and then change `index.html` to import "PC.css" or "Linux.css" or "mobile.css"?
	- (#1) Along the comment above of the refresh_watcher extension, the `<div id="sync-banner"` can move to that extension, keeping `index.html` even cleaner.
	- Why is `<!-- SVG filter for uncertain/wobbly event edges -->` in `index.html`?
		- (#2) This can also be exported (along with the js code) to an extension. Having an extension for "event modifiers" (or some other name), that will include both the wobbly and the transperent. This one requires one important refactor - allow adding extra details to an event, thus decoupling the event_data from being a static dict to being the minimaly needed in the core app and being extensible by extensions. (Maybe have that dict have a `extra_data` key, being a map of `extension name : map of data`? And have each extension support cases where their data is missing, since extensions are not mandatory and can be removed.)
		- (#2) Maybe also have the `location` data as an extension

- frontend/js/app.js
	- why is `app.js` statically importing extensions? We just call `import ... from extensions/something` and `loadExtension(...)`. There should be a better extension support, such as having a "dynamically detect all existing extensions and load them", or "allow extensions to register to `load on init` here".
		- Note that the option of "dynamically detect all existing extensions and load them" requires some code. It requires some dependency solver. If that gets complicated, it should, of course, get its own file. And of course have a prompt for "failed loading extensions [X,Y,Z]. Would you like to continue without them? or exit now? ; the logs for failure are [logs path]"
	- why do we have `let searchPanel = null;`? Wouldn't it be cleaner to have it purely in an extension? Letting the extension handle the "put the searchPanel [here]" via some API? Thus allowing further extensions in the future that add other panels?
	- `reloadAndRefresh` should support extensions. A) It should reload extensions data. B) (which actually implements (A)) It should call a callback for the extensions for `handle reload` or `handle refresh` or something, where the extensions can refresh their cache or reload the data they need or whatever.
	- I like `const viewCallbacks`, but I don't think that it belongs in `app.js`. Maybe we can export it to another file?
	- `const restoredDate = s.save_last_view` : we should have 2 separate settings: "start on the last view" (ON by default) and "start on the last date" (OFF by default). (also for `function persistLastView`)
	- (#1) also for `initSyncBanner`

- frontend/js/keyboard.js
	- (new feature) I didn't see a user prompt in case of "keyboard collision" for 2 different shortcuts.
	- `if (e.ctrlKey || e.metaKey) parts.push('Ctrl');` -> split it to "Ctrl" and "Meta". Not together.
	- (new feature) quite challending, but allow the user to undo (CTRL+z or CTRL+u) any of these actions: addShortcut, removeShortcut, resetAction, resetAll

- frontend/js/state.js
	- I'm conflicted about this one. It may be fine as it is now. Or we may want to export some functionality to other files, such as [get,set], [resolve color], [visilibity].

- frontend/js/storage.js
	- `const VERSION`, `const DATA_FILES`, `const INITIAL_DATA` -> into `consts.js`
	- `createEvent, `createGroup`
		- there are many default fields. They can be in `consts.js`
		- we can add the "extra extension details" here (#2).
	- we can create hooks for extensions at `addEvent`, `updateEvent`, `addGroup`, `updateGroup`
	- I think that all the `group` actions, and all the `event` actions, can be exported to a separate file each.

