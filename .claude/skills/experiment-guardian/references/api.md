# Flagsmith API for shipping (load only when shipping)

All calls go through the CLI: `flagsmith api <path> [-X METHOD] [--input file|-] [--jq expr]`.
`<env>` is the environment's client-side key (from `flagsmith.json`).

## Complete an experiment (one-way)

`POST api/v1/environments/<env>/experiments/<id>/complete/`

```json
{"rollout_decision": "control"}
{"rollout_decision": "variant", "rollout_variant": <multivariate option id>}
{"rollout_decision": "disable"}
```

- `rollout_variant` is the variant's **option id** (`.feature.multivariate_options[].id` on the experiment), not
  its key. Only allowed with `"variant"`.
- Afterwards the status is `completed`, results are frozen, the flag is unlocked, and the chosen option becomes
  the flag's environment default.

## Pause (reversible)

`POST api/v1/environments/<env>/experiments/<id>/pause/`

## Change allocation while running (affects validity)

`POST api/v1/environments/<env>/experiments/<id>/rollout/` with
`{"enabled": true, "rollout_percentage": 100, "feature_state_value": {...}, "multivariate_feature_state_values": [...]}`

## Flag state after completing

Observed on Flagsmith Cloud (Nov 2026) after `{"rollout_decision": "control"}`:
`flagsmith flag get <flag> --json` → `"enabled": true`, `"value": "control"`, every variant `"weight": 0`,
no segment or identity overrides. The experiment's rollout override is removed and the flag is unlocked.
`scripts/verify-rollout.sh` prints the live state, so check it after a `variant` decision too.

## Rollback after completing

Change the flag's environment default with the CLI. Weights apply to identified users; unidentified SDK calls
always get the default value.

```bash
flagsmith flag update <flag> --weight <variant_key>=100                   # everyone to the variant (undo "keep control")
flagsmith flag update <flag> --weight <variant_key>=0 --value control     # everyone back to control
flagsmith flag disable <flag>                                             # kill switch
```

`flagsmith eval <flag> --identity <id>` is a what-if evaluation: it doesn't save the identity, so verification
leaves no test users behind.
