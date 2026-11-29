#!/usr/bin/env bash
# Compatibility entry point; Node implementation also works on Windows and ZIPs.
set -euo pipefail
node "$(dirname "$0")/check-secrets.cjs" "$@"
