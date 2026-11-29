#!/bin/sh
# Separate UI launcher. The original run.sh remains the algorithm pipeline.
set -eu
UI_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$UI_ROOT"
if [ "${1:-}" = "--help" ]; then
    echo "Usage: ./start_ui.sh — launches the local API and dashboard; Ctrl+C stops both."
    exit 0
fi
export PYTHONDONTWRITEBYTECODE=1
UI_PYTHON=${PYTHON_BIN:-}
if [ -z "$UI_PYTHON" ]; then
    for candidate in .venv-ui/bin/python .venv/bin/python /opt/anaconda3/bin/python python3 python; do
        if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c 'import fastapi,uvicorn,openpyxl; import sys; assert sys.version_info >= (3,12)' >/dev/null 2>&1; then
            UI_PYTHON=$(command -v "$candidate")
            break
        fi
    done
fi
if [ -z "$UI_PYTHON" ]; then
    python3 -m venv .venv-ui
    UI_PYTHON="$UI_ROOT/.venv-ui/bin/python"
    "$UI_PYTHON" -m pip install -r api/requirements.txt
fi
"$UI_PYTHON" -c 'import fastapi,uvicorn,openpyxl; import sys; assert sys.version_info >= (3,12)'
command -v npm >/dev/null 2>&1 || { echo 'Install Node.js 22+ and npm first.' >&2; exit 1; }
[ -f data/iteration1/cases.xlsx ] || { echo 'Run ./run.sh to generate and validate the workbook first.' >&2; exit 1; }
if [ ! -d frontend/node_modules ]; then (cd frontend && npm ci); fi
"$UI_PYTHON" -m uvicorn api.server:app --host 127.0.0.1 --port 8000 &
UI_API_PID=$!
(cd frontend && exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort) &
UI_FRONT_PID=$!
cleanup() { kill "$UI_API_PID" "$UI_FRONT_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
printf '\nLIFELINE dashboard: http://127.0.0.1:5173\nAPI documentation: http://127.0.0.1:8000/docs\nCtrl+C stops both services.\n\n'
# Detect either service exiting; do not silently leave the other running.
while kill -0 "$UI_API_PID" 2>/dev/null && kill -0 "$UI_FRONT_PID" 2>/dev/null; do sleep 1; done
exit 1
