# Pocketplan: does a plan nobody wants make you more money?

An A/B test of the **decoy pricing effect**, run end to end with
[Flagsmith Experimentation](https://docs.flagsmith.com/experimentation). Built for
[**Toggle Wars**](https://www.wemakedevs.org/hackathons/flagsmith), the Flagsmith Experimentation Hackathon by
WeMakeDevs.

**Live page:** https://parth-bisht-227.github.io/pocketplan-decoy-exp/
(the experiment has ended, so everyone now gets the winning layout: control)

**Tracks entered:**
- **Track 1, Test Something Real:** a real A/B test with a hypothesis, a goal metric, a guardrail and 10,027
  visitors, ending in a shipped decision.
- **Track 4, Flagsmith Agent Skills:** [`experiment-guardian`](.claude/skills/experiment-guardian/), a skill built
  on the Flagsmith CLI that takes a running experiment to a verified, recorded ship decision.
- **Track 2, AI Agents and Feature Flags:** the same skill, which works through the Flagsmith CLI and API and
  stops for a human at every decision that matters.

**TL;DR:** the decoy worked as psychology predicts (27% more buyers chose Pro) but **cost 11.6% of buyers**,
and the revenue gain wasn't proven. Flagsmith's dashboard suggested rolling the decoy out because it only looks
at the primary metric. Our skill held, explained the trade-off, and a human decided to **keep control**, which
was shipped through the same flag.

Pocketplan is a small, fictional AI trip planner. Its pricing page shows one of two layouts:

| Variant | Plans |
|---|---|
| `control` | Starter $12 · Pro $29 |
| `decoy` | Starter $12 · **Plus $26** · Pro $29 |

| `control` | `decoy` |
|---|---|
| ![Control: two plans](docs/layout-control.png) | ![Decoy: three plans](docs/layout-decoy.png) |

Plus is the decoy. It costs almost as much as Pro but offers far less (15 trip plans vs unlimited, and none of
Pro's extras), so it should make Pro look like the obvious deal.

## Hypothesis

> Adding a decoy plan (Plus at $26) raises **revenue per visitor** by moving buyers to Pro, **without lowering**
> the share of visitors who buy any plan.

| Metric | Event | Aggregation | Role |
|---|---|---|---|
| Revenue per visitor | `plan_purchased` (value = monthly price) | sum | **Goal**, expected to increase |
| Purchase rate | `plan_purchased` | occurrence | **Guardrail**, must not decrease |
| Pro plan chosen | `pro_purchased` | occurrence | Explains *why* revenue moves |

**Sample size, fixed before reading final results: 10,000 visitors**, split 50/50. Revenue per visitor is noisy
(each visitor is worth $0, $12, $26 or $29), so small samples mislead. We decided the number up front so the
result can't be picked by stopping at a convenient moment.

## How Flagsmith is used

- **Multivariate flag** `pricing_layout`: default `control`, variant `decoy` (keyed, so exposures are recorded).
- **Experiment** on that flag: 100% of traffic, 50/50 split, the three metrics above, hypothesis attached.
  Flagsmith's Bayesian engine reports lift, a 95% credible interval and the chance to beat control, and checks the
  split for sample ratio mismatch.
- **JavaScript SDK** in the app ([`app/src/flagsmith.ts`](app/src/flagsmith.ts)):
  - each browser gets a persistent anonymous identity, so a visitor always sees the same layout
  - `getExperimentFlag('pricing_layout')` returns the layout **and records the exposure**, right where the plans render
  - `trackEvent('plan_purchased', { value: price })` (plus `pro_purchased`) on checkout
  - nothing renders until the variant is known, so visitors never flicker between layouts
- **Flagsmith CLI v2** created everything: the flag, variant, metrics and experiment
  (`flagsmith feature create`, `flagsmith feature variant add`, `flagsmith api ...`).

## Traffic

Real visitors and simulated visitors both go into the same experiment.

The simulator ([`simulator/simulate.mjs`](simulator/simulate.mjs)) behaves like a browser: each simulated visitor
gets a fresh identity, **Flagsmith assigns the variant**, the exposure is recorded with `getExperimentFlag`, and
purchases are sent with `trackEvent`. Only the visitor's *behaviour* is simulated, using a behaviour model written
down in the script (three personas with different buying habits; the decoy mainly pushes "regular" travellers
towards Pro).

Simulated visitors were sent in waves so traffic arrives over time like a real site: a first wave of ~4,000 from a
laptop, then waves of 745 from a GitHub Action ([`.github/workflows/simulate.yml`](.github/workflows/simulate.yml)),
bringing the total to the 10,000 fixed in advance. We first tried an hourly cron, but GitHub delayed or dropped most
scheduled runs overnight (1 of ~7 fired), so the remaining waves run from one job that sleeps 20 minutes between
waves. Each run's summary on the Actions tab shows exactly what it sent.

**What this shows, and what it doesn't:** Flagsmith never sees the model, only events, so the simulation shows that
the experiment pipeline detects an effect correctly and fairly. It does not prove that real people respond to
decoys this way; that's what real traffic on the deployed page is for.

## Results

Experiment 1775 ran from 28 Nov 19:32 UTC to 29 Nov 11:30 UTC. **10,027 visitors**: 4,948 control, 5,079 decoy
(planned 50/50, observed 49.3/50.7, no sample ratio mismatch).

| Metric | Role | Decoy vs control | 95% credible interval | Chance to beat control | Status |
|---|---|---|---|---|---|
| Revenue per visitor | goal | +6.4% | −3.2% to +16.1% | 90.4% | inconclusive |
| Purchase rate | guardrail | **−11.6%** | −18.9% to −4.2% | 0.1% | **losing** |
| Pro plan chosen | secondary | **+27.4%** | +11.1% to +43.7% | 100% | winning |

![Flagsmith results while running: the banner recommends rolling out the decoy](docs/dashboard-before.png)
![Primary metric analysis: +6.4%, credible interval crosses zero](docs/analysis.png)
![Exposures over time, split 49/51](docs/exposures.png)

**What it means**
- **The decoy effect is real here:** next to Plus, Pro looked like the deal, and 27% more buyers picked it.
- **But it scared buyers off:** about 1 in 9 people who would have bought left without buying. Even the best case
  is −4%, so this loss is certain.
- **Revenue isn't proven:** each buyer paid more, but overall revenue per visitor could be anywhere from −3% to
  +16%. 90% is below the 95% bar we set.
- **The hypothesis failed** on its own condition ("without lowering the share who buy").

**The trap we avoided:** Flagsmith's results banner recommended rolling out the decoy, because it judges the
primary metric only. A guardrail exists to catch exactly this.

**How the result evolved:** after the first ~4,000 visitors the control group was buying unusually often, the
guardrail looked worse (−15%) and revenue was flat. We had fixed the sample at 10,000 in advance, so we kept
going rather than stop or re-run. The final numbers are steadier but tell the same story.

## Decision and rollout

Run with the `experiment-guardian` skill in a fresh Claude Code session
([full report](experiments/pricing_layout-2026-11-29.md)):

1. **Health:** split, SRM and sample size checked against [`experiment-policy.md`](experiment-policy.md).
2. **Analyse:** verdict **HOLD: guardrail breached**. No winner called.
3. **Human decision:** keep control, following the skill's recommendation (target sample reached, goal
   inconclusive, guardrail losing).
4. **Ship:** dry run first, then the experiment was completed serving control, via the Flagsmith API.
5. **Verify:** 5/5 fresh identities get `control`; the flag's default is `control` with `decoy` at weight 0.
6. **Record:** report written; no policy change, because the human agreed with the verdict.

![The skill's verdict: HOLD, a guardrail is losing](docs/skill-verdict.png)
![Explicit approval before the one-way complete](docs/skill-shipped.png)
![After: completed, control rolled out to everyone, while the banner still suggests the decoy](docs/dashboard-after.png)

**Cost of the whole run** (Claude Code `/usage`, Opus 5.5): **$0.73**, **6.2k output tokens**, about 1m30s of API
time. The conversation itself (loading the skill, all script output and the replies) was about 27k tokens of
context, on top of Claude Code's fixed ~55k system and tool context.

## The skill: `experiment-guardian`

> Don't just run an experiment. Prove it's trustworthy, weigh what it means for the business, and never ship
> without a human decision.

Flagsmith's own [setup prompt](https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent) already takes
an agent from idea to a running experiment. `experiment-guardian` owns everything after launch:

| Step | Script | Human? |
|---|---|---|
| Pick the experiment | `list.sh` | asks if more than one is running |
| Is it trustworthy? exposures, planned vs actual split, SRM, sample vs policy | `health.sh` (≤5 lines, exit 2 = stop) | — |
| What does it mean? goal vs guardrails, rule-based verdict | `analyse.sh` | — |
| Decide: ship variant / keep control / keep running / new experiment | — | **always** |
| Ship: complete the experiment serving the choice | `ship.sh` (dry run unless `--yes`) | **explicit approval** |
| Verify and print rollback | `verify-rollout.sh` | — |
| Record a report; append human overrides to the policy as learned rules | — | — |

**Safety, enforced in code rather than just instructions**
- `ship.sh` is a dry run unless `--yes` is passed, and the skill may only pass it after the human approved that
  exact option.
- Production environments are refused (exit 3) unless the human approves that action in that environment by
  name; the script prints the exact reply to ask for.
- `health.sh` stops everything on no exposures or a sample ratio mismatch, and reads the minimum sample from the
  policy file.
- `analyse.sh` never calls a winner while a guardrail is losing.

**Token efficiency:** every CLI call uses `--jq` to return only the fields needed; each script prints a handful of
lines; the API reference is only read when shipping.

**It learns:** when a human overrides the verdict, their one-line reason is appended to `experiment-policy.md`, and
the skill reads that file before every risky action next time.

**Use it in your repo:** copy `.claude/skills/experiment-guardian/` into your project, run `flagsmith init`, and
ask your coding agent to "check my running experiment and help me decide whether to ship".

## Run it yourself

Prerequisites: Node 20+, a Flagsmith account (Cloud is free) with the
[Flagsmith warehouse enabled](https://docs.flagsmith.com/experimentation/connect-a-warehouse), and the
[Flagsmith CLI v2](https://docs.flagsmith.com/integrating-with-flagsmith/CLI).

```bash
# 1. Point the CLI at your project
flagsmith login
flagsmith init                      # pick your project + environment

# 2. Create the flag and variant
flagsmith feature create pricing_layout --value control --enabled
flagsmith feature variant add pricing_layout --value decoy --key decoy --weight 0
```

3. Create the three metrics and the experiment (dashboard → Experiments, or `flagsmith api` with the bodies
   described above), then start it.

```bash
# 4. Run the app
cd app
cp .env.example .env.local          # add your client-side environment key
npm install
npm run dev                         # open http://localhost:5173/?debug

# 5. Send simulated visitors
cd ../simulator
npm install
node simulate.mjs --users 2000 --dry-run   # preview, sends nothing
node simulate.mjs --users 2000             # send to Flagsmith
```

Add `?debug` to the page URL to see your visitor ID and variant, and a **New visitor** button to try the other layout.

## Project layout

```
app/                               Pocketplan pricing page (React, Vite, TypeScript, @flagsmith/flagsmith)
simulator/                         simulated visitors through the same SDK
.claude/skills/experiment-guardian/  the Agent Skill (SKILL.md, scripts/, references/)
experiment-policy.md               example policy the skill enforces
experiments/                       experiment reports written by the skill
.github/workflows/                 Pages deploy + simulated traffic waves
flagsmith.json                     links this repo to a Flagsmith project + environment (no secrets)
```

## Licence

MIT
