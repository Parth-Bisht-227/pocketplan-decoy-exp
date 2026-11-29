# Shared helpers. Sourced by the other scripts; run them from the repo root.
set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }

if ! command -v flagsmith >/dev/null 2>&1; then
  [ -x "$HOME/.local/bin/flagsmith" ] || [ -x "$HOME/.local/bin/flagsmith.exe" ] \
    || die "Flagsmith CLI v2 not found. Install: https://docs.flagsmith.com/integrating-with-flagsmith/CLI"
  export PATH="$HOME/.local/bin:$PATH"
fi

[ -f flagsmith.json ] || die "no flagsmith.json here. Run from the repo root, or run 'flagsmith init' first."

ENV_KEY="${FLAGSMITH_ENVIRONMENT:-$(sed -n 's/.*"environment"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' flagsmith.json)}"
[ -n "$ENV_KEY" ] || die "no environment in flagsmith.json"
E="api/v1/environments/$ENV_KEY"

env_name() {
  flagsmith environment list --jq ".[] | select(.api_key==\"$ENV_KEY\") | .name" 2>/dev/null || echo "unknown"
}

need_id() { [[ "${1:-}" =~ ^[0-9]+$ ]] || die "usage: $(basename "$0") <experiment_id> ${2:-}"; }
