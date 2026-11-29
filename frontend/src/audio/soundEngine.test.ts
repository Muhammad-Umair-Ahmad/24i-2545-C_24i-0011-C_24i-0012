import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function parameter() {
  return { value: 0, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
}
function gain() { return { gain: parameter(), connect: vi.fn(), disconnect: vi.fn() }; }
function oscillator() { return { type: "sine", frequency: parameter(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null }; }
let context: FakeAudioContext;
class FakeAudioContext {
  currentTime = 0;
  state = "running";
  destination = {};
  gains: ReturnType<typeof gain>[] = [];
  oscillators: ReturnType<typeof oscillator>[] = [];
  close = vi.fn(async () => { this.state = "closed"; });
  resume = vi.fn(async () => { this.state = "running"; });
  constructor() { context = this; }
  createGain() { const node = gain(); this.gains.push(node); return node; }
  createOscillator() { const node = oscillator(); this.oscillators.push(node); return node; }
  createDynamicsCompressor() { return { threshold:parameter(), ratio:parameter(), connect:vi.fn() }; }
  createBiquadFilter() { return { type:"lowpass", frequency:parameter(), Q:parameter(), connect:vi.fn() }; }
}
beforeEach(() => { vi.useFakeTimers(); vi.resetModules(); vi.stubGlobal("AudioContext", FakeAudioContext); });
afterEach(async () => { const { soundEngine } = await import("./soundEngine"); soundEngine.dispose(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("mission soundtrack lifecycle", () => {
  it("plays a melody even when the campaign is paused", async () => {
    const { soundEngine } = await import("./soundEngine");
    soundEngine.adapt(1, false, false);
    await soundEngine.unlock();
    const initialVoices = context.oscillators.length;
    soundEngine.setMuted(false);
    vi.advanceTimersByTime(100);
    expect(context.oscillators.length).toBeGreaterThan(initialVoices);
    expect(context.oscillators.at(-1)?.start).toHaveBeenCalled();
  });
  it("does not schedule more melody notes while muted", async () => {
    const { soundEngine } = await import("./soundEngine");
    await soundEngine.unlock();
    const initialVoices = context.oscillators.length;
    vi.advanceTimersByTime(2000);
    expect(context.oscillators).toHaveLength(initialVoices);
  });
  it("keeps music volume and interface effects independent", async () => {
    const { soundEngine } = await import("./soundEngine");
    await soundEngine.unlock();
    soundEngine.setVolume(0);
    expect(context.gains[1].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.15);
    const initialVoices = context.oscillators.length;
    soundEngine.playClick();
    expect(context.oscillators.length).toBe(initialVoices + 1);
    soundEngine.setEffects(false);
    soundEngine.playClick();
    expect(context.oscillators.length).toBe(initialVoices + 1);
    soundEngine.setMuted(false);
    vi.advanceTimersByTime(100);
    expect(context.oscillators.length).toBeGreaterThan(initialVoices + 1);
  });
  it("closes the audio context and scheduler on teardown and can restart", async () => {
    const { soundEngine } = await import("./soundEngine");
    await soundEngine.unlock();
    const oldContext = context;
    expect(vi.getTimerCount()).toBe(1);
    soundEngine.dispose();
    expect(oldContext.close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    await soundEngine.unlock();
    expect(context).not.toBe(oldContext);
    expect(vi.getTimerCount()).toBe(1);
  });
});
