export type Mode = "optimal" | "baseline" | "diff";
export type Emotion = "CALM" | "ALERT" | "CRITICAL" | "TRIUMPH";
export interface CaseMeta {
  case_id: string;
  case_no: number;
  tier: "S" | "M" | "L" | "X";
  scenario: number;
  scenario_name: string;
  capacity: number;
  target_0: number;
  target_1: number;
  target_2: number;
  edit_bound: number;
  trap_label: string | null;
  tier_s_verified?: boolean | null;
  custom_inputs?: boolean;
  dataset_sha256?: string;
  dataset_version?: string;
  verified_claim_fields?: string[];
}
export interface Location {
  loc_id: number;
  type: "D" | "S" | "H" | "J";
  penalty: number;
}
export interface Road {
  road_no: number;
  u: number;
  v: number;
  minutes: number;
  cable: number;
}
export interface Measurement {
  time_ms: number;
  ops: number;
  counters: Record<string, number>;
}
export interface LoadResult extends Measurement {
  selected_ids: number[];
  total_weight: number;
  total_value: number;
}
export interface RouteResult extends Measurement {
  reachable: boolean;
  reachable_nodes: number[];
  path: number[];
  total_cost: number | null;
  travel_minutes: number | null;
  penalty_cost: number | null;
  fewest_path: number[];
}
export interface WindowResult extends Measurement {
  selected_ids: number[];
  total_value: number;
  count: number;
}
export interface Crate {
  crate_id: number;
  cat: number;
  weight: number;
  base_value: number;
  effective_value: number;
  expiry: number;
  serial: number;
}
export interface RescueWindow {
  window_id: number;
  start: number;
  finish: number;
  value: number;
  unavailable: boolean;
}
export interface Day {
  day: number;
  event: string;
  target_id: number;
  blocked_road_nos: number[];
  trip_made: boolean;
  route_reachable: boolean;
  loading_allowed: boolean;
  mission_status: string;
  effective_locations: Location[];
  effective_roads: Road[];
  module_a: { crates: Crate[]; optimal: LoadResult; baseline: LoadResult };
  module_b: { optimal: RouteResult; baseline: RouteResult };
  module_c: {
    windows: RescueWindow[];
    optimal: WindowResult;
    baseline: WindowResult;
  };
  checks: Record<string, boolean>;
  difference: {
    cargo_value_gain: number;
    rescue_value_gain: number;
    route_cost_saved: number | null;
    matrix_cost_saved: number;
    drum_value_gain: number;
  };
}
export type MatrixTree = number | [MatrixTree, MatrixTree];
export interface Simulation {
  schema_version: string;
  meta: CaseMeta;
  network: {
    locations: Location[];
    roads: Road[];
    waves: { wave_no: number; road_no: number }[];
  };
  campaign_days: Day[];
  subsystems: {
    module_e: {
      log_preview: string;
      log_length: number;
      patterns: {
        pattern_no: number;
        pattern: string;
        count: number;
        match_indices: number[];
      }[];
      report_a: string;
      report_b: string;
      edit_distance: number;
      within_bound: boolean;
      edit_script: { op: "KEEP" | "INS" | "DEL" | "REP"; symbol: string }[];
      original_bits: number;
      compressed_bits: number;
      headers_included: boolean;
      codebook: Record<string, string>;
    };
    module_g: {
      pipeline_dims: number[];
      optimal_parenthesization: string;
      optimal_tree: MatrixTree;
      optimal_scalar_muls: number;
      naive_scalar_muls: number;
      drum_length: number;
      drum_prices: { length: number; price: number }[];
      optimal_cuts: number[];
      max_drum_price: number;
      baseline_cuts: number[];
      baseline_drum_price: number;
    };
  };
}
export interface Benchmarks {
  run_count: number;
  runs: {
    module: string;
    experiment: string;
    algorithm: string;
    size: number;
    time_s: number;
    time_iqr_s: number;
    ops: number;
    mem_bytes: number;
    status: string;
  }[];
  growth_fits: {
    experiment: string;
    algorithm: string;
    slope: number;
    ci_low: number;
    ci_high: number;
    r_squared: number;
    mean_relative_error: number;
  }[];
  fault_injection: {
    mutation: string;
    test: string;
    detected: boolean;
    returncode: number;
  }[];
}
export interface OfflineBundle {
  cases: CaseMeta[];
  showcase_ids: string[];
  simulations: Record<string, Simulation>;
  benchmarks: Benchmarks;
}
export type Position = [number, number, number];
export const SCENARIOS = [
  "Delta Flood",
  "Mountain Earthquake",
  "Coastal Cyclone",
  "Urban Flash Flood",
  "Landslide Corridor",
  "Outbreak Camp",
];
export const CATEGORIES = ["FOOD", "WATER", "MEDICINE", "TOOLS", "RARE"];
export const fmt = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("en-US").format(n);
