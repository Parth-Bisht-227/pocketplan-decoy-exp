#!/usr/bin/env bash
# Is the experiment trustworthy? Prints <= 5 lines.
# Exit 0 = healthy, 2 = untrustworthy (no exposures or sample ratio mismatch).
# Usage: health.sh <experiment_id> [target_sample]
source "$(dirname "$0")/_lib.sh"
need_id "${1:-}" "[target_sample]"
ID=$1; TARGET=${2:-}; TARGET_SRC="argument"
# No target given: use "Minimum sample: N" from the repo's experiment-policy.md, if present.
if [ -z "$TARGET" ] && [ -f experiment-policy.md ]; then
  TARGET=$(sed -n 's/.*[Mm]inimum sample:[^0-9]*\([0-9][0-9,]*\).*/\1/p' experiment-policy.md | head -1 | tr -d ,)
  TARGET_SRC="experiment-policy.md"
fi

flagsmith api "$E/experiments/$ID/" --jq '
  "Experiment \(.id) \"\(.name)\" · \(.status) · flag \(.feature.name) · started \(.started_at // "-" | .[0:16])",
  ( .feature.multivariate_options as $opts
  | .experiment_rollout.multivariate_feature_state_values as $mv
  | "Planned split: control \(100 - ([$mv[].percentage_allocation] | add // 0))% · "
    + ([ $mv[] | .multivariate_feature_option as $o | "\(($opts[] | select(.id == $o) | .key) // $o) \(.percentage_allocation)%" ] | join(" · ")) )'

flagsmith api "$E/experiments/$ID/results/" --jq '
  .results as $r
  | ([$r.payload.exposures_timeseries.points[]?.new_identities | to_entries[]]
     | group_by(.key) | map({k: .[0].key, n: ([.[].value] | add)})) as $exp
  | ([$exp[].n] | add // 0) as $total
  | "Exposures: " + ([$exp[] | "\(.k) \(.n) (\((.n * 1000 / ([$total, 1] | max) | round) / 10)%)"] | join(" · ")) + " · total \($total)",
    "SRM: " + (if $r.payload.srm_p_value == null then "not flagged"
               elif $r.payload.srm_p_value < 0.001 then "FLAGGED (p=\($r.payload.srm_p_value)) - do not trust results"
               else "ok (p=\($r.payload.srm_p_value))" end) + " · results as of \($r.as_of[0:16]) UTC",
    "__TOTAL__ \($total) \(if ($r.payload.srm_p_value // 1) < 0.001 then 1 else 0 end)"' > /tmp/eg_health.$$

grep -v '^__TOTAL__' /tmp/eg_health.$$
read -r _ TOTAL SRM_BAD < <(grep '^__TOTAL__' /tmp/eg_health.$$)
rm -f /tmp/eg_health.$$

if [ -n "$TARGET" ]; then
  if [ "$TOTAL" -ge "$TARGET" ]; then echo "Sample: $TOTAL / $TARGET target reached (from $TARGET_SRC)"
  else echo "Sample: $TOTAL / $TARGET, below target (from $TARGET_SRC): don't ship yet"; fi
else
  echo "Sample: $TOTAL, no target set (pass one, or add 'Minimum sample: N' to experiment-policy.md)"
fi

if [ "$TOTAL" -eq 0 ]; then echo "UNTRUSTWORTHY: no exposures recorded"; exit 2; fi
if [ "$SRM_BAD" = 1 ]; then echo "UNTRUSTWORTHY: sample ratio mismatch"; exit 2; fi
exit 0
