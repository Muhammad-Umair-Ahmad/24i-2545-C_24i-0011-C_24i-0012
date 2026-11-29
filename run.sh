#!/bin/sh
# Run the complete LIFELINE project from any working directory.
set -eu
PROJECT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$PROJECT_DIR"
export PYTHONDONTWRITEBYTECODE=1
if [ -d /opt/homebrew/opt/expat/lib ]; then
    export DYLD_LIBRARY_PATH="/opt/homebrew/opt/expat/lib${DYLD_LIBRARY_PATH:+:$DYLD_LIBRARY_PATH}"
fi
SEED=11
BENCHMARKS=0
SKIP_GENERATION=0
while [ "$#" -gt 0 ]; do
    case "$1" in
        --benchmarks|--full) BENCHMARKS=1; shift ;;
        --skip-generation) SKIP_GENERATION=1; shift ;;
        --help|-h)
            echo 'Usage: ./run.sh [--skip-generation] [--benchmarks|--full]'
            echo 'Default: set up dependencies, generate seed-11 data, validate, test, run five campaigns.'
            echo '--skip-generation: use the saved workbook; validation and tests still run.'
            echo '--benchmarks: also run a separate benchmark round and create its plots.'
            echo 'Set PYTHON_BIN to an existing Python interpreter to use its installed dependencies.'
            exit 0 ;;
        *) echo "Unknown option: $1" >&2; exit 2 ;;
    esac
done
REQUIRED_IMPORTS='import openpyxl'
if [ "$BENCHMARKS" -eq 1 ]; then REQUIRED_IMPORTS='import openpyxl, matplotlib, scipy'; fi
if [ -n "${PYTHON_BIN:-}" ]; then
    PROJECT_PYTHON=$PYTHON_BIN
elif [ -x .venv/bin/python ]; then
    PROJECT_PYTHON="$PROJECT_DIR/.venv/bin/python"
else
    PROJECT_PYTHON=''
    # Reuse a ready interpreter without changing any global Python installation.
    for CANDIDATE in python3 python /opt/anaconda3/bin/python; do
        if command -v "$CANDIDATE" >/dev/null 2>&1 &&
           "$CANDIDATE" -c "import sys; assert sys.version_info >= (3, 12); $REQUIRED_IMPORTS" >/dev/null 2>&1; then
            PROJECT_PYTHON=$(command -v "$CANDIDATE")
            break
        fi
    done
    if [ -z "$PROJECT_PYTHON" ]; then
        BOOTSTRAP_PYTHON=$(command -v python3 || command -v python || true)
        if [ -z "$BOOTSTRAP_PYTHON" ]; then
            echo 'Python 3.12 or newer is required. Install Python and run ./run.sh again.' >&2
            exit 1
        fi
        echo '[Setup] Creating the project virtual environment.'
        "$BOOTSTRAP_PYTHON" -m venv .venv
        PROJECT_PYTHON="$PROJECT_DIR/.venv/bin/python"
    fi
fi
"$PROJECT_PYTHON" -c 'import sys; assert sys.version_info >= (3, 12), "Python 3.12 or newer is required"'
if ! "$PROJECT_PYTHON" -c "$REQUIRED_IMPORTS" >/dev/null 2>&1; then
    echo '[Setup] Installing project dependencies.'
    "$PROJECT_PYTHON" -m pip install -r requirements.txt
fi
DATA_FILE=data/iteration1/cases.xlsx
mkdir -p data/iteration1 results
if [ "$SKIP_GENERATION" -eq 0 ]; then
    echo '[1/5] Generating 50 cases with seed 11 and independent module random streams.'
    "$PROJECT_PYTHON" -m generator.main --seed "$SEED" --output "$DATA_FILE"
else
    echo '[1/5] Using the saved Iteration 1 workbook.'
fi
echo '[2/5] Validating V1-V8 and checking all ten deliberately damaged workbooks.'
"$PROJECT_PYTHON" -m validator.main --input "$DATA_FILE" --report data/iteration1/validation_report.txt
# Save the current workbook identity after validation succeeds.
"$PROJECT_PYTHON" -c 'import json; from pathlib import Path; from src.loader import load; metadata=load("data/iteration1/cases.xlsx")[2]; Path("data/iteration1/dataset_manifest.json").write_text(json.dumps(metadata, indent=2)+"\n")'
echo '[3/5] Running unit, reference and campaign integration tests.'
if "$PROJECT_PYTHON" -m unittest discover -s tests -v > results/tests_latest.txt 2>&1; then
    tail -n 5 results/tests_latest.txt
else
    cat results/tests_latest.txt >&2
    exit 1
fi
echo '[4/5] Running four isolated source fault injections.'
"$PROJECT_PYTHON" -m tests.fault_injection
echo '[5/5] Running seven days on five cases, including an L case and a trap.'
"$PROJECT_PYTHON" -m src.main --data "$DATA_FILE"
if [ "$BENCHMARKS" -eq 1 ]; then
    if [ ! -f results/results.csv ] && [ ! -e prediction_log.md ]; then
        ROUND_DIR=results
        PREDICTION_FILE=prediction_log.md
    else
        ROUND_ID=$(date -u '+%Y%m%dT%H%M%SZ')
        ROUND_DIR="results/rounds/$ROUND_ID"
        PREDICTION_FILE="$ROUND_DIR/prediction_log.txt"
        if [ -e "$ROUND_DIR" ]; then echo "Benchmark round already exists: $ROUND_DIR" >&2; exit 1; fi
    fi
    mkdir -p "$ROUND_DIR"
    echo "[Experiments] Writing predictions before the new round: $ROUND_DIR"
    echo 'This automatic run does not create a pre-run prediction commit.'
    "$PROJECT_PYTHON" -m src.experiments --prepare --output "$ROUND_DIR" --log "$PREDICTION_FILE"
    "$PROJECT_PYTHON" -m src.experiments --run --data "$DATA_FILE" --output "$ROUND_DIR" --log "$PREDICTION_FILE"
    "$PROJECT_PYTHON" -m src.analysis --results "$ROUND_DIR"
fi
echo 'LIFELINE finished successfully. See data/iteration1/ and results/campaigns/.'
