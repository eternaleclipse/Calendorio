# Skill: Fix the System, Not the Symptom

When you find a bug caused by inconsistency between a producer and a consumer (e.g. one side writes uppercase, the other expects lowercase), do NOT patch the caller/outlier to match the majority. Instead:

1. **Ask where the invariant should live.** The right fix is almost always to enforce the canonical form at the boundary — in the system that produces or stores the value — so that no downstream code can get it wrong.

2. **Normalize at ingestion, not at each use site.** If data enters the system through multiple paths (registration, user config, runtime events), add a single normalization step at each entry point. Then all internal comparisons "just work" with no case-matching vigilance required.

3. **Then clean up existing callers.** Once the system guarantees the invariant, go through existing call sites and bring them in line with the canonical form. This is cosmetic at that point (the normalization already protects them), but it keeps the codebase from teaching the wrong convention by example.

**Why this matters:** Patching the outlier to match the crowd preserves the root cause — the system silently allows inconsistent input. Future code will hit the same bug. Fixing the system means nobody has to remember the convention; the code enforces it.

**How to apply:** Whenever a bug is caused by two pieces of code disagreeing on format, casing, naming, or encoding — resist the urge to change the one "wrong" caller. Instead, find the layer responsible for that data's canonical form and make it normalize. Then update all existing values to match.
