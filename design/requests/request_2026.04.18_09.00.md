Let's up our design!

- main.js
	- move `if (process.argv.includes('--list-files')) {` to a `utils/cli.js` file, and only call some `handle_cli` function here.
	- why does `main.js` have `readConfig` and `preload.js` have `findConfigPath` and `loadConfig`. Let's un-duplicate this code.
- preload.js
	- `saveConfig` uses `getDefaultConfigPath()`. That's a mistake. We should use `readConfig` or `loadConfig` to store some global variable of "this session found the config file to sit [here]", and use that as the config path to saveConfig. Not create a new config file.
	- why does config get `findConfigPath`, while `dataDir` = `option1 || option2 || option3`?
	- move the entire "date dir" and "SEED_FILES" creation to an external files (maybe "utils/initialize", or some "first_initialization", or something)
	- in fact, I think most of this file should be exported to other files. I'm not sure if they should sit under `utils`, or `utils/preload_utils`, or `preload_utils`, but almost everything should be exported.
		- the "config", "data directory", "file watching", "extension url resolution", and also "notify"
		- they all should be exported in `contextBridge.exposeInMainWorld('storageBackend'`, but the implementations should be imported, to keep the `preload.js` file clean.
- utils/consts.js
	- let's add a small easter egg (which is also a nice debug feature): let's update the SEED_FILE for events.json to have a single event: start-time=now(), duration=15minutes, title=something funny like "install calendorio"
	- why do we have `DATA_FILES_TO_WATCH`? I think that we should watch all the files. Yes, we currently don't have callbacks to some of the files, but that doesn't mean we won't have in the future. I think we should watch all the files under the data directory
- utils/lock.js
	- I think that the border between what the `lock.js` does and what `preload.js` does (under `writeFileAtomic`) is pretty vague. Thus, in the spirit of the point above, how about we export the `read_file` and `write_file_atomic` implementations to another file (which can be `lock.js`, in which case, we may rename it to some "fs_sync_lock.js" or something better than my suggestion.)


Additionally

- now that we have the `Local` calendar, let's make it so that every event must have *a* calendar. Not allow "null". (They all should default to Local anyways)
