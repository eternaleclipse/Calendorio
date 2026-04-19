# Skill: Thoughtful Changes

## Trigger
Before making any code change — especially when working through a list of tasks.

## The Problem
When there's a clear plan with many steps, it's tempting to enter "factory mode" — mechanically converting code without thinking. This produces careless mistakes (missing config updates, wrong ordering, untested assumptions) and misses opportunities to improve.

## The Rule
Every change should make the codebase better, not just different. Moving code from A to B is not an improvement — making it cleaner, more correct, or better-architected while moving it is.

## Before Each Change, Ask:
1. **Does this change have side effects I haven't considered?** (config files, load order, other consumers, documentation)
2. **Does the code get *better* by this change, or just *relocated*?** If just relocated, is there a way to improve it during the move?
3. **What depends on this code?** Grep broadly, not just for the specific thing you're changing.
4. **Am I rushing?** If yes, slow down. The cost of a careful change is minutes. The cost of a careless one is trust, debugging, and rework.

## Signs You're in Factory Mode
- You're copy-pasting patterns without adapting them
- You're committing without verifying the full impact
- You're not reading the code you're changing — just transforming it
- Each change feels identical to the last one
- You stop asking "why" and just do "what"

## The Standard
The quality bar is: every change should feel like it was the *only* thing you worked on today. Not the 7th item in a checklist.
