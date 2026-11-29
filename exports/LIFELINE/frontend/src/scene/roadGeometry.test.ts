import { describe, expect, it } from "vitest";
import { roadRibbon, sampleRoad, selectMapRoads } from "./roadGeometry";
import type { Road } from "../types";
const road = (id: number, u: number, v: number): Road => ({ road_no:id,u,v,minutes:5,cable:1 });
describe("readable network projection", () => {
  it("keeps every selected route edge even when the context limit is exceeded", () => {
    const roads = Array.from({ length:220 },(_,i) => road(i,i,i+1));
    const visible = selectMapRoads(roads,[Array.from({length:221},(_,i)=>i)],[0,220],"context");
    expect(visible).toEqual(roads);
  });
  it("reduces a dense graph while prioritizing the selected location and route", () => {
    const roads = Array.from({length:400},(_,i)=>road(i,0,i+1));
    roads.push(road(999,1,401));
    const snapshot = JSON.stringify(roads);
    const visible=selectMapRoads(roads,[[0,1,401]],[401],"context");
    expect(visible).toHaveLength(180);
    expect(visible.map(r=>r.road_no)).toContain(999);
    expect(visible.map(r=>r.road_no)).toContain(0);
    expect(visible.every(r=>roads.includes(r))).toBe(true);
    expect(JSON.stringify(roads)).toBe(snapshot);
    expect(selectMapRoads(roads,[],[],"all")).toBe(roads);
  });
  it("keeps road endpoints aligned and road surfaces above illustrative flood water", () => {
    for(let scenario=1;scenario<=6;scenario++) {
      const points=sampleRoad([-40,1.6,-30],[40,2,30],scenario);
      expect(points[0][0]).toBe(-40);
      expect(points.at(-1)![2]).toBe(30);
      expect(points.every(p=>p.every(Number.isFinite) && p[1]>1.15)).toBe(true);
    }
  });
  it("builds a finite road surface with real width and skips coincident segments", () => {
    const surface=roadRibbon([[[0,2,0],[0,2,10]]],.88);
    surface.computeBoundingBox();
    expect(surface.boundingBox!.max.x-surface.boundingBox!.min.x).toBeCloseTo(.88);
    expect(surface.attributes.position.count).toBe(6);
    expect(Array.from(surface.attributes.position.array).every(Number.isFinite)).toBe(true);
    const empty=roadRibbon([[[1,2,1],[1,2,1]]],.88);
    expect(empty.attributes.position.count).toBe(0);
    surface.dispose(); empty.dispose();
  });
});
