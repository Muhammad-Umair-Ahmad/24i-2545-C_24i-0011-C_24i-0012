"""HTTP adapter for the existing A/B/C/E/G engine; no decision algorithm lives here.

Run: python -m uvicorn api.server:app --host 127.0.0.1 --port 8000
Export offline evidence: python -m api.server --export-fallback
"""

from __future__ import annotations
import argparse
import csv
from copy import deepcopy
import json
import os
from pathlib import Path
import sys
import threading
from time import perf_counter

ROOT = Path(__file__).resolve().parents[1]
# Select this submission's src even when launched from another directory.
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field, ConfigDict
from src import campaign, inventory, routes, scheduling, radio, planning
from src.loader import load

DATA = ROOT / "data/iteration1/cases.xlsx"
RESULTS = ROOT / "results"
SHOWCASE = ["11-00", "11-04", "11-20", "11-40", "11-46", "11-47", "11-48", "11-49"]
SCENARIOS = [
    "Delta Flood",
    "Mountain Earthquake",
    "Coastal Cyclone",
    "Urban Flash Flood",
    "Landslide Corridor",
    "Outbreak Camp",
]
TRAPS = {
    46: "Dock-order trap",
    47: "Best-looking-crate trap",
    48: "Shortest-looks-cheapest trap",
    49: "Near-miss trap",
}
app = FastAPI(title="Operation LIFELINE Adapter", version="1.0.0")
origins = os.getenv(
    "LIFELINE_ORIGINS",
    "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:4173,http://localhost:4173",
).split(",")
app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=5)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    allow_credentials=False,
)
_lock = threading.RLock()
_dataset: tuple | None = None
_fingerprint: tuple | None = None
_cache: dict[str, dict] = {}
_case_locks: dict[str, threading.Lock] = {}


def dataset():
    global _dataset, _fingerprint
    try:
        stat = DATA.stat()
        fingerprint = (stat.st_mtime_ns, stat.st_size)
    except OSError as error:
        raise HTTPException(
            503, "Workbook unavailable; run the existing ./run.sh first."
        ) from error
    with _lock:
        if _dataset is None or fingerprint != _fingerprint:
            try:
                _dataset = load(DATA)
            except Exception as error:
                raise HTTPException(
                    422, "Existing loader rejected the workbook: " + str(error)
                ) from error
            _fingerprint = fingerprint
            _cache.clear()
        return _dataset


def metadata(case):
    return {
        **case,
        "scenario_name": SCENARIOS[case["scenario"] - 1],
        "trap_label": TRAPS.get(case["case_no"]),
    }


def measured(solver, *args, **kwargs):
    """Live, instrumented call; distinct from five-run benchmark medians."""
    stats = {}
    start = perf_counter()
    answer = solver(*args, stats=stats, **kwargs)
    return answer, {
        "time_ms": (perf_counter() - start) * 1000,
        "ops": sum(value for key, value in stats.items() if not key.startswith("pre_")),
        "counters": stats,
        "timing_scope": "single instrumented solver call",
    }


def route_payload(answer, measurement, world):
    minute_cost = 0
    # Recompute only presentation totals from the solver's selected path.
    active = {}
    for road in world["roads"]:
        if road["road_no"] not in world["blocked"]:
            for u, v in ((road["u"], road["v"]), (road["v"], road["u"])):
                active[u, v] = min(active.get((u, v), float("inf")), road["minutes"])
    for u, v in zip(answer["path"], answer["path"][1:]):
        minute_cost += active[u, v]
    return {
        "reachable": answer["cost"] is not None,
        "reachable_nodes": answer["reachable"],
        "path": answer["path"],
        "total_cost": answer["cost"],
        "travel_minutes": minute_cost if answer["cost"] is not None else None,
        "penalty_cost": (
            answer["cost"] - minute_cost if answer["cost"] is not None else None
        ),
        "fewest_path": answer["fewest_path"],
        **measurement,
    }


def load_payload(answer, measurement):
    return {
        "selected_ids": answer["ids"],
        "total_weight": answer["weight"],
        "total_value": answer["value"],
        **measurement,
    }


