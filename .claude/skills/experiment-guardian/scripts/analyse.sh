#!/usr/bin/env bash
# Goal + guardrails -> compact table + rule-based verdict (references/decision-framework.md).
# Refreshes results first if they are older than 15 minutes.
# Usage: analyse.sh <experiment_id>
source "$(dirname "$0")/_lib.sh"
need_id "${1:-}"
ID=$1

as_of() { flagsmith api "$E/experiments/$ID/results/" --jq '.results.as_of // ""'; }

AS_OF=$(as_of)
AGE=999999
if [ -n "$AS_OF" ]; then AGE=$(( $(date -u +%s) - $(date -u -d "${AS_OF%%.*}" +%s 2>/dev/null || echo 0) )); fi
if [ "$AGE" -gt 900 ]; then
  if flagsmith api "$E/experiments/$ID/results/refresh/" -X POST --jq 'empty' >/dev/null 2>&1; then
    for _ in 1 2 3 4 5 6 7 8 9; do sleep 10; [ "$(as_of)" != "$AS_OF" ] && break; done
  fi
fi

# metric_id <TAB> name <TAB> expected_direction <TAB> position
META=$(flagsmith api "$E/experiments/$ID/" --jq '.metrics | to_entries[] | "\(.value.metric)\t\(.value.metric_name)\t\(.value.expected_direction)\t\(.key)"')
# metric_id <TAB> variant <TAB> lift <TAB> ci_low <TAB> ci_high <TAB> chance_to_win   ("-" when collecting data)
RES=$(flagsmith api "$E/experiments/$ID/results/" --jq '
  .results.as_of as $a | "ASOF\t\($a)",
  (.results.payload.metrics[] | .metric_id as $m
   | if (.inference // {}) == {} then "\($m)\t-\t-\t-\t-\t-"
     else (.inference | to_entries[] | "\($m)\t\(.key)\t\(.value.lift)\t\(.value.ci_low)\t\(.value.ci_high)\t\(.value.chance_to_win)") end)')

awk -F'\t' -v meta="$META" '
function pct(x) { return sprintf("%+.1f%%", x * 100) }
BEGIN {
  n = split(meta, lines, "\n")
  for (i = 1; i <= n; i++) { split(lines[i], f, "\t"); name[f[1]] = f[2]; dir[f[1]] = f[3]; pos[f[1]] = f[4] }
  printf "%-22s %-9s %-8s %7s  %-17s %6s  %s\n", "Metric", "Role", "Variant", "Lift", "95% interval", "P(win)", "Status"
}
$1 == "ASOF" { asof = substr($2, 1, 16); next }
{
  m = $1; v = $2; d = dir[m]
  role = (d == "not_decrease" || d == "not_increase") ? "guardrail" : (pos[m] == 0 ? "goal" : "secondary")
  if (v == "-") { printf "%-22s %-9s %-8s %7s  %-17s %6s  %s\n", name[m], role, "-", "-", "-", "-", "collecting data"; collecting = 1; next }
  p = $6 + 0
  if (d == "increase")          st = p >= 0.95 ? "winning" : (p <= 0.05 ? "losing" : "inconclusive")
  else if (d == "decrease")     st = p <= 0.05 ? "winning" : (p >= 0.95 ? "losing" : "inconclusive")
  else if (d == "not_decrease") st = p <= 0.05 ? "LOSING" : "ok"
  else                          st = p >= 0.95 ? "LOSING" : "ok"
  printf "%-22s %-9s %-8s %7s  %-17s %5.1f%%  %s\n", name[m], role, v, pct($3), pct($4) ".." pct($5), p * 100, st
  variants[v] = 1
  if (role == "goal") goal[v] = st
  if (st == "LOSING") breach[v] = breach[v] (breach[v] ? ", " : "") name[m] " " pct($3)
}
END {
  if (collecting && length(variants) == 0) { print "VERDICT: COLLECTING DATA - not enough exposures/conversions yet"; exit }
  for (v in variants) {
    if (breach[v] != "")             verdict = "HOLD - guardrail breached (" breach[v] "). No winner; a human decides."
    else if (goal[v] == "winning")   verdict = "SHIP CANDIDATE - goal winning, guardrails ok. Needs human approval."
    else if (goal[v] == "losing")    verdict = "KEEP CONTROL - the goal got worse."
    else                             verdict = "INCONCLUSIVE - goal not proven. Never ship on it: keep running or keep control."
    printf "VERDICT %s: %s (results as of %s UTC)\n", v, verdict, asof
  }
}' <<< "$RES"
