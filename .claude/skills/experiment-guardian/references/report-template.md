# <Experiment name>

- **Flag:** `<flag>` · **Experiment:** <id> · **Environment:** <env name>
- **Ran:** <started> → <completed> · **Visitors:** <total> (<per variant>)
- **Hypothesis:** <hypothesis>

## Health
<split, SRM, sample vs target: one line each>

## Results
| Metric | Role | Lift | 95% interval | Chance to beat control | Status |
|---|---|---|---|---|---|

**Verdict:** <verdict> · <one-sentence reason>

## Decision
- **Decided by:** <human>, <date>
- **Decision:** <ship variant X / keep control / keep running / new experiment>
- **Reason:** "<their words>"
- **Agent recommendation:** <what the skill recommended, and whether the human overrode it>

## What shipped
- <flag> now serves `<value>` to everyone (verified on <n> fresh identities)
- **Rollback:** `<command>`

## Follow-ups
- [ ] Remove the code path for the losing variant
- [ ] Archive the flag once the change is permanent
- [ ] <next experiment idea>
