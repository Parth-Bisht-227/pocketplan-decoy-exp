# Decision framework

Used by `scripts/analyse.sh` and when explaining a verdict. Thresholds can be tightened by `experiment-policy.md`.

## Metric roles (from the experiment's `expected_direction`)

| Role | expected_direction | First metric in the experiment? |
|---|---|---|
| **Goal** (primary) | `increase` / `decrease` | yes |
| **Secondary** | `increase` / `decrease` | no |
| **Guardrail** | `not_decrease` / `not_increase` | any |

## Metric status (per variant vs control)

`p` = Flagsmith's chance that the variant beats control.

| Role | winning | losing | inconclusive |
|---|---|---|---|
| goal / secondary, `increase` | p ≥ 95% | p ≤ 5% | otherwise |
| goal / secondary, `decrease` | p ≤ 5% | p ≥ 95% | otherwise |
| guardrail `not_decrease` | — | p ≤ 5% (it clearly went down) | otherwise = **ok** |
| guardrail `not_increase` | — | p ≥ 95% (it clearly went up) | otherwise = **ok** |

## Verdict (first match wins)

1. **UNTRUSTWORTHY**: no exposures, or sample ratio mismatch → no decision; fix the setup.
2. **HOLD: guardrail breached**: any guardrail losing → never call a winner, even if the goal wins. A human must
   weigh the trade-off.
3. **SHIP CANDIDATE**: goal winning and every guardrail ok → recommend shipping, still with human approval.
4. **KEEP CONTROL**: goal losing → the change made things worse.
5. **INCONCLUSIVE**: goal inconclusive → never ship on it. Recommend keep running (if below the target sample) or
   keep control (if the target sample is reached).

## Why these rules

- A guardrail exists because a win on the goal can hide a loss somewhere that matters more. Shipping over a
  breached guardrail is a business decision, not a statistical one, so it belongs to a person.
- "Inconclusive" means the 95% credible interval crosses zero: the true effect could be either sign.
- Bayesian results are safe to look at any time, but stopping the moment a number looks good still invites
  cherry-picking. Respect the target sample.
