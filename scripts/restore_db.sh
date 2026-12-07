#!/usr/bin/env bash
# Database Restore Script for Linux / macOS / Docker environments
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${REPO_ROOT}"
python3 "${SCRIPT_DIR}/restore_db.py" "$@"