def window_payload(answer, measurement):
    return {
        "selected_ids": answer["ids"],
        "total_value": answer["value"],
        "count": answer["count"],
        **measurement,
    }


class CrateEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    crate_id: int
    weight: int = Field(ge=1, le=100000, strict=True)
    value: int = Field(ge=1, le=1000000, strict=True)


class RoadEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    road_no: int
    minutes: int = Field(ge=1, le=100000, strict=True)


class ScenarioEdits(BaseModel):
    model_config = ConfigDict(extra="forbid")
    capacity: int = Field(ge=1, le=10000, strict=True)
    crates: list[CrateEdit] = Field(default_factory=list, max_length=5000)
    roads: list[RoadEdit] = Field(default_factory=list, max_length=10000)


def simulate(case_id: str, edits: ScenarioEdits | None = None):
    tables, grouped, manifest = dataset()
    if case_id not in grouped:
        raise HTTPException(
            404, "Unknown case_id; choose an ID returned by /api/cases."
        )
    checksum = manifest["sha256"][DATA.name]
    with _lock:
        cached = _cache.get(case_id)
        if edits is None and cached and cached["meta"]["dataset_sha256"] == checksum:
            return cached
        case_lock = _case_locks.setdefault(case_id, threading.Lock())
    with case_lock:
        if edits is None and case_id in _cache and _cache[case_id]["meta"]["dataset_sha256"] == checksum:
            return _cache[case_id]
        data = grouped[case_id]
        if edits is not None:
            data = deepcopy(data)
            data["cases"][0]["capacity"] = edits.capacity
            for table, changes, id_key, fields in (
                ("crates", edits.crates, "crate_id", ("weight", "value")),
                ("roads", edits.roads, "road_no", ("minutes",)),
            ):
                rows = {r[id_key]: r for r in data[table]}
                seen = set()
                for change in changes:
                    identifier = getattr(change, id_key)
                    if identifier not in rows or identifier in seen:
                        raise HTTPException(422, f"Unknown or duplicate {id_key}: {identifier}")
                    seen.add(identifier)
                    rows[identifier].update({k: getattr(change, k) for k in fields})
            # Bound exact-knapsack work for interactive requests.
            if edits.capacity * len(data["crates"]) > 5_000_000:
                raise HTTPException(422, "Capacity is too large for this interactive case; reduce it or choose a smaller sector.")
        case = data["cases"][0]
        # The coordinator is authoritative for calendar changes, primary/baseline
        # decisions, E/G subsystems, invariants and saved campaign schema.
        canonical = campaign.run(data)
        days = []
        base_crates = {r["crate_id"]: r for r in data["crates"]}
        for record in canonical["days"]:
            world = record["input"]
            day = record["day"]
            route_results = []
            cargo_results = []
            window_results = []
            for baseline, key in ((False, "primary"), (True, "baseline")):
                answer, measurement = measured(
                    routes.plan,
                    world["locations"],
                    world["roads"],
                    world["target"],
                    world["blocked"],
                    baseline=baseline,
                )
                if answer != record[key]["route"]:
                    raise ValueError("Adapter route disagrees with coordinator")
                route_results.append(route_payload(answer, measurement, world))
                if record[key]["trip"] and day != 7:
                    answer, measurement = measured(
                        inventory.greedy if baseline else inventory.exact,
                        world["crates"],
                        world["capacity"],
                    )
                else:
                    answer = {"ids": [], "weight": 0, "value": 0}
                    measurement = {
                        "time_ms": 0.0,
                        "ops": 0,
                        "counters": {},
                        "timing_scope": "not invoked: no loading",
                    }
                if answer != record[key]["load"]:
                    raise ValueError("Adapter load disagrees with coordinator")
                cargo_results.append(load_payload(answer, measurement))
                answer, measurement = measured(
                    scheduling.greedy if baseline else scheduling.weighted,
                    world["windows"],
                )
                if answer != record[key]["windows"]:
                    raise ValueError("Adapter windows disagree with coordinator")
                window_results.append(window_payload(answer, measurement))
            days.append(
                {
                    "day": day,
                    "event": record["event"].title(),
                    "target_id": world["target"],
                    "blocked_road_nos": world["blocked"],
                    "trip_made": record["primary"]["trip"] and day != 7,
                    "route_reachable": record["primary"]["trip"],
                    "loading_allowed": record["primary"]["trip"] and day != 7,
                    "mission_status": (
                        "EVACUATION"
                        if day == 7 and record["primary"]["trip"]
                        else "EN_ROUTE" if record["primary"]["trip"] else "UNREACHABLE"
                    ),
                    "effective_locations": world["locations"],
                    "effective_roads": world["roads"],
                    "calendar_events": world["unselected_events"],
                    "module_a": {
                        "crates": [
                            {
                                **r,
                                "base_value": base_crates[r["crate_id"]]["value"],
                                "effective_value": r["value"],
                            }
                            for r in world["crates"]
                        ],
                        "optimal": cargo_results[0],
                        "baseline": cargo_results[1],
                    },
                    "module_b": {
                        "optimal": route_results[0],
                        "baseline": route_results[1],
                    },
                    "module_c": {
                        "windows": [
                            {**r, "unavailable": (r["window_id"] + day) % 5 == 0}
                            for r in data["windows"]
                        ],
                        "optimal": window_results[0],
                        "baseline": window_results[1],
                    },
                    "checks": record["primary"]["checks"],
                    "difference": record["difference"],
                }
            )
        e = canonical["radio_primary"]
        eb = canonical["radio_baseline"]
        g = canonical["planning_primary"]
        gb = canonical["planning_baseline"]
        log = "".join(
            r["text"] for r in sorted(data["radio_log"], key=lambda r: r["part"])
        )
        reports = data["radio_reports"][0]
        verified = None
        verified_fields = []
        if case["tier"] == "S" and edits is None:
            claim = data["claims"][0]
            checks = {
                "cargo_opt": inventory.exact(data["crates"], case["capacity"])["value"],
                "window_count_opt": scheduling.greedy(data["windows"])["count"],
                "window_value_opt": scheduling.weighted(data["windows"])["value"],
                "drum_opt": g["drum"]["value"],
            }
            verified = all(value == claim[key] for key, value in checks.items())
            verified_fields = list(checks)
            if not verified:
                raise ValueError("Tier S selected-module claim verification failed")
        payload = {
            "schema_version": "lifeline-adapter-v1",
            "meta": {
                **metadata(case),
                "dataset_sha256": checksum,
                "dataset_version": manifest["version"],
                "custom_inputs": edits is not None,
                "tier_s_verified": verified,
                "verified_claim_fields": verified_fields,
                "verification_scope": "unmodified base-case selected objectives, not daily multipliers",
                "selected_modules": canonical["selected_modules"],
                "display_note": "3D layout and weather are illustrative; topology, closures and decisions are real solver data.",
                "trip_made_semantics": "loading trip; false on Day 7. route_reachable preserves the actual evacuation reachability.",
            },
            "network": {k: data[k] for k in ("locations", "roads", "waves")},
            "campaign_days": days,
            "subsystems": {
                "module_e": {
                    "log_preview": log[:768],
                    "log_length": len(log),
                    "patterns": [
                        {**p, "match_indices": e["matches"][str(p["pattern_no"])]}
                        for p in data["radio_patterns"]
                    ],
                    **reports,
                    "edit_distance": e["edit"]["distance"],
                    "within_bound": e["edit"]["distance"] <= case["edit_bound"],
                    "edit_script": [
                        {
                            "op": {
                                "keep": "KEEP",
                                "insert": "INS",
                                "delete": "DEL",
                                "replace": "REP",
                            }[op],
                            "symbol": symbol,
                        }
                        for op, symbol in e["edit"]["script"]
                    ],
                    "original_bits": len(log) * 6,
                    "compressed_bits": e["compression"]["bits"],
                    "original_bits_basis": "fixed-width 6 bits per symbol for 38-symbol alphabet",
                    "codebook": e["compression"]["codes"],
                    "headers_included": False,
                    "baseline": {
                        "patterns_agree": e["matches"] == eb["matches"],
                        "edit_distance": eb["edit"]["distance"],
                        "compressed_bits": eb["compression"]["bits"],
                    },
                },
                "module_g": {
                    "pipeline_dims": [
                        r["dim"]
                        for r in sorted(data["pipeline_dims"], key=lambda r: r["idx"])
                    ],
                    "optimal_parenthesization": g["chain"]["parenthesization"],
                    "optimal_tree": g["chain"]["tree"],
                    "optimal_scalar_muls": g["chain"]["cost"],
                    "naive_scalar_muls": gb["chain"]["cost"],
                    "drum_length": g["drum"]["length"],
                    "drum_prices": data["drum_prices"],
                    "optimal_cuts": g["drum"]["pieces"],
                    "max_drum_price": g["drum"]["value"],
                    "baseline_cuts": gb["drum"]["pieces"],
                    "baseline_drum_price": gb["drum"]["value"],
                },
            },
        }
        if edits is None:
            with _lock:
                _cache[case_id] = payload
        return payload


