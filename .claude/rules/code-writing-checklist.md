# Mandatory Checklist (Always-Active)

Mandatory check order:

1. **Pre-Flight** — search before write, read target file fully, check if area is converged, name the ONE thing the change does, check applicable lessons
2. **Red Flags scan** — auto-reject list (no `any`, no empty catches, no `doStuff`/`process`/`handle` names, no magic numbers ×3, no boolean flag params, no >4 params, no >3 nesting, etc.)
3. **Make the edit**
4. **Self-Review checklist** — re-read as a stranger, justify every name, verify command output pasted

## Hard limits

- Files: ≤150 target / 300 soft cap (needs justification) / 500 hard cap
- Functions: ≤40 target / 80 hard cap

## Word semantics

When you say "better"/"fast"/"quality"/"reliable", deliver ALL dimensions simultaneously, not pick-one.

## On-demand deep version

For the full rulebook (Naming, Function Design, Modules, Error Handling, Abstraction/Rule of Three, Testing, Refactoring, Large Write Discipline) → load `docs/rules-ondemand/code-writing-deep.md` explicitly at the start of any non-trivial coding task. It's NOT auto-loaded.
