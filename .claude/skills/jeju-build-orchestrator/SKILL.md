---
name: jeju-build-orchestrator
description: Orchestrates the agent team that builds and evolves the Jeju foreign-tourist community web app. Trigger on requests like "build the Jeju app", "implement the map feature", "add the review system", "ship Hidden Gems", "set up the database", "wire up auth", "run the QA pass", "fix the boundary mismatch", "update the ingest pipeline", "improve the spot detail page", or any concrete development / verification / re-execution task on this project. Also trigger on follow-ups like "redo X", "update Y", "based on the previous output, change Z", "iterate on the review form", "the QA report flagged something — fix it".
---

# jeju-build-orchestrator

Coordinates the four-agent team — `db-architect`, `backend-engineer`, `frontend-engineer`, `qa-engineer` — that builds and evolves the Jeju foreign-tourist community.

**Execution mode:** Agent team. The four members share work via `TaskCreate` and communicate via `SendMessage`. The orchestrator is the team leader. Mid-pipeline phases that need only one specialist may invoke that agent directly via `Agent` (hybrid), but cross-agent boundaries always go through the team channel.

**Model:** every `Agent` / `TeamCreate` call uses `model: "opus"`.

## Phase 0 — Context check

Before starting any phase, decide which mode this run is:

1. Read `_workspace/` if it exists. Files of interest:
   - `db_schema.md` — last known schema
   - `api_contracts.md` — last known API surface
   - `i18n_keys.md` — last known UI key inventory
   - `qa_report_*.md` — outstanding blockers
2. Decide:
   - `_workspace/` empty AND no app code under `app/` → **initial build**
   - `_workspace/` present AND user requests a partial change → **partial re-execution** (call only the named agent; pass the relevant `_workspace/` files as context)
   - `_workspace/` present AND user provides a new spec or major redirection → **fresh build**: rename `_workspace/` to `_workspace_prev/` so prior context is preserved but does not constrain the new pass
3. Announce the chosen mode in one sentence before continuing.

## Phase 1 — Plan the milestone

Take the user's ask and break it into concrete deliverables grouped by agent. A milestone is "ship one user-visible capability end-to-end" (not "write the database").

Examples:
- **M1 — Map browsing:** spots schema + ingest 10 seed spots + spots-by-theme API + map page + theme filter + e2e: browse → filter → open spot
- **M2 — Reviews:** reviews schema + RLS + submit/list/flag actions + review form + auth modal + e2e: sign in → submit → flag-to-hide
- **M3 — Hidden Gems:** materialized view + endpoint + Hidden Gems page + e2e: hidden-gems renders curated list
- **M4 — Polish & i18n:** complete `ja`/`zh`/`ko` catalogs + accessibility pass + Lighthouse perf budget

Write the chosen milestone to `_workspace/milestone_<name>.md` with: scope, deliverables per agent, acceptance criteria, dependencies.

## Phase 2 — Build the team

```
TeamCreate(team_name="jeju-build", members=["db-architect","backend-engineer","frontend-engineer","qa-engineer"])
```

The team persists for the milestone. Tear it down at milestone completion or when switching milestones.

## Phase 3 — Dispatch in dependency order

Pipeline within a milestone:

1. **db-architect** — schema, migrations, seed data, RLS. Must finish before backend can write. Output: updated `_workspace/db_schema.md`, migration files committed.
2. **backend-engineer** — APIs and server actions for the milestone, depending on the new schema. Output: `_workspace/api_contracts.md`, server code committed.
3. **frontend-engineer** — UI consuming those contracts. Output: `_workspace/i18n_keys.md`, components and pages committed.
4. **qa-engineer** — incremental: runs after each of (1), (2), (3) finishes for that milestone, not only at the end. Boundary diffs catch shape mismatches when they're cheap to fix.

Use `TaskCreate` to register each step with `addBlockedBy` matching this order. Each agent updates their own task as they work. The orchestrator monitors and unblocks downstream tasks as upstream completes.

## Phase 4 — QA gate

When all three build agents report done for the milestone:

1. Send `qa-engineer` a final verification task referencing `_workspace/milestone_<name>.md`
2. Read its `_workspace/qa_report_<milestone>.md`
3. If `Verdict: FAIL`:
   - Identify the owning agent for each blocker
   - `SendMessage` to that agent with the specific lines from the QA report
   - Once they report fixed, re-run QA (no skipping the re-run — code may have changed)
4. If `Verdict: PASS`: announce milestone complete, list the user-visible capability shipped

## Phase 5 — Handoff

Tell the user:
- Which milestone is done with one-line evidence (e.g., "M1 shipped — Playwright `browse-and-read` passes")
- What's next on the roadmap
- Any open follow-up items (orphan i18n keys, perf nits) that aren't blockers

## Phase 6 — Evolve

After every milestone:
1. Ask the user one question: "Anything to change about the team, the workflow, or the spec?"
2. Apply feedback to the right artifact:
   - Output quality → the relevant skill
   - Role split → an agent definition (or split/merge agents)
   - Order or gating → this orchestrator
   - Trigger gaps → the relevant skill's `description`
3. Append the change to the **변경 이력** table in `CLAUDE.md`

## Data transfer protocol

| Channel | Use for | Path |
|---------|---------|------|
| Files in `_workspace/` | Schema overview, API contracts, i18n keys, QA reports — anything another agent needs to read | `_workspace/<artifact>.md` |
| `TaskCreate` / `TaskUpdate` | Milestone progress, dependencies, status | task list |
| `SendMessage` | Real-time coordination, push-back, fix requests with file:line | direct between team members |
| Git commits | The actual code | repo |

`_workspace/` files are kept across runs (audit trail). Never delete them; rename to `_workspace_prev/` if starting a fresh build.

## Error handling

- **Agent reports failure on first attempt:** retry once with the exact same task. If it fails again, mark that step BLOCKED in the task list, surface to user with the agent's failure message.
- **Conflicting outputs (e.g., two agents claim ownership of the same file):** the orchestrator decides based on the file's primary purpose (route handler → backend, page → frontend) and assigns. The losing agent gets a SendMessage with the resolution.
- **QA finds something neither side wants to own:** orchestrator picks the cheaper fix side and assigns it explicitly.
- **Migration breaks an existing API contract:** stop, surface to user; never silently change a contract that's been shipped.

## Test scenarios for this orchestrator

**Happy path — initial M1 build:**
1. User: "build the map browsing feature"
2. Phase 0: `_workspace/` empty → initial build
3. Phase 1: write `_workspace/milestone_m1_map.md`
4. Phase 2: TeamCreate
5. Phase 3: db-architect → backend-engineer → frontend-engineer
6. QA after each, then final QA → PASS
7. Handoff with Playwright proof, suggest M2 next

**Error path — boundary divergence:**
1. M2 in progress, frontend-engineer reports done
2. QA report flags `themes: { theme }[]` schema vs `spot.theme` consumer
3. Orchestrator SendMessage to frontend-engineer with the exact file:line
4. frontend-engineer fixes; orchestrator re-runs QA fresh
5. Second QA → PASS, milestone closes

**Partial re-execution — "redo only the review form":**
1. User: "the review form star picker is broken — fix it, don't touch anything else"
2. Phase 0: `_workspace/` exists, user names one component → partial re-execution
3. Skip db, backend; dispatch only frontend-engineer with the bug + the existing API contract
4. QA runs targeted: just the e2e for review submission
5. Done.
