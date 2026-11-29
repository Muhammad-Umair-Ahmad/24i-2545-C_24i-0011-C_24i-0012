import { Component, useCallback, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { Activity, ArrowRight, Boxes, Check, ChevronRight, CircleHelp, Download, Flag, Layers3, LayoutDashboard, MapPin, Maximize2, Pause, Play, Radio, RotateCcw, Route, Shield, ShieldCheck, SlidersHorizontal, TriangleAlert, Wifi, WifiOff, X } from "lucide-react";
import { fetchCases, fetchSimulation } from "./data/client";
import { World } from "./scene/World";
import { LogisticsPanel, ReconPanel } from "./components/Panels";
import { BenchmarksModal } from "./components/Benchmarks";
import { DataEditor } from "./components/DataEditor";
import { MusicControls } from "./components/MusicControls";
import { HowToUse } from "./components/HowToUse";
import { soundEngine } from "./audio/soundEngine";
import { fmt, type CaseMeta, type Mode, type Simulation } from "./types";

type View = "overview" | "data" | "review";
class SceneBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("LIFELINE scene:", error, info.componentStack); }
  render() { return this.state.error ? <div className="scene-loading"><TriangleAlert /><b>3D renderer unavailable</b><span>Your calculated results are available in Review results.</span><button onClick={() => this.setState({ error: false })}>Retry renderer</button></div> : this.props.children; }
}
const OFFLINE = new Set(["11-00", "11-04", "11-20", "11-40", "11-46", "11-47", "11-48", "11-49"]);
export default function App() {
  const [cases, setCases] = useState<CaseMeta[]>([]);
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [source, setSource] = useState<"live" | "offline">("live");
  const [busy, setBusy] = useState(true), [error, setError] = useState("");
  const [dayIndex, setDayIndex] = useState(0), [mode, setMode] = useState<Mode>("optimal");
  const [camera, setCamera] = useState(1), [cameraReset, setCameraReset] = useState(0);
  const [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(1);
  const [benchmarks, setBenchmarks] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [roadDetail, setRoadDetail] = useState<"context" | "all">("context");
  const [showLabels, setShowLabels] = useState(true);
  const [quality, setQuality] = useState<"auto" | "low" | "high">("auto");
  const [view, setView] = useState<View>("overview"), [inspector, setInspector] = useState<"logistics" | "recon">("logistics");
  const [help, setHelp] = useState(false), [expanded, setExpanded] = useState(false), [notice, setNotice] = useState("");
  const [editorRevision, setEditorRevision] = useState(0);
  const request = useRef(0);
  const mapStage = useRef<HTMLDivElement>(null);
  const loadCase = useCallback(async (id: string, currentSource: "live" | "offline") => {
    const token = ++request.current; setBusy(true); setError(""); setPlaying(false); setNotice("");
    try {
      const result = await fetchSimulation(id, currentSource);
      if (token !== request.current) return;
      setSimulation(result.simulation); setEditorRevision(n => n + 1); setSource(result.source); setDayIndex(0); setSelected(null); setCamera(1);
    } catch (e) { if (token === request.current) setError(e instanceof Error ? e.message : String(e)); }
    finally { if (token === request.current) setBusy(false); }
  }, []);
  useEffect(() => {
    let active = true;
    fetchCases().then(r => { if (active) {setCases(r.cases); setSource(r.source); void loadCase("11-00", r.source);} }).catch(e => {if (active) {setError(String(e)); setBusy(false);}});
    return () => { active = false; request.current++; };
  }, [loadCase]);
  const day = simulation?.campaign_days[dayIndex];
  const key = mode === "baseline" ? "baseline" : "optimal";
  const route = day?.module_b[key], load = day?.module_a[key], schedule = day?.module_c[key];
  useEffect(() => {
    if (!playing || !simulation) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setDayIndex(d => { if (d >= simulation.campaign_days.length - 1) {setPlaying(false); return d;} return d + 1; });
    }, 18000 / speed);
    return () => clearInterval(timer);
  }, [playing, speed, simulation]);
  useEffect(() => { if (day) soundEngine.adapt(day.day, !!simulation?.meta.trap_label, playing && !!route?.reachable); }, [day, playing, simulation, route]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {setBenchmarks(false); setHelp(false); setExpanded(false); return;}
      if (help || benchmarks) return;
      if ((e.target as HTMLElement).closest("input,select,textarea,[contenteditable=true]")) return;
      if (["1", "2", "3", "4"].includes(e.key)) setCamera(Number(e.key));
    };
    window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler);
  }, [help, benchmarks]);
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    mapStage.current?.querySelector<HTMLButtonElement>('button[aria-label="Restore map size"]')?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const elements = mapStage.current?.querySelectorAll<HTMLElement>('button:not([disabled]),select,input,[tabindex="0"]');
      if (!elements?.length) return;
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last.focus();}
      else if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first.focus();}
    };
    document.addEventListener("keydown", trapFocus);
    return () => {document.body.style.overflow = previous; document.removeEventListener("keydown", trapFocus); previousFocus?.focus();};
  }, [expanded]);
  const onMetrics = useCallback(() => {}, []);
  const onSelect = useCallback((id: number) => setSelected(id), []);
  const closeBenchmarks = useCallback(() => setBenchmarks(false), []);
  function navigate(next: View) {setView(next); setPlaying(false); setExpanded(false);}
  function togglePlay() { if (!simulation) return; if (!playing && dayIndex === simulation.campaign_days.length - 1) setDayIndex(0); setPlaying(p => !p); }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(simulation, null, 2)], {type: "application/json"}));
    const a = document.createElement("a"); a.href = url; a.download = `lifeline-${simulation?.meta.case_id}${simulation?.meta.custom_inputs ? "-custom" : ""}.json`; a.click(); URL.revokeObjectURL(url);
  }
  const location = day?.effective_locations.find(n => n.loc_id === selected);
  const healthy = !!route?.reachable;
  return <main className="dashboard-shell">
    <aside className="app-sidebar">
      <a className="dashboard-brand" href="#" onClick={e => {e.preventDefault(); navigate("overview");}}><span><Shield size={23} /></span><div>LIFELINE<small>Relief operations</small></div></a>
      <span className="nav-caption">WORKSPACE</span>
      <nav aria-label="Main navigation">{([{id:"overview", label:"Mission overview", icon:LayoutDashboard}, {id:"data", label:"Edit scenario data", icon:SlidersHorizontal}, {id:"review", label:"Review results", icon:Layers3}] as const).map(item => <button key={item.id} title={item.label} className={view === item.id ? "active" : ""} aria-current={view === item.id ? "page" : undefined} onClick={() => navigate(item.id)}><item.icon size={18}/>{item.label}{view === item.id && <ChevronRight size={14}/>}</button>)}</nav>
      <span className="nav-caption">TOOLS & EVIDENCE</span>
      <button className="sidebar-tool" onClick={() => setBenchmarks(true)}><Activity size={18}/>Algorithm benchmarks</button>
      <button className="sidebar-tool" aria-haspopup="dialog" onClick={() => setHelp(true)}><CircleHelp size={18}/>How to use this</button>
      <div className="sidebar-guide"><span className="guide-icon"><Route size={21}/></span><strong>A plan you can follow</strong><p>Choose a sector, adjust the inputs, then explore how the plan changes each day.</p><button onClick={() => navigate("data")}>Start with your data <ArrowRight size={14}/></button></div>
      <div className={`source-card ${source}`} >{source === "live" ? <Wifi size={17}/> : <WifiOff size={17}/>}<div><strong>{source === "live" ? "Python API connected" : "Saved snapshot"}</strong><span>{source === "live" ? "Live solver results" : "Local API needed for edits"}</span></div></div>
    </aside>
    <div className="dashboard-main">
      <header className="dashboard-header"><div className="breadcrumb">Workspace <ChevronRight size={13}/><b>{view === "overview" ? "Mission overview" : view === "data" ? "Scenario inputs" : "Results & comparison"}</b></div><div className="header-actions"><button className="usage-trigger secondary-button" aria-haspopup="dialog" onClick={() => setHelp(true)}><CircleHelp size={18}/><span>How to use</span></button><MusicControls/><button className="secondary-button" disabled={!simulation} onClick={download}><Download size={15}/><span>Export results</span></button></div></header>
      <div className="dashboard-content">
        <div className="page-heading"><div><span className="section-kicker">OPERATION LIFELINE</span><h1>{view === "overview" ? "Your mission, at a glance." : view === "data" ? "Build your scenario." : "Understand every decision."}</h1><p>{view === "overview" ? "Track the route, supplies and rescue plan through a changing seven-day campaign." : view === "data" ? "Adjust the inputs in one place and calculate a new relief plan." : "Explore solver decisions and compare the optimized plan with a simple baseline."}</p></div><label className="scenario-picker"><span>ACTIVE SCENARIO</span><select aria-label="Select disaster case" value={simulation?.meta.case_id ?? "11-00"} disabled={busy} onChange={e => void loadCase(e.target.value, source)}>{cases.map(c => <option key={c.case_id} value={c.case_id} disabled={source === "offline" && !OFFLINE.has(c.case_id)}>{c.case_id} · {c.scenario_name} · {c.tier}{source === "offline" && !OFFLINE.has(c.case_id) ? " (API required)" : ""}</option>)}</select></label></div>
        <nav className="workflow-steps" aria-label="Planning workflow">{([{id:"overview", title:"Explore the mission", text:"Choose a scenario & day"}, {id:"data", title:"Adjust your inputs", text:"Edit capacity, crates & roads"}, {id:"review", title:"Review the plan", text:"Inspect & compare results"}] as const).map((step, i) => <button key={step.id} className={view === step.id ? "active" : ""} onClick={() => navigate(step.id)}><span className="step-number">{i + 1}</span><span><strong>{step.title}</strong><small>{step.text}</small></span><ChevronRight size={16}/></button>)}</nav>

        {error && <div className="feedback danger" role="alert"><TriangleAlert size={18}/><span>{error}{simulation ? " The previous plan remains displayed." : ""}</span><button onClick={() => simulation ? setError("") : void loadCase("11-00", "live")}>{simulation ? "Dismiss" : "Retry"}</button></div>}
        {simulation?.meta.custom_inputs && <div className="custom-banner"><span><SlidersHorizontal size={15}/>Custom scenario · session changes are active</span><button disabled={busy} onClick={() => void loadCase(simulation.meta.case_id, source)}><RotateCcw size={14}/>Restore original inputs</button></div>}
        {notice && <div className="feedback success" role="status"><Check size={18}/><span>{notice}</span><button aria-label="Dismiss notice" onClick={() => setNotice("")}><X size={16}/></button></div>}
        {busy && <div className="feedback loading" role="status"><span className="small-spinner"/>Calculating the seven-day campaign… Larger scenarios can take longer.</div>}
        {simulation && day && <>
          <div hidden={view !== "data"}><DataEditor key={`${simulation.meta.case_id}-${editorRevision}`} simulation={simulation} source={source} locked={busy} onBusyChange={setBusy} onApplied={s => {setSimulation(s); setEditorRevision(n => n + 1); setSource("live"); setDayIndex(0); setSelected(null); setPlaying(false); setNotice("Inputs applied. All seven daily plans have been recalculated. You’re viewing your custom scenario."); setView("review");}} /></div>
          {view !== "data" && <>
            <section className="summary-grid" aria-label="Current day summary"><div className={`summary-card ${healthy ? "success" : "danger"}`}><span><Route size={17}/>Route status</span><strong>{healthy ? "Route available" : "Route blocked"}</strong><small>{healthy ? `${route?.path.length} waypoints · destination #${day.target_id}` : "No connected path to the destination"}</small></div><div className="summary-card"><span><Boxes size={17}/>Cargo loaded</span><strong>{fmt(load?.total_weight)}<em> / {fmt(simulation.meta.capacity)} kg</em></strong><small>{day.day === 7 ? "Evacuation day · no new cargo" : !healthy ? "Loading suspended for this trip" : `${load?.selected_ids.length} crates selected · ${fmt(load?.total_value)} value`}</small></div><div className="summary-card"><span><Flag size={17}/>Rescue schedule</span><strong>{schedule?.count}<em> windows</em></strong><small>{fmt(schedule?.total_value)} total rescue value</small></div><div className={`summary-card ${day.blocked_road_nos.length ? "warning" : ""}`}><span><TriangleAlert size={17}/>Road closures</span><strong>{day.blocked_road_nos.length}<em> / {simulation.network.roads.length} roads</em></strong><small>{day.blocked_road_nos.length ? "Red dashed links on the map" : "All roads open for this day"}</small></div></section>
            <section className="day-controller" aria-label="Campaign day"><div className="day-heading"><span className="section-kicker">SEVEN-DAY CAMPAIGN</span><div><button className="play-button" onClick={togglePlay} aria-label={playing ? "Pause campaign" : "Play campaign"}>{playing ? <Pause size={15}/> : <Play size={15}/>} {playing ? "Pause" : "Play"}</button><label>Speed<select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select></label></div></div><div className="campaign-days">{simulation.campaign_days.map((d, i) => <button key={d.day} aria-pressed={dayIndex === i} className={`${dayIndex === i ? "active" : ""} ${d.module_b[key].reachable ? "" : "blocked"}`} onClick={() => {setDayIndex(i); setPlaying(false);}}><span>Day {d.day}<i/></span><strong>{d.event}</strong><small>{d.module_b[key].reachable ? "Route open" : "Route blocked"}</small></button>)}</div></section>
            <div className="results-toolbar"><div><h2>{view === "overview" ? "Mission map" : "Plan explorer"}</h2><span>{simulation.meta.scenario_name} <i/> {simulation.meta.custom_inputs ? "Custom inputs" : `Sector ${simulation.meta.case_id}`} <i/> Day {day.day}</span></div><div className="segment-tabs" role="group" aria-label="Algorithm comparison mode">{(["optimal", "baseline", "diff"] as const).map(m => <button key={m} className={mode === m ? "active" : ""} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "optimal" ? "Optimized" : m === "baseline" ? "Baseline" : "Compare"}</button>)}</div></div>
            <div ref={mapStage} className={`visual-workspace ${expanded ? "map-expanded" : ""}`} role={expanded ? "dialog" : undefined} aria-modal={expanded ? true : undefined} aria-label={expanded ? "Expanded mission map" : undefined}>
              <section className="scene-card" aria-label="Interactive 3D relief network"><div className="scene-toolbar"><div className="camera-buttons">{["Overview", "Depot", "Follow convoy", "Top view"].map((name, i) => <button key={name} className={camera === i + 1 ? "active" : ""} onClick={() => setCamera(i + 1)} title={`${name} · key ${i + 1}`}>{name}</button>)}</div>{expanded && <div className="expanded-map-controls"><label><span>Campaign day</span><select aria-label="Campaign day in expanded map" value={dayIndex} onChange={e => {setDayIndex(Number(e.target.value)); setPlaying(false);}}>{simulation.campaign_days.map((d,i) => <option key={d.day} value={i}>Day {d.day} · {d.event}</option>)}</select></label><button className="play-button" onClick={togglePlay}>{playing ? <Pause size={16}/> : <Play size={16}/>} {playing ? "Pause" : "Play"}</button></div>}<button aria-label="Reset camera" title="Reset camera" onClick={() => {setCamera(1); setCameraReset(n => n + 1);}}><RotateCcw size={16}/></button><button aria-label={expanded ? "Restore map size" : "Expand map"} title={expanded ? "Exit expanded map (Esc)" : "Expand map"} onClick={() => setExpanded(e => !e)}>{expanded ? <><X size={18}/><span>Exit large view</span></> : <><Maximize2 size={18}/><span>Expand map</span></>}</button></div>
                <div className="scene-canvas"><SceneBoundary key={simulation.meta.case_id}><World simulation={simulation} day={day} mode={mode} camera={camera} cameraReset={cameraReset} playing={playing} speed={speed} selected={selected} onSelect={onSelect} onMetrics={onMetrics} quality={quality} roadDetail={roadDetail} showLabels={showLabels}/></SceneBoundary><div className={`scene-state ${healthy ? "success" : "danger"}`}><span className="status-dot"/>{healthy ? "Destination reachable" : "Mission on hold · no route"}</div>{selected !== null && <div className="node-popover"><MapPin size={16}/><div><b>Location #{selected} · {({D:"Depot", H:"Hospital", S:"Shelter", J:"Junction"} as const)[location?.type ?? "J"]}</b><span>Risk penalty: {location?.penalty ?? "—"} · {route?.reachable_nodes.includes(selected) ? "Reachable" : "Unreachable"}{selected === day.target_id ? " · Today’s destination" : ""}</span></div><button aria-label="Clear selected location" onClick={() => setSelected(null)}><X size={15}/></button></div>}</div>
                <div className="scene-legend"><span><i className="legend-line available"/>Open road</span><span><i className="legend-line closed"/>Closed road</span><span><i className="legend-line optimized"/>Optimized route</span>{mode !== "optimal" && <span><i className="legend-line baseline"/>Baseline route</span>}<span><i className="legend-node"/>Hospital</span><span><i className="legend-node shelter"/>Shelter</span></div><div className="map-display-controls"><label>Roads<select aria-label="Road visibility" value={roadDetail} onChange={e => setRoadDetail(e.target.value as "context" | "all")}><option value="context">Route context</option><option value="all">All roads</option></select></label><label className="map-label-toggle"><input type="checkbox" checked={showLabels} onChange={e => setShowLabels(e.target.checked)}/>Location labels</label><span>{roadDetail === "context" ? "Roads near the route and selected location. All roads still count in the plan." : "Complete road network. Switch to Route context to reduce overlap."}</span></div><div className="scene-footnote"><span>Drag to orbit · Scroll to zoom · Right-drag to pan<br/>Illustrative terrain; actual network and solver decisions.</span><select aria-label="Rendering quality" value={quality} onChange={e => setQuality(e.target.value as typeof quality)}><option value="auto">Auto quality</option><option value="low">Low quality</option><option value="high">High quality</option></select></div>
              </section>
              <aside className="plan-inspector">{view === "overview" ? <><div className={`day-brief ${healthy ? "" : "danger"}`}><span className="section-kicker">DAY {day.day} BRIEFING</span><h3>{day.event}</h3><p>{!healthy ? "The destination cannot be reached with today’s road closures. No cargo is loaded for this trip. Rescue scheduling still runs independently." : day.day === 7 ? "Today’s plan is evacuation. The route remains available, with no new cargo loaded." : `The ${mode === "baseline" ? "baseline" : "optimized"} plan connects the depot to location #${day.target_id}. Supplies and rescue windows are selected for today’s conditions.`}</p></div><div className="plan-route"><span className="section-kicker">TODAY’S JOURNEY</span><div className="journey-stop"><i/><div><b>Command depot</b><span>Location #0 · departure</span></div></div><div className={`journey-connection ${healthy ? "" : "danger"}`}>{healthy ? `${fmt(route?.travel_minutes)} min travel + ${fmt(route?.penalty_cost)} risk penalty` : "Connection unavailable"}</div><div className="journey-stop destination"><i/><div><b>Relief destination</b><span>Location #{day.target_id}</span></div></div></div><div className="next-action"><strong>What would you like to do?</strong><button onClick={() => navigate("data")}><SlidersHorizontal size={17}/><span>Change scenario inputs<small>Edit capacity, supplies or roads</small></span><ChevronRight size={16}/></button><button onClick={() => navigate("review")}><Layers3 size={17}/><span>Inspect the chosen plan<small>View cargo, routes and schedules</small></span><ChevronRight size={16}/></button></div></> : <><div className="inspector-tabs"><button className={inspector === "logistics" ? "active" : ""} onClick={() => setInspector("logistics")}><Boxes size={15}/>Supplies & schedule</button><button className={inspector === "recon" ? "active" : ""} onClick={() => setInspector("recon")}><Radio size={15}/>Routes & systems</button></div><p className="inspector-explanation">{mode === "diff" ? "Optimized results are shown with baseline differences." : mode === "baseline" ? "Baseline uses simpler comparison algorithms." : "Optimized results use the exact decision algorithms."} To change inputs, use Edit scenario data.</p><div className="inspector-results">{inspector === "logistics" ? <LogisticsPanel key={simulation.meta.case_id + day.day} simulation={simulation} day={day} mode={mode}/> : <ReconPanel key={simulation.meta.case_id + day.day} simulation={simulation} day={day} mode={mode} selected={selected} onSelect={onSelect}/>}</div></>}</aside>
            </div>
          </>}
        </>}
        {!simulation && !busy && <div className="empty-state">No plan loaded. Retry the connection above to open the dashboard.</div>}
        <footer className="dashboard-footer"><span><ShieldCheck size={14}/>Decisions calculated by A · B · C · E · G solvers</span><span>Simulation workspace · illustrative 3D terrain</span></footer>
      </div>
    </div>
    {help && <HowToUse source={source} onClose={() => setHelp(false)} onNavigate={navigate}/>}
    {benchmarks && <BenchmarksModal onClose={closeBenchmarks}/>}
  </main>;
}
