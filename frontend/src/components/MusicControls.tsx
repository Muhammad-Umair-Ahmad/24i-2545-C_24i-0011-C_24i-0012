import { useEffect, useRef, useState } from "react";
import { AudioLines, Check, Music2, Pause, Play, X } from "lucide-react";
import { soundEngine, type MusicStyle } from "../audio/soundEngine";
function preferences(): { volume: number; style: MusicStyle; effects: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem("lifeline-music") ?? "null");
    return { volume: typeof saved?.volume === "number" && Number.isFinite(saved.volume) ? Math.min(1, Math.max(0, saved.volume)) : 0.35, style: ["ambient", "cinematic", "focus"].includes(saved?.style) ? saved.style : "ambient", effects: typeof saved?.effects === "boolean" ? saved.effects : true };
  } catch { return { volume: 0.35, style: "ambient", effects: true }; }
}
const styles = [{ id: "ambient", title: "Ambient", description: "Warm chords & a gentle melody" }, { id: "cinematic", title: "Cinematic", description: "A moving score with convoy rhythm" }, { id: "focus", title: "Focus", description: "A soft, steady working soundtrack" }] as const;
export function MusicControls() {
  const [settings, setSettings] = useState(preferences);
  const [enabled, setEnabled] = useState(false), [opening, setOpening] = useState(false);
  const [open, setOpen] = useState(false), [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    soundEngine.setVolume(settings.volume); soundEngine.setStyle(settings.style); soundEngine.setEffects(settings.effects);
    try { localStorage.setItem("lifeline-music", JSON.stringify(settings)); } catch { /* Preferences remain usable without storage. */ }
  }, [settings]);
  useEffect(() => {
    soundEngine.setMuted(!enabled || document.hidden);
    const visibility = () => soundEngine.setMuted(!enabled || document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => {document.removeEventListener("visibilitychange", visibility); soundEngine.setMuted(true);};
  }, [enabled]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") {setOpen(false); trigger.current?.focus();} };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => {document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape);};
  }, [open]);
  useEffect(() => () => soundEngine.dispose(), []);
  async function toggle() {
    if (enabled) {setEnabled(false); return;}
    setOpening(true); setError("");
    try { await soundEngine.unlock(); setEnabled(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Audio is unavailable in this browser."); }
    finally { setOpening(false); }
  }
  return <div className="music-control" ref={root}>
    <button ref={trigger} className={`music-trigger ${enabled ? "is-playing" : ""}`} aria-expanded={open} aria-controls="music-settings" onClick={() => setOpen(o => !o)}><Music2 size={18}/><span>Music <b>{enabled ? "on" : "off"}</b></span>{enabled && <span className="music-equalizer" aria-hidden="true"><i/><i/><i/></span>}</button>
    {open && <section className="music-panel" id="music-settings" aria-label="Music settings"><header><div><AudioLines size={20}/><strong>Mission soundtrack</strong></div><button aria-label="Close music settings" onClick={() => {setOpen(false); trigger.current?.focus();}}><X size={18}/></button></header><p>An original instrumental score for your workspace. Plays independently of the campaign.</p><button className="music-play" disabled={opening} onClick={() => void toggle()}>{enabled ? <Pause size={18}/> : <Play size={18}/>} {opening ? "Starting audio…" : enabled ? "Pause music & sound" : "Enable music & sound"}</button><label className="music-volume"><span>Music volume <b>{Math.round(settings.volume * 100)}%</b></span><input type="range" min={0} max={1} step={0.01} value={settings.volume} aria-label="Music volume" onChange={e => setSettings(s => ({...s, volume:Number(e.target.value)}))}/></label><span className="music-section-label">CHOOSE YOUR SOUND</span><div className="music-styles">{styles.map(style => <button key={style.id} aria-pressed={settings.style === style.id} className={settings.style === style.id ? "active" : ""} onClick={() => setSettings(s => ({...s, style:style.id}))}><span><b>{style.title}</b><small>{style.description}</small></span>{settings.style === style.id && <Check size={17}/>}</button>)}</div><label className="effects-toggle"><span>Interface sound effects<small>Clicks, radio signals & notifications</small></span><input type="checkbox" checked={settings.effects} onChange={e => setSettings(s => ({...s, effects:e.target.checked}))}/></label>{error && <p role="alert" className="danger-text">{error}</p>}<footer>Starts when you enable it · Pauses in background tabs</footer></section>}
  </div>;
}
