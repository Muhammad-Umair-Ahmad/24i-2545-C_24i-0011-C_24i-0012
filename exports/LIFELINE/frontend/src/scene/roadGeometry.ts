import * as THREE from "three";
import type { Position, Road } from "../types";
import { terrainHeight } from "./layout";

export type RoadDetail = "context" | "all";
const pair = (a: number, b: number) => `${Math.min(a, b)}:${Math.max(a, b)}`;
/** Presentation filter only: the complete network is always used by the solvers. */
export function selectMapRoads(roads: Road[], paths: number[][], anchors: number[], detail: RoadDetail): Road[] {
  if (detail === "all" || roads.length <= 180) return roads;
  const routeEdges = new Set<string>(), neighborhood = new Set(anchors);
  for (const path of paths) {
    path.forEach(id => neighborhood.add(id));
    for (let i = 1; i < path.length; i++) routeEdges.add(pair(path[i - 1], path[i]));
  }
  const required: Road[] = [], nearby: Road[] = [];
  for (const road of roads) {
    if (routeEdges.has(pair(road.u, road.v))) required.push(road);
    else if (neighborhood.has(road.u) || neighborhood.has(road.v)) nearby.push(road);
  }
  const anchorSet = new Set(anchors);
  nearby.sort((a, b) => Number(anchorSet.has(b.u) || anchorSet.has(b.v)) - Number(anchorSet.has(a.u) || anchorSet.has(a.v)) || a.road_no - b.road_no);
  return [...required, ...nearby.slice(0, Math.max(0, 180 - required.length))];
}
export function sampleRoad(a: Position, b: Position, scenario: number, lift = 0): Position[] {
  const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const steps = Math.max(2, Math.ceil(length / 1.5));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, x = THREE.MathUtils.lerp(a[0], b[0], t), z = THREE.MathUtils.lerp(a[2], b[2], t);
    // Raised crossings keep the illustrative network readable above flood water.
    const y = Math.max(1.65, terrainHeight(x, z, scenario) + 0.24, terrainHeight(x + 0.6, z + 0.6, scenario) + 0.16, terrainHeight(x - 0.6, z - 0.6, scenario) + 0.16, THREE.MathUtils.lerp(a[1], b[1], t));
    return [x, y + lift, z];
  });
}
export function roadRibbon(paths: Position[][], width: number, lift = 0): THREE.BufferGeometry {
  const vertices: number[] = [];
  for (const points of paths) for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz);
    if (length < 0.00001) continue;
    const nx = -dz / length * width / 2, nz = dx / length * width / 2;
    const p = [a[0] + nx, a[1] + lift, a[2] + nz], q = [a[0] - nx, a[1] + lift, a[2] - nz];
    const r = [b[0] + nx, b[1] + lift, b[2] + nz], s = [b[0] - nx, b[1] + lift, b[2] - nz];
    vertices.push(...p, ...r, ...q, ...q, ...r, ...s);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}
