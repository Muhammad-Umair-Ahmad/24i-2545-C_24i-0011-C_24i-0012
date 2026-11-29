import type { Day, Emotion, Mode, Simulation } from "../types";
export interface Character {
  id: string;
  rank: number;
  title: string;
  name: string;
  role: string;
  color: string;
  initials: string;
}
export const CAST: Character[] = [
  {
    id: "umair",
    rank: 1,
    title: "SUPREME COMMANDER",
    name: "Muhammad Umair Ahmad",
    role: "THEATRE COMMANDER",
    color: "#d5c599",
    initials: "UA",
  },
  {
    id: "khadija",
    rank: 2,
    title: "DEPUTY COMMANDER",
    name: "Khadija Usman",
    role: "LOGISTICS & SCHEDULING · A / C",
    color: "#8fceba",
    initials: "KU",
  },
  {
    id: "najam",
    rank: 3,
    title: "MAJOR",
    name: "Najam ul Saqib",
    role: "TACTICAL RECON & CONVOY · B",
    color: "#83b9d7",
    initials: "NS",
  },
  {
    id: "zoya",
    rank: 4,
    title: "CAPTAIN",
    name: "Zoya Farooq",
    role: "SIGNALS & INTELLIGENCE · E",
    color: "#a49acb",
    initials: "ZF",
  },
  {
    id: "bilal",
    rank: 5,
    title: "LIEUTENANT",
    name: "Bilal Raza",
    role: "SYSTEMS ENGINEERING · G",
    color: "#bdad87",
    initials: "BR",
  },
];
export interface DialogueLine {
  character: Character;
  emotion: Emotion;
  text: string;
  tag: string;
}
const number = (n: number) => n.toLocaleString("en-US");
export function missionDialogue(
  sim: Simulation,
  day: Day,
  mode: Mode,
): DialogueLine[] {
  const baseline = mode === "baseline",
    a = day.module_a[baseline ? "baseline" : "optimal"],
    b = day.module_b[baseline ? "baseline" : "optimal"],
    c = day.module_c[baseline ? "baseline" : "optimal"],
    e = sim.subsystems.module_e,
    g = sim.subsystems.module_g;
  const trap = !!sim.meta.trap_label;
  const emotion: Emotion = !day.route_reachable
    ? "CRITICAL"
    : trap || [2, 4, 6].includes(day.day)
      ? "ALERT"
      : day.day === 7
        ? "TRIUMPH"
        : "CALM";
  const lines: DialogueLine[] = [];
  const add = (
    index: number,
    text: string,
    tag: string,
    state: Emotion = emotion,
  ) => lines.push({ character: CAST[index], text, tag, emotion: state });
  add(
    0,
    day.day === 1
      ? `Command is online. ${sim.meta.scenario_name}, sector ${sim.meta.case_id}. We have ${sim.network.locations.length} locations and ${sim.network.roads.length} roads on the map. ${trap ? `This sector contains the ${sim.meta.trap_label?.toLowerCase()}. Verify every decision.` : "Priority is a feasible route and a load that earns its space."}`
      : day.day === 7
        ? `Final day. Evacuation is a one-way movement to location ${day.target_id}. No cargo will be loaded. ${day.route_reachable ? "The route is open. Bring the convoy home safely." : "The destination is cut off. Hold position; authorization cannot make a blocked road safe."}`
        : `Day ${day.day}: ${day.event}. ${day.day === 6 ? "Combined closure waves remain in force through evacuation." : day.day === 2 ? "Storm travel times are rounded up after a 1.5 multiplier." : day.day === 4 ? "Destination penalties of two or more are doubled." : "Apply today’s calendar changes before planning."} ${day.route_reachable ? "Route checks are green." : "The destination is unreachable. I authorize a safe hold."}`,
    "COMMAND BRIEF",
  );
  let logistics =
    day.day === 7
      ? "Evacuation manifest is empty, as ordered. The no-loading rule is enforced even when a route exists."
      : !day.route_reachable
        ? "Loading is suspended. An optimal cargo set has no operational value on a trip that cannot depart."
        : `${a.selected_ids.length} crates selected, ${number(a.total_weight)} of ${number(sim.meta.capacity)} weight units. Total effective value: ${number(a.total_value)}.`;
  if ([2, 3, 5].includes(day.day))
    logistics += ` Today’s ${day.day === 2 ? "tools are doubled" : day.day === 3 ? "food is doubled" : "medicine is tripled"} before selection.`;
  if (baseline && day.difference.cargo_value_gain > 0)
    logistics += ` This baseline gives up ${number(day.difference.cargo_value_gain)} value. Exact loading returns ${number(day.module_a.optimal.total_value)}.`;
  logistics += ` Rescue plan: ${c.selected_ids.length} compatible windows, value ${number(c.total_value)}; ${day.module_c.windows.filter((w) => w.unavailable).length} windows are unavailable today.`;
  add(1, logistics, "CARGO / RESCUE");
  add(
    2,
    !b.reachable
      ? `Recon confirms no available path to ${day.target_id}. We are not dispatching through a closure. ${day.blocked_road_nos.length} roads are blocked; ${day.module_b.optimal.reachable_nodes.length} locations remain reachable from HQ.`
      : `Convoy route is ${b.path.join(" → ")}. Cost ${number(b.total_cost ?? 0)} includes ${b.travel_minutes} travel minutes and ${b.penalty_cost} destination-risk units. ${mode === "diff" || (baseline && (day.difference.route_cost_saved ?? 0) > 0) ? `The fewest-roads baseline costs ${day.module_b.baseline.total_cost}; Dijkstra costs ${day.module_b.optimal.total_cost}. Hop count is not weighted cost.` : "Available-road and destination checks passed."}`,
    "FIELD RECON",
  );
  add(
    3,
    `Signals checked ${e.patterns.length} phrases in ${number(e.log_length)} symbols, retaining overlapping matches. Report distance is ${e.edit_distance} against bound ${sim.meta.edit_bound}: ${e.within_bound ? "within bound" : "outside bound"}. Huffman payload: ${number(e.compressed_bits)} of ${number(e.original_bits)} fixed-width bits; headers are separate.`,
    "RADIO TELEMETRY",
    e.within_bound ? "CALM" : "ALERT",
  );
  add(
    4,
    `Pipeline order uses ${number(g.optimal_scalar_muls)} scalar multiplications, compared with ${number(g.naive_scalar_muls)} for left fold. Drum length ${g.drum_length} is fully allocated to ${g.optimal_cuts.length} pieces, total price ${number(g.max_drum_price)}. ${g.max_drum_price === g.baseline_drum_price ? "Ratio cutting matches the exact value on this input; it still has no general guarantee." : `The exact cut plan gains ${number(g.max_drum_price - g.baseline_drum_price)} over ratio cutting.`}`,
    "SYSTEMS VERIFIED",
  );
  if (trap)
    add(
      0,
      sim.meta.case_no === 46
        ? "Dock-order drill: equal weights and values still need a total order. Ascending crate IDs keep this manifest reproducible."
        : sim.meta.case_no === 47
          ? `The best-looking-crate trap is a capacity conflict. Today’s exact cargo value is ${day.module_a.optimal.total_value}; ratio loading gives ${day.module_a.baseline.total_value}. Compare the selected IDs, not just the first attractive crate.`
          : sim.meta.case_no === 48
            ? "The shortest-looking route can carry the highest price. Keep destination penalties and directed costs visible before approving movement."
            : "Near-miss signals contain long matching prefixes. The final mismatching symbol must not produce a false match. Use the verified KMP indices.",
      "TRAP OVERRIDE",
      "ALERT",
    );
  if (day.day === 7)
    add(
      0,
      `Seven-day debrief, sector ${sim.meta.case_id}. ${sim.campaign_days.filter((d) => d.route_reachable).length} of seven destinations were reachable. ${Object.values(day.checks).every(Boolean) ? "All selected-module feasibility checks passed." : "A check needs review."} This is a deterministic decision simulation; field conditions still need observation.`,
      "MISSION DEBRIEF",
      day.route_reachable ? "TRIUMPH" : "ALERT",
    );
  return lines;
}