def read_csv(name):
    with (RESULTS / name).open(newline="", encoding="utf-8") as stream:
        rows = list(csv.DictReader(stream))
    numeric = {
        "size",
        "size2",
        "time_s",
        "time_iqr_s",
        "ops",
        "mem_bytes",
        "points",
        "slope",
        "ci_low",
        "ci_high",
        "r_squared",
        "mean_relative_error",
        "predicted_next_size",
        "predicted_next_time_s",
    }
    for row in rows:
        for key in numeric & row.keys():
            if row[key] != "":
                row[key] = (
                    float(row[key])
                    if any(c in row[key].lower() for c in ".e")
                    else int(row[key])
                )
    return rows


def benchmarks():
    runs = read_csv("results.csv")
    fits = read_csv("growth_fits.csv")
    faults = json.loads((RESULTS / "fault_injection.json").read_text())
    # Stack traces can contain local usernames; only expose relevant evidence.
    faults = [
        {k: r[k] for k in ("mutation", "test", "detected", "returncode")}
        for r in faults
    ]
    return {
        "runs": runs,
        "growth_fits": fits,
        "fault_injection": faults,
        "run_count": len(runs),
        "source_files": [
            "results/results.csv",
            "results/growth_fits.csv",
            "results/fault_injection.json",
        ],
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "selected_modules": ["A", "B", "C", "E", "G"]}


