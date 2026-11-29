import { useEffect, useMemo, useState, useRef } from "react";
import {
  Activity,
  CheckCircle2,
  Database,
  FlaskConical,
  X,
} from "lucide-react";
import { fetchBenchmarks } from "../data/client";
import { fmt, type Benchmarks as Data } from "../types";
export function BenchmarksModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLElement>(null);
  const [data, setData] = useState<Data | null>(null),
    [experiment, setExperiment] = useState("chain"),
    [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    fetchBenchmarks()
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => setError(String(e)));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const nodes = dialog.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]),select,input,[tabindex="0"]',
      );
      if (!nodes?.length) return;
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", trap);
    return () => {
      window.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, []);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [onClose]);
  const series = useMemo(() => {
    if (!data) return [];
    const groups = new Map<string, Map<number, number[]>>();
    for (const row of data.runs) {
      if (row.experiment !== experiment || row.status !== "OK") continue;
      const sizes = groups.get(row.algorithm) ?? new Map<number, number[]>();
      sizes.set(row.size, [...(sizes.get(row.size) ?? []), row.time_s * 1000]);
      groups.set(row.algorithm, sizes);
    }
    return [...groups].map(([name, sizes]) => ({
      name,
      points: [...sizes]
        .sort((a, b) => a[0] - b[0])
        .map(([size, times]) => {
          times.sort((a, b) => a - b);
          return { size, time: times[Math.floor(times.length / 2)] };
        }),
    }));
  }, [data, experiment]);
  const all = series.flatMap((s) => s.points),
    minX = Math.min(...all.map((p) => Math.log2(p.size))),
    maxX = Math.max(...all.map((p) => Math.log2(p.size))),
    minY = Math.min(...all.map((p) => Math.log10(p.time))),
    maxY = Math.max(...all.map((p) => Math.log10(p.time)));
  const xy = (size: number, time: number) => [
    50 + ((Math.log2(size) - minX) / (maxX - minX || 1)) * 610,
    170 - ((Math.log10(time) - minY) / (maxY - minY || 1)) * 135,
  ];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        ref={dialog}
        className="benchmark-modal panel"
        role="dialog"
        aria-modal="true"
        aria-label="Empirical benchmarks and fault injection results"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="eyebrow">
              <FlaskConical size={14} /> ALGORITHM VERIFICATION LAB
            </span>
            <h2>Measured performance.</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close benchmarks"
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </header>
        {error ? (
          <p className="danger">{error}</p>
        ) : !data ? (
          <div className="loading-inline">
            Reading existing experiment artifacts…
          </div>
        ) : (
          <>
            <div className="benchmark-stats">
              <div>
                <Database size={18} />
                <strong>{data.run_count}</strong>
                <span>RETAINED TIMED RUNS</span>
              </div>
              <div>
                <Activity size={18} />
                <strong>
                  {new Set(data.runs.map((r) => r.experiment)).size}
                </strong>
                <span>EXPERIMENT FAMILIES</span>
              </div>
              <div>
                <CheckCircle2 size={18} />
                <strong>
                  {data.fault_injection.filter((f) => f.detected).length}/4
                </strong>
                <span>MUTATIONS DETECTED</span>
              </div>
            </div>
            <div className="experiment-tabs">
              {[...new Set(data.runs.map((r) => r.experiment))].map((e) => (
                <button
                  key={e}
                  className={e === experiment ? "active" : ""}
                  onClick={() => setExperiment(e)}
                >
                  {e.replace("_", " ")}
                </button>
              ))}
            </div>
            <div className="benchmark-chart">
              <svg
                viewBox="0 0 710 210"
                aria-label="Median runtime in milliseconds against input size, logarithmic axes"
              >
                <text x="50" y="16">
                  MEDIAN RUNTIME (ms) · LOG SCALE
                </text>
                {[0, 1, 2, 3].map((i) => (
                  <g key={i}>
                    <line
                      x1="50"
                      x2="665"
                      y1={35 + i * 45}
                      y2={35 + i * 45}
                      stroke="#203245"
                    />
                    <text x="45" y={39 + i * 45} textAnchor="end">
                      {Math.pow(10, maxY - (i / 3) * (maxY - minY)).toPrecision(
                        2,
                      )}
                    </text>
                  </g>
                ))}
                {series.map((s, i) => (
                  <g key={s.name}>
                    <polyline
                      fill="none"
                      stroke={i ? "#eeb56d" : "#77dec1"}
                      strokeWidth="2"
                      points={s.points
                        .map((p) => xy(p.size, p.time).join(","))
                        .join(" ")}
                    />
                    {s.points.map((p) => {
                      const [x, y] = xy(p.size, p.time);
                      return (
                        <circle
                          key={p.size}
                          cx={x}
                          cy={y}
                          r="3.5"
                          fill={i ? "#eeb56d" : "#77dec1"}
                        >
                          <title>
                            {s.name}: n={p.size}, {p.time.toFixed(4)} ms
                          </title>
                        </circle>
                      );
                    })}
                  </g>
                ))}
                {series[0]?.points.map((p) => (
                  <text
                    key={p.size}
                    x={xy(p.size, p.time)[0]}
                    y="191"
                    textAnchor="middle"
                  >
                    {fmt(p.size)}
                  </text>
                ))}
                <text x="660" y="207" textAnchor="end">
                  INPUT SIZE · LOG₂
                </text>
              </svg>
              <div className="chart-legend">
                {series.map((s, i) => (
                  <span key={s.name}>
                    <i style={{ background: i ? "#eeb56d" : "#77dec1" }} />
                    {s.name}
                  </span>
                ))}
              </div>
            </div>
            <p className="fine-print">
              One discarded warm-up, then median of five runs. Chart is computed
              from the existing results.csv. Inputs vary by family; compare
              objective quality as well as runtime.
            </p>
            <div
              className="memory-table"
              aria-label="Largest input memory and operation counts"
            >
              <div>
                <span>ALGORITHM / LARGEST INPUT</span>
                <span>TRACE PEAK</span>
                <span>CORE OPS</span>
              </div>
              {series.map((group) => {
                const n = group.points.at(-1)?.size;
                const rows = data.runs.filter(
                  (r) =>
                    r.experiment === experiment &&
                    r.algorithm === group.name &&
                    r.size === n &&
                    r.status === "OK",
                );
                const peaks = rows
                  .map((r) => r.mem_bytes)
                  .sort((a, b) => a - b);
                const peak = peaks[Math.floor(peaks.length / 2)] ?? 0;
                return (
                  <div key={group.name}>
                    <span>
                      {group.name}
                      <small>n = {fmt(n)}</small>
                    </span>
                    <span>{(peak / 1024).toFixed(1)} KiB</span>
                    <span>{fmt(rows[0]?.ops)}</span>
                  </div>
                );
              })}
            </div>
            <p className="fine-print">
              Memory is the recorded Python tracemalloc peak for the largest
              input in this family, not total process RAM. Operation counts are
              comparable within a family.
            </p>
            <div className="fits-table">
              <div>
                <span>LOG–LOG GROWTH FIT</span>
                <span>SLOPE · 95% CI</span>
                <span>R²</span>
              </div>
              {data.growth_fits
                .filter((f) => f.experiment === experiment)
                .map((f) => (
                  <div key={f.algorithm}>
                    <span>{f.algorithm}</span>
                    <span>
                      {f.slope.toFixed(3)} [{f.ci_low.toFixed(3)},{" "}
                      {f.ci_high.toFixed(3)}]
                    </span>
                    <span>{f.r_squared.toFixed(4)}</span>
                  </div>
                ))}
            </div>
            <h3 className="eyebrow">SOURCE FAULT INJECTION</h3>
            <div className="fault-grid">
              {data.fault_injection.map((f) => (
                <div key={f.mutation}>
                  <CheckCircle2 size={16} />
                  <span>
                    {f.mutation}
                    <small>{f.test.split(".").at(-1)}</small>
                  </span>
                  <b>{f.detected ? "DETECTED" : "SURVIVED"}</b>
                </div>
              ))}
            </div>
            <footer>
              Exact source schemas: results/results.csv · growth_fits.csv ·
              fault_injection.json
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
