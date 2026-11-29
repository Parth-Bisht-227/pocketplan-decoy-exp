#!/usr/bin/env bash
# After shipping: do fresh users actually get the expected value? Prints the rollback command.
# Usage: verify-rollout.sh <experiment_id> <expected_flag_value> [identities=5]
source "$(dirname "$0")/_lib.sh"
need_id "${1:-}" "<expected_flag_value> [identities]"
ID=$1; EXPECT=${2:-}; N=${3:-5}
[ -n "$EXPECT" ] || die "usage: verify-rollout.sh <experiment_id> <expected_flag_value>"

INFO=$(flagsmith api "$E/experiments/$ID/" --jq '"\(.feature.name)\t\([.feature.multivariate_options[].key] | join(","))"')
IFS=$'\t' read -r FLAG KEYS <<< "$INFO"

# Edge servers can take a few seconds to pick up the change, so retry briefly.
for attempt in 1 2 3 4 5 6; do
  OK=0; SEEN=""
  for i in $(seq 1 "$N"); do
    V=$(flagsmith eval "$FLAG" --identity "guardian-check-$RANDOM$RANDOM-$i" --jq '.value' 2>/dev/null | tr -d '"')
    [ "$V" = "$EXPECT" ] && OK=$((OK + 1)) || SEEN="$SEEN $V"
  done
  [ "$OK" -eq "$N" ] && break
  sleep 5
done

if [ "$OK" -eq "$N" ]; then echo "Verified: $N/$N fresh identities get '$EXPECT' for $FLAG"
else echo "MISMATCH: $OK/$N got '$EXPECT' (others:$SEEN). Roll back or investigate."; fi

# Build the rollback from the flag's actual state. Observed after `complete` with control (Flagsmith Cloud,
# Nov 2026): default value = control, every variant weight = 0, no overrides. Weights only apply to identified
# users; unidentified SDK calls always get the default value.
STATE=$(flagsmith flag get "$FLAG" --json --jq '"\(.value)\t\([.variants[] | "\(.key)=\(.weight)"] | join(","))"')
IFS=$'\t' read -r DEFAULT WEIGHTS <<< "$STATE"
echo "Flag state: default '$DEFAULT' · weights ${WEIGHTS:-none}"
FIRST_KEY=${KEYS%%,*}
if [ "$EXPECT" = control ]; then
  echo "Undo (everyone to '$FIRST_KEY'): flagsmith flag update $FLAG --weight $FIRST_KEY=100"
else
  echo "Rollback (everyone to control): flagsmith flag update $FLAG --weight $EXPECT=0 --value control · kill switch: flagsmith flag disable $FLAG"
fi
echo "Note: 'flagsmith eval --identity' is a what-if check; the test identities are not saved in Flagsmith."
[ "$OK" -eq "$N" ]
