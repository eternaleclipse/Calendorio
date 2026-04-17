- Let's split the date setting option to
	- "YYYY/MM/DD", "DD/MM/YYYY", "MM/DD/YYYY"
	- as well as another setting for the separator: "/", ".", "-" 
- `frontend/js/extensions/templates.js` has `const dateFormat = ... || 'YYYY/MM/DD';`. The "YYYY/MM/DD" should be a constant somewhere ("default value").
	- In fact, I'm not sure when will it happen that the settings value won't exist. And in such a case, I'm not sure we'd want to silently ignore it.
- If I right click an event, the right-click-menu opens. If I then left-click the event, the right-click-menu closes (as expected), BUT the edit-event menu opens, which is not expected.

And most importantly, the shortcuts list (shift+?) is still empty. how is that?
