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

## Rollback after completing

Completing removes the experiment's override, so roll back by changing the flag's environment default:

```bash
flagsmith flag update <flag> --weight <variant_key>=0      # everyone back to control
flagsmith flag update <flag> --weight <variant_key>=100    # everyone to the variant
flagsmith flag disable <flag>                              # kill switch
```
