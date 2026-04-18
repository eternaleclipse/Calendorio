## Patch: add "Semantic strings are named constants, always"

Insert this section before "Keep similar things expressed similarly":

---

### Semantic strings are named constants, always

Any string that carries semantic meaning — an ID, an enum value, a config key, a protocol token — must be a named constant. A raw string literal for a semantic value is a bug waiting to happen: it can be mistyped silently and it hides the concept behind opaque text.

This applies even when a runtime boundary (Node vs browser, backend vs frontend) makes it impossible to share a single module. In that case, define the constant in both places and add a comment on each side pointing to the other:

```js
// utils/consts.js (CommonJS)
const LOCAL_GROUP_ID = 'local-default'; // must stay in sync with frontend/js/consts.js

// frontend/js/consts.js (ES module)
export const LOCAL_GROUP_ID = 'local-default'; // must stay in sync with utils/consts.js
```

The comment is load-bearing: it tells the next person where to look when they need to change the value.

---
