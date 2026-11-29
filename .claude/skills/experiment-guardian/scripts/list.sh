#!/usr/bin/env bash
# List experiments in the current environment: id, status, name.
source "$(dirname "$0")/_lib.sh"

echo "Environment: $(env_name)"
flagsmith api "$E/experiments/" --jq '.results[] | "  \(.id)  \(.status)  \(.name)"'
