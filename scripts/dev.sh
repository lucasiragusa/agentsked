#!/usr/bin/env bash
set -euo pipefail

# Source worktree config
if [ -f .worktree-info ]; then
    source .worktree-info
fi

PORT="${BACKEND_PORT:-8041}"

echo "Starting Django on port $PORT..."
uv run python backend/manage.py runserver "0.0.0.0:$PORT"