@app.get("/api/cases")
def cases_endpoint():
    tables, _, manifest = dataset()
    return {"cases": [metadata(c) for c in tables["cases"]], "dataset": manifest}


@app.get("/api/simulate/{case_id}")
def simulate_endpoint(case_id: str):
    try:
        return simulate(case_id)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(422, "Simulation failed: " + str(error)) from error


@app.post("/api/simulate/{case_id}")
def custom_simulation_endpoint(case_id: str, edits: ScenarioEdits):
    try:
        return simulate(case_id, edits)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(422, "Simulation failed: " + str(error)) from error


@app.get("/api/benchmarks")
def benchmarks_endpoint():
    try:
        return benchmarks()
    except (OSError, ValueError) as error:
        raise HTTPException(
            503, "Benchmark artifacts unavailable: " + str(error)
        ) from error


def export_fallback(destination=None):
    destination = Path(destination or ROOT / "frontend/public/fallback_cases.json")
    tables, _, manifest = dataset()
    payload = {
        "schema_version": "lifeline-offline-v1",
        "dataset": manifest,
        "cases": [metadata(c) for c in tables["cases"]],
        "showcase_ids": SHOWCASE,
        "simulations": {},
        "benchmarks": benchmarks(),
    }
    for case_id in SHOWCASE:
        print("Exporting actual solver outputs:", case_id, flush=True)
        payload["simulations"][case_id] = simulate(case_id)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n"
    )
    print("Fallback saved:", destination, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export-fallback", action="store_true")
    args = parser.parse_args()
    if args.export_fallback:
        export_fallback()
    else:
        import uvicorn

        uvicorn.run(app, host="127.0.0.1", port=8000)
