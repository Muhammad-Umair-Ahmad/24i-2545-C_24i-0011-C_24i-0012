import { useMemo, useState } from "react";
import { ArrowRight, RotateCcw, Search, SlidersHorizontal, TriangleAlert } from "lucide-react";
import type { Simulation } from "../types";
import { CATEGORIES } from "../types";
import { runCustomSimulation } from "../data/client";

export function DataEditor({ simulation, onApplied, source, locked, onBusyChange }: { simulation: Simulation; onApplied: (s: Simulation) => void; source: string; locked: boolean; onBusyChange: (busy: boolean) => void }) {
  const original = simulation.campaign_days[0].module_a.crates;
  const [capacity, setCapacity] = useState(simulation.meta.capacity);
  const [crates, setCrates] = useState(() => original.map(c => ({ crate_id: c.crate_id, weight: c.weight, value: c.base_value })));
  const [roads, setRoads] = useState(() => simulation.network.roads.map(r => ({ road_no: r.road_no, minutes: r.minutes })));
  const [tab, setTab] = useState<"crates" | "roads">("crates");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const changedCrates = crates.filter((c, i) => c.weight !== original[i].weight || c.value !== original[i].base_value);
  const changedRoads = roads.filter((r, i) => r.minutes !== simulation.network.roads[i].minutes);
  const count = changedCrates.length + changedRoads.length + Number(capacity !== simulation.meta.capacity);
  const valid = Number.isInteger(capacity) && capacity >= 1 && capacity <= 10000 && crates.every(c => Number.isInteger(c.weight) && c.weight >= 1 && c.weight <= 100000 && Number.isInteger(c.value) && c.value >= 1 && c.value <= 1000000) && roads.every(r => Number.isInteger(r.minutes) && r.minutes >= 1 && r.minutes <= 100000);
  const rows = useMemo(() => (tab === "crates" ? crates.map((c, i) => ({ id: c.crate_id, i, text: `${c.crate_id} ${CATEGORIES[original[i].cat]}` })) : roads.map((r, i) => ({ id: r.road_no, i, text: `${r.road_no} ${simulation.network.roads[i].u} ${simulation.network.roads[i].v}` }))).filter(r => r.text.toLowerCase().includes(search.toLowerCase())), [tab, crates, roads, search, original, simulation]);
  function reset() {
    setCapacity(simulation.meta.capacity);
    setCrates(original.map(c => ({ crate_id: c.crate_id, weight: c.weight, value: c.base_value })));
    setRoads(simulation.network.roads.map(r => ({ road_no: r.road_no, minutes: r.minutes })));
    setError("");
  }
  async function apply() {
    setBusy(true); onBusyChange(true); setError("");
    try { onApplied(await runCustomSimulation(simulation.meta.case_id, { capacity, crates, roads })); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); onBusyChange(false); }
  }
  return <section className="data-editor" aria-label="Scenario input editor" aria-busy={busy}>
    <div className="editor-heading"><div><span className="section-kicker">SCENARIO WORKSPACE</span><h2>Change inputs. See the impact.</h2><p>Edit the base values below, then recalculate all seven days with the Python solvers.</p></div><SlidersHorizontal size={30} /></div>
    <div className="editor-note"><ShieldNote /> <span>Changes apply to this session. The original workbook stays intact. Switching scenarios clears this draft. Daily weather, closures and value multipliers are applied automatically.</span></div>
    {source === "offline" && <div className="editor-note warning"><TriangleAlert size={18} /><span>You’re viewing a saved snapshot. Start <code>./start_ui.sh</code> to calculate your edits with the local API.</span></div>}
    <fieldset disabled={busy || locked}>
      <label className="capacity-input">Truck capacity <span>Maximum weight per trip</span><div><input type="number" min={1} max={10000} step={1} value={Number.isNaN(capacity) ? "" : capacity} onChange={e => setCapacity(e.target.valueAsNumber)} aria-label="Truck capacity in kilograms" /><b>kg</b></div></label>
      <div className="editor-table-toolbar"><div className="segment-tabs"><button className={tab === "crates" ? "active" : ""} onClick={() => {setTab("crates"); setPage(0); setSearch("");}}>Relief crates <span>{crates.length}</span></button><button className={tab === "roads" ? "active" : ""} onClick={() => {setTab("roads"); setPage(0); setSearch("");}}>Road travel times <span>{roads.length}</span></button></div><label className="editor-search"><Search size={16} /><input aria-label="Find an input" placeholder={tab === "crates" ? "Find crate or category…" : "Find road or location…"} value={search} onChange={e => {setSearch(e.target.value); setPage(0);}} /></label></div>
      <div className="input-table-wrap"><table className="input-table"><thead><tr><th>{tab === "crates" ? "Crate" : "Road"}</th><th>{tab === "crates" ? "Category" : "Connects locations"}</th><th>{tab === "crates" ? "Weight (kg)" : "Travel time (min)"}</th>{tab === "crates" && <th>Base value</th>}</tr></thead><tbody>{rows.slice(page * 10, page * 10 + 10).map(({id, i}) => <tr key={id}><td>#{id}</td><td>{tab === "crates" ? CATEGORIES[original[i].cat] : `${simulation.network.roads[i].u} ↔ ${simulation.network.roads[i].v}`}</td><td><input aria-label={`${tab === "crates" ? "Crate weight" : "Road minutes"} ${id}`} type="number" min={1} max={100000} step={1} value={Number.isNaN(tab === "crates" ? crates[i].weight : roads[i].minutes) ? "" : tab === "crates" ? crates[i].weight : roads[i].minutes} onChange={e => tab === "crates" ? setCrates(old => old.map((c, j) => j === i ? {...c, weight: e.target.valueAsNumber} : c)) : setRoads(old => old.map((r, j) => j === i ? {...r, minutes: e.target.valueAsNumber} : r))} /></td>{tab === "crates" && <td><input aria-label={`Crate value ${id}`} type="number" min={1} max={1000000} step={1} value={Number.isNaN(crates[i].value) ? "" : crates[i].value} onChange={e => setCrates(old => old.map((c, j) => j === i ? {...c, value: e.target.valueAsNumber} : c))} /></td>}</tr>)}</tbody></table>{!rows.length && <p className="empty-state">No matching inputs. Try another search.</p>}</div>
      <div className="editor-pagination"><span>{rows.length ? page * 10 + 1 : 0}–{Math.min((page + 1) * 10, rows.length)} of {rows.length} records</span><button disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button><button disabled={(page + 1) * 10 >= rows.length} onClick={() => setPage(p => p + 1)}>Next</button></div>
    </fieldset>
    {error && <div className="editor-note danger" role="alert"><TriangleAlert size={18} />{error}</div>}
    {!valid && <p className="danger-text">Enter whole numbers greater than zero. Capacity must be at most 10,000 kg; weight and minutes at most 100,000; value at most 1,000,000.</p>}
    <footer className="editor-footer"><span>{busy ? "Calculating seven daily plans…" : count ? `${count} unsaved input ${count === 1 ? "change" : "changes"}` : "Inputs match the current plan"}</span><button className="secondary-button" disabled={busy || locked || !count} onClick={reset}><RotateCcw size={15} /> Reset draft</button><button className="primary-button" disabled={busy || locked || !valid || !count} onClick={() => void apply()}>{busy ? "Recalculating…" : "Apply & recalculate"}<ArrowRight size={16} /></button></footer>
  </section>;
}
function ShieldNote() { return <SlidersHorizontal size={18} />; }
