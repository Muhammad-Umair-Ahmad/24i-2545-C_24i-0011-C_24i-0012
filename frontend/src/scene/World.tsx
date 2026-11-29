import { memo, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Canvas,
  useFrame,
} from "@react-three/fiber";
import {
  CameraControls,
  Html,
  Line,
  PerformanceMonitor,
} from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import type { Day, Mode, Position, Simulation } from "../types";
import { seeded, terrainHeight } from "./layout";
import { Landmarks } from "./Landmarks";
import { roadRibbon, sampleRoad, selectMapRoads, type RoadDetail } from "./roadGeometry";
export interface WorldProps {
  simulation: Simulation;
  day: Day;
  mode: Mode;
  camera: number;
  cameraReset?: number;
  playing: boolean;
  speed: number;
  selected: number | null;
  onSelect: (id: number) => void;
  onMetrics: (fps: number, draws: number, nodes: number) => void;
  quality: "auto" | "low" | "high";
  roadDetail?: RoadDetail;
  showLabels?: boolean;
}
const BIOMES = [
  ["#2b4241", "#67705a"],
  ["#343d46", "#90958c"],
  ["#384e4d", "#7c8064"],
  ["#333d43", "#626e6d"],
  ["#343c39", "#7c7866"],
  ["#3d4841", "#717963"],
];
function Terrain({ scenario }: { scenario: number }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(180, 180, 128, 128);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const low = new THREE.Color(BIOMES[scenario - 1][0]),
      high = new THREE.Color(BIOMES[scenario - 1][1]),
      c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i),
        y = terrainHeight(x, z, scenario);
      pos.setY(i, y);
      const blend = THREE.MathUtils.clamp((y + 1) / 16, 0, 1);
      c.copy(low).lerp(high, blend);
      const texture = 0.93 + 0.07 * Math.sin(x * 2.1 + Math.cos(z * 1.7));
      c.multiplyScalar(texture);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [scenario]);
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.91} metalness={0.04} />
    </mesh>
  );
}
const waterVertex = `varying vec3 vWorld;uniform float uTime;uniform float uLevel;void main(){vec3 p=position;p.z+=sin(p.x*.12+uTime*.5)*.07+cos(p.y*.17-uTime*.4)*.05;vec4 world=modelMatrix*vec4(p,1.);vWorld=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}`;
const waterFragment = `varying vec3 vWorld;uniform float uTime;uniform float uStorm;uniform float uScenario;
float terrain(vec2 p){float x=p.x,z=p.y;float w=sin(x*.075+cos(z*.05))*cos(z*.065)+.45*sin((x+z)*.17);float r=exp(-pow((x-10.*sin(z*.052))/8.,2.));if(uScenario<1.5)return 1.8+w*.9-r*4.5;if(uScenario<2.5)return 3.5+pow(abs(sin(x*.028)*cos(z*.033)),1.5)*15.+w*2.-r*7.;if(uScenario<3.5)return 1.8+x*.07+w*.65-r*2.;if(uScenario<4.5)return 1.7+w*.3-r*3.9;if(uScenario<5.5)return 2.+abs(x)*.18+w*1.3-r*6.;return 2.4+w*.4-r*3.2;}
void main(){vec2 p=vWorld.xz;vec2 n1=vec2(cos(p.x*.32+uTime*.7),sin(p.y*.24+uTime*.8))*.1;vec2 n2=vec2(sin((p.x+p.y)*.58-uTime),cos((p.x-p.y)*.4+uTime))*.055;vec3 n=normalize(vec3(n1.x+n2.x,1.,n1.y+n2.y));vec3 v=normalize(cameraPosition-vWorld);float f=pow(1.-max(dot(n,v),0.),4.);vec3 reflected=reflect(-v,n);vec3 sky=mix(vec3(.025,.075,.11),vec3(.22,.38,.45),max(reflected.y,0.));vec3 color=mix(vec3(.025,.16,.19),sky,.38+f*.55);float spec=pow(max(dot(reflect(normalize(vec3(-.3,-1.,.2)),n),v),0.),125.)*.65;float shore=1.-smoothstep(.03,.56,abs(vWorld.y-terrain(p)));float foam=shore*(.55+.45*sin(p.x*2.+p.y*1.2+uTime));color+=foam*vec3(.28,.42,.39)+spec*vec3(.45,.7,.8);color=mix(color,color*.72,uStorm*.4);gl_FragColor=vec4(color,.94);}`;
function Water({ day, scenario }: { day: number; scenario: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uLevel: { value: -1.05 },
      uStorm: { value: 0 },
      uScenario: { value: scenario },
    }),
    [scenario],
  );
  const target =
    day === 6 ? 1.15 : day === 7 ? 0.9 : day >= 2 ? -0.85 + day * 0.22 : -1.05;
  useFrame(({ clock }, delta) => {
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uStorm.value = [2, 6].includes(day) ? 1 : 0;
    if (mesh.current)
      mesh.current.position.y = THREE.MathUtils.damp(
        mesh.current.position.y,
        target,
        1.8,
        delta,
      );
  });
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} position={[0, -1.05, 0]}>
      <planeGeometry args={[195, 195, 32, 32]} />
      <shaderMaterial
        vertexShader={waterVertex}
        fragmentShader={waterFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
function Network({ simulation, day, positions, mode, detail, selected }: {
  simulation: Simulation; day: Day; positions: Record<number, Position>; mode: Mode;
  detail: RoadDetail; selected: number | null;
}) {
  const roads = useMemo(() => selectMapRoads(simulation.network.roads,
    mode === "diff" ? [day.module_b.optimal.path, day.module_b.baseline.path] : [day.module_b[mode === "baseline" ? "baseline" : "optimal"].path],
    [0, day.target_id, ...(selected === null ? [] : [selected])], detail), [simulation,day,mode,selected,detail]);
  const layers = useMemo(() => {
    const blocked = new Set(day.blocked_road_nos), open: Position[][] = [], closed: Position[][] = [], markings: Position[][] = [];
    for (const road of roads) {
      const a = positions[road.u], b = positions[road.v];
      if (!a || !b) continue;
      const points = sampleRoad(a,b,simulation.meta.scenario);
      if (blocked.has(road.road_no)) closed.push(points);
      else {
        open.push(points);
        for(let i=0;i<points.length-1;i+=3) markings.push([points[i],points[i+1]]);
      }
    }
    const width = detail === "all" && roads.length > 500 ? .46 : .88;
    return {
      shoulder: roadRibbon(open,width + .18), asphalt:roadRibbon(open,width,.012),
      closedEdge:roadRibbon(closed,width+.18), closedAsphalt:roadRibbon(closed,width,.012),
      markings:roadRibbon(markings,.055,.027),
      hazards:closed.flatMap(points => points.slice(0,-1).flatMap((p,i) => [p,points[i+1]])),
    };
  }, [roads,day,positions,simulation.meta.scenario,detail]);
  useEffect(() => () => {layers.shoulder.dispose(); layers.asphalt.dispose(); layers.closedEdge.dispose(); layers.closedAsphalt.dispose(); layers.markings.dispose();}, [layers]);
  function routePoints(path: number[]) {
    const points: Position[] = [];
    for(let i=0;i<path.length-1;i++) {
      const a=positions[path[i]], b=positions[path[i+1]];
      if(a && b) points.push(...sampleRoad(a,b,simulation.meta.scenario,.10).slice(i ? 1 : 0));
    }
    return points;
  }
  const optimal=routePoints(day.module_b.optimal.path), baseline=routePoints(day.module_b.baseline.path);
  return <>
    {([[layers.shoulder,"#a2a49c"],[layers.asphalt,"#303941"],[layers.closedEdge,"#bd5361"],[layers.closedAsphalt,"#4d333c"],[layers.markings,"#d0c6a3"]] as const).map(([geometry,color],i) => geometry.attributes.position.count > 0 && <mesh key={i} geometry={geometry} receiveShadow><meshStandardMaterial color={color} roughness={.98} metalness={0} side={THREE.DoubleSide}/></mesh>)}
    {layers.hazards.length > 1 && <Line points={layers.hazards} segments color="#ff6576" lineWidth={2.5} dashed dashSize={.7} gapSize={.6}/>}
    {mode !== "baseline" && optimal.length > 1 && <><Line points={optimal} color="#123b36" lineWidth={9}/><Line points={optimal} color="#63f0c1" lineWidth={4.5}/></>}
    {mode !== "optimal" && baseline.length > 1 && <Line points={baseline} color="#ffd08a" lineWidth={4} dashed dashSize={1.1} gapSize={.7}/>}
  </>;
}
function Ambience({ scenario }: { scenario: number }) {
  const trees = useRef<THREE.InstancedMesh>(null),
    trunks = useRef<THREE.InstancedMesh>(null);
  const count = 110;
  useEffect(() => {
    const rnd = seeded(991 + scenario);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const x = (rnd() - 0.5) * 155,
        z = (rnd() - 0.5) * 155,
        y = terrainHeight(x, z, scenario),
        urban = scenario === 4;
      const height = urban ? 1 + rnd() * 3.5 : 1.1 + rnd() * 1.8;
      o.position.set(x, y + height * 0.5, z);
      o.scale.set(urban ? 1 + rnd() : 0.65, height, urban ? 1 + rnd() : 0.65);
      if (y < 1.2) o.scale.setScalar(0);
      o.rotation.y = rnd() * Math.PI;
      o.updateMatrix();
      trees.current?.setMatrixAt(i, o.matrix);
      o.position.y = y + 0.5;
      o.scale.set(0.15, 1, 0.15);
      if (y < 1.2 || urban) o.scale.setScalar(0);
      o.updateMatrix();
      trunks.current?.setMatrixAt(i, o.matrix);
    }
    if (trees.current) trees.current.instanceMatrix.needsUpdate = true;
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true;
  }, [scenario]);
  return (
    <>
      <instancedMesh
        ref={trees}
        args={[undefined, undefined, count]}
        castShadow
      >
        {scenario === 4 ? <boxGeometry /> : <icosahedronGeometry args={[1, 1]} />}
        <meshStandardMaterial
          color={scenario === 4 ? "#737d7c" : "#466344"}
          roughness={1}
        />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, count]}>
        <boxGeometry />
        <meshStandardMaterial color="#423e35" />
      </instancedMesh>
    </>
  );
}
function Depot({ position }: { position: Position }) {
  return (
    <group position={position}>
      <mesh position={[0, -0.1, 0]} receiveShadow>
        <cylinderGeometry args={[3.3, 3.7, 0.45, 8]} />
        <meshStandardMaterial color="#52626a" roughness={0.8} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.14, 0]}>
        <ringGeometry args={[2.2, 2.3, 48]} />
        <meshBasicMaterial color="#d0d2ba" />
      </mesh>
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} position={[x, 0.16, 0]}>
          <boxGeometry args={[0.13, 0.05, 1.8]} />
          <meshBasicMaterial color="#d0d2ba" />
        </mesh>
      ))}
      <mesh position={[0, 0.16, 0]}>
        <boxGeometry args={[1.1, 0.05, 0.13]} />
        <meshBasicMaterial color="#d0d2ba" />
      </mesh>
      <mesh position={[-3.4, 1.2, -2]} castShadow>
        <boxGeometry args={[2.6, 2.4, 2]} />
        <meshStandardMaterial color="#5c727b" metalness={0.3} roughness={0.6} />
      </mesh>
      <mesh position={[-3.4, 2.5, -2]}>
        <boxGeometry args={[2.8, 0.25, 2.2]} />
        <meshStandardMaterial color="#253d4b" />
      </mesh>
      <mesh position={[-3.4,1.05,-.98]}><boxGeometry args={[1.1,1.7,.06]}/><meshStandardMaterial color="#243a43" roughness={.8}/></mesh>
      {[-4.25,-2.55].map(x => <mesh key={x} position={[x,1.9,-.98]}><boxGeometry args={[.45,.45,.055]}/><meshStandardMaterial color="#8cb6c3" roughness={.25} metalness={.2}/></mesh>)}
      {[-4,-2.8].map(x => <mesh key={x} position={[x,2.67,-2]} rotation-x={.1}><boxGeometry args={[.85,.04,1.1]}/><meshStandardMaterial color="#284b68" roughness={.3} metalness={.4}/></mesh>)}
      <mesh position={[3.3, 2.6, -2.1]}>
        <cylinderGeometry args={[0.08, 0.3, 5.4, 5]} />
        <meshStandardMaterial
          color="#8da3ab"
          metalness={0.65}
          roughness={0.3}
        />
      </mesh>
      <mesh position={[3.3, 5.4, -2.1]}>
        <sphereGeometry args={[0.13, 8, 8]} />
        <meshBasicMaterial color="#5ce7bd" toneMapped={false} />
      </mesh>
    </group>
  );
}
function Weather({ day, scenario }: { day: number; scenario: number }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const rnd = seeded(121);
    const a = new Float32Array(700 * 3);
    for (let i = 0; i < a.length; i += 3) {
      a[i] = (rnd() - 0.5) * 160;
      a[i + 1] = rnd() * 60;
      a[i + 2] = (rnd() - 0.5) * 160;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    return g;
  }, []);
  const active = [2, 4, 6].includes(day);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uDust: { value: 0 } }),
    [],
  );
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uDust.value = day === 4 || [2, 5].includes(scenario) ? 1 : 0;
  });
  if (!active) return null;
  return (
    <points geometry={geometry}>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`uniform float uTime;uniform float uDust;void main(){vec3 p=position;p.y=mod(p.y-uTime*mix(14.,1.1,uDust),60.);p.x+=sin(uTime*.2+position.y)*uDust*4.;vec4 view=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*view;gl_PointSize=clamp(80./-view.z,1.,3.);}`}
        fragmentShader={`uniform float uDust;void main(){float a=1.-length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(.5,.72,.85),vec3(.7,.57,.37),uDust),a*.3);}`}
      />
    </points>
  );
}
function Convoy({
  day,
  positions,
  mode,
  playing,
  speed,
  scenario,
  convoyRef,
}: {
  day: Day;
  positions: Record<number, Position>;
  mode: Mode;
  playing: boolean;
  speed: number;
  convoyRef: React.RefObject<THREE.Group | null>;
  scenario: number;
}) {
  const progress = useRef(0);
  const points = useMemo(() => {
    const path = day.module_b[mode === "baseline" ? "baseline" : "optimal"].path;
    return path.slice(0,-1).flatMap((id,index) => {
      const a=positions[id],b=positions[path[index+1]];
      return a && b ? sampleRoad(a,b,scenario,.055).slice(index ? 1 : 0).map(p => new THREE.Vector3(...p)) : [];
    });
  }, [day,mode,positions,scenario]);
  useEffect(() => {
    progress.current = 0;
  }, [day, mode]);
  useFrame((_, dt) => {
    const mesh = convoyRef.current;
    if (!mesh || points.length < 2) return;
    if (playing) progress.current = (progress.current + dt * 0.085 * speed) % 1;
    const f = progress.current * (points.length - 1),
      i = Math.min(points.length - 2, Math.floor(f));
    mesh.position.lerpVectors(points[i], points[i + 1], f - i);

    const dx = points[i + 1].x - points[i].x,
      dz = points[i + 1].z - points[i].z;
    mesh.rotation.y = Math.atan2(dx, dz);
  });
  if (!day.module_b[mode === "baseline" ? "baseline" : "optimal"].reachable) return null;
  return (
    <group ref={convoyRef} scale={.8}>
      <mesh position={[0,.38,0]} castShadow><boxGeometry args={[1,.17,2.9]}/><meshStandardMaterial color="#343d40" roughness={.8}/></mesh>
      <mesh position={[0,.9,-.38]} castShadow><boxGeometry args={[1.12,1.03,1.9]}/><meshStandardMaterial color={mode === "baseline" ? "#cfb27f" : "#c6d3c4"} roughness={.9}/></mesh>
      <mesh position={[0,.82,1.02]} castShadow><boxGeometry args={[1.05,.92,.8]}/><meshStandardMaterial color="#497668" roughness={.65}/></mesh>
      <mesh position={[0,1.04,1.435]}><boxGeometry args={[.86,.36,.025]}/><meshStandardMaterial color="#253d4b" metalness={.25} roughness={.2}/></mesh>
      <mesh position={[0,.58,1.48]}><boxGeometry args={[1.08,.13,.1]}/><meshStandardMaterial color="#89928e" metalness={.6}/></mesh>
      {[-.36,.36].map(x => <mesh key={x} position={[x,.76,1.45]}><boxGeometry args={[.17,.13,.025]}/><meshBasicMaterial color="#f8e9b3"/></mesh>)}
      {[-.55,.55].flatMap(x => [-.9,.95].map(z => <group key={`${x}-${z}`} position={[x,.27,z]} rotation-z={Math.PI/2}><mesh castShadow><cylinderGeometry args={[.27,.27,.19,16]}/><meshStandardMaterial color="#202629" roughness={.98}/></mesh><mesh><cylinderGeometry args={[.13,.13,.205,12]}/><meshStandardMaterial color="#7c888c" metalness={.5}/></mesh></group>))}
    </group>
  );
}
function CameraRig({
  preset,
  reset,
  positions,
  convoyRef,
}: {
  preset: number;
  reset?: number;
  positions: Record<number, Position>;
  convoyRef: React.RefObject<THREE.Group | null>;
}) {
  const controls = useRef<CameraControls>(null);
  useEffect(() => {
    const h = positions[0] ?? [0, 3, 43];
    if (preset === 2)
      void controls.current?.setLookAt(
        h[0] + 17,
        h[1] + 15,
        h[2] + 18,
        ...h,
        true,
      );
    else if (preset === 4)
      void controls.current?.setLookAt(0, 145, 0.01, 0, 0, 0, true);
    else if (preset !== 3)
      void controls.current?.setLookAt(91, 90, 112, 0, 1, 3, true);
  }, [preset, positions, reset]);
  useFrame(() => {
    if (preset === 3 && convoyRef.current) {
      const p = convoyRef.current.position;
      void controls.current?.setLookAt(
        p.x + 9,
        p.y + 9,
        p.z + 15,
        p.x,
        p.y,
        p.z,
        true,
      );
    }
  });
  return (
    <CameraControls
      ref={controls}
      minDistance={8}
      maxDistance={230}
      maxPolarAngle={Math.PI * 0.47}
      makeDefault
      smoothTime={0.4}
    />
  );
}
function Metrics({ callback }: { callback: WorldProps["onMetrics"] }) {
  const frames = useRef(0),
    start = useRef(performance.now());
  useFrame(({ gl }) => {
    gl.info.autoReset = false;
    frames.current++;
    const now = performance.now();
    if (now - start.current > 1000) {
      callback(
        Math.round((frames.current * 1000) / (now - start.current)),
        gl.info.render.calls,
        gl.info.render.triangles,
      );
      frames.current = 0;
      start.current = now;
    }
    gl.info.reset();
  });
  return null;
}
function Scene(
  props: WorldProps & { positions: Record<number, Position>; effects: boolean },
) {
  const { simulation, day, mode, positions, onSelect, selected } = props;
  const convoy = useRef<THREE.Group>(null);
  const groups = useMemo(
    () => ({
      H: simulation.network.locations.filter((n) => n.type === "H"),
      S: simulation.network.locations.filter((n) => n.type === "S"),
      J: simulation.network.locations.filter((n) => n.type === "J"),
    }),
    [simulation],
  );
  const selectedId = selected ?? day.target_id;
  return (
    <>
      <color attach="background" args={["#142b3a"]} />
      <fogExp2 attach="fog" args={["#203b49", 0.0025]} />
      <hemisphereLight args={["#bddef0", "#293127", 2.4]} />
      <ambientLight intensity={0.85} />
      <directionalLight
        position={[-30, 60, 30]}
        intensity={2.4}
        color={day.day === 2 ? "#8194b7" : "#d4e9ee"}
        castShadow={props.effects}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-80}
        shadow-camera-right={80}
        shadow-camera-top={80}
        shadow-camera-bottom={-80}
        shadow-normalBias={0.3}
      />
      <Terrain scenario={simulation.meta.scenario} />
      <Water day={day.day} scenario={simulation.meta.scenario} />
      <Ambience scenario={simulation.meta.scenario} />
      <Network
        simulation={simulation}
        day={day}
        positions={positions}
        mode={mode}
        detail={props.roadDetail ?? "context"}
        selected={selected}
      />
      {(["H", "S", "J"] as const).map((kind) => (
        <Landmarks
          key={kind}
          kind={kind}
          nodes={groups[kind]}
          positions={positions}
          onSelect={onSelect}
          dense={simulation.network.locations.length > 350}
        />
      ))}
      <Depot position={positions[0]} />
      <Convoy
        day={day}
        positions={positions}
        mode={mode}
        playing={props.playing}
        speed={props.speed}
        scenario={simulation.meta.scenario}
        convoyRef={convoy}
      />
      <Weather day={day.day} scenario={simulation.meta.scenario} />
      {[0, day.target_id, selectedId]
        .filter((id, i, a) => a.indexOf(id) === i && positions[id])
        .map((id) => (
          <group key={id} position={positions[id]}>
            <mesh rotation-x={-Math.PI / 2} position-y={0.2}>
              <ringGeometry
                args={[id === 0 ? 3.8 : 1.5, id === 0 ? 3.95 : 1.68, 40]}
              />
              <meshBasicMaterial
                color={id === 0 ? "#72bfff" : day.module_b[mode === "baseline" ? "baseline" : "optimal"].reachable ? "#7bf3ca" : "#ff586f"}
                transparent
                opacity={0.85}
                toneMapped={false}
              />
            </mesh>
            {props.showLabels !== false && <Html
              zIndexRange={[2, 0]}
              position={[0, id === 0 ? 6 : 3.2, 0]}
              center
              style={{ pointerEvents: "none" }}
            >
              <div className={`map-pin-label ${id === 0 ? "depot" : ""}`}>
                <i/>{id === 0 ? "Depot · #0" : id === day.target_id ? `Destination · #${id}` : `Location #${id}`}
              </div>
            </Html>}
          </group>
        ))}
      <CameraRig
        preset={props.camera}
        reset={props.cameraReset}
        positions={positions}
        convoyRef={convoy}
      />
      <Metrics callback={props.onMetrics} />
      {props.effects && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.35} luminanceThreshold={1} mipmapBlur />
          <Vignette offset={0.3} darkness={0.18} />
        </EffectComposer>
      )}
    </>
  );
}
export const World = memo(function World(props: WorldProps) {
  const [positions, setPositions] = useState<Record<number, Position> | null>(
      null,
    ),
    [degraded, setDegraded] = useState(false);
  useEffect(() => {
    setPositions(null);
    const worker = new Worker(new URL("./layout.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (e) => setPositions(e.data);
    worker.postMessage({
      ...props.simulation.network,
      scenario: props.simulation.meta.scenario,
    });
    return () => worker.terminate();
  }, [props.simulation]);
  const high =
    props.quality === "high" ||
    (props.quality === "auto" &&
      !degraded &&
      props.simulation.network.locations.length <= 350);
  if (!positions)
    return (
      <div className="scene-loading">
        <div className="radar-loader" />
        <span>PROJECTING SECTOR TOPOLOGY</span>
        <small>
          Seeded layout · {props.simulation.network.locations.length} locations
        </small>
      </div>
    );
  return (
    <Canvas
      camera={{ position: [91, 90, 112], fov: 44, near: 0.1, far: 500 }}
      dpr={high ? [1, 1.5] : 1}
      shadows={high}
      gl={{
        antialias: high,
        alpha: false,
        powerPreference: "high-performance",
      }}
      fallback={
        <div className="scene-loading">
          WebGL unavailable. All algorithm results remain available in the
          command panels.
        </div>
      }
    >
      <Suspense fallback={null}>
        <PerformanceMonitor
          onDecline={() => setDegraded(true)}
          bounds={() => [55, 65]}
          flipflops={2}
        >
          <Scene {...props} positions={positions} effects={high} />
        </PerformanceMonitor>
      </Suspense>
    </Canvas>
  );
});
