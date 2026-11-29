import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Boxes, Check, CircleHelp, Download, Layers3, Map, Music2, SlidersHorizontal, X } from "lucide-react";

type Destination = "overview" | "data" | "review";
const topics = [
  { title: "Start with a mission", short: "Get oriented", icon: Map },
  { title: "Change your scenario data", short: "Edit inputs", icon: SlidersHorizontal },
  { title: "Understand the calculated plan", short: "Read results", icon: Layers3 },
  { title: "Explore the 3D map", short: "Use the map", icon: Map },
  { title: "Turn on music & sound", short: "Music & sound", icon: Music2 },
  { title: "Save, reset & troubleshoot", short: "Save & reset", icon: Download },
];
export function HowToUse({ source, onClose, onNavigate }: {
  source: "live" | "offline";
  onClose: () => void;
  onNavigate: (view: Destination) => void;
}) {
  const [step, setStep] = useState(0);
  const dialog = useRef<HTMLElement>(null), content = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLButtonElement>('button[aria-label="Close usage guide"]')?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {event.preventDefault(); close.current(); return;}
      if (event.key !== "Tab") return;
      const nodes = dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],[tabindex="0"]');
      if (!nodes?.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last.focus();}
      else if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first.focus();}
    };
    document.addEventListener("keydown", key);
    return () => {document.removeEventListener("keydown", key); document.body.style.overflow = previousOverflow; previousFocus?.focus();};
  }, []);
  useEffect(() => { if (content.current) content.current.scrollTop = 0; }, [step]);
  function go(view: Destination) {onClose(); onNavigate(view);}
  const TopicIcon = topics[step].icon;
  return <div className="usage-backdrop" onClick={onClose}>
    <section className="usage-guide" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="usage-title" aria-describedby="usage-description" onClick={e => e.stopPropagation()}>
      <header className="usage-header"><div><span><CircleHelp size={18}/>YOUR DASHBOARD GUIDE</span><h2 id="usage-title">How to use this dashboard</h2><p id="usage-description">Follow the steps, or jump straight to the control you need.</p></div><button aria-label="Close usage guide" onClick={onClose}><X size={22}/></button></header>
      <div className="usage-layout"><nav className="usage-topics" aria-label="Guide topics">{topics.map((topic, index) => <button key={topic.short} className={step === index ? "active" : ""} aria-current={step === index ? "step" : undefined} onClick={() => setStep(index)}><span>{index + 1}</span><topic.icon size={18}/><b>{topic.short}</b></button>)}</nav>
        <div className="usage-content" ref={content} tabIndex={0} aria-label="Selected guide topic">
          <div className="usage-topic-title"><TopicIcon size={25}/><div><span>STEP {step + 1} OF {topics.length}</span><h3>{topics[step].title}</h3></div></div>
          {step === 0 && <>
            <p>This dashboard simulates a seven-day relief operation. It calculates which supplies to load, which route to take, and which rescue windows to choose.</p>
            <ol><li>Open <b>Mission overview</b> and choose an <b>Active scenario</b> from the menu at the top.</li><li>Read the four summary cards: route status, cargo loaded, rescue schedule, and road closures.</li><li>Click a <b>Day 1–7</b> card to see that day’s conditions and decisions. The briefing beside the map explains what changed.</li><li>Press <b>Play</b> to advance through days and animate the convoy. Use <b>Speed</b> to adjust playback.</li></ol>
            <div className="usage-callout"><Boxes size={20}/><span><b>Play is a simulation.</b> It does not dispatch a real vehicle or write changes to the workbook. Day 7 is evacuation, so no new cargo is loaded.</span></div>
            <button className="primary-button" onClick={() => go("overview")}>Open mission overview <ArrowRight size={17}/></button>
          </>}
          {step === 1 && <>
            <p>Use <b>Edit scenario data</b> to change the inputs. The cargo and route rows in Review results display the solver’s decisions; they are not input fields.</p>
            <ol><li>Change <b>Truck capacity</b> to set the maximum weight for each trip.</li><li>Under <b>Relief crates</b>, edit a crate’s weight or base value. Search by ID or category and use Next/Previous for more rows.</li><li>Under <b>Road travel times</b>, edit travel minutes for an existing road. Road closures follow the selected day automatically.</li><li>Click <b>Apply & recalculate</b>. The dashboard calculates all seven days, then opens Review results with a custom-scenario label.</li></ol>
            <div className="usage-example"><b>Try this</b><p>Reduce truck capacity, apply the change, and inspect Day 1. Compare the new loaded weight and selected crates with the original plan. The solver can choose fewer or different crates to stay within capacity.</p></div>
            <div className={`usage-callout ${source === "offline" ? "warning" : ""}`}><SlidersHorizontal size={20}/><span>{source === "live" ? "The Python API is connected, so edited inputs can be recalculated." : <>You’re viewing a saved snapshot. Edited calculations need the local Python API. Start <code>./start_ui.sh</code> from the project root, then try Apply & recalculate.</>} Use positive whole numbers. Invalid or oversized inputs show an error and keep your draft.</span></div>
            <button className="primary-button" onClick={() => go("data")}>Open scenario editor <ArrowRight size={17}/></button>
          </>}
          {step === 2 && <>
            <p>Open <b>Review results</b>, select a day, then choose the comparison mode above the map.</p>
            <dl className="usage-definitions"><div><dt>Optimized</dt><dd>The plan calculated by the exact decision algorithms.</dd></div><div><dt>Baseline</dt><dd>A plan from simpler comparison algorithms. It helps show the effect of the optimized approach.</dd></div><div><dt>Compare</dt><dd>Optimized results with baseline differences. Both route lines appear on the map when available.</dd></div></dl>
            <ul><li><b>Supplies & schedule:</b> selected crates, loaded weight, cargo value, and compatible rescue windows. Click a crate or window for more details.</li><li><b>Routes & systems:</b> the route, travel minutes, risk penalty, and reachable locations. Click a route waypoint to select it on the map.</li><li><b>Signals / Systems:</b> radio pattern matching, edit scripts, compression, matrix order, and drum cuts.</li></ul>
            <div className="usage-callout"><Layers3 size={20}/><span><b>Total route cost = travel minutes + risk penalties.</b> A blocked route suspends cargo loading for that trip. Rescue scheduling still runs independently.</span></div>
            <button className="primary-button" onClick={() => go("review")}>Open results <ArrowRight size={17}/></button>
          </>}
          {step === 3 && <>
            <p>The 3D map shows the network and calculated routes. The terrain is illustrative; roads, closures, and decisions come from the scenario data.</p>
            <dl className="usage-definitions"><div><dt>Move around</dt><dd>Drag to rotate, scroll to zoom, and right-drag to pan.</dd></div><div><dt>Inspect a place</dt><dd>Click a location to see its type, risk penalty, and reachability. The depot is the starting point; the destination is today’s target.</dd></div><div><dt>Change camera</dt><dd>Choose Overview, Depot, Follow convoy, or Top view. Keyboard keys 1–4 select these presets outside text/input fields.</dd></div><div><dt>Make it larger</dt><dd>Click Expand map. Day selection and Play remain available. Click Exit large view or press Escape to return.</dd></div><div><dt>Reset or speed up</dt><dd>Use Reset camera after moving the view. Choose Low quality below the map if rendering feels slow. Use Route context to see the roads near the current path, or All roads to inspect the complete network. Turn off Location labels to clear the annotations.</dd></div></dl>
            <div className="usage-color-key"><span><i className="legend-line optimized"/>Mint: optimized route</span><span><i className="legend-line baseline"/>Amber dashed: baseline route</span><span><i className="legend-line closed"/>Red dashed: closed road</span><span><i className="legend-node"/>Blue building: hospital</span><span><i className="legend-node shelter"/>Amber tent: shelter</span></div>
          </>}
          {step === 4 && <>
            <p>Music is off until you enable it. It can play while you inspect inputs and results, independently of campaign playback.</p>
            <ol><li>Close this guide and click <b>Music off</b> in the dashboard header.</li><li>Click <b>Enable music & sound</b>.</li><li>Choose <b>Ambient</b> for a gentle melody, <b>Cinematic</b> for a score with convoy rhythm, or <b>Focus</b> for a steady working soundtrack.</li><li>Move <b>Music volume</b> to adjust the soundtrack. Toggle <b>Interface sound effects</b> separately for clicks and radio signals.</li><li>Use <b>Pause music & sound</b> to mute everything.</li></ol>
            <div className="usage-callout"><Music2 size={20}/><span>Audio pauses when this browser tab is in the background. Style, volume, and effects preferences are remembered locally. A new visit still needs an enable click.</span></div>
          </>}
          {step === 5 && <>
            <dl className="usage-definitions"><div><dt>Export results</dt><dd>Downloads the currently applied plan as a JSON file, including custom inputs reflected in that plan. Unapplied draft edits are not included. This is an export, not a reloadable dashboard save.</dd></div><div><dt>Reset draft</dt><dd>In the editor, discards changes you have not applied and returns to the current plan’s inputs.</dd></div><div><dt>Restore original inputs</dt><dd>After a custom run, use the banner action to reload the original case and recalculate/display its original plan.</dd></div><div><dt>Switch scenario or refresh</dt><dd>Changing dashboard views keeps your draft. Choosing another scenario clears it. Custom scenario changes are session-only and are lost on page reload; the workbook is never overwritten.</dd></div><div><dt>Saved snapshot</dt><dd>Saved results are available when the API is offline. Some sectors require the API; edited inputs always need it.</dd></div><div><dt>Recalculation fails</dt><dd>Read the error, check the input limits and local API connection, then try again. A failed calculation keeps the editor draft.</dd></div></dl>
            <div className="usage-callout"><Check size={20}/><span>For a first walkthrough: choose Day 1, edit truck capacity, apply it, inspect the chosen crates, then switch to Compare and explore another day.</span></div>
          </>}
        </div>
      </div>
      <footer className="usage-footer"><span aria-live="polite">{step + 1} / {topics.length} · {topics[step].short}</span><button className="secondary-button" disabled={step === 0} onClick={() => setStep(s => s - 1)}><ArrowLeft size={16}/>Back</button>{step < topics.length - 1 ? <button className="primary-button" onClick={() => setStep(s => s + 1)}>Next <ArrowRight size={16}/></button> : <button className="primary-button" onClick={onClose}>Got it <Check size={17}/></button>}</footer>
    </section>
  </div>;
}
