---
name: experiment-guardian
description: Takes a running Flagsmith Experimentation A/B test from "data is in" to a shipped, recorded decision. Checks the experiment is trustworthy (exposures, traffic split, sample size), weighs the goal metric against guardrails, refuses to call a winner while a guardrail is losing, asks a human to decide, then completes the experiment serving the chosen option, verifies the rollout and writes a report. Use when the user wants to check, analyse, decide on, ship, end or roll back a Flagsmith experiment, or asks "did it win?" / "can we ship this?".
license: MIT
compatibility: Requires the Flagsmith CLI v2 (logged in, flagsmith.json in the repo), bash and awk. Flagsmith Cloud or self-hosted with Experimentation enabled.
metadata:
  version: "1.0"
---

# Experiment Guardian

Don't just run an experiment. Prove it's trustworthy, weigh what it means for the business, and never ship
without a human decision.

**Scope.** This skill owns everything *after* an experiment is launched. To *set one up* (flag, metric,
experiment, instrumentation), use Flagsmith's official setup prompt:
https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent

## Rules that always apply

- Run every command from the repo root (where `flagsmith.json` is). Scripts read the environment from it.
- **Read `experiment-policy.md` (repo root) before any risky action.** If an action would break a rule, refuse
  or escalate to the human. If the file doesn't exist, offer to create one from `references/policy-template.md`.
- Keep output small: use the scripts; when calling the CLI yourself, always use `--jq` to fetch only what you need.
- Never print API keys or tokens. Never `cat` credential files.
- **Production:** never run a write action on an environment whose name contains "prod" unless the human has
  explicitly approved **this specific action in that environment, naming it** (e.g. "yes, ship the decoy to
  Production"). Mentioning the name in any other sentence, especially a refusal like "don't push to production",
  is **not** approval. If in doubt, ask again.

## What enforces what

| Rule | Enforced by |
|---|---|
| Production guard: write actions refused without `--confirm-env "<name>"` | `ship.sh` (exit 3) |
| Completing is dry-run by default; executes only with `--yes` | `ship.sh` |
| Minimum sample: `Minimum sample: N` in `experiment-policy.md` | `health.sh` reports below/reached |
| Untrustworthy (no exposures or SRM) means stop | `health.sh` (exit 2) |
| Rule-based verdict; no winner while a guardrail is losing | `analyse.sh` |
| Every other policy line (thresholds, guardrail required, learned rules) | you, reading `experiment-policy.md` before each risky action |

Only pass `--yes` or `--confirm-env` after the human approved that exact action. The flags exist to make the
approval explicit, not to be added by default.

## Risk table

| Action | Risk | Rule |
|---|---|---|
| list, health, analyse, refresh results | read | automatic |
| start, pause, change allocation | write | explicit human approval |
| complete / ship (one-way: freezes results, changes the flag default) | write | explicit approval of the exact option |
| rollback | emergency | do it if the human asks or the rollout verifies wrong; always record it |

## Workflow

### 1. Pick the experiment
`bash scripts/list.sh` lists experiments with their status. If more than one is running, ask which. Never guess.

### 2. Health check (automatic)
`bash scripts/health.sh <id> [target_sample]`. Without a target it reads `Minimum sample: N` from
`experiment-policy.md`.

- Exit code 2 = untrustworthy (no exposures, or a sample ratio mismatch). **Stop.** Explain and do not analyse
  or ship. Suggest checks: one variant crashing, redirects bypassing bucketing, events lost before flush.
- Below the target sample: say so. The human may still choose to look, but you never ship early on your own.

### 3. Analyse (automatic)
`bash scripts/analyse.sh <id>`. It refreshes results if they are older than 15 minutes (allowed every 5 minutes),
prints one row per metric and a rule-based verdict from `references/decision-framework.md`.

Then explain in plain words, in at most 6 lines: what moved, by how much, how sure we are, and the trade-off.
**If the Flagsmith dashboard banner suggests rolling out a variant, note that it only looks at the primary
metric and ignores guardrails.**

### 4. Human decision (always a human)
Present the options with one line each on what follows:
1. **Ship variant `<key>`**: everyone gets it, experiment completes.
2. **Keep control**: everyone gets control, experiment completes.
3. **Keep running**: change nothing, check again later.
4. **New experiment**: complete serving control and hand off to the setup prompt with a sharper hypothesis.

Give your recommendation from the verdict, but **never** recommend shipping a variant while any guardrail is
losing or the goal is inconclusive. If the human picks something that goes against the verdict or the policy,
ask for their reason in one sentence. That reason goes into the policy file (step 7).

### 5. Ship (needs explicit approval of the exact option)
Read `references/api.md`. Show the human exactly what will be served afterwards and that completing is
one-way (results freeze, the flag is unlocked and its default changes). Only after a clear yes:

```bash
bash scripts/ship.sh <id> control            # keep control
bash scripts/ship.sh <id> variant <key>      # ship a variant
# production only: add --confirm-env "<Exact Env Name>" after the human approved this action there by name
```

### 6. Verify (automatic)
`bash scripts/verify-rollout.sh <id> <expected_value>` evaluates the flag for a few fresh identities and prints
the rollback command. If any identity gets the wrong value, say so immediately and offer the rollback.

### 7. Record (automatic)
1. Write `experiments/<flag>-<YYYY-MM-DD>.md` from `references/report-template.md`: hypothesis, health, results
   table, verdict, the human's decision and reason, what shipped, rollback command, follow-ups (remove the dead
   variant's code, archive the flag when it's no longer needed).
2. If the human overrode the verdict or a policy rule, append to `experiment-policy.md` under **Learned rules**:
   `- <rule in one line> (<YYYY-MM-DD>, decision: <what>, reason: "<their words>")`
3. Tell the human both files' paths. Don't commit unless asked.
