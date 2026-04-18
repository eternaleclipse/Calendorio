`calendar-app/utils/cli.js` `handleCli` `--list-files` should also print the config file path

`calendar-app/utils/consts.js` : how comes `getSeedFiles` became so bloated? Why is the easter-egg event defined "inplace", with all the constants it needs? why not in it's own "create_first_event" function?
Adding this event in-place, inside the function itself, goes against the "cleaning" we're doing in this refactor.
How did it came to be? Please, after fixing it, help me understand how to add a memory or a skill so that it won't happen again.
I thought that the boy-scout-rule skill should have solved it, but apperatly we still need to refine our coding and design conventions.

`main.js` now looks amazing!
`preload.js` also got a huge improvement!
Although I'm still wondering how we got to the point where the "find config file" has one behavior (a function iterating possible paths), and "find data dir", *just 1 line below it*, has a different behavior (option1 || option2 || option3 ; and has 2 lines: find and initialize). This should also be refined in our need to refine our code-design guidelines.
