import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Radio, SkipForward } from "lucide-react";
import { CAST, missionDialogue } from "../story/dialogueEngine";
import { Portrait } from "./Portrait";
import type { Day, Mode, Simulation } from "../types";
import { soundEngine } from "../audio/soundEngine";
export function Dialogue({
  simulation,
  day,
  mode,
  voice,
}: {
  simulation: Simulation;
  day: Day;
  mode: Mode;
  voice: boolean;
}) {
  const lines = useMemo(
    () => missionDialogue(simulation, day, mode),
    [simulation, day, mode],
  );
  const [index, setIndex] = useState(0),
    [count, setCount] = useState(0),
    [auto, setAuto] = useState(false);
  const current = lines[Math.min(index, lines.length - 1)];
  useEffect(() => {
    setIndex(0);
  }, [lines]);
  useEffect(() => {
    setCount(0);
    soundEngine.playRadioBeep();
    const interval = setInterval(
      () => setCount((c) => Math.min(c + 3, current.text.length)),
      24,
    );
    if (voice && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(current.text);
      utterance.rate = 1.02;
      utterance.pitch = current.character.rank <= 2 ? 0.85 : 1;
      window.speechSynthesis.speak(utterance);
    }
    return () => {
      clearInterval(interval);
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, [current, voice]);
  useEffect(() => {
    if (!auto || count < current.text.length || index >= lines.length - 1)
      return;
    const timer = setTimeout(() => setIndex((i) => i + 1), 2400);
    return () => clearTimeout(timer);
  }, [auto, count, current, index, lines.length]);
  return (
    <section
      className="comms panel"
      aria-label="Tactical storyline and character communications"
    >
      <div className="comms-top">
        <span>
          <Radio size={13} /> COMMAND CHANNEL <b>01</b>
        </span>
        <div className="cast-roster">
          {CAST.map((c) => (
            <button
              key={c.id}
              title={`${c.rank}. ${c.title} ${c.name}`}
              className={c.id === current.character.id ? "active" : ""}
              onClick={() => {
                const next = lines.findIndex((l) => l.character.id === c.id);
                setIndex(Math.max(0, next));
                soundEngine.playClick();
              }}
            >
              {String(c.rank).padStart(2, "0")}
              <span>{c.initials}</span>
            </button>
          ))}
        </div>
        <span className="secure">● ENCRYPTED</span>
      </div>
      <div className="comms-body">
        <Portrait character={current.character} emotion={current.emotion} />
        <div className="comms-text">
          <div className="speaker">
            <span style={{ color: current.character.color }}>
              {current.character.title}
            </span>
            <b className={`emotion ${current.emotion.toLowerCase()}`}>
              {current.emotion}
            </b>
          </div>
          <h3>{current.character.name}</h3>
          <p aria-live="polite">
            {current.text.slice(0, count)}
            <i className="type-cursor" />
          </p>
        </div>
        <div className="dialogue-controls">
          <span>
            {current.tag} / {index + 1} OF {lines.length}
          </span>
          <button
            onClick={() => {
              if (count < current.text.length) setCount(current.text.length);
              else setIndex((i) => (i + 1) % lines.length);
              soundEngine.playClick();
            }}
          >
            NEXT LINE <ChevronRight size={13} />
          </button>
          <button
            className={auto ? "active" : ""}
            onClick={() => setAuto((a) => !a)}
          >
            <SkipForward size={12} /> AUTO {auto ? "ON" : "OFF"}
          </button>
        </div>
      </div>
    </section>
  );
}
