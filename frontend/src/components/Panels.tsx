import { useMemo, useState } from "react";
import {
  Boxes,
  ChevronDown,
  ChevronRight,
  Clock3,
  GitBranch,
  LockKeyhole,
  Radio,
  Route,
  Scissors,
  Search,
  ShieldCheck,
  PackageCheck,
  MapPin,
} from "lucide-react";
import {
  CATEGORIES,
  fmt,
  type Day,
  type MatrixTree,
  type Mode,
  type Simulation,
} from "../types";
import { soundEngine } from "../audio/soundEngine";
function Metric({
  label,
  value,
  unit,
}: {
  label: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>
        {value}
        <small>{unit}</small>
      </strong>
    </div>
  );
}
function ModuleHeader({
  letter,
  title,
  icon,
}: {
  letter: string;
  title: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="module-head">
      <span className="module-letter">{letter}</span>
      <h2>{title}</h2>
      {icon}
    </div>
  );
}
export function LogisticsPanel({
  simulation,
  day,
  mode,
}: {
  simulation: Simulation;
  day: Day;
  mode: Mode;
}) {
  const [filter, setFilter] = useState(""),
    [expanded, setExpanded] = useState(false),
    [crateInfo, setCrateInfo] = useState<number | null>(null),
    [windowInfo, setWindowInfo] = useState<number | null>(null);
  const key = mode === "baseline" ? "baseline" : "optimal";
  const result = day.module_a[key],
    schedule = day.module_c[key];
  const selected = new Set(result.selected_ids),
    other = new Set(day.module_a.baseline.selected_ids);
  const crates = day.module_a.crates.filter(
    (c) =>
      !filter ||
      `${c.crate_id} ${CATEGORIES[c.cat]}`
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  const visible = expanded ? crates : crates.slice(0, 8);
  const gauge = Math.min(
    100,
    (result.total_weight / simulation.meta.capacity) * 100,
  );
  const windows = day.module_c.windows;
  const [windowStart, setWindowStart] = useState(0);
  const windowRows = windows.slice(windowStart, windowStart + 12);
  const horizon = Math.max(60, ...windows.map((w) => w.finish));
  return (
    <aside className="dock-content">
      <section className="panel module-a">
        <ModuleHeader
          letter="A"
          title="RELIEF INVENTORY"
          icon={<Boxes size={16} />}
        />
        <div className="panel-meta">
          <span>
            {mode === "baseline" ? "EXACT-RATIO GREEDY" : "0/1 KNAPSACK · DP"}
          </span>
          <b className={day.loading_allowed ? "good" : "warn"}>
            {day.day === 7
              ? "NO LOADING"
              : day.loading_allowed
                ? "LOAD AUTHORIZED"
                : "TRIP SUSPENDED"}
          </b>
        </div>
        <div className="capacity-label">
          <span>TRUCK CAPACITY</span>
          <strong>
            {fmt(result.total_weight)}
            <small> / {fmt(simulation.meta.capacity)} kg</small>
          </strong>
        </div>
        <div
          className="capacity-gauge"
          role="meter"
          aria-label="Truck capacity"
          aria-valuenow={result.total_weight}
          aria-valuemin={0}
          aria-valuemax={simulation.meta.capacity}
        >
          <div style={{ width: `${gauge}%` }} />
        </div>
        <div className="capacity-ticks">
          <span>0</span>
          <span>{Math.round(gauge)}% UTILIZED</span>
          <span>{fmt(simulation.meta.capacity)} KG</span>
        </div>
        <div className="metrics-grid">
          <Metric label="CARGO VALUE" value={fmt(result.total_value)} />
          <Metric label="CRATES LOADED" value={result.selected_ids.length} />
        </div>
        {mode === "diff" && (
          <div className="delta-strip">
            EXACT / BASELINE{" "}
            <b>
              {fmt(day.module_a.optimal.total_value)} /{" "}
              {fmt(day.module_a.baseline.total_value)}
            </b>
            <span>+{fmt(day.difference.cargo_value_gain)} VALUE</span>
          </div>
        )}
        <div className="manifest-heading">
          <span>CRATE MANIFEST</span>
          <span>{day.module_a.crates.length} RECORDS</span>
        </div>
        <label className="search-field">
          <Search size={12} />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search ID or category"
            aria-label="Search crates"
          />
        </label>
        <div className="manifest-table">
          <div className="manifest-row table-label">
            <span>ID / TYPE</span>
            <span>WGT</span>
            <span>VALUE / W</span>
            <span>LOAD</span>
          </div>
          {visible.map((c) => (
            <button
              key={c.crate_id}
              className={`manifest-row ${selected.has(c.crate_id) ? "selected" : ""} ${mode === "diff" && selected.has(c.crate_id) !== other.has(c.crate_id) ? "different" : ""}`}
              onClick={() => {
                setCrateInfo(id => id === c.crate_id ? null : c.crate_id);
              }}
              title={`Serial ${c.serial}; expiry ${c.expiry}; base value ${c.base_value}; today ${c.effective_value}. Selection is determined by the solver.`}
            >
              <span>
                <b>{String(c.crate_id).padStart(3, "0")}</b>
                <small className={`category c${c.cat}`}>
                  {CATEGORIES[c.cat]}
                </small>
              </span>
              <span>
                {c.weight}
                <small>kg</small>
              </span>
              <span>
                {c.effective_value}/{c.weight}
                {c.effective_value !== c.base_value && (
                  <small className="multiplier">
                    ×{c.effective_value / c.base_value}
                  </small>
                )}
              </span>
              <span className="load-box">
                {selected.has(c.crate_id) ? <PackageCheck size={14} /> : <i />}
              </span>
            </button>
          ))}
        </div>
        {crateInfo !== null && <div className="crate-detail" role="status">Crate #{crateInfo}: {selected.has(crateInfo) ? "selected for loading" : "not selected"}. Selection is calculated by the solver. Change weight or value in Edit scenario data.</div>}
        {crates.length > 8 && (
          <button
            className="text-button"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? "COLLAPSE" : `VIEW ALL ${crates.length} CRATES`}
            <ChevronDown size={12} />
          </button>
        )}
        <div className="solver-meta">
          <span>{result.time_ms.toFixed(3)} ms</span>
          <span>{fmt(result.ops)} ops</span>
          <span>INSTRUMENTED*</span>
        </div>
      </section>
      <section className="panel module-c">
        <ModuleHeader
          letter="C"
          title="RESCUE WINDOWS"
          icon={<Clock3 size={15} />}
        />
        <div className="panel-meta">
          <span>
            {key === "baseline"
              ? "EARLIEST-FINISH GREEDY"
              : "WEIGHTED INTERVAL · DP"}
          </span>
          <b className="good">{schedule.selected_ids.length} SELECTED</b>
        </div>
        <div className="gantt-scale">
          <span>0 MIN</span>
          <span>{Math.round(horizon / 2)} MIN</span>
          <span>{horizon} MIN</span>
        </div>
        <div className="gantt">
          {windowRows.map((w) => (
            <button
              key={w.window_id}
              className={`gantt-row ${w.unavailable ? "locked" : ""}`}
              onClick={() => setWindowInfo(w.window_id)}
              aria-label={`Window ${w.window_id}, ${w.start} to ${w.finish}, value ${w.value}, ${w.unavailable ? "unavailable" : schedule.selected_ids.includes(w.window_id) ? "selected" : "not selected"}`}
            >
              <span>W{String(w.window_id).padStart(2, "0")}</span>
              <div>
                <i
                  className={
                    w.unavailable
                      ? "hatched"
                      : schedule.selected_ids.includes(w.window_id)
                        ? "chosen"
                        : "unchosen"
                  }
                  style={{
                    left: `${(w.start / horizon) * 100}%`,
                    width: `${Math.max(1, ((w.finish - w.start) / horizon) * 100)}%`,
                  }}
                />
              </div>
              {w.unavailable ? (
                <LockKeyhole size={9} />
              ) : (
                <span
                  className={
                    schedule.selected_ids.includes(w.window_id) ? "good" : ""
                  }
                >
                  {w.value}
                </span>
              )}
            </button>
          ))}
        </div>
        {windowInfo !== null && (
          <div className="window-detail">
            W{windowInfo}:{" "}
            {windows.find((w) => w.window_id === windowInfo)?.start}–
            {windows.find((w) => w.window_id === windowInfo)?.finish} min ·
            value {windows.find((w) => w.window_id === windowInfo)?.value}
          </div>
        )}
        {windows.length > 12 && (
          <div className="pager">
            <button
              disabled={windowStart === 0}
              onClick={() => setWindowStart((v) => Math.max(0, v - 12))}
            >
              PREV
            </button>
            <span>
              {windowStart + 1}–{Math.min(windowStart + 12, windows.length)} /{" "}
              {windows.length}
            </span>
            <button
              disabled={windowStart + 12 >= windows.length}
              onClick={() => setWindowStart((v) => v + 12)}
            >
              NEXT
            </button>
          </div>
        )}
        <div className="schedule-footer">
          <span>
            RESCUE VALUE <b>{fmt(schedule.total_value)}</b>
          </span>
          <span>
            <i className="legend-dot" /> SELECTED{" "}
            <i className="legend-dot red" /> LOCKED
          </span>
        </div>
      </section>
    </aside>
  );
}
function TreeNode({ tree, depth = 0 }: { tree: MatrixTree; depth?: number }) {
  if (typeof tree === "number")
    return <span className="tree-leaf">A{tree}</span>;
  if (depth >= 4)
    return (
      <span
        className="tree-leaf muted"
        title="Expand the full parenthesization below"
      >
        …
      </span>
    );
  return (
    <span className="tree-branch">
      <span>×</span>
      <span>
        <TreeNode tree={tree[0]} depth={depth + 1} />
        <TreeNode tree={tree[1]} depth={depth + 1} />
      </span>
    </span>
  );
}
export function ReconPanel({
  simulation,
  day,
  mode,
  selected,
  onSelect,
}: {
  simulation: Simulation;
  day: Day;
  mode: Mode;
  selected: number | null;
  onSelect: (id: number) => void;
}) {
  const [tab, setTab] = useState<"e" | "g">("e"),
    [pattern, setPattern] = useState(0),
    [showFullOrder, setShowFullOrder] = useState(false);
  const route = day.module_b[mode === "baseline" ? "baseline" : "optimal"];
  const e = simulation.subsystems.module_e,
    g = simulation.subsystems.module_g;
  const chosen = e.patterns[pattern] ?? e.patterns[0];
  const marks = useMemo(() => {
    const result = new Set<number>();
    for (const start of chosen.match_indices) {
      if (start >= e.log_preview.length) break;
      for (let j = 0; j < chosen.pattern.length; j++) result.add(start + j);
    }
    return result;
  }, [chosen, e.log_preview]);
  const cuts = mode === "baseline" ? g.baseline_cuts : g.optimal_cuts;
  const maxBars = 100;
  return (
    <aside className="dock-content">
      <section className="panel module-b">
        <ModuleHeader
          letter="B"
          title="CONVOY NAVIGATION"
          icon={<Route size={16} />}
        />
        <div className="panel-meta">
          <span>
            {mode === "baseline"
              ? "ASCENDING-NEIGHBOR BFS"
              : "DIJKSTRA + BFS REACHABILITY"}
          </span>
          <b className={route.reachable ? "good" : "danger"}>
            {route.reachable ? "ROUTE AVAILABLE" : "NO ROUTE"}
          </b>
        </div>
        <div className="route-destination">
          <MapPin size={16} />
          <div>
            <small>DESTINATION</small>
            <strong>LOCATION {String(day.target_id).padStart(2, "0")}</strong>
          </div>
          <span>{day.blocked_road_nos.length} CLOSED</span>
        </div>
        <div className="route-breadcrumb">
          {route.path.length ? (
            route.path.map((id, i) => (
              <span key={i}>
                <button
                  className={selected === id ? "active" : ""}
                  onClick={() => {
                    onSelect(id);
                    soundEngine.playClick();
                  }}
                >
                  {id === 0 ? "HQ" : String(id).padStart(2, "0")}
                </button>
                {i < route.path.length - 1 && <ChevronRight size={10} />}
              </span>
            ))
          ) : (
            <span className="danger">DESTINATION CUT OFF · CONVOY ON HOLD</span>
          )}
        </div>
        <div className="metrics-grid route-metrics">
          <Metric label="TRAVEL" value={fmt(route.travel_minutes)} unit="min" />
          <Metric
            label="RISK PENALTY"
            value={fmt(route.penalty_cost)}
            unit="units"
          />
          <Metric label="TOTAL COST" value={fmt(route.total_cost)} />
        </div>
        <div className="cost-comparison">
          <span>
            DIJKSTRA <b>{fmt(day.module_b.optimal.total_cost)}</b>
          </span>
          <span>
            BFS <b>{fmt(day.module_b.baseline.total_cost)}</b>
          </span>
          <em>
            {day.difference.route_cost_saved
              ? `${day.difference.route_cost_saved} SAVED`
              : "SAME COST"}
          </em>
        </div>
        <div className="reachable">
          <ShieldCheck size={13} />
          <span>
            {day.module_b.optimal.reachable_nodes.length} /{" "}
            {simulation.network.locations.length} LOCATIONS REACHABLE
          </span>
        </div>
        <div className="solver-meta">
          <span>{route.time_ms.toFixed(3)} ms</span>
          <span>{fmt(route.ops)} ops</span>
          <span>INSTRUMENTED*</span>
        </div>
      </section>
      <section className="panel subsystems">
        <div className="subsystem-tabs">
          <button
            className={tab === "e" ? "active" : ""}
            onClick={() => {
              setTab("e");
              soundEngine.playClick();
            }}
          >
            <Radio size={13} /> E · SIGNALS
          </button>
          <button
            className={tab === "g" ? "active" : ""}
            onClick={() => {
              setTab("g");
              soundEngine.playClick();
            }}
          >
            <GitBranch size={13} /> G · SYSTEMS
          </button>
        </div>
        {tab === "e" ? (
          <div className="subsystem-body">
            <div className="manifest-heading">
              <span>KMP OVERLAP SCAN</span>
              <b className="good">VERIFIED</b>
            </div>
            <select
              aria-label="Radio search phrase"
              value={pattern}
              onChange={(ev) => {
                setPattern(Number(ev.target.value));
                soundEngine.playRadioBeep();
              }}
            >
              {e.patterns.map((p, i) => (
                <option key={p.pattern_no} value={i}>
                  P{p.pattern_no} · {p.pattern} · {fmt(p.count)} matches
                </option>
              ))}
            </select>
            <div
              className="radio-log"
              aria-label="Radio log preview with matching characters"
            >
              {e.log_preview
                .slice(0, 280)
                .split("")
                .map((symbol, i) => (
                  <span key={i} className={marks.has(i) ? "match" : ""}>
                    {symbol}
                  </span>
                ))}
            </div>
            <div className="radio-log-caption">
              PREVIEW 280 / {fmt(e.log_length)} SYMBOLS{" "}
              <b>{fmt(chosen.count)} MATCHES</b>
            </div>
            <details>
              <summary>
                ALL MATCH POSITIONS <ChevronDown size={12} />
              </summary>
              <div className="match-list">
                {chosen.match_indices.slice(0, 150).join(", ") || "No matches"}
                {chosen.match_indices.length > 150 ? " … first 150 shown" : ""}
              </div>
            </details>
            <div className="manifest-heading">
              <span>REPORT EDIT SCRIPT</span>
              <b className={e.within_bound ? "good" : "danger"}>
                {e.edit_distance} / BOUND {simulation.meta.edit_bound}
              </b>
            </div>
            <div
              className="edit-script"
              title="KEEP, insert, delete and replace operations"
            >
              {e.edit_script.slice(0, 90).map((op, i) => (
                <span key={i} className={op.op.toLowerCase()} title={op.op}>
                  {op.op === "INS"
                    ? "+"
                    : op.op === "DEL"
                      ? "−"
                      : op.op === "REP"
                        ? "~"
                        : ""}
                  {op.symbol}
                </span>
              ))}
            </div>
            <details>
              <summary>
                PAIRED REPORTS <ChevronDown size={12} />
              </summary>
              <div className="paired-reports">
                <b>A</b> {e.report_a}
                <br />
                <b>B</b> {e.report_b}
              </div>
            </details>
            <div className="manifest-heading">
              <span>HUFFMAN PAYLOAD</span>
              <span>
                {((1 - e.compressed_bits / e.original_bits) * 100).toFixed(1)}%
                SAVED
              </span>
            </div>
            <div className="bit-gauge">
              <i
                style={{
                  width: `${(e.compressed_bits / e.original_bits) * 100}%`,
                }}
              />
            </div>
            <div className="bit-labels">
              <b>{fmt(e.compressed_bits)} BITS</b>
              <span>/ {fmt(e.original_bits)} FIXED-WIDTH</span>
            </div>
            <p className="fine-print">
              38-symbol protocol · 6 bits per raw symbol. Codebook headers
              excluded.
            </p>
          </div>
        ) : (
          <div className="subsystem-body">
            <div className="manifest-heading">
              <span>MATRIX-CHAIN ORDER</span>
              <b className="good">EXACT DP</b>
            </div>
            <div className="tree-view">
              <TreeNode tree={g.optimal_tree} />
            </div>
            <div className="cost-comparison">
              <span>
                OPTIMAL <b>{fmt(g.optimal_scalar_muls)}</b>
              </span>
              <span>
                LEFT FOLD <b>{fmt(g.naive_scalar_muls)}</b>
              </span>
            </div>
            <p className="fine-print">
              Scalar multiplications · {g.pipeline_dims.length - 1} matrices.
              Arithmetic cost, not measured kernel runtime.
            </p>
            <button
              className="text-button"
              onClick={() => setShowFullOrder((v) => !v)}
            >
              PARENTHESIZATION <ChevronDown size={12} />
            </button>
            {showFullOrder && (
              <div className="parenthesization">
                {g.optimal_parenthesization}
              </div>
            )}
            <div className="dimension-strip">
              {g.pipeline_dims.slice(0, 30).join(" × ")}
              {g.pipeline_dims.length > 30 ? " …" : ""}
            </div>
            <div className="manifest-heading">
              <span>
                <Scissors size={11} /> WHOLE-DRUM CUTS
              </span>
              <span>L = {g.drum_length}</span>
            </div>
            <div className="cut-ruler">
              {cuts.slice(0, maxBars).map((cut, i) => (
                <span
                  key={i}
                  style={{ flex: cut }}
                  title={`Piece ${i + 1}: length ${cut}`}
                >
                  {cuts.length < 18 ? cut : ""}
                </span>
              ))}
            </div>
            <div className="bit-labels">
              <span>
                {cuts.length} PIECES · {cuts.reduce((a, b) => a + b, 0)} UNITS
                USED
              </span>
              <b className="good">FULL LENGTH</b>
            </div>
            {cuts.length > maxBars && (
              <p className="fine-print">
                Ruler shows the first {maxBars} of {cuts.length} pieces; totals
                include the complete plan.
              </p>
            )}
            <div className="metrics-grid">
              <Metric label="OPTIMAL PRICE" value={fmt(g.max_drum_price)} />
              <Metric
                label="RATIO BASELINE"
                value={fmt(g.baseline_drum_price)}
              />
            </div>
            <details>
              <summary>
                PRICE TABLE <ChevronDown size={12} />
              </summary>
              <div className="price-table">
                {g.drum_prices.map((p) => (
                  <span key={p.length}>
                    {p.length}: <b>{p.price}</b>
                  </span>
                ))}
              </div>
            </details>
            <p className="fine-print">
              Every piece is priced from the existing workbook. No material loss
              or cut fee is assumed.
            </p>
          </div>
        )}
      </section>
    </aside>
  );
}
