# Experiment policy

Rules the experiment-guardian skill enforces before any risky action. Edit freely; the skill appends
**Learned rules** when a human overrides it.

## Rules
- Every experiment has at least one guardrail metric. (Pocketplan: purchase rate guards revenue.)
- Minimum sample: 10000 visitors in total before a decision.
- Ship a variant only if the goal's chance to beat control is at least 95% and no guardrail is losing.
- Shipping while a guardrail is losing needs a human decision with a written reason.
- Production changes need the environment name typed by a human.

## Learned rules
