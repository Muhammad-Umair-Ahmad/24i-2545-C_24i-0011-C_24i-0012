import { describe, it, expect } from "vitest";
import { graphLayout, terrainHeight } from "./layout";
import { CAST, missionDialogue } from "../story/dialogueEngine";
import type { OfflineBundle, Location } from "../types";
import { readFileSync } from "node:fs";
const bundle = JSON.parse(
  readFileSync(
    new URL("../../public/fallback_cases.json", import.meta.url),
    "utf8",
  ),
) as OfflineBundle;
describe("deterministic projection", () => {
  it("anchors HQ and preserves every location on the 1190-node showcase", () => {
    const sim = bundle.simulations["11-40"];
    const args = [
      sim.network.locations,
      sim.network.roads,
      sim.meta.scenario,
    ] as const;
    const positions = graphLayout(...args);
    expect(positions).toEqual(graphLayout(...args));
    expect(Object.keys(positions)).toHaveLength(sim.network.locations.length);
    expect(positions[0][0]).toBe(0);
    expect(positions[0][2]).toBe(43);
    expect(Object.values(positions).flat().every(Number.isFinite)).toBe(true);
  });
  it("supports each biome and isolated locations", () => {
    for (let scenario = 1; scenario <= 6; scenario++) {
      expect(Number.isFinite(terrainHeight(13, 22, scenario))).toBe(true);
      const nodes: Location[] = [
        { loc_id: 0, type: "D", penalty: 0 },
        { loc_id: 9, type: "S", penalty: 3 },
      ];
      expect(Object.keys(graphLayout(nodes, [], scenario))).toHaveLength(2);
    }
  });
});
describe("data-driven mission story", () => {
  it("preserves command rank and names", () => {
    expect(CAST.map((c) => c.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(CAST[0].name).toBe("Muhammad Umair Ahmad");
    expect(CAST[1].name).toBe("Khadija Usman");
    expect(CAST[2].name).toBe("Najam ul Saqib");
  });
  it("covers hold, evacuation, calendar and trap branches", () => {
    for (const sim of Object.values(bundle.simulations))
      for (const day of sim.campaign_days)
        for (const mode of ["optimal", "baseline", "diff"] as const) {
          const lines = missionDialogue(sim, day, mode);
          expect(lines.slice(0, 5).map((l) => l.character.rank)).toEqual([
            1, 2, 3, 4, 5,
          ]);
          expect(
            lines.every(
              (l) => !l.text.includes("undefined") && !l.text.includes("NaN"),
            ),
          ).toBe(true);
          if (day.day === 7) {
            expect(lines[0].text).toContain("No cargo");
            expect(lines.at(-1)?.tag).toBe("MISSION DEBRIEF");
          }
          if (!day.route_reachable) expect(lines[0].emotion).toBe("CRITICAL");
          if (sim.meta.trap_label)
            expect(lines.some((l) => l.tag === "TRAP OVERRIDE")).toBe(true);
        }
  });
});
