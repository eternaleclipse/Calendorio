# Skill: Holistic Feature Implementation

When implementing features in a codebase with design documents and multiple stakeholders (code, docs, tests), follow this discipline to ensure changes are complete, coherent, and well-integrated.

---

## 1. Read Before Writing

Before touching any code:
- Read the **design guidelines** (the latest version — glob for suffixes like `_B`, `_C`)
- Read the **user-facing docs** to understand how existing features are described
- Read the **technical docs** and **extension API docs** to understand conventions
- Read the **actual code** you'll be modifying — understand existing patterns, imports, naming

Don't propose changes to code you haven't read. Don't guess at conventions — observe them.

## 2. Ask the Code What's Right

Every change should follow the grain of the existing codebase:
- **Ownership**: Which module owns a concept? If `DEFAULT_EVENT` defines a field, that field is core. If an extension gives a field its visual meaning, the field's shortcuts belong in that extension.
- **Patterns**: How do similar things work? If 5 actions use `registerAction` with a category, the 6th should too. If existing toggles use `updateEvent` + `reloadAndRefresh`, new toggles should do the same.
- **Coupling**: Where does a feature's logic actually live? Trace the call chain. Don't put a shortcut in an extension if the property it toggles is deeply coupled to core layout code.
- **Naming**: Match existing naming conventions — action IDs (`verb.noun`), CSS classes, setting keys, bus events.

## 3. Update All Surfaces

A feature touches more than just the code that implements it. After each feature, check:

| Surface | When to update | How to integrate |
|---------|---------------|-----------------|
| **User-facing docs** (`new_user_intro.md`) | Any user-visible change | Match the document's existing style — same heading levels, same table format, same tone. Insert in the logical section, not appended at the bottom. |
| **Technical docs** (`technical_user_intro.md`) | New settings, config options, technical behavior | Add to the relevant section (Settings, Events, etc.) |
| **Design guidelines** (`guidelines_C.md`) | Architectural decisions, new patterns | Document the *what* and *why*, not just the *how*. Include design rationale. |
| **Extension API docs** (`extensions_API.md`) | New bus events, API methods, extension patterns | Add to the relevant section with examples |
| **Code comments / docstrings** | When the module's purpose or contract changes | Update the module-level docstring to reflect current scope |

**Style matching**: Don't just append facts. Read how the document describes similar features and write in the same voice:
- If the doc uses tables for shortcuts, add rows to the table
- If the doc uses bullet lists with technical notes in parentheses, follow that pattern
- If the doc marks unimplemented features with `**!not implemented yet!**`, use that same marker
- If the doc groups settings by category (Time & Date, Events, Undo), add to the right category

## 4. One Commit Per Feature

Each feature gets its own commit. This makes the history readable and each change revertible.
- Commit message format: `Session N: <short description>`
- Include ALL files touched by that feature (code + docs) in one commit
- Don't batch unrelated features into one commit

## 5. Think Architecturally

Before implementing, ask:
- **Does this belong here?** A toggle for a core property shouldn't live in an optional extension. A visual decorator shouldn't live in the core layout code.
- **What if this fails?** If an extension doesn't load, which features break? Core features should survive extension failure.
- **Is this a new pattern or an existing one?** If 4 other things use `bus.on('eventDialog:opened')` for dialog integration, use that pattern — don't invent a new mechanism.
- **Am I solving one problem or creating two?** Don't add an abstraction for a single use case. Don't hardcode something that should be configurable. Find the level of generality the codebase already operates at.

## 6. Check for Collisions and Conflicts

When adding keyboard shortcuts:
- Check the existing shortcut registry for conflicts (same combo assigned to multiple actions)
- Check if the combo has a standard meaning in browsers/OS that would be surprising to override
- Verify the shortcut works in all relevant contexts (normal view, inside modal dialog, etc.)

When adding settings:
- Check if a similar setting already exists (don't add a global default when a per-group default exists)
- Use the existing settings infrastructure (settings dialog tab, save handler, initial data)

## 7. The Checklist

After implementing each feature, mentally verify:

- [ ] Code follows existing patterns in the same module
- [ ] Imports are minimal and from the right modules (no circular deps, respect core/extension boundary)
- [ ] User-facing docs updated (shortcuts tables, feature descriptions)
- [ ] Technical docs updated (settings, config)
- [ ] Design guidelines updated (if architectural decision was made)
- [ ] Extension API docs updated (if new hooks, events, or patterns)
- [ ] Module docstrings accurate (if module scope changed)
- [ ] No shortcut collisions
- [ ] No hardcoded values that should be settings
- [ ] Committed with descriptive message
