# Pocketplan: does a plan nobody wants make you more money?

An A/B test of the **decoy pricing effect**, run end to end with
[Flagsmith Experimentation](https://docs.flagsmith.com/experimentation). Built for
[**Toggle Wars**](https://www.wemakedevs.org/hackathons/flagsmith), the Flagsmith Experimentation Hackathon by
WeMakeDevs.

**Live page:** https://parth-bisht-227.github.io/pocketplan-decoy-exp/
(add `?debug` to see your variant and switch to a new visitor)

Pocketplan is a small, fictional AI trip planner. Its pricing page shows one of two layouts:

| Variant | Plans |
|---|---|
| `control` | Starter $12 · Pro $29 |
| `decoy` | Starter $12 · **Plus $26** · Pro $29 |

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

_In progress._ The first ~4,000 visitors were noisy: the control group happened to buy more often than the model
predicts, so the guardrail flagged a drop and revenue was flat. Final results after 10,000 visitors will be added
here.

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
app/          Pocketplan pricing page (React, Vite, TypeScript, @flagsmith/flagsmith)
simulator/    simulated visitors through the same SDK
flagsmith.json  links this repo to a Flagsmith project + environment (no secrets)
```

## Licence

MIT
