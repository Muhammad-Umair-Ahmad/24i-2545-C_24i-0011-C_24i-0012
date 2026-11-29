import { useEffect, useMemo, useRef } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Location, Position } from "../types";

type Part = { geometry: THREE.BufferGeometry; color: string; metalness?: number };
function box(w: number, h: number, d: number, x: number, y: number, z: number) { return new THREE.BoxGeometry(w, h, d).translate(x, y, z); }
function join(parts: THREE.BufferGeometry[]) {
  const result = mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  return result;
}
function tent(w: number, h: number, depth: number, z = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, h); shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled:false, steps:1 }).translate(0, 0.12, z - depth / 2);
}
function model(kind: "H" | "S" | "J"): Part[] {
  if (kind === "J") return [
    { geometry:new THREE.CylinderGeometry(.64,.7,.10,16).translate(0,.01,0), color:"#4b5156" },
    { geometry:join([box(.09,.025,.8,0,.075,0), box(.8,.025,.09,0,.075,0)]), color:"#e5debf" },
  ];
  if (kind === "S") return [
    { geometry:box(2.55,.14,2.9,0,-.01,0), color:"#64604e" },
    { geometry:tent(2.2,1.5,2.6), color:"#c6b58e" },
    { geometry:tent(.8,1.12,.025,1.32), color:"#363c33" },
    { geometry:join([box(.06,1.55,.06,0,.8,1.34),box(.06,1.55,.06,0,.8,-1.34),box(.07,.07,2.8,0,1.63,0)]), color:"#675c48" },
    { geometry:join([box(.035,1.25,.035,-.9,.62,1.32),box(.035,1.25,.035,.9,.62,1.32)]), color:"#e1d3b4" },
  ];
  const windows: THREE.BufferGeometry[] = [];
  for (const x of [-.85,-.3,.3,.85]) for (const y of [.7,1.35]) {
    if (Math.abs(x) > .5 || y > 1) windows.push(box(.32,.32,.045,x,y,1.12));
    windows.push(box(.32,.32,.045,x,y,-1.12));
  }
  return [
    { geometry:box(3,.18,2.85,0,-.02,0), color:"#777c79" },
    { geometry:join([box(2.6,1.75,2.2,0,.92,0),box(1,.85,1.45,1.6,.48,-.2)]), color:"#d5dbd4" },
    { geometry:join([box(2.85,.18,2.45,0,1.89,0),box(1.15,.12,1.6,1.6,.94,-.2)]), color:"#466779" },
    { geometry:join(windows), color:"#294351", metalness:.3 },
    { geometry:box(.48,.8,.08,0,.47,1.14), color:"#263c48" },
    { geometry:box(.9,.12,.65,0,1,1.3), color:"#63889a" },
    { geometry:join([box(.85,.035,.23,0,2,.0),box(.23,.035,.85,0,2,0)]), color:"#60c7a4" },
    { geometry:box(.62,.46,.045,0,1.42,1.14), color:"#f2f2e6" },
    { geometry:join([box(.34,.075,.06,0,1.42,1.175),box(.075,.32,.06,0,1.42,1.175)]), color:"#389b79" },
  ];
}
function InstancedPart({ part, nodes, positions, scale, onSelect }: {part: Part; nodes: Location[]; positions: Record<number,Position>; scale:number; onSelect:(id:number)=>void}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!mesh.current) return;
    const transform = new THREE.Object3D();
    nodes.forEach((node,i) => {
      const p = positions[node.loc_id];
      transform.position.set(...p); transform.rotation.set(0, ((node.loc_id * 13) % 4) * Math.PI / 2, 0); transform.scale.setScalar(scale);
      transform.updateMatrix(); mesh.current!.setMatrixAt(i,transform.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [nodes,positions,scale]);
  return <instancedMesh ref={mesh} args={[part.geometry,undefined,nodes.length]} castShadow receiveShadow onPointerOver={() => {document.body.style.cursor="pointer";}} onPointerOut={() => {document.body.style.cursor="";}} onClick={(e:ThreeEvent<MouseEvent>) => {e.stopPropagation(); if(e.instanceId !== undefined) onSelect(nodes[e.instanceId].loc_id);}}><meshStandardMaterial color={part.color} roughness={.85} metalness={part.metalness ?? .04}/></instancedMesh>;
}
export function Landmarks({ nodes, positions, kind, onSelect, dense }: { nodes: Location[]; positions: Record<number,Position>; kind:"H"|"S"|"J"; onSelect:(id:number)=>void; dense:boolean }) {
  const parts = useMemo(() => model(kind),[kind]);
  useEffect(() => () => {parts.forEach(p => p.geometry.dispose()); document.body.style.cursor="";},[parts]);
  if (!nodes.length) return null;
  return <>{parts.map((part,i) => <InstancedPart key={i} part={part} nodes={nodes} positions={positions} scale={dense ? .57 : .9} onSelect={onSelect}/>)}</>;
}
