import type { Location, Road, Position } from "../types";
export function seeded(seed: number) {
  let x = seed | 0;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}
export function terrainHeight(x: number, z: number, s: number) {
  const wave =
    Math.sin(x * 0.075 + Math.cos(z * 0.05)) * Math.cos(z * 0.065) +
    0.45 * Math.sin((x + z) * 0.17);
  const river = Math.exp(-Math.pow((x - 10 * Math.sin(z * 0.052)) / 8, 2));
  switch (s) {
    case 2:
      return (
        3.5 +
        Math.pow(Math.abs(Math.sin(x * 0.028) * Math.cos(z * 0.033)), 1.5) *
          15 +
        wave * 2 -
        river * 7
      );
    case 3:
      return 1.8 + x * 0.07 + wave * 0.65 - river * 2;
    case 4:
      return 1.7 + wave * 0.3 - river * 3.9;
    case 5:
      return 2 + Math.abs(x) * 0.18 + wave * 1.3 - river * 6;
    case 6:
      return 2.4 + wave * 0.4 - river * 3.2;
    default:
      return 1.8 + wave * 0.9 - river * 4.5;
  }
}
export function graphLayout(
  locations: Location[],
  roads: Road[],
  scenario: number,
): Record<number, Position> {
  const n = locations.length;
  const random = seeded(11017 + n * 73 + scenario);
  const index = new Map(locations.map((p, i) => [p.loc_id, i]));
  const coords = locations.map((p, i) => {
    if (p.loc_id === 0) return [0, 43];
    const a = i * 2.3999632297;
    const r = 12 + Math.sqrt(i / Math.max(n, 1)) * 48;
    return [
      Math.cos(a) * r + (random() - 0.5) * 3,
      Math.sin(a) * r + (random() - 0.5) * 3,
    ];
  });
  const edges = roads.map((r) => [
    index.get(r.u)!,
    index.get(r.v)!,
    6 + Math.sqrt(r.minutes) * 1.6,
  ]);
  const rounds = n > 350 ? 42 : 105;
  for (let it = 0; it < rounds; it++) {
    const f = Array.from({ length: n }, () => [0, 0]);
    const grid = new Map<string, number[]>();
    const cell = n > 350 ? 5 : 17;
    coords.forEach(([x, z], i) => {
      const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
      const list = grid.get(key);
      if (list) list.push(i);
      else grid.set(key, [i]);
    });
    for (let i = 0; i < n; i++) {
      const [x, z] = coords[i];
      const gx = Math.floor(x / cell),
        gz = Math.floor(z / cell);
      for (let ox = -1; ox <= 1; ox++)
        for (let oz = -1; oz <= 1; oz++) {
          const bucket = grid.get(`${gx + ox},${gz + oz}`);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            const dx = x - coords[j][0],
              dz = z - coords[j][1];
            const dist = dx * dx + dz * dz + 0.5;
            const rep = Math.min(1.5, (n > 350 ? 2.3 : 25) / dist);
            f[i][0] += dx * rep;
            f[i][1] += dz * rep;
            f[j][0] -= dx * rep;
            f[j][1] -= dz * rep;
          }
        }
    }
    for (const [a, b, ideal] of edges) {
      const dx = coords[b][0] - coords[a][0],
        dz = coords[b][1] - coords[a][1];
      const len = Math.hypot(dx, dz) || 1;
      const force = (len - ideal) * 0.016;
      f[a][0] += (dx / len) * force;
      f[a][1] += (dz / len) * force;
      f[b][0] -= (dx / len) * force;
      f[b][1] -= (dz / len) * force;
    }
    for (let i = 0; i < n; i++) {
      if (locations[i].loc_id === 0) continue;
      coords[i][0] += Math.max(
        -1.4,
        Math.min(1.4, f[i][0] - 0.002 * coords[i][0]),
      );
      coords[i][1] += Math.max(
        -1.4,
        Math.min(1.4, f[i][1] - 0.002 * coords[i][1]),
      );
    }
  }
  const max = Math.max(55, ...coords.flatMap((p) => p.map(Math.abs)));
  const scale = 65 / max;
  return Object.fromEntries(
    locations.map((p, i) => {
      const x = p.loc_id === 0 ? 0 : coords[i][0] * scale;
      const z = p.loc_id === 0 ? 43 : coords[i][1] * scale;
      const ground = terrainHeight(x, z, scenario);
      const y =
        p.loc_id === 0
          ? Math.max(ground + 2, 3.2)
          : Math.max(1.6, ground + 0.35 + (6 - p.penalty) * 0.12);
      return [p.loc_id, [x, y, z]];
    }),
  );
}
