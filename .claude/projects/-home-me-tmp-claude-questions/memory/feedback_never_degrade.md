---
name: Never degrade features
description: When changing defaults/bindings, preserve ALL existing capabilities; look at the full pattern (e.g. h/j/k/l synonyms) before editing
type: feedback
---

Never remove a binding, synonym, or capability just because a request didn't explicitly mention it.

**Why:** A feature like `Shift+h` as a synonym for `Shift+ArrowLeft` is part of a codebase-wide vim-key pattern. Removing it silently degrades the app and the loss may never be noticed.

**How to apply:** Before changing any shortcut defaults, grep for the full pattern (e.g. all h/j/k/l synonyms) to understand what exists. When swapping bindings, carry ALL synonyms forward. When adding bindings, check if the pattern demands a synonym that's missing and add it proactively.
