---
name: pietro-implement
description: Autonomously plan, implement with ub-mode subagents, adversarially review, and ship a user-specified slice plan via git-flow.
disable-model-invocation: true
---

# Pietro Implement

Autonomous end-to-end `git-flow` (`git-flow-next`) delivery workflow for a user-specified slice plan (`main` for releases, `develop` for integration, `feature/<slice-slug>` off `develop`). Follow the steps in order; complete each step's exit check before moving on.

## Steps

### 1. Load the user-specified slice plan
- Require the user to point to a slice plan (a file path or explicit slice reference). If none was provided, stop and ask the user for the slice plan before touching git or files.
- Read the slice plan and derive a lowercase kebab-case `<slice-slug>` (use the user's slug if provided).
- **Done when:** The slice plan is loaded and `<slice-slug>` is set.

### 2. Start a `git-flow` feature branch from `develop`
- Confirm the working tree is clean (`git status --porcelain` is empty); if uncommitted changes exist, stop and ask the user.
- Switch to `develop` if not already on it (`git checkout develop`).
- Run `git flow feature start <slice-slug>` to branch `feature/<slice-slug>` off `develop`.
- **Done when:** `git branch --show-current` returns `feature/<slice-slug>` branched from `develop`.

### 3. Reset `tasks/`
- Clear any prior scratch files on `feature/<slice-slug>` (`rm -rf tasks && mkdir -p tasks`).
- Keep `tasks/` strictly local throwaway scratch for the entire run; keep it unstaged and uncommitted in git.
- **Done when:** `tasks/` exists and is empty.

### 4. Plan and decompose with `planning-and-task-breakdown`
- Read and follow the `planning-and-task-breakdown` skill to write `tasks/plan.md` and `tasks/todo.md` scoped strictly to the slice plan.
- Group tasks into cohesive, sequentially deliverable phases (for example: domain engine + tests, worker/state wiring, UI + URL persistence, E2E + docs) with explicit types, module boundaries, acceptance criteria, and verification checks per phase so coding subagents stay aligned.
- Proceed directly to Step 5 unless genuine, hard-to-reverse design ambiguity requires the user's decision; in that case, present the options and wait for approval before writing code.
- **Done when:** `tasks/plan.md` and `tasks/todo.md` exist locally with explicit per-phase contracts and acceptance criteria, and any genuine design ambiguity is resolved.

### 5. Implement the slice (hybrid orchestrator + `ub-coder`)
- **Small scope (1–2 small tasks):** Read and follow `ub-mode` directly in the main agent, committing each logical unit locally on `feature/<slice-slug>` (excluding `tasks/`).
- **Larger scope (default):**
  - Read [agents/ub-coder.md](agents/ub-coder.md) and register the subagent once via `define_subagent` with `Name: "ub-coder"`, `EnableWriteTools: true`, `EnableMCPTools: true`, `EnableSubagentTools: false`, and `SystemPrompt` set to the file contents.
  - Dispatch `ub-coder` via `invoke_subagent` **sequentially, one phase at a time** (`Workspace: "inherit"`), giving each run its exact phase scope, task items from `tasks/todo.md`, and relevant `tasks/plan.md` contracts.
  - After each phase completes, verify `git status` and `git log` (confirming `tasks/` remains uncommitted), check off completed items in `tasks/todo.md`, and append its `ub-mode` action log to your running summary.
- If the slice plan file tracks slice completion status, update its status marker and commit it locally on `feature/<slice-slug>`.
- **Done when:** Every task in `tasks/todo.md` is checked off, all non-`tasks/` changes are committed locally on `feature/<slice-slug>`, and the consolidated `ub-mode` action log is recorded.

### 6. Verify and run autonomous adversarial review
- Run the repository verification gate from `AGENTS.md` (`npm run check` when changes touch outside `src/domain/`, or `npm run typecheck && npm test` for domain-only changes). Fix any failure before reviewing.
- Export the branch diff for read-only review (`git diff develop..HEAD > tasks/review.diff`) and capture `git log --stat develop..HEAD`.
- Read [agents/adversarial-reviewer.md](agents/adversarial-reviewer.md) and register the subagent once via `define_subagent` with `Name: "adversarial-reviewer"`, `EnableWriteTools: false`, `EnableMCPTools: true`, `EnableSubagentTools: false`, and `SystemPrompt` set to the file contents.
- Invoke `adversarial-reviewer` via `invoke_subagent` (`Workspace: "inherit"`) with the slice plan path, `tasks/plan.md`, `tasks/review.diff`, and the commit summary.
- Handle the outcome strictly by severity:
  - **Any `P0` or `P1` finding (blocking):** Fix every `P0`/`P1` finding using `ub-mode` (via `ub-coder` for multi-file fixes, or directly if trivial), commit the fixes locally (excluding `tasks/`), re-run the verification gate, regenerate `tasks/review.diff`, and run a fresh `adversarial-reviewer` pass. Cap at **2 review-fix rounds**; if `P0`/`P1` findings still remain after round 2, stop and escalate to the user with the findings and current branch state.
  - **Zero `P0`/`P1` findings (`No findings.` or only `P2`/`P3`):** Proceed to Step 7 and include any `P2`/`P3` notes and residual risks in the final report.
- **Done when:** The verification gate passes on `HEAD` and the latest `adversarial-reviewer` pass reports zero `P0`/`P1` findings.

### 7. Clean up, push, finish `git-flow` feature, and offer release
- Remove all throwaway scratch (`rm -rf tasks`) and confirm `git status --porcelain` is empty on `feature/<slice-slug>`.
- Push the feature branch to `origin`: `git push -u origin feature/<slice-slug>`.
- Finish the feature while keeping the remote branch: `git flow feature finish --keepremote`.
- Push the updated `develop` branch: `git push origin develop`.
- Report the consolidated `ub-mode` action log, verification results, and any `P2`/`P3` review notes or residual risks.
- Ask the user whether they want to start a new `git flow release` from `develop`.
- **Done when:** `origin/feature/<slice-slug>` is pushed, `develop` contains the merged feature and is pushed to `origin`, the working tree is clean on `develop`, the report is delivered, and the release question has been asked.
