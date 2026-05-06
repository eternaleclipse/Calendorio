remember to read all your skills and memories. They are crucial. They override default behavior. They are not passive, they are active

We have our extensions system.
It's great. It's pretty amazing.
However - there's one thing it's missing.

We have an "extension loader" which automatically loads extensions.
We have some extensions in the core app, in some folder, and others in a user folder.
And we have the browser mode support accessing those files.

What's missing is that we extracted our js code to extensions, but every extension that requires css edits the core css files.
That's not a full separation of code.
The extensions should have their own css. They shouldn't be coupled to the core app.

I think that the most generic API would be to allow extensions to have 2 variables:
`css_code`: which will be a string of css that the extension may introduce
`css_files`: which will be a list of css files that the extension wishes to load

(Plus, we should take security in mind, at least a little bit, when letting a user-extension list css-files to load, with a browser server that gives almost-arbitrary read-file)
