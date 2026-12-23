---
name: pietro-implement
description: Implement one vertical slice from plans/slices.md on a git-flow feature branch, plan, build with ub-mode, and review with Plannotator.
disable-model-invocation: true
---

# Pietro Implement

End-to-end `git-flow` (`git-flow-next`) delivery workflow for a single vertical slice in this repository (`main` for releases, `develop` for integration, `feature/<slice-slug>` off `develop`). Follow the steps in order; complete each step's exit check before moving on.

## Steps

### 1. Select one slice from `plans/slices.md`
- Read `plans/slices.md`.
- Select the slice named by the user, or the first slice not marked `Done` when none is named.
- **Done when:** One slice is selected and its scope is loaded from `plans/slices.md`.

### 2. Start a `git-flow` feature branch
- Confirm the working tree is clean on `develop` (stop and ask the user if uncommitted changes exist).
- Run `git flow feature start <slice-slug>` to branch `feature/<slice-slug>` off `develop`.
- **Done when:** `git branch --show-current` returns `feature/<slice-slug>`.

### 3. Clear `tasks/`
- Remove all files inside `tasks/` on `feature/<slice-slug>` so the new slice starts with a clean task slate.
- **Done when:** `tasks/` has no files from prior slices.

### 4. Plan the slice with `planning-and-task-breakdown`
- Read and follow the `planning-and-task-breakdown` skill to write `tasks/plan.md` and `tasks/todo.md` scoped strictly to the selected slice.
- Treat everything in `tasks/` as throwaway working scratch: keep `tasks/` out of git commits (never stage or commit `tasks/`).
- Proceed directly to Step 5 unless genuine, surprising trade-offs or design choices require the user's decision; in that case, present those choices and wait for approval before writing application code.
- **Done when:** `tasks/plan.md` and `tasks/todo.md` exist locally for this slice only and any genuine design choices are resolved.

### 5. Implement the slice with `ub-mode`
- Read and follow the `ub-mode` skill to implement every task in `tasks/todo.md` in order (TDD red → green, `crapper` < 10, `dryer` 0 duplicates ≥ 0.8, `mutator` 100% killed on covered pure logic).
- Run the repository verification gate from `AGENTS.md` (`npm run check` for changes outside `src/domain/`).
- Keep all work in small, ordered local Conventional Commits on `feature/<slice-slug>` (excluding `tasks/`); leave `develop` and `main` untouched and unpushed until after review.
- Update `plans/slices.md` to mark the slice `Done` and check off completed items locally in `tasks/todo.md`.
- **Done when:** Every task in `tasks/todo.md` is checked off, the verification gate passes, and all non-`tasks/` changes are committed locally on `feature/<slice-slug>`.

### 6. Request branch review with `plannotator`
- Read and follow the `plannotator` skill to open a branch diff review against `develop`:
  - When a `plannotator` tool is available, call it with `{ "action": "review", "base": "develop", "gate": true }` and end the turn to wait for the reviewer's decision.
  - Otherwise run `plannotator review --base develop --gate --json` and wait for stdout.
- Classify the outcome strictly by `decision`:
  - `annotated`: address every annotation on `feature/<slice-slug>` using `ub-mode`, re-run the verification gate, commit the fixes locally (excluding `tasks/`), and reopen the Plannotator branch review against `develop`.
  - `approved`: discard all throwaway files in `tasks/` (`rm -rf tasks/*`), treat any attached notes as non-blocking guidance, report the `ub-mode` action log, and wait for the user's instruction before finishing the feature (`git flow feature finish`) or pushing.
  - `dismissed`: stop and ask the user how to proceed.
- **Done when:** The review ends in `approved` (with `tasks/` discarded and the `ub-mode` action log reported) or `dismissed`.
