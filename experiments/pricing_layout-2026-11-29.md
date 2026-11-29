# Decoy pricing: 2 plans vs 3 plans

- **Flag:** `pricing_layout` · **Experiment:** 1775 · **Environment:** Development
- **Ran:** 2026-11-28 19:32 UTC → 2026-11-29 11:30 UTC · **Visitors:** 10,027 (control 4,948 · decoy 5,079)
- **Hypothesis:** Adding a decoy plan (Plus at $26, almost the price of Pro but with far fewer features) will
  raise revenue per visitor by making Pro look like the obvious deal, without lowering the share of visitors
  who buy any plan.

## Health
- Split: planned 50/50, observed 49.3% / 50.7%
- SRM: not flagged
- Sample: 10,027 / 10,000 target reached (from `experiment-policy.md`)

## Results
| Metric | Role | Lift | 95% interval | Chance to beat control | Status |
|---|---|---|---|---|---|
| Revenue per visitor | goal | +6.4% | −3.2% .. +16.1% | 90.4% | inconclusive |
| Purchase rate | guardrail | −11.6% | −18.9% .. −4.2% | 0.1% | **losing** |
| Pro plan chosen | secondary | +27.4% | +11.1% .. +43.7% | 100.0% | winning |

Results as of 2026-11-29 11:28 UTC.

**Verdict:** HOLD: guardrail breached · The decoy pushes buyers to Pro but loses about 1 in 9 purchases,
and the revenue gain isn't proven (90.4% < 95% policy bar). The hypothesis's "without lowering the share who buy"
condition failed.

## Decision
- **Decided by:** Parth Bisht, 2026-11-29
- **Decision:** Keep control
- **Reason:** Followed the recommendation (no override).
- **Agent recommendation:** Keep control. Target sample reached, goal inconclusive, guardrail losing. Not overridden.

## What shipped
- `pricing_layout` now serves `control` (2 plans) to everyone in Development (verified on 5 fresh identities)
- **Undo (everyone to decoy):** `flagsmith flag update pricing_layout --weight decoy=100`
- **Flag state after completing:** enabled, default value `control`, `decoy` weight 0, no overrides
  (`flagsmith flag get pricing_layout --json`).
- **Verification footprint:** the check used `flagsmith eval --identity`, a what-if evaluation; a search for
  `guardian-check` identities in Flagsmith returns none, so no test users were left behind.

## Follow-ups
- [ ] Remove the code path for the `decoy` (3-plan) layout
- [ ] Archive the `pricing_layout` flag once the 2-plan layout is permanent
- [ ] Next experiment idea: keep the Pro uplift without scaring off buyers, e.g. a decoy that is
      visibly worse value but not priced next to Pro, or highlight Pro as "most popular" with no third plan.
      Keep purchase rate as the guardrail.
