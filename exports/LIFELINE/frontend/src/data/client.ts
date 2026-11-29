import type { Benchmarks, CaseMeta, OfflineBundle, Simulation } from "../types";
const API = import.meta.env.VITE_API_URL ?? "";
let offline: Promise<OfflineBundle> | undefined;
export const offlineBundle = () =>
  (offline ??= fetch(`${import.meta.env.BASE_URL}fallback_cases.json`).then(
    (r) => {
      if (!r.ok)
        throw new Error(
          "Offline bundle missing. Run python -m api.server --export-fallback.",
        );
      return r.json();
    },
  ));
async function request<T>(path: string, timeout: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(`${API}/api/${path}`, {
      signal: controller.signal,
    });
    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({ detail: response.statusText }));
      throw new Error(error.detail ?? response.statusText);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
export async function fetchCases(): Promise<{
  cases: CaseMeta[];
  source: "live" | "offline";
}> {
  try {
    const data = await request<{ cases: CaseMeta[] }>("cases", 30000);
    return { ...data, source: "live" };
  } catch {
    const data = await offlineBundle();
    return { cases: data.cases, source: "offline" };
  }
}
export async function fetchSimulation(
  id: string,
  source: "live" | "offline",
): Promise<{ simulation: Simulation; source: "live" | "offline" }> {
  if (source === "live") {
    try {
      return {
        simulation: await request<Simulation>(
          `simulate/${encodeURIComponent(id)}`,
          180000,
        ),
        source: "live",
      };
    } catch (error) {
      const bundle = await offlineBundle();
      if (bundle.simulations[id])
        return { simulation: bundle.simulations[id], source: "offline" };
      throw error;
    }
  }
  const bundle = await offlineBundle();
  if (!bundle.simulations[id])
    throw new Error(
      `${id} needs the Python API. Offline snapshots are available for ${bundle.showcase_ids.join(", ")}.`,
    );
  return { simulation: bundle.simulations[id], source: "offline" };
}
export async function fetchBenchmarks(): Promise<Benchmarks> {
  try {
    return await request<Benchmarks>("benchmarks", 2000);
  } catch {
    return (await offlineBundle()).benchmarks;
  }
}

export interface ScenarioEdits {
  capacity: number;
  crates: { crate_id: number; weight: number; value: number }[];
  roads: { road_no: number; minutes: number }[];
}
export async function runCustomSimulation(id: string, edits: ScenarioEdits): Promise<Simulation> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  try {
    const response = await fetch(`${API}/api/simulate/${encodeURIComponent(id)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(edits), signal: controller.signal,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(typeof error.detail === "string" ? error.detail : "Please use whole numbers within the input limits.");
    }
    return await response.json();
  } catch (error) {
    if (error instanceof TypeError) throw new Error("Cannot reach the Python API. Start ./start_ui.sh to calculate edited inputs. Your draft is still here.");
    throw error;
  } finally { clearTimeout(timer); }
}
