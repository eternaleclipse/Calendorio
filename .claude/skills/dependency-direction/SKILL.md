---
name: dependency-direction
description: |
   Core never depends on extensions
user-invocable: false
---
# Skill: Dependency Direction — Core Never Depends on Extensions

## The Rule

Extensions depend on core. Core NEVER depends on extensions — not via imports, not via bus events, not via action IDs, not via DOM structure assumptions.

## How to Detect a Violation

If you see any of these in core/component code, it's a violation:
- `bus.emit('extensionName:something')` — core emitting an event that only makes sense if a specific extension exists
- `fireAction('extension.specific.action')` — core calling an action registered by an extension
- `import { ... } from '../extensions/...'` — direct import from an extension
- A comment like "// the trash extension listens to this" — if you need that comment, it's coupled

## The Correct Pattern

When an extension needs UI presence in core areas (sidebar, header, dialogs):

1. **The extension registers its own UI** via generic API hooks:
   - `calendar.registerSidebarPanel(element)` — extension builds and owns the element
   - `calendar.addHeaderWidget(opts)` — extension adds its own button
   - `calendar.addEventBlockDecorator(fn)` — extension decorates without core knowing

2. **The extension subscribes to state** to keep its UI reactive:
   - `calendar.subscribe('deletedEvents', updateCount)` — extension updates its own button

3. **Core provides generic hooks, not named events:**
   - Good: `eventDialog:opened` — generic lifecycle event, any extension can hook in
   - Bad: `trash:open` — exists only for one specific extension

## Why This Matters

- If the extension isn't loaded, core still works (no dead buttons, no silent failures)
- Extensions can be added/removed without touching core
- The dependency graph stays a clean tree (core at root, extensions as leaves)

## The Test

Ask: "If I delete this extension file, does core still compile and run correctly?"
If no → you have backwards coupling. Fix it.
