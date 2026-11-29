#!/usr/bin/env bash
# Complete an experiment, serving the chosen option to everyone. ONE-WAY.
# Without --yes it only prints what would happen (dry run). Pass --yes only after explicit human approval.
# Usage: ship.sh <experiment_id> control|disable [--yes] [--confirm-env "<Exact Env Name>"]
#        ship.sh <experiment_id> variant <key> [--yes] [--confirm-env "<Exact Env Name>"]
source "$(dirname "$0")/_lib.sh"
need_id "${1:-}" "control|variant <key>|disable [--yes]"
ID=$1; DECISION=${2:-}; shift 2 || true
KEY=""; YES=0; CONFIRM=""
if [ "$DECISION" = variant ]; then KEY=${1:-}; shift || true; [ -n "$KEY" ] || die "variant needs a key"; fi
while [ $# -gt 0 ]; do
  case $1 in --yes) YES=1 ;; --confirm-env) CONFIRM=${2:-}; shift ;; *) die "unknown option $1" ;; esac; shift
done
case $DECISION in control|variant|disable) ;; *) die "decision must be control, variant <key> or disable" ;; esac

ENV_NAME=$(env_name)
if echo "$ENV_NAME" | grep -qi prod && [ "$CONFIRM" != "$ENV_NAME" ]; then
  ACTION="ship ${KEY:-$DECISION}"
  echo "REFUSED: '$ENV_NAME' is a production environment."
  echo "Ask the human to reply exactly: approve $ACTION to $ENV_NAME"
  echo "Only after that reply, rerun with --confirm-env \"$ENV_NAME\". A refusal or passing mention is not approval."
  exit 3
fi
[ -f experiment-policy.md ] || echo "warning: no experiment-policy.md found; policy rules were not checked"

INFO=$(flagsmith api "$E/experiments/$ID/" --jq '"\(.status)\t\(.feature.name)\t\(.name)"')
IFS=$'\t' read -r STATUS FLAG NAME <<< "$INFO"
case $STATUS in running|paused) ;; *) die "experiment $ID is '$STATUS'; only running or paused experiments can be completed" ;; esac

BODY="{\"rollout_decision\": \"$DECISION\"}"
SERVES="control"
if [ "$DECISION" = variant ]; then
  OPT=$(flagsmith api "$E/experiments/$ID/" --jq ".feature.multivariate_options[] | select(.key == \"$KEY\") | .id")
  [ -n "$OPT" ] || die "no variant with key '$KEY' on flag $FLAG"
  BODY="{\"rollout_decision\": \"variant\", \"rollout_variant\": $OPT}"
  SERVES="variant '$KEY'"
fi
[ "$DECISION" = disable ] && SERVES="nothing (flag disabled)"

echo "Plan: complete \"$NAME\" in $ENV_NAME; flag $FLAG will serve $SERVES to everyone."
echo "One-way: results freeze, the flag unlocks and its default changes."
if [ "$YES" != 1 ]; then echo "Dry run. Rerun with --yes after the human approves."; exit 0; fi

echo "$BODY" | flagsmith api "$E/experiments/$ID/complete/" -X POST --input - \
  --jq '"Done: experiment \(.id) is \(.status) · decision \(.rollout_decision // "-") · ended \(.ended_at // "-" | .[0:16]) UTC"'
