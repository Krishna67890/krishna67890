import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getCityInteractables, getWorldConfig, SPECTRUM_BRANCHES } from '../data/krishnaData';
import {
  NpcAppearanceConfig,
  RoadEdge,
  RoadNetworkGraph,
  SpectrumBranchId,
  VehicleCategory,
  WorldId,
} from '../types/game';
import {
  CITY_HALF_EXTENT_X,
  CITY_HALF_EXTENT_Z,
  CITY_SERVICES,
  FRIEND_HOUSES,
  getAllInstitutionAnchors,
  getFuelStationLocations,
  GODAVARI_RIVER_WIDTH,
  GODAVARI_RIVER_Z,
  InstitutionAnchor,
  isVillageZoneXZ,
  NASHIK_JUNCTIONS,
  URBAN_COMMERCIAL_STRIPS,
  VILLAGE_LANDMARKS,
} from './nashikCityCoords';
import {
  buildNashikRoadGraph,
  getNashikRoadNetwork,
  getTrafficSignalPhase,
  RoadSegmentDef,
} from './roadNetwork';
import { createRealisticNpcMesh } from './playerModel';
import {
  createCitySkylineTexture,
  createCompactNameplateTexture,
  createGroundTexture,
  createManholeTexture,
  createPooledAsphaltPbr,
  createRoadLanePbr,
  createSignTexture,
  createZebraCrosswalkTexture,
} from './proceduralMaterials';
import { createVehicleRig, VehicleRig } from './vehicleCatalog';
import { getInstitutionAssetById } from '../data/institutionAssets';
import { buildInstitutionComplex } from './institutionBuildings';
import {
  addAmbientStudents,
  addCampusNoticeBoard,
  addCollider,
  addParkingZone,
  buildBusStopShelter,
  buildConstructionSite,
  buildGarageBuilding,
  buildPoliceStationBuilding,
  buildResidentialHouse,
  buildServiceBuilding,
  ColliderBox,
  createInstancedTrees,
  createLodStreetLamps,
  createStreetAndGate,
  createTerminalMesh,
  InteractableDoor,
  NpcPatrolActor,
  SurfaceZone,
} from './worldBuilder';
import {
  buildHighwayDirectionSign,
  buildUrbanCommercialStrip,
  buildVillageCluster,
} from './villageAndUrbanBuilders';

export interface CityDistrictChunk {
  worldId: WorldId;
  centerX: number;
  centerZ: number;
  detailGroup: THREE.Group;
  lodShellGroup: THREE.Group;
}

export interface CityVehicleActor {
  id: string;
  category: VehicleCategory;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  fuel: number;
  hp: number;
  maxHp: number;
  homeX: number;
  homeZ: number;
  edgeId: string;
  edgeDir: 1 | -1;
  edgeT: number;
  stoppedAtSignal: boolean;
  path: Array<[number, number]>;
  progress: number;
  baseSpeed: number;
  laneOffset: number;
  isParked: boolean;
  isPolice: boolean;
  isStolen: boolean;
  alive: boolean;
}

export interface BuiltNashikCity {
  worldGroup: THREE.Group;
  colliders: ColliderBox[];
  surfaceZones: SurfaceZone[];
  doors: InteractableDoor[];
  animatedObjects: Array<{ update: (elapsed: number, dt: number) => void }>;
  npcActors: NpcPatrolActor[];
  vehicleActors: CityVehicleActor[];
  roadMaterial: THREE.MeshStandardMaterial;
  roadGraph: RoadNetworkGraph;
  districtChunks: CityDistrictChunk[];
  interactableMeshes: Map<string, THREE.Object3D>;
  voxelGroup: THREE.Group;
  gpsRouteLine: THREE.Line;
  updateGpsRouteLine: (waypoints: Array<[number, number]>) => void;
  updateStreaming: (focusX: number, focusZ: number, detailRadius?: number) => void;
  dispose: () => void;
}

function pointToSegmentDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 0.0001) return Math.hypot(wx, wz);
  const t = THREE.MathUtils.clamp((wx * vx + wz * vz) / lenSq, 0, 1);
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return Math.hypot(px - cx, pz - cz);
}

function bakeToBucket(
  bucket: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  px: number,
  py: number,
  pz: number,
  rotY = 0,
  rotX = 0
) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (geo.index) geo.dispose();
  if (nonIdx.attributes.tangent) nonIdx.deleteAttribute('tangent');
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(rotX, rotY, 0, 'YXZ');
  q.setFromEuler(e);
  m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(1, 1, 1));
  nonIdx.applyMatrix4(m);
  bucket.push(nonIdx);
}

function flushMergedBucket(
  parent: THREE.Group,
  bucket: THREE.BufferGeometry[],
  mat: THREE.Material,
  castShadow: boolean,
  receiveShadow: boolean
) {
  if (bucket.length === 0) return;
  const merged = mergeGeometries(bucket, false);
  bucket.forEach((g) => g.dispose());
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
}

function addHighwayGantry(
  parent: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  spanWidth: number,
  title: string,
  sub: string
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.7 });
  for (const sx of [-spanWidth / 2, spanWidth / 2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.4, 8), steelMat);
    col.position.set(sx, 3.2, 0);
    col.castShadow = true;
    g.add(col);
  }
  const truss = new THREE.Mesh(new THREE.BoxGeometry(spanWidth + 0.8, 0.36, 0.36), steelMat);
  truss.position.set(0, 6.2, 0);
  const sTex = createSignTexture(title, sub, '#064e3b', '#34d399', '#f8fafc');
  const board = new THREE.Mesh(new THREE.BoxGeometry(Math.min(spanWidth * 0.72, 10.5), 1.65, 0.22), new THREE.MeshBasicMaterial({ map: sTex }));
  board.position.set(0, 6.1, 0.24);
  const boardBack = board.clone();
  boardBack.position.z = -0.24;
  boardBack.rotation.y = Math.PI;
  g.add(truss, board, boardBack);
  parent.add(g);
}

function buildGraphRoadNetwork(
  parent: THREE.Group,
  graph: RoadNetworkGraph,
  anisotropy: number
): THREE.MeshStandardMaterial {
  const highwayPbr = createRoadLanePbr(anisotropy, 4, true);
  const streetPbr = createRoadLanePbr(anisotropy, 2, false);
  const plainPbr = createPooledAsphaltPbr(anisotropy);

  const highwayMat = new THREE.MeshStandardMaterial({
    map: highwayPbr.map,
    bumpMap: highwayPbr.bumpMap,
    bumpScale: 0.03,
    roughnessMap: highwayPbr.roughnessMap,
    roughness: 0.85,
    metalness: 0.08,
  });
  const streetMat = new THREE.MeshStandardMaterial({
    map: streetPbr.map,
    bumpMap: streetPbr.bumpMap,
    bumpScale: 0.03,
    roughnessMap: streetPbr.roughnessMap,
    roughness: 0.86,
    metalness: 0.08,
  });
  const junctionMat = new THREE.MeshStandardMaterial({
    map: plainPbr.map,
    bumpMap: plainPbr.bumpMap,
    bumpScale: 0.025,
    roughnessMap: plainPbr.roughnessMap,
    roughness: 0.88,
    metalness: 0.06,
  });

  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82 });
  const medianMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
  const speedBreakerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });
  const crosswalkTex = createZebraCrosswalkTexture(anisotropy);
  const crosswalkMat = new THREE.MeshStandardMaterial({
    map: crosswalkTex,
    transparent: true,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  // Precompute max road half-width at each node so sidewalks & medians trim cleanly back from junctions
  const edgeById = new Map<string, RoadEdge>();
  for (const e of graph.edges) {
    edgeById.set(e.id, e);
  }
  const nodeMaxHalfW: Record<string, number> = {};
  for (const [nid, inc] of Object.entries(graph.adjacency)) {
    let maxW = 0;
    for (const adj of inc) {
      const incEdge = edgeById.get(adj.edgeId);
      if (incEdge) maxW = Math.max(maxW, incEdge.width);
    }
    nodeMaxHalfW[nid] = maxW * 0.5;
  }

  const highwayBucket: THREE.BufferGeometry[] = [];
  const streetBucket: THREE.BufferGeometry[] = [];
  const plainBucket: THREE.BufferGeometry[] = [];
  const curbBucket: THREE.BufferGeometry[] = [];
  const medianBucket: THREE.BufferGeometry[] = [];
  const breakerBucket: THREE.BufferGeometry[] = [];
  const crosswalkBucket: THREE.BufferGeometry[] = [];

  const manholeSpots: Array<{ x: number; y: number; z: number }> = [];
  const studSpots: Array<{ x: number; y: number; z: number; rotY: number }> = [];

  for (const edge of graph.edges) {
    const n1 = graph.nodes[edge.from];
    const n2 = graph.nodes[edge.to];
    if (!n1 || !n2) continue;

    // Circular roundabout arc is rendered smoothly by buildDwarkaCircleLandmark
    if (edge.isRoundaboutArc) continue;

    const dx = n2.x - n1.x;
    const dz = n2.z - n1.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) continue;

    const dirX = dx / len;
    const dirZ = dz / len;
    const angle = Math.atan2(dx, dz);
    const mx = (n1.x + n2.x) * 0.5;
    const mz = (n1.z + n2.z) * 0.5;

    const useHighwayMat =
      edge.lanes >= 4 || edge.hasMedian || edge.roadClass === 'highway' || edge.roadClass === 'arterial';
    const slabBucket =
      (edge.roadClass === 'campus_access' || edge.roadClass === 'campus_internal') && edge.width < 10
        ? plainBucket
        : useHighwayMat
          ? highwayBucket
          : streetBucket;

    const slabY = edge.isBridge ? 0.105 : 0.045;
    const slabH = edge.isBridge ? 0.13 : 0.09;
    const geo = new THREE.BoxGeometry(edge.width, slabH, len);
    const uvAttr = geo.attributes.uv;
    const repV = Math.max(1, Math.round(len / 14));
    for (let k = 0; k < uvAttr.count; k++) {
      uvAttr.setY(k, uvAttr.getY(k) * repV);
    }
    uvAttr.needsUpdate = true;
    bakeToBucket(slabBucket, geo, mx, slabY, mz, angle);

    // Junction clearance trimming so sidewalks & medians NEVER poke into intersecting roads
    const startDeg = (graph.adjacency[edge.from] ?? []).length;
    const endDeg = (graph.adjacency[edge.to] ?? []).length;
    const startTrim = startDeg >= 2 ? Math.min(len * 0.28, (nodeMaxHalfW[edge.from] ?? 4) + 1.5) : 0.8;
    const endTrim = endDeg >= 2 ? Math.min(len * 0.28, (nodeMaxHalfW[edge.to] ?? 4) + 1.5) : 0.8;
    const curbLen = len - startTrim - endTrim;
    const curbOffsetAlong = (startTrim - endTrim) * 0.5;
    const cmx = mx + dirX * curbOffsetAlong;
    const cmz = mz + dirZ * curbOffsetAlong;

    if (edge.hasSidewalk && !edge.isBridge && curbLen > 3.0) {
      const curbW = useHighwayMat ? 1.5 : 1.15;
      for (const side of [-1, 1]) {
        const offX = Math.cos(angle) * side * (edge.width * 0.5 + curbW * 0.5);
        const offZ = -Math.sin(angle) * side * (edge.width * 0.5 + curbW * 0.5);
        bakeToBucket(curbBucket, new THREE.BoxGeometry(curbW, 0.15, curbLen), cmx + offX, 0.075, cmz + offZ, angle);
      }
    }

    if (edge.hasMedian && curbLen > 14 && !edge.isBridge) {
      bakeToBucket(medianBucket, new THREE.BoxGeometry(0.5, 0.18, curbLen * 0.86), cmx, 0.09, cmz, angle);
    }

    // Zebra Crosswalks & Stop Lines
    if (edge.hasCrosswalkAtStart && len > 18) {
      const dStart = Math.min(len * 0.3, edge.width * 0.45 + 3.4);
      bakeToBucket(
        crosswalkBucket,
        new THREE.PlaneGeometry(edge.width * 0.88, 3.4),
        n1.x + dirX * dStart,
        edge.isBridge ? 0.178 : 0.102,
        n1.z + dirZ * dStart,
        angle,
        -Math.PI / 2
      );
    }
    if (edge.hasCrosswalkAtEnd && len > 18) {
      const dEnd = Math.min(len * 0.3, edge.width * 0.45 + 3.4);
      bakeToBucket(
        crosswalkBucket,
        new THREE.PlaneGeometry(edge.width * 0.88, 3.4),
        n2.x - dirX * dEnd,
        edge.isBridge ? 0.178 : 0.102,
        n2.z - dirZ * dEnd,
        angle + Math.PI,
        -Math.PI / 2
      );
    }

    if (edge.hasSpeedBreaker && len > 12) {
      bakeToBucket(breakerBucket, new THREE.BoxGeometry(edge.width * 0.9, 0.11, 0.72), mx, 0.095, mz, angle);
    }

    if (!edge.isBridge && len > 32) {
      for (const t of [0.32, 0.68]) {
        const px = n1.x + dx * t;
        const pz = n1.z + dz * t;
        const off = edge.width * 0.34;
        manholeSpots.push({
          x: px + Math.cos(angle) * off,
          y: 0.098,
          z: pz - Math.sin(angle) * off,
        });
      }
    }
    if (!edge.isBridge && useHighwayMat && len > 24) {
      const studCount = Math.min(10, Math.floor(len / 16));
      for (let s = 1; s < studCount; s++) {
        const t = s / studCount;
        studSpots.push({
          x: n1.x + dx * t,
          y: 0.11,
          z: n1.z + dz * t,
          rotY: angle,
        });
      }
    }
  }

  // Smooth Asphalt Intersection Aprons at every graph node
  for (const node of Object.values(graph.nodes)) {
    const incident = graph.adjacency[node.id] ?? [];
    let maxW = 9;
    let hasBridgeOnly = true;
    for (const adj of incident) {
      const incEdge = edgeById.get(adj.edgeId);
      if (!incEdge) continue;
      maxW = Math.max(maxW, incEdge.width);
      if (!incEdge.isBridge) hasBridgeOnly = false;
    }
    const capY = hasBridgeOnly ? 0.12 : 0.048;
    const capR = maxW * 0.56;
    bakeToBucket(plainBucket, new THREE.CylinderGeometry(capR, capR, 0.092, 20), node.x, capY, node.z);
  }

  // Merge all static road geometry into just ~7 draw calls!
  flushMergedBucket(parent, highwayBucket, highwayMat, false, true);
  flushMergedBucket(parent, streetBucket, streetMat, false, true);
  flushMergedBucket(parent, plainBucket, junctionMat, false, true);
  flushMergedBucket(parent, curbBucket, curbMat, false, true);
  flushMergedBucket(parent, medianBucket, medianMat, true, true);
  flushMergedBucket(parent, breakerBucket, speedBreakerMat, false, true);
  flushMergedBucket(parent, crosswalkBucket, crosswalkMat, false, true);

  // Instanced Manhole Grates
  if (manholeSpots.length > 0) {
    const mhTex = createManholeTexture(anisotropy);
    const mhMat = new THREE.MeshStandardMaterial({
      map: mhTex,
      transparent: true,
      roughness: 0.65,
      metalness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const mhGeo = new THREE.CircleGeometry(0.45, 14);
    mhGeo.rotateX(-Math.PI / 2);
    const mhInst = new THREE.InstancedMesh(mhGeo, mhMat, manholeSpots.length);
    const dummy = new THREE.Object3D();
    manholeSpots.forEach((m, i) => {
      dummy.position.set(m.x, m.y, m.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mhInst.setMatrixAt(i, dummy.matrix);
    });
    mhInst.instanceMatrix.needsUpdate = true;
    mhInst.computeBoundingSphere();
    parent.add(mhInst);
  }

  // Instanced Reflective Highway Studs
  if (studSpots.length > 0) {
    const studGeo = new THREE.BoxGeometry(0.18, 0.045, 0.24);
    const studMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      roughness: 0.25,
    });
    const studInst = new THREE.InstancedMesh(studGeo, studMat, studSpots.length);
    const dummy = new THREE.Object3D();
    studSpots.forEach((st, i) => {
      dummy.position.set(st.x, st.y, st.z);
      dummy.rotation.set(0, st.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      studInst.setMatrixAt(i, dummy.matrix);
    });
    studInst.instanceMatrix.needsUpdate = true;
    studInst.computeBoundingSphere();
    parent.add(studInst);
  }

  // Overhead Highway Directional Gantries along NH-60 & Aurangabad Hwy
  addHighwayGantry(parent, -200, 146, Math.PI / 2, 19, 'NH-60 MUMBAI–AGRA HWY', '← DWARKA CIRCLE  |  OZAR & ADGAON →');
  addHighwayGantry(parent, 220, -274, Math.atan2(432.6, -330.6), 19, 'HAL OZAR CORRIDOR', '← ADGAON NAKA  |  HAL JUNIOR COLLEGE →');
  addHighwayGantry(parent, 100, 227, Math.atan2(292.5, 36), 19, 'NASHIK–AURANGABAD HWY', '← DWARKA HUB  |  MATOSHRI & MCOERC →');

  return highwayMat;
}

function buildGodavariRiverAndBridges(
  parent: THREE.Group,
  colliders: ColliderBox[],
  surfaceZones: SurfaceZone[],
  windTimeUniform: { value: number }
) {
  const riverZ = GODAVARI_RIVER_Z;
  const riverWidth = GODAVARI_RIVER_WIDTH;

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0e7490,
    roughness: 0.14,
    metalness: 0.52,
    emissive: 0x083344,
    emissiveIntensity: 0.28,
    polygonOffset: true,
    polygonOffsetFactor: 2,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRiverTime = windTimeUniform;
    shader.vertexShader = `uniform float uRiverTime;\nvarying vec2 vRiverXZ;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vRiverXZ = (modelMatrix * vec4(transformed, 1.0)).xz;
      transformed.z += sin(vRiverXZ.x * 0.16 + uRiverTime * 2.1) * 0.045 + cos(vRiverXZ.y * 0.28 - uRiverTime * 1.6) * 0.035;`
    );
    shader.fragmentShader = `uniform float uRiverTime;\nvarying vec2 vRiverXZ;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float ripple = sin(vRiverXZ.x * 0.35 + uRiverTime * 2.4) * cos(vRiverXZ.y * 0.55 - uRiverTime * 1.9);
      diffuseColor.rgb += vec3(0.03, 0.07, 0.09) * smoothstep(0.25, 0.95, ripple);`
    );
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2300, riverWidth, 96, 8), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.32, riverZ);
  water.receiveShadow = true;
  parent.add(water);

  // Stone ghats / banks along north and south edges of Godavari
  const ghatMat = new THREE.MeshStandardMaterial({ color: 0xb4a48b, roughness: 0.85 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
  for (const bankZ of [riverZ - riverWidth / 2 - 2.5, riverZ + riverWidth / 2 + 2.5]) {
    const ghat = new THREE.Mesh(new THREE.BoxGeometry(2300, 0.9, 5.5), ghatMat);
    ghat.position.set(0, -0.28, bankZ);
    ghat.receiveShadow = true;
    parent.add(ghat);
  }

  // River bank guardrails leaving openings at Holkar Bridge West and NH-60 Bridge East
  const westX = NASHIK_JUNCTIONS.godavariBridgeWest[0];
  const eastX = NASHIK_JUNCTIONS.godavariBridgeEast[0];
  const spans: Array<[number, number]> = [
    [-1000, Math.min(westX, eastX) - 14],
    [Math.min(westX, eastX) + 14, Math.max(westX, eastX) - 14],
    [Math.max(westX, eastX) + 14, 1000],
  ];
  for (const [sx1, sx2] of spans) {
    const len = sx2 - sx1;
    if (len < 6) continue;
    const cx = (sx1 + sx2) / 2;
    for (const gz of [riverZ - riverWidth / 2 - 1.5, riverZ + riverWidth / 2 + 1.5]) {
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(len, 1.0, 0.8), railMat);
      barrier.position.set(cx, 0.5, gz);
      parent.add(barrier);
      addCollider(colliders, cx, gz, len, 1.2, 2.5);
    }
  }

  // Two real bridges spanning the Godavari River with raised walkable/driveable SurfaceZones
  const deckHalfZ = riverWidth / 2 + 7;
  for (const [bx, label] of [
    [westX, 'HOLKAR / RAMWADI BRIDGE'],
    [eastX, 'NH-60 GODAVARI BRIDGE'],
  ] as Array<[number, string]>) {
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(19, 0.44, riverWidth + 14),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 })
    );
    deck.position.set(bx, -0.06, riverZ);
    deck.receiveShadow = true;
    parent.add(deck);

    surfaceZones.push({
      minX: bx - 9.2,
      maxX: bx + 9.2,
      minZ: riverZ - deckHalfZ,
      maxZ: riverZ + deckHalfZ,
      getY: () => 0.16,
    });

    // Smooth approach ramp surface zones on north and south bridge ends
    const northDeckEdge = riverZ - deckHalfZ;
    surfaceZones.push({
      minX: bx - 9.2,
      maxX: bx + 9.2,
      minZ: northDeckEdge - 6,
      maxZ: northDeckEdge,
      getY: (_px, pz) => THREE.MathUtils.lerp(0.08, 0.16, THREE.MathUtils.clamp((pz - (northDeckEdge - 6)) / 6, 0, 1)),
    });
    const southDeckEdge = riverZ + deckHalfZ;
    surfaceZones.push({
      minX: bx - 9.2,
      maxX: bx + 9.2,
      minZ: southDeckEdge,
      maxZ: southDeckEdge + 6,
      getY: (_px, pz) => THREE.MathUtils.lerp(0.16, 0.08, THREE.MathUtils.clamp((pz - southDeckEdge) / 6, 0, 1)),
    });

    for (const side of [-1, 1]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, riverWidth + 12), ghatMat);
      parapet.position.set(bx + side * 9.2, 0.65, riverZ);
      parapet.castShadow = true;
      parent.add(parapet);
      addCollider(colliders, bx + side * 9.2, riverZ, 0.8, riverWidth + 12, 1.6);

      for (const pz of [riverZ - 11, riverZ, riverZ + 11]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 2.2, 10), ghatMat);
        pier.position.set(bx + side * 7.5, -1.0, pz);
        parent.add(pier);
      }
    }

    const sTex = createSignTexture(label, 'GODAVARI RIVER CROSSING · NASHIK', '#0b1120', '#38bdf8', '#f8fafc');
    const archSign = new THREE.Mesh(new THREE.BoxGeometry(14, 1.6, 0.35), new THREE.MeshBasicMaterial({ map: sTex }));
    archSign.position.set(bx, 5.2, riverZ);
    parent.add(archSign);
  }
}

function buildDwarkaCircleLandmark(parent: THREE.Group, colliders: ColliderBox[]) {
  const [dx, dz] = NASHIK_JUNCTIONS.dwarkaCircle;
  const g = new THREE.Group();
  g.position.set(dx, 0, dz);

  // Smooth circular roundabout roadway (inner r=13.0, outer r=27.2 centered on dwarkaR=20.0)
  const ringAsphalt = new THREE.Mesh(
    new THREE.RingGeometry(13.0, 27.2, 48),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85, side: THREE.DoubleSide })
  );
  ringAsphalt.rotation.x = -Math.PI / 2;
  ringAsphalt.position.y = 0.068;
  ringAsphalt.receiveShadow = true;
  g.add(ringAsphalt);

  // Inner roundabout lane divider dashed ring
  const laneGuide = new THREE.Mesh(
    new THREE.RingGeometry(19.8, 20.2, 48),
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  laneGuide.rotation.x = -Math.PI / 2;
  laneGuide.position.y = 0.082;
  g.add(laneGuide);

  // Raised circular island curb & landscaped garden
  const innerCurb = new THREE.Mesh(
    new THREE.RingGeometry(12.2, 13.3, 48),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8, side: THREE.DoubleSide })
  );
  innerCurb.rotation.x = -Math.PI / 2;
  innerCurb.position.y = 0.14;
  g.add(innerCurb);

  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(12.4, 12.8, 0.42, 36),
    new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.9 })
  );
  island.position.y = 0.21;
  island.receiveShadow = true;
  g.add(island);
  addCollider(colliders, dx, dz, 14, 14, 4);

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 4.2, 1.6, 12),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.7 })
  );
  plinth.position.y = 1.0;
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 1.1, 8.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 })
  );
  spire.position.y = 5.4;
  const ringSignTex = createSignTexture('DWARKA CIRCLE', 'NASHIK CENTRAL JUNCTION · NH-60', '#0b1120', '#f59e0b', '#f8fafc');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.6, 0.35), new THREE.MeshBasicMaterial({ map: ringSignTex }));
  sign.position.y = 4.6;
  g.add(plinth, spire, sign);

  parent.add(g);
}

function buildFuelStationMesh(label: string, sub: string): THREE.Group {
  const g = new THREE.Group();
  const forecourtMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.36, metalness: 0.32 });
  const roofUpperMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
  const pumpMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const hoseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.95 });
  const amberLedMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.8 });
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });

  // Concrete drive-through forecourt pad + yellow lane stripe
  const pad = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.16, 9.2), forecourtMat);
  pad.position.y = 0.08;
  pad.receiveShadow = true;
  const laneMark = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.02, 0.25), amberLedMat);
  laneMark.position.set(0, 0.17, 2.2);
  g.add(pad, laneMark);

  // Double-layer illuminated canopy & columns
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.48, 8.2), canopyMat);
  canopy.position.y = 4.55;
  canopy.castShadow = true;
  const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.25, 7.6), roofUpperMat);
  canopyTop.position.y = 4.9;
  const soffitLight = new THREE.Mesh(
    new THREE.BoxGeometry(10.0, 0.06, 5.8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 0.75 })
  );
  soffitLight.position.y = 4.28;
  g.add(canopy, canopyTop, soffitLight);

  for (const sx of [-4.8, 4.8]) {
    for (const sz of [-2.0, 2.0]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 4.35, 10), pumpMat);
      col.position.set(sx, 2.2, sz);
      col.castShadow = true;
      g.add(col);
    }
  }

  // 4 Fuel Dispensers with Curved TubeGeometry Nozzles + Safety Bollards
  const hoseCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0.42, 1.45, 0),
    new THREE.Vector3(0.74, 1.12, 0.16),
    new THREE.Vector3(0.48, 0.82, 0.05)
  );
  const hoseGeo = new THREE.TubeGeometry(hoseCurve, 10, 0.032, 6, false);
  for (const px of [-2.4, 2.4]) {
    const island = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 1.2), roofUpperMat);
    island.position.set(px, 0.22, 0);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 0.68), pumpMat);
    pump.position.set(px, 1.08, 0);
    pump.castShadow = true;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.44, 0.72), trimMat);
    screen.position.set(px, 1.42, 0);
    const hoseL = new THREE.Mesh(hoseGeo, hoseMat);
    hoseL.position.set(px, 0, 0);
    const hoseR = hoseL.clone();
    hoseR.scale.x = -1;
    hoseR.position.set(px, 0, 0);
    g.add(island, pump, screen, hoseL, hoseR);

    for (const bx of [px - 0.82, px + 0.82]) {
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.85, 8), bollardMat);
      bol.position.set(bx, 0.52, 0.72);
      g.add(bol);
    }
  }

  // Mini-Mart Cashier Office & Tall Fuel Price / EV Pylon Totem
  const office = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 2.6), roofUpperMat);
  office.position.set(-4.2, 1.5, -5.6);
  office.castShadow = true;
  const officeGlass = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.4, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.5 })
  );
  officeGlass.position.set(-4.2, 1.65, -4.28);
  const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.2, 0.45), forecourtMat);
  pylon.position.set(7.4, 3.1, 2.8);
  const pylonTex = createSignTexture('PETROL ₹104', 'DIESEL ₹91 · EV', '#06201a', '#22c55e', '#fef08a');
  const pylonSign = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.2, 0.48), new THREE.MeshBasicMaterial({ map: pylonTex }));
  pylonSign.position.set(7.4, 4.7, 2.8);
  g.add(office, officeGlass, pylon, pylonSign);

  const sTex = createSignTexture(label, sub, '#06201a', '#22c55e', '#f8fafc');
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.15, 0.2), new THREE.MeshBasicMaterial({ map: sTex }));
  fascia.position.set(0, 4.65, 4.18);
  const fasciaBack = fascia.clone();
  fasciaBack.position.z = -4.18;
  fasciaBack.rotation.y = Math.PI;
  g.add(fascia, fasciaBack);

  return g;
}

function buildTrafficSignalPoles(
  parent: THREE.Group,
  spots: Array<[number, number]>,
  animatedObjects: Array<{ update: (elapsed: number, dt: number) => void }>
) {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
  const nsRed = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.1 });
  const nsAmber = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.1 });
  const nsGreen = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 });
  const ewRed = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 });
  const ewAmber = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.1 });
  const ewGreen = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.1 });

  for (const [sx, sz] of spots) {
    const g = new THREE.Group();
    g.position.set(sx, 0, sz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.9, 8), poleMat);
    post.position.y = 2.45;
    g.add(post);

    // North-South facing signal head
    const headNS = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 0.36), poleMat);
    headNS.position.set(0, 4.6, 0);
    const lNS1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), nsRed);
    lNS1.position.set(0, 4.95, 0.2);
    const lNS2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), nsAmber);
    lNS2.position.set(0, 4.6, 0.2);
    const lNS3 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), nsGreen);
    lNS3.position.set(0, 4.25, 0.2);
    const lNS1b = lNS1.clone();
    lNS1b.position.z = -0.2;
    const lNS2b = lNS2.clone();
    lNS2b.position.z = -0.2;
    const lNS3b = lNS3.clone();
    lNS3b.position.z = -0.2;

    // East-West facing signal head (mounted perpendicular on bracket arm)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.12), poleMat);
    arm.position.set(0.42, 4.6, 0);
    const headEW = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.25, 0.42), poleMat);
    headEW.position.set(0.82, 4.6, 0);
    const lEW1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ewRed);
    lEW1.position.set(1.02, 4.95, 0);
    const lEW2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ewAmber);
    lEW2.position.set(1.02, 4.6, 0);
    const lEW3 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ewGreen);
    lEW3.position.set(1.02, 4.25, 0);
    const lEW1b = lEW1.clone();
    lEW1b.position.x = 0.62;
    const lEW2b = lEW2.clone();
    lEW2b.position.x = 0.62;
    const lEW3b = lEW3.clone();
    lEW3b.position.x = 0.62;

    g.add(headNS, lNS1, lNS2, lNS3, lNS1b, lNS2b, lNS3b, arm, headEW, lEW1, lEW2, lEW3, lEW1b, lEW2b, lEW3b);
    parent.add(g);
  }

  animatedObjects.push({
    update: (elapsed) => {
      const phase = getTrafficSignalPhase(elapsed);
      nsGreen.emissiveIntensity = phase === 'green_ns' ? 1.55 : 0.08;
      nsAmber.emissiveIntensity = phase === 'amber_ns' ? 1.55 : 0.08;
      nsRed.emissiveIntensity = phase === 'green_ew' || phase === 'amber_ew' ? 1.55 : 0.08;

      ewGreen.emissiveIntensity = phase === 'green_ew' ? 1.55 : 0.08;
      ewAmber.emissiveIntensity = phase === 'amber_ew' ? 1.55 : 0.08;
      ewRed.emissiveIntensity = phase === 'green_ns' || phase === 'amber_ns' ? 1.55 : 0.08;
    },
  });
}

function addCampusLodShell(
  lodGroup: THREE.Group,
  anchor: InstitutionAnchor,
  title: string,
  colorHex: string,
  w: number,
  h: number,
  d: number
) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.set(anchor.x, h / 2, anchor.z - 6);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.5, 0.9, d + 1.5), accentMat);
  roof.position.set(anchor.x, h + 0.45, anchor.z - 6);
  const sTex = createSignTexture(title, 'APPROACHING CAMPUS', '#0b1120', colorHex, '#f8fafc');
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(Math.max(12, w * 0.7), 2.4, 0.5), new THREE.MeshBasicMaterial({ map: sTex }));
  beacon.position.set(anchor.x, h + 3.2, anchor.z - 6 + d / 2);
  lodGroup.add(box, roof, beacon);
}

export function buildNashikCityScene(
  spectrumBranchId: SpectrumBranchId,
  anisotropy: number,
  collectedMemories: string[],
  unlockedAchievements: string[],
  builtBlocks: Array<[number, number, number, string]>
): BuiltNashikCity {
  const worldGroup = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const surfaceZones: SurfaceZone[] = [];
  const doors: InteractableDoor[] = [];
  const animatedObjects: Array<{ update: (elapsed: number, dt: number) => void }> = [];
  const npcActors: NpcPatrolActor[] = [];
  const vehicleActors: CityVehicleActor[] = [];
  const districtChunks: CityDistrictChunk[] = [];
  const interactableMeshes = new Map<string, THREE.Object3D>();
  let isDisposed = false;
  const checkDisposed = () => isDisposed;

  const windTimeUniform = { value: 0 };
  animatedObjects.push({
    update: (elapsed) => {
      windTimeUniform.value = elapsed;
    },
  });

  const anchors = getAllInstitutionAnchors(spectrumBranchId);
  const roadGraph = buildNashikRoadGraph(spectrumBranchId);
  const roads: RoadSegmentDef[] = getNashikRoadNetwork(spectrumBranchId);
  const fuelLocations = getFuelStationLocations(spectrumBranchId);
  const branch = SPECTRUM_BRANCHES.find((b) => b.id === spectrumBranchId) ?? SPECTRUM_BRANCHES[0];

  // 1. Continuous Nashik Terrain split North & South of the Godavari River Channel
  const riverNorthEdge = GODAVARI_RIVER_Z - GODAVARI_RIVER_WIDTH / 2;
  const riverSouthEdge = GODAVARI_RIVER_Z + GODAVARI_RIVER_WIDTH / 2;

  const grassTexN = createGroundTexture('#4c6b42', '#3a5735', 'grass', anisotropy, 64, 34);
  const grassMatN = new THREE.MeshStandardMaterial({ map: grassTexN, roughness: 0.92, metalness: 0.02 });
  const northBank = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1100), grassMatN);
  northBank.rotation.x = -Math.PI / 2;
  northBank.position.set(0, 0, riverNorthEdge - 550);
  northBank.receiveShadow = true;

  const grassTexS = createGroundTexture('#536d45', '#3d5837', 'grass', anisotropy, 64, 32);
  const grassMatS = new THREE.MeshStandardMaterial({ map: grassTexS, roughness: 0.92, metalness: 0.02 });
  const southBank = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1020), grassMatS);
  southBank.rotation.x = -Math.PI / 2;
  southBank.position.set(0, 0, riverSouthEdge + 510);
  southBank.receiveShadow = true;

  const riverBed = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, GODAVARI_RIVER_WIDTH + 18),
    new THREE.MeshStandardMaterial({ color: 0x3b3629, roughness: 0.95 })
  );
  riverBed.rotation.x = -Math.PI / 2;
  riverBed.position.set(0, -0.85, GODAVARI_RIVER_Z);
  worldGroup.add(northBank, southBank, riverBed);

  // 2. Godavari River, Ghats & Road Bridges
  buildGodavariRiverAndBridges(worldGroup, colliders, surfaceZones, windTimeUniform);

  // 3. Canonical Graph-Driven Nashik Road Network (Lane PBR, Sidewalks, Crosswalks, Speed Breakers, Manholes & Animated Signals)
  const roadMaterial = buildGraphRoadNetwork(worldGroup, roadGraph, anisotropy);
  buildDwarkaCircleLandmark(worldGroup, colliders);

  buildTrafficSignalPoles(
    worldGroup,
    [
      [NASHIK_JUNCTIONS.dwarkaCircle[0] - 25, NASHIK_JUNCTIONS.dwarkaCircle[1] + 21],
      [NASHIK_JUNCTIONS.dwarkaCircle[0] + 25, NASHIK_JUNCTIONS.dwarkaCircle[1] - 21],
      [anchors[1].x + 56, anchors[1].roadEntryZ - 10],
      [NASHIK_JUNCTIONS.adgaonNaka[0] + 12, NASHIK_JUNCTIONS.adgaonNaka[1] + 10],
      [NASHIK_JUNCTIONS.eklahareTurnoff[0] - 11, NASHIK_JUNCTIONS.eklahareTurnoff[1] + 10],
    ],
    animatedObjects
  );

  // 4. Instanced Ambient Nashik City Skyline & Roadside Foliage (avoiding roads, river, campuses, houses & services)
  const isClearSpot = (x: number, z: number, minCampusDist = 82): boolean => {
    if (Math.abs(z - GODAVARI_RIVER_Z) < GODAVARI_RIVER_WIDTH / 2 + 26) return false;
    if (Math.hypot(x - NASHIK_JUNCTIONS.dwarkaCircle[0], z - NASHIK_JUNCTIONS.dwarkaCircle[1]) < 48) return false;
    for (const id of [1, 2, 3, 4, 5, 6] as WorldId[]) {
      const a = anchors[id];
      const rad = id === 6 ? 115 : minCampusDist;
      if (Math.hypot(x - a.x, z - a.z) < rad) return false;
    }
    for (const fh of FRIEND_HOUSES) {
      if (Math.hypot(x - fh.cityX, z - fh.cityZ) < 25) return false;
    }
    for (const h of CITY_SERVICES.hospitals) {
      if (Math.hypot(x - h.x, z - h.z) < 28) return false;
    }
    for (const p of CITY_SERVICES.policeStations) {
      if (Math.hypot(x - p.x, z - p.z) < 28) return false;
    }
    for (const gr of CITY_SERVICES.garages) {
      if (Math.hypot(x - gr.x, z - gr.z) < 28) return false;
    }
    for (const m of CITY_SERVICES.markets) {
      if (Math.hypot(x - m.x, z - m.z) < 24) return false;
    }
    for (const pk of CITY_SERVICES.parks) {
      if (Math.hypot(x - pk.x, z - pk.z) < 32) return false;
    }
    for (const cz of CITY_SERVICES.constructionZones) {
      if (Math.hypot(x - cz.x, z - cz.z) < 24) return false;
    }
    for (const vl of VILLAGE_LANDMARKS) {
      if (Math.hypot(x - vl.x, z - vl.z) < 42) return false;
    }
    for (const uc of URBAN_COMMERCIAL_STRIPS) {
      if (Math.hypot(x - uc.x, z - uc.z) < 26) return false;
    }
    for (const [fx, fz] of fuelLocations) {
      if (Math.hypot(x - fx, z - fz) < 22) return false;
    }
    for (const r of roads) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const d = pointToSegmentDist(x, z, r.points[i][0], r.points[i][1], r.points[i + 1][0], r.points[i + 1][1]);
        if (d < r.width * 0.5 + 16) return false;
      }
    }
    return true;
  };

  const cityBlockPositions: Array<{ x: number; z: number; w: number; h: number; d: number; col: number }> = [];
  const villageFieldGroves: Array<[number, number]> = [];
  const paletteHex = [0xd6dce5, 0xf1e4d1, 0xcbd5e1, 0xe2d4c0, 0xbfd4e8, 0xd8cec2];
  const villagePaletteHex = [0xfef3c7, 0xfde68a, 0xe7e5e4, 0xffedd5];
  for (let gx = -840; gx <= 840; gx += 62) {
    for (let gz = -760; gz <= 760; gz += 62) {
      const hash = Math.abs(Math.sin(gx * 0.13 + gz * 0.29));
      const jx = gx + (hash - 0.5) * 26;
      const jz = gz + (Math.cos(gx * 0.17 - gz * 0.11) - 0.5) * 24;
      if (Math.abs(jx) > CITY_HALF_EXTENT_X - 40 || Math.abs(jz) > CITY_HALF_EXTENT_Z - 40) continue;
      if (!isClearSpot(jx, jz)) continue;
      const idx = Math.floor(hash * 100);
      const inVillage = isVillageZoneXZ(jx, jz);
      if (inVillage) {
        if (idx % 4 === 0) {
          // Small low-rise rural farmstead house instead of tall urban tower
          cityBlockPositions.push({
            x: jx,
            z: jz,
            w: 7.2 + (idx % 2) * 1.8,
            h: 3.4 + (idx % 2) * 1.2,
            d: 6.4 + (idx % 2) * 1.4,
            col: villagePaletteHex[idx % villagePaletteHex.length],
          });
        } else {
          villageFieldGroves.push([jx, jz]);
        }
        continue;
      }
      if (idx % 3 === 0) continue;
      cityBlockPositions.push({
        x: jx,
        z: jz,
        w: 13 + (idx % 4) * 3.5,
        h: 7.5 + (idx % 5) * 3.9,
        d: 12 + ((idx + 2) % 4) * 3.2,
        col: paletteHex[idx % paletteHex.length],
      });
    }
  }
  if (villageFieldGroves.length > 0) {
    createInstancedTrees(worldGroup, villageFieldGroves, 0x2e7d32, colliders, windTimeUniform);
  }

  if (cityBlockPositions.length > 0) {
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const skylineTex = createCitySkylineTexture(anisotropy);
    const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: skylineTex, roughness: 0.72, metalness: 0.12 });
    const roofGeo = new THREE.BoxGeometry(1, 1, 1);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
    const tankGeo = new THREE.CylinderGeometry(0.68, 0.72, 1.35, 10);
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.25 });
    const instBuildings = new THREE.InstancedMesh(bGeo, bMat, cityBlockPositions.length);
    const instRoofs = new THREE.InstancedMesh(roofGeo, roofMat, cityBlockPositions.length);
    const instTanks = new THREE.InstancedMesh(tankGeo, tankMat, cityBlockPositions.length);
    instBuildings.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    cityBlockPositions.forEach((b, i) => {
      const rotY = ((i % 4) * Math.PI) / 16;
      dummy.position.set(b.x, b.h / 2, b.z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      instBuildings.setMatrixAt(i, dummy.matrix);
      color.setHex(b.col);
      instBuildings.setColorAt(i, color);

      dummy.position.set(b.x, b.h + 0.55, b.z);
      dummy.scale.set(b.w * 0.65, 1.1, b.d * 0.65);
      dummy.updateMatrix();
      instRoofs.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x + 1.4, b.h + 1.75, b.z - 1.2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instTanks.setMatrixAt(i, dummy.matrix);

      addCollider(colliders, b.x, b.z, b.w + 0.5, b.d + 0.5, b.h);
    });
    instBuildings.instanceMatrix.needsUpdate = true;
    instRoofs.instanceMatrix.needsUpdate = true;
    instTanks.instanceMatrix.needsUpdate = true;
    if (instBuildings.instanceColor) instBuildings.instanceColor.needsUpdate = true;
    instBuildings.computeBoundingSphere();
    instRoofs.computeBoundingSphere();
    instTanks.computeBoundingSphere();
    worldGroup.add(instBuildings, instRoofs, instTanks);
  }

  // City avenue trees along highways
  const cityTrees: Array<[number, number]> = [];
  for (const r of roads) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const [x1, z1] = r.points[i];
      const [x2, z2] = r.points[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const count = Math.min(8, Math.floor(len / 48));
      const nx = -(z2 - z1) / (len || 1);
      const nz = (x2 - x1) / (len || 1);
      for (let k = 1; k < count; k++) {
        const t = k / count;
        const px = THREE.MathUtils.lerp(x1, x2, t);
        const pz = THREE.MathUtils.lerp(z1, z2, t);
        for (const side of [-1, 1]) {
          const tx = px + nx * side * (r.width / 2 + 5.2);
          const tz = pz + nz * side * (r.width / 2 + 5.2);
          if (isClearSpot(tx, tz, 64)) {
            cityTrees.push([tx, tz]);
          }
        }
      }
    }
  }
  createInstancedTrees(worldGroup, cityTrees, 0x226835, colliders, windTimeUniform);

  // =========================================================================
  // 5. ALL 6 CAMPUS DISTRICTS (8 INSTITUTIONS) IN ONE CONTINUOUS CITY
  // =========================================================================

  // --- DISTRICT 1: HOLY FLOWER ENGLISH MEDIUM SCHOOL ---
  {
    const a = anchors[1];
    const ax = a.x;
    const az = a.z;
    const detail = new THREE.Group();
    const lod = new THREE.Group();
    const pavers = createGroundTexture('#94a3b8', '#64748b', 'campus_pavers', anisotropy, 6, 8);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(54, 48), new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.85 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(ax, 0.025, az);
    pad.receiveShadow = true;
    detail.add(pad);

    createStreetAndGate({
      worldGroup: detail,
      colliders,
      centerX: ax,
      roadZ: az + 28,
      gateZ: az + 18.5,
      width: 68,
      gateTitle: 'HOLY FLOWER ENGLISH MEDIUM SCHOOL',
      gateSub: 'Jail Road · Lokhande Mala · Nashik Road · Nursery – 3rd Std',
      accentHex: '#f59e0b',
      wallHex: 0xfde68a,
      anisotropy,
      skipRoad: true,
    });

    detail.add(
      buildInstitutionComplex({
        asset: getInstitutionAssetById('holy-flower'),
        anchorX: ax,
        anchorZ: az,
        anisotropy,
        colliders,
        surfaceZones,
        doors,
        signSub: 'Primary Wing · Nursery to 3rd Standard',
        boardHeading: 'HOLY FLOWER SCHOOL',
        boardLine1: 'Jail Road · Shriram Nagar · Nashik Road',
        boardLine2: 'Nursery – 3rd Std · Friend: Praful Rawale',
        boardKind: 'chalkboard',
        isDisposed: checkDisposed,
      })
    );

    const playgroundPad = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.95 })
    );
    playgroundPad.position.set(ax + 15, 0.05, az - 14);
    playgroundPad.receiveShadow = true;
    detail.add(playgroundPad);

    const swingMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5, metalness: 0.35 });
    const swingTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.14), swingMat);
    swingTop.position.set(ax + 19, 3.0, az - 18);
    detail.add(swingTop);
    for (const sx of [17, 21]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.1, 8), swingMat);
      post.position.set(ax + sx, 1.55, az - 18);
      detail.add(post);
    }

    createLodStreetLamps(detail, [[ax - 10, az + 21], [ax + 10, az + 21], [ax - 10, az + 9], [ax + 10, az + 9]]);
    createInstancedTrees(
      detail,
      [[ax - 28, az + 12], [ax - 28, az - 2], [ax + 27, az + 12], [ax + 27, az - 2], [ax - 18, az - 22], [ax + 18, az - 25]],
      0x2e7d32,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(detail, npcActors, [
      { id: 'amb_w1_1', x: ax - 11, z: az + 10, radius: 3.2, appearance: { shirtColor: '#f8fafc', pantsColor: '#1e293b', hairStyle: 'classic', hasBackpack: true } },
      { id: 'amb_w1_2', x: ax + 11, z: az - 6, radius: 2.8, appearance: { shirtColor: '#fef3c7', pantsColor: '#334155', hairStyle: 'parted', hasBackpack: true } },
    ]);

    addCampusLodShell(lod, a, 'HOLY FLOWER SCHOOL', '#f59e0b', 20, 8, 14);
    worldGroup.add(detail, lod);
    districtChunks.push({ worldId: 1, centerX: ax, centerZ: az, detailGroup: detail, lodShellGroup: lod });
  }

  // --- DISTRICT 2: K.K. WAGH ENGLISH MEDIUM SCHOOL ---
  {
    const a = anchors[2];
    const ax = a.x;
    const az = a.z;
    const detail = new THREE.Group();
    const lod = new THREE.Group();
    const pavers = createGroundTexture('#94a3b8', '#64748b', 'campus_pavers', anisotropy, 6, 8);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(58, 52), new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.85 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(ax, 0.025, az);
    pad.receiveShadow = true;
    detail.add(pad);

    createStreetAndGate({
      worldGroup: detail,
      colliders,
      centerX: ax,
      roadZ: az + 28,
      gateZ: az + 20,
      width: 74,
      gateTitle: 'K.K. WAGH ENGLISH MEDIUM SCHOOL',
      gateSub: 'Wadala Shivar · DGP Nagar-1 · Class 10: 61%',
      accentHex: '#38bdf8',
      wallHex: 0xcbd5e1,
      anisotropy,
      skipRoad: true,
    });

    detail.add(
      buildInstitutionComplex({
        asset: getInstitutionAssetById('kk-wagh'),
        anchorX: ax,
        anchorZ: az,
        anisotropy,
        colliders,
        surfaceZones,
        doors,
        signSub: '4th – 10th Standard · Class 10: 61% · Post-10th HTML & CSS',
        boardHeading: 'CLASS 10 (61%) → FIRST CODE',
        boardLine1: 'Wadala Shivar · Malhar Gund & Tejas Gholap',
        boardLine2: 'After 10th: Started HTML & CSS Web Dev',
        boardKind: 'chalkboard',
        isDisposed: checkDisposed,
      })
    );

    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.08, 18),
      new THREE.MeshStandardMaterial({ color: 0x3b7a47, roughness: 0.88 })
    );
    pitch.position.set(ax + 16, 0.04, az - 12);
    pitch.receiveShadow = true;
    detail.add(pitch);

    createLodStreetLamps(detail, [[ax - 12, az + 22], [ax + 12, az + 22], [ax + 12, az - 2]]);
    createInstancedTrees(
      detail,
      [[ax - 28, az + 14], [ax - 28, az], [ax + 29, az + 14], [ax + 29, az - 2], [ax - 20, az - 24], [ax + 20, az - 26]],
      0x15803d,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(detail, npcActors, [
      { id: 'amb_w2_1', x: ax - 13, z: az + 12, radius: 3.0, appearance: { shirtColor: '#bae6fd', pantsColor: '#1e293b', hairStyle: 'textured', hasBackpack: true } },
      { id: 'amb_w2_2', x: ax + 14, z: az - 2, radius: 3.4, appearance: { shirtColor: '#e0f2fe', pantsColor: '#0f172a', hairStyle: 'classic', glasses: true } },
    ]);

    addCampusLodShell(lod, a, 'K.K. WAGH SCHOOL', '#38bdf8', 22, 9, 14);
    worldGroup.add(detail, lod);
    districtChunks.push({ worldId: 2, centerX: ax, centerZ: az, detailGroup: detail, lodShellGroup: lod });
  }

  // --- DISTRICT 3: SPECTRUM CLASSES ---
  {
    const a = anchors[3];
    const ax = a.x;
    const az = a.z;
    const detail = new THREE.Group();
    const lod = new THREE.Group();
    const pavers = createGroundTexture('#94a3b8', '#64748b', 'pavement', anisotropy, 6, 8);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(54, 48), new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.85 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(ax, 0.025, az);
    pad.receiveShadow = true;
    detail.add(pad);

    createStreetAndGate({
      worldGroup: detail,
      colliders,
      centerX: ax,
      roadZ: az + 28,
      gateZ: az + 18,
      width: 68,
      gateTitle: 'SPECTRUM CLASSES',
      gateSub: `11th Standard (75%) · ${branch.name} · Confirm in Map [M]`,
      accentHex: '#38bdf8',
      wallHex: 0x64748b,
      anisotropy,
      skipRoad: true,
    });

    detail.add(
      buildInstitutionComplex({
        asset: getInstitutionAssetById('spectrum'),
        anchorX: ax,
        anchorZ: az,
        anisotropy,
        colliders,
        surfaceZones,
        doors,
        signSub: '11th Std: 75% · Reception, Classrooms & Upper Gallery',
        boardHeading: '11TH STD (75%) · FOUNDATIONS',
        boardLine1: 'Physics · Maths · JavaScript Curiosity',
        boardLine2: 'Walkable Stairs → 1st Floor Study Gallery',
        boardKind: 'whiteboard',
        isDisposed: checkDisposed,
      })
    );

    for (const [sx, sz, title, sub] of [
      [-22, 2, 'Nashik Stationery & Xerox', '11th Notes & Lab Prints'],
      [22, 2, 'Cafe & Tech Books', 'JavaScript References'],
    ] as Array<[number, number, string, string]>) {
      const shop = new THREE.Mesh(
        new THREE.BoxGeometry(9, 4.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 })
      );
      shop.position.set(ax + sx, 2.2, az + sz);
      shop.castShadow = true;
      detail.add(shop);
      addCollider(colliders, ax + sx, az + sz, 9, 8, 5);

      const sTex = createSignTexture(title, sub, '#0f172a', '#f59e0b', '#f8fafc');
      const sSign = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.2, 0.2), new THREE.MeshBasicMaterial({ map: sTex }));
      sSign.position.set(ax + sx, 3.8, az + sz + 4.1);
      detail.add(sSign);
    }

    createLodStreetLamps(detail, [[ax - 11, az + 20], [ax + 11, az + 20], [ax - 11, az + 8], [ax + 11, az + 8]]);
    createInstancedTrees(
      detail,
      [[ax - 27, az + 14], [ax + 27, az + 14], [ax - 25, az - 18], [ax + 26, az - 18]],
      0x166534,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(detail, npcActors, [
      { id: 'amb_w3_1', x: ax - 12, z: az + 7, radius: 2.5, appearance: { shirtColor: '#f1f5f9', pantsColor: '#334155', hairStyle: 'parted', hasBackpack: true } },
    ]);

    addCampusLodShell(lod, a, 'SPECTRUM CLASSES', '#38bdf8', 20, 10, 14);
    worldGroup.add(detail, lod);
    districtChunks.push({ worldId: 3, centerX: ax, centerZ: az, detailGroup: detail, lodShellGroup: lod });
  }

  // --- DISTRICT 4: HAL OZAR COLLEGE ---
  {
    const a = anchors[4];
    const ax = a.x;
    const az = a.z;
    const detail = new THREE.Group();
    const lod = new THREE.Group();
    const pavers = createGroundTexture('#94a3b8', '#64748b', 'campus_pavers', anisotropy, 6, 8);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(60, 52), new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.85 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(ax, 0.025, az);
    pad.receiveShadow = true;
    detail.add(pad);

    createStreetAndGate({
      worldGroup: detail,
      colliders,
      centerX: ax,
      roadZ: az + 28,
      gateZ: az + 20,
      width: 74,
      gateTitle: 'HAL OZAR JUNIOR COLLEGE',
      gateSub: 'Ozar Township · 12th Std: 57% · CET Prep · Aniket Kardile & Keshav',
      accentHex: '#f97316',
      wallHex: 0xe7d3b8,
      anisotropy,
      skipRoad: true,
    });

    detail.add(
      buildInstitutionComplex({
        asset: getInstitutionAssetById('hal-ozar'),
        anchorX: ax,
        anchorZ: az,
        anisotropy,
        colliders,
        surfaceZones,
        doors,
        signSub: '12th Std: 57% · CET Prep · React & Next.js (2 Websites)',
        boardHeading: 'HAL OZAR · 12TH & CET PREP',
        boardLine1: 'Friends: Aniket Kardile & Keshav',
        boardLine2: 'Built 2 Websites with React & Next.js',
        boardKind: 'whiteboard',
        isDisposed: checkDisposed,
      })
    );

    addCampusNoticeBoard(
      detail,
      colliders,
      ax - 15,
      az + 6.2,
      'HAL OZAR NOTICE BOARD',
      [
        'Class 12th Result: 57% Completed',
        'MHT-CET Practice Sessions',
        'Learned JS, React & Next.js',
        'Ozar Township Campus (20.1050°N)',
      ],
      '#f97316'
    );

    addParkingZone(detail, colliders, ax - 22, az + 12, [0xe2e8f0, 0x38bdf8, 0xf97316]);

    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.9 })
    );
    lawn.position.set(ax + 16, 0.05, az - 14);
    lawn.receiveShadow = true;
    detail.add(lawn);

    createLodStreetLamps(detail, [[ax - 12, az + 22], [ax + 12, az + 22], [ax - 14, az + 2], [ax + 14, az + 2]]);
    createInstancedTrees(
      detail,
      [[ax - 30, az + 14], [ax - 30, az - 4], [ax + 30, az + 14], [ax + 30, az - 4], [ax - 22, az - 24], [ax + 24, az - 26]],
      0x15803d,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(detail, npcActors, [
      { id: 'amb_w4_1', x: ax - 12, z: az + 14, radius: 3.0, appearance: { shirtColor: '#fed7aa', pantsColor: '#1e293b', hairStyle: 'classic', hasBackpack: true } },
      { id: 'amb_w4_2', x: ax + 14, z: az + 2, radius: 3.2, appearance: { shirtColor: '#f8fafc', pantsColor: '#334155', hairStyle: 'textured', glasses: true } },
    ]);

    addCampusLodShell(lod, a, 'HAL OZAR COLLEGE', '#f97316', 24, 10, 14);
    worldGroup.add(detail, lod);
    districtChunks.push({ worldId: 4, centerX: ax, centerZ: az, detailGroup: detail, lodShellGroup: lod });
  }

  // --- DISTRICT 5: BCS COLLEGE ---
  {
    const a = anchors[5];
    const ax = a.x;
    const az = a.z;
    const detail = new THREE.Group();
    const lod = new THREE.Group();
    const pavers = createGroundTexture('#94a3b8', '#64748b', 'campus_pavers', anisotropy, 6, 8);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(54, 48), new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.85 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(ax, 0.025, az);
    pad.receiveShadow = true;
    detail.add(pad);

    createStreetAndGate({
      worldGroup: detail,
      colliders,
      centerX: ax,
      roadZ: az + 28,
      gateZ: az + 18,
      width: 68,
      gateTitle: 'CET & BCS COLLEGE',
      gateSub: '4-Month Turning Point · Confirm Exact Campus in Map [M]',
      accentHex: '#a855f7',
      wallHex: 0xcbd5e1,
      anisotropy,
      skipRoad: true,
    });

    detail.add(
      buildInstitutionComplex({
        asset: getInstitutionAssetById('bcs-college'),
        anchorX: ax,
        anchorZ: az,
        anisotropy,
        colliders,
        surfaceZones,
        doors,
        signSub: '4 Months in BCS · Strategic Redirection Toward Engineering',
        boardHeading: 'BCS (4 MONTHS) → CLARITY',
        boardLine1: 'Not failure — a deliberate change in direction',
        boardLine2: 'Friend: Vivaan Rautela · Next: IT Engineering',
        boardKind: 'whiteboard',
        isDisposed: checkDisposed,
      })
    );

    const pavMat = new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.45, metalness: 0.25 });
    const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.35, 7.5), pavMat);
    pavRoof.position.set(ax + 13, 3.8, az - 13);
    pavRoof.castShadow = true;
    detail.add(pavRoof);
    for (const [px, pz] of [
      [9.7, -9.7], [16.3, -9.7], [9.7, -16.3], [16.3, -16.3],
    ]) {
      const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.8, 10), pavMat);
      pCol.position.set(ax + px, 1.9, az + pz);
      detail.add(pCol);
    }

    createLodStreetLamps(detail, [[ax - 10, az + 20], [ax + 10, az + 20], [ax - 11, az + 7], [ax + 11, az + 7]]);
    createInstancedTrees(
      detail,
      [[ax - 27, az + 14], [ax + 27, az + 14], [ax - 25, az - 18], [ax + 26, az - 18]],
      0x166534,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(detail, npcActors, [
      { id: 'amb_w5_1', x: ax - 12, z: az + 6, radius: 2.5, appearance: { shirtColor: '#e9d5ff', pantsColor: '#1e293b', hairStyle: 'classic', hasBackpack: true } },
    ]);

    addCampusLodShell(lod, a, 'BCS COLLEGE', '#a855f7', 20, 9, 14);
    worldGroup.add(detail, lod);
    districtChunks.push({ worldId: 5, centerX: ax, centerZ: az, detailGroup: detail, lodShellGroup: lod });
  }

  // --- DISTRICT 6: MATOSHRI EDUCATION CAMPUS (NURSING, PHARMACY & MCOERC) ---
  const voxelGroup = new THREE.Group();
  {
    const a = anchors[6];
    const ax = a.x;
    const az = a.z;
    const detail = new THREE.Group();
    const lod = new THREE.Group();

    const pavers = createGroundTexture('#94a3b8', '#64748b', 'campus_pavers', anisotropy, 14, 14);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(132, 118), new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.85 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(ax, 0.025, az - 8);
    pad.receiveShadow = true;
    detail.add(pad);

    createStreetAndGate({
      worldGroup: detail,
      colliders,
      centerX: ax,
      roadZ: az + 48,
      gateZ: az + 38,
      width: 126,
      gateTitle: 'MATOSHRI EDUCATION CAMPUS',
      gateSub: 'Eklahareshivar · Off Nashik–Aurangabad Hwy · Nursing · Pharmacy · MCOERC',
      accentHex: '#10b981',
      wallHex: 0xd6d3d1,
      anisotropy,
      skipRoad: true,
    });

    const gateHouse = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 3.1, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
    );
    gateHouse.position.set(ax - 7.5, 1.55, az + 34);
    gateHouse.castShadow = true;
    detail.add(gateHouse);
    addCollider(colliders, ax - 7.5, az + 34, 4.4, 3.8, 3.2);

    addParkingZone(detail, colliders, ax + 22, az + 31, [0x10b981, 0xf8fafc, 0x3b82f6]);

    // 1. Matoshri College of Nursing (West Wing facing East toward campus road)
    detail.add(
      buildInstitutionComplex({
        asset: getInstitutionAssetById('matoshri-nursing'),
        anchorX: ax,
        anchorZ: az,
        anisotropy,
        colliders,
        surfaceZones,
        doors,
        signSub: 'Campus Institution 1 of 3 (Layout Est.)',
        boardHeading: 'MATOSHRI COLLEGE OF NURSING',
        boardLine1: 'Eklahareshivar Shared Campus',
        boardLine2: 'Clinical Demonstration Ward & Lecture Hall',
        boardKind: 'whiteboard',
        isDisposed: checkDisposed,
      })
    );

    // 2. Matoshri College of Pharmacy (East Wing facing West toward campus road)
    detail.add(
      buildInstitutionComplex({
        asset: getInstitutionAssetById('matoshri-pharmacy'),
        anchorX: ax,
        anchorZ: az,
        anisotropy,
        colliders,
        surfaceZones,
        doors,
        signSub: 'Campus Institution 2 of 3 (Layout Est.)',
        boardHeading: 'MATOSHRI COLLEGE OF PHARMACY',
        boardLine1: 'Eklahareshivar Shared Campus',
        boardLine2: 'Pharmaceutics Chemistry Lab & Dispensary',
        boardKind: 'whiteboard',
        isDisposed: checkDisposed,
      })
    );

    // 3. MCOERC Engineering Complex (North Grand Building)
    detail.add(
      buildInstitutionComplex({
        asset: getInstitutionAssetById('mcoerc'),
        anchorX: ax,
        anchorZ: az,
        anisotropy,
        colliders,
        surfaceZones,
        doors,
        signSub: '1st Yr 6.68 SGPA · 2nd Yr 6.28 SGPA · 3rd Year IT (Sem 2)',
        boardHeading: 'MCOERC · KRISHNACODERS SUMMIT',
        boardLine1: 'Full-Stack · Android (10+) · Games (20+) · AI',
        boardLine2: 'Friends: Aniket Kardile & Tanmay Patil',
        boardKind: 'whiteboard',
        isDisposed: checkDisposed,
      })
    );

    addCampusNoticeBoard(
      detail,
      colliders,
      ax + 11,
      az + 20,
      'MCOERC ENGINEERING BULLETIN',
      [
        '1st Yr Sem 1: 6.68 SGPA (2 React Sites)',
        '2nd Yr Sem 2: 6.28 SGPA (4 React + Games)',
        'Android Studio: 10+ Dev Projects',
        '3rd Yr IT Sem 2: AI Agents & Hackathons',
      ],
      '#10b981'
    );

    const makeWingCanopy = (
      wx: number,
      wz: number,
      ww: number,
      wd: number,
      colorHex: number,
      title: string,
      sub: string,
      borderHex: string
    ) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.3 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.35, wd), mat);
      roof.position.set(wx, 4.4, wz);
      roof.castShadow = true;
      g.add(roof);

      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(ww, 0.1, wd),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
      );
      floor.position.set(wx, 0.05, wz);
      floor.receiveShadow = true;
      g.add(floor);

      for (const [cx, cz] of [
        [wx - ww / 2 + 0.4, wz - wd / 2 + 0.4],
        [wx + ww / 2 - 0.4, wz - wd / 2 + 0.4],
        [wx - ww / 2 + 0.4, wz + wd / 2 - 0.4],
        [wx + ww / 2 - 0.4, wz + wd / 2 - 0.4],
      ]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 10), mat);
        col.position.set(cx, 2.2, cz);
        col.castShadow = true;
        g.add(col);
        addCollider(colliders, cx, cz, 0.5, 0.5, 4.4);
      }

      const sTex = createSignTexture(title, sub, '#09111e', borderHex, '#f8fafc');
      const sign = new THREE.Mesh(new THREE.BoxGeometry(ww * 0.72, 1.35, 0.22), new THREE.MeshBasicMaterial({ map: sTex }));
      sign.position.set(wx, 5.25, wz + wd / 2 - 0.2);
      g.add(sign);
      detail.add(g);
    };

    makeWingCanopy(ax - 10, az - 14, 11, 9, 0x0369a1, 'MCOERC IT Computer Lab', 'Ch 7 · React & Full-Stack', '#38bdf8');
    makeWingCanopy(ax - 25, az - 22, 14, 14, 0x0f172a, '3rd Yr AI & Agents Wing', 'Ch 10 · 10 AI Projects & PolicyGuard', '#06b6d4');
    makeWingCanopy(ax + 20, az - 19, 19, 16, 0x312e81, 'Android (10+) & Games Studio (20+)', 'Ch 8–9 · Arcade & 3D Sandbox', '#f59e0b');
    makeWingCanopy(ax - 34, az - 40, 12, 10, 0x1e3a8a, 'MCOERC Central Library', 'Engineering References & Quiet Study', '#60a5fa');
    makeWingCanopy(ax + 34, az - 40, 12, 10, 0x065f46, 'Engineering Research Labs', 'Systems, Linux & DevOps Prototypes', '#34d399');

    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    for (const sx of [-37, -31]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.5, 4.5), shelfMat);
      shelf.position.set(ax + sx, 1.25, az - 40);
      shelf.castShadow = true;
      detail.add(shelf);
      addCollider(colliders, ax + sx, az - 40, 1.3, 4.7, 2.5);
    }

    const padMesh = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.42, metalness: 0.3 })
    );
    padMesh.position.set(ax + 23, 0.07, az - 14);
    padMesh.receiveShadow = true;
    detail.add(padMesh);

    voxelGroup.position.set(ax, 0, az);
    for (const [bx, by, bz, hex] of builtBlocks) {
      const blk = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.1, 1.1),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4, metalness: 0.2 })
      );
      blk.position.set(bx, by, bz);
      blk.castShadow = true;
      blk.receiveShadow = true;
      voxelGroup.add(blk);
    }
    detail.add(voxelGroup);

    const aiCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.5, 1),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.75, wireframe: true })
    );
    aiCore.position.set(ax - 25, 7.6, az - 22);
    detail.add(aiCore);
    animatedObjects.push({
      update: (elapsed) => {
        aiCore.rotation.y = elapsed * 0.65;
        aiCore.rotation.x = elapsed * 0.3;
      },
    });

    createLodStreetLamps(detail, [
      [ax - 10, az + 32], [ax + 10, az + 32], [ax - 10, az + 19], [ax + 10, az + 19],
      [ax - 12, az - 2], [ax + 12, az - 2], [ax - 12, az - 32], [ax + 12, az - 32],
    ]);
    createInstancedTrees(
      detail,
      [
        [ax - 60, az + 32], [ax - 60, az - 10], [ax - 58, az - 42], [ax + 60, az + 32],
        [ax + 60, az - 10], [ax + 58, az - 42], [ax - 22, az + 27], [ax + 22, az + 27],
      ],
      0x166534,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(detail, npcActors, [
      { id: 'amb_w6_1', x: ax - 14, z: az + 22, radius: 4.0, appearance: { shirtColor: '#38bdf8', pantsColor: '#1e293b', hairStyle: 'textured', hasBackpack: true } },
      { id: 'amb_w6_2', x: ax + 15, z: az + 4, radius: 3.5, appearance: { shirtColor: '#f8fafc', pantsColor: '#0f172a', hairStyle: 'parted', glasses: true, hasBackpack: true } },
      { id: 'amb_w6_3', x: ax - 34, z: az - 2, radius: 3.2, appearance: { shirtColor: '#10b981', pantsColor: '#1e293b', hairStyle: 'classic', hasBackpack: true } },
    ]);

    addCampusLodShell(lod, a, 'MATOSHRI CAMPUS · MCOERC', '#10b981', 46, 13, 20);
    worldGroup.add(detail, lod);
    districtChunks.push({ worldId: 6, centerX: ax, centerZ: az, detailGroup: detail, lodShellGroup: lod });
  }

  // 6. Painted Parking Spot Markers at Every Campus Entrance
  ([1, 2, 3, 4, 5, 6] as WorldId[]).forEach((id) => {
    const a = anchors[id];
    const [px, , pz] = a.parkingSpot;
    const wCfg = getWorldConfig(id);
    const bay = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.2, 24),
      new THREE.MeshBasicMaterial({ color: wCfg.accentColor, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    bay.rotation.x = -Math.PI / 2;
    bay.position.set(px, 0.06, pz);
    worldGroup.add(bay);
  });

  // 6b. Living Nashik City Services, Neighborhoods, Parks, Friend Houses & Construction
  for (const fh of FRIEND_HOUSES) {
    const house = buildResidentialHouse({
      x: fh.cityX,
      z: fh.cityZ,
      rotationY: fh.facingYaw,
      wallHex: fh.wallColor,
      roofHex: fh.roofColor,
      accentHex: fh.accentHex,
      friendName: fh.friendName,
      eraLabel: fh.eraLabel,
      anisotropy,
      colliders,
      surfaceZones,
    });
    worldGroup.add(house);
  }

  for (const h of CITY_SERVICES.hospitals) {
    const hosp = buildServiceBuilding({
      kind: 'hospital',
      x: h.x,
      z: h.z,
      rotationY: h.facingYaw,
      title: h.name,
      subtitle: h.subtitle,
      anisotropy,
      colliders,
      surfaceZones,
    });
    worldGroup.add(hosp);
  }

  for (const p of CITY_SERVICES.policeStations) {
    const pol = buildPoliceStationBuilding({
      x: p.x,
      z: p.z,
      rotationY: p.facingYaw,
      title: p.name,
      subtitle: p.subtitle,
      anisotropy,
      colliders,
      surfaceZones,
      animatedObjects,
    });
    worldGroup.add(pol);
  }

  for (const gr of CITY_SERVICES.garages) {
    const gar = buildGarageBuilding({
      x: gr.x,
      z: gr.z,
      rotationY: gr.facingYaw,
      title: gr.name,
      subtitle: gr.subtitle,
      colliders,
      surfaceZones,
    });
    worldGroup.add(gar);
  }

  for (const m of CITY_SERVICES.markets) {
    const shop = buildServiceBuilding({
      kind: 'shop',
      x: m.x,
      z: m.z,
      rotationY: m.facingYaw,
      title: m.name,
      subtitle: m.subtitle,
      anisotropy,
      colliders,
      surfaceZones,
    });
    worldGroup.add(shop);
  }

  for (const b of CITY_SERVICES.busStops) {
    const stop = buildBusStopShelter({
      x: b.x,
      z: b.z,
      label: b.label,
      colliders,
    });
    worldGroup.add(stop);
  }

  for (const pk of CITY_SERVICES.parks) {
    const turfTex = createGroundTexture('#2e7d32', '#256629', 'sports_turf', anisotropy, 4, 3);
    const parkPad = new THREE.Mesh(
      new THREE.PlaneGeometry(pk.w, pk.d),
      new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.88 })
    );
    parkPad.rotation.x = -Math.PI / 2;
    parkPad.position.set(pk.x, 0.03, pk.z);
    parkPad.receiveShadow = true;
    worldGroup.add(parkPad);

    createInstancedTrees(
      worldGroup,
      [
        [pk.x - pk.w * 0.42, pk.z - pk.d * 0.4],
        [pk.x + pk.w * 0.42, pk.z - pk.d * 0.4],
        [pk.x - pk.w * 0.42, pk.z + pk.d * 0.4],
      ],
      0x15803d,
      colliders,
      windTimeUniform
    );
  }

  for (const cz of CITY_SERVICES.constructionZones) {
    const site = buildConstructionSite({
      x: cz.x,
      z: cz.z,
      w: cz.w,
      d: cz.d,
      colliders,
    });
    worldGroup.add(site);
  }

  for (const vl of VILLAGE_LANDMARKS) {
    worldGroup.add(buildVillageCluster(vl, anisotropy, colliders));
  }

  for (const uc of URBAN_COMMERCIAL_STRIPS) {
    worldGroup.add(buildUrbanCommercialStrip(uc, anisotropy, colliders));
  }

  // Indian Highway Direction Gantries at key corridors
  const signDefs: Array<[number, number, number, string, string]> = [
    [-204, 162, 0.25, 'NH-60 NORTH → OZAR & ADGAON', 'Godavari Bridge · HAL Ozar College'],
    [-82, 240, 0.0, 'NASHIK–AURANGABAD HWY →', 'Eklahareshivar Rural · Matoshri Campus'],
    [-210, 372, 0.0, '← K.K. WAGH / DGP NAGAR', 'Holy Flower School · Jail Road →'],
    [432, -464, -0.6, 'OZAR GAOTHAN VILLAGE ↘', 'HAL Township · Gram Mandir · Farms'],
  ];
  for (const [sx, sz, syaw, heading, dest] of signDefs) {
    worldGroup.add(buildHighwayDirectionSign(sx, sz, syaw, heading, dest, colliders));
  }

  // 7. Graph-Following Roaming City Traffic + Parked Stealable Vehicles across Nashik
  const spawnVehicleActor = (opts: {
    id: string;
    category: VehicleCategory;
    color?: number;
    x: number;
    z: number;
    yaw?: number;
    edgeId?: string;
    edgeDir?: 1 | -1;
    edgeT?: number;
    path?: Array<[number, number]>;
    progress?: number;
    baseSpeed?: number;
    laneOffset?: number;
    isParked: boolean;
  }) => {
    const rig = createVehicleRig(opts.category, opts.color);
    rig.root.position.set(opts.x, 0.05, opts.z);
    rig.root.rotation.y = opts.yaw ?? 0;
    worldGroup.add(rig.root);
    vehicleActors.push({
      id: opts.id,
      category: opts.category,
      rig,
      x: opts.x,
      y: 0.05,
      z: opts.z,
      yaw: opts.yaw ?? 0,
      speed: 0,
      steer: 0,
      fuel: 85,
      hp: 100,
      maxHp: 100,
      homeX: opts.x,
      homeZ: opts.z,
      edgeId: opts.edgeId ?? '',
      edgeDir: opts.edgeDir ?? 1,
      edgeT: opts.edgeT ?? 0,
      stoppedAtSignal: false,
      path: opts.path ?? [[opts.x, opts.z]],
      progress: opts.progress ?? 0,
      baseSpeed: opts.baseSpeed ?? 14,
      laneOffset: opts.laneOffset ?? 3.4,
      isParked: opts.isParked,
      isPolice: opts.category === 'police_car',
      isStolen: false,
      alive: true,
    });
  };

  // Pick long arterial/highway/secondary/residential graph edges for realistic continuous AI traffic
  const roamableEdges = roadGraph.edges.filter(
    (e) =>
      e.roadClass !== 'campus_access' &&
      e.roadClass !== 'campus_internal' &&
      e.roadClass !== 'service' &&
      Math.hypot(
        roadGraph.nodes[e.to].x - roadGraph.nodes[e.from].x,
        roadGraph.nodes[e.to].z - roadGraph.nodes[e.from].z
      ) > 25
  );

  const trafficFleetSpecs: Array<{ category: VehicleCategory; color?: number; speed: number }> = [
    { category: 'auto', color: 0xfacc15, speed: 12.2 },
    { category: 'hatchback', color: 0xe2e8f0, speed: 15.0 },
    { category: 'scooter', color: 0x38bdf8, speed: 13.5 },
    { category: 'suv', color: 0x334155, speed: 16.5 },
    { category: 'motorcycle', color: 0xf97316, speed: 16.2 },
    { category: 'bus', color: 0xdc2626, speed: 14.0 },
    { category: 'police_car', speed: 18.0 },
    { category: 'sports', color: 0x64748b, speed: 16.5 },
    { category: 'van', color: 0x059669, speed: 14.8 },
    { category: 'ambulance', speed: 16.8 },
    { category: 'auto', color: 0xfacc15, speed: 12.5 },
    { category: 'police_car', speed: 18.0 },
    { category: 'bus', color: 0xdc2626, speed: 14.2 },
    { category: 'suv', color: 0x0f172a, speed: 17.5 },
    { category: 'hatchback', color: 0x3b82f6, speed: 15.2 },
    { category: 'scooter', color: 0xa855f7, speed: 13.0 },
    { category: 'motorcycle', color: 0xef4444, speed: 17.0 },
    { category: 'police_car', speed: 18.2 },
    { category: 'personal_sedan', color: 0xf8fafc, speed: 15.8 },
    { category: 'van', color: 0xd97706, speed: 14.5 },
    { category: 'auto', color: 0xfacc15, speed: 12.8 },
    { category: 'police_car', speed: 18.0 },
  ];

  trafficFleetSpecs.forEach((spec, idx) => {
    const edge = roamableEdges[(idx * 3) % Math.max(1, roamableEdges.length)];
    if (!edge) return;
    const dir: 1 | -1 = idx % 2 === 0 ? 1 : -1;
    const t = ((idx * 0.27) % 0.7) + 0.15;
    const nFrom = roadGraph.nodes[dir === 1 ? edge.from : edge.to];
    const nTo = roadGraph.nodes[dir === 1 ? edge.to : edge.from];
    const dx = nTo.x - nFrom.x;
    const dz = nTo.z - nFrom.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    // Indian left-hand side driving lane offset
    const laneOffset = -(edge.width * 0.24);
    const perpX = -dirZ;
    const perpZ = dirX;
    const sx = THREE.MathUtils.lerp(nFrom.x, nTo.x, t) + perpX * laneOffset;
    const sz = THREE.MathUtils.lerp(nFrom.z, nTo.z, t) + perpZ * laneOffset;

    spawnVehicleActor({
      id: `traffic_${idx}`,
      category: spec.category,
      color: spec.color,
      x: sx,
      z: sz,
      yaw: Math.atan2(dirX, dirZ),
      edgeId: edge.id,
      edgeDir: dir,
      edgeT: t,
      baseSpeed: spec.speed,
      laneOffset,
      isParked: false,
    });
  });

  // Sidewalk Pedestrians walking along paved Nashik corridors & markets
  addAmbientStudents(worldGroup, npcActors, [
    {
      id: 'ped_dwarka_1',
      x: NASHIK_JUNCTIONS.dwarkaCircle[0] - 26,
      z: NASHIK_JUNCTIONS.dwarkaCircle[1] + 24,
      radius: 0,
      displayName: 'Ramesh Jadhav',
      roleTitle: 'Dwarka Commuter',
      appearance: { shirtColor: '#f59e0b', pantsColor: '#1e293b', hairStyle: 'classic', role: 'citizen' },
      sidewalkPath: [
        [NASHIK_JUNCTIONS.dwarkaCircle[0] - 26, NASHIK_JUNCTIONS.dwarkaCircle[1] + 24],
        [CITY_SERVICES.markets[0].x - 8, CITY_SERVICES.markets[0].z + 10],
        [CITY_SERVICES.hospitals[0].x + 8, CITY_SERVICES.hospitals[0].z + 10],
      ],
    },
    {
      id: 'ped_dwarka_2',
      x: CITY_SERVICES.markets[0].x + 12,
      z: CITY_SERVICES.markets[0].z + 9,
      radius: 0,
      displayName: 'Sneha Kulkarni',
      roleTitle: 'Market Shopper',
      appearance: { shirtColor: '#ec4899', pantsColor: '#0f172a', hairStyle: 'parted', role: 'citizen', hasBackpack: true },
      sidewalkPath: [
        [CITY_SERVICES.markets[0].x + 12, CITY_SERVICES.markets[0].z + 9],
        [NASHIK_JUNCTIONS.dwarkaCircle[0] - 32, NASHIK_JUNCTIONS.dwarkaCircle[1] + 26],
        [CITY_SERVICES.busStops[0].x - 4, CITY_SERVICES.busStops[0].z + 8],
      ],
    },
    {
      id: 'ped_jail_1',
      x: anchors[1].x - 36,
      z: anchors[1].roadEntryZ - 8,
      radius: 0,
      displayName: 'Suresh More',
      roleTitle: 'Jail Road Resident',
      appearance: { shirtColor: '#38bdf8', pantsColor: '#334155', hairStyle: 'classic', role: 'citizen' },
      sidewalkPath: [
        [anchors[1].x - 38, anchors[1].roadEntryZ - 7],
        [anchors[1].x + 38, anchors[1].roadEntryZ - 7],
      ],
    },
    {
      id: 'ped_kkwagh_1',
      x: anchors[2].x - 42,
      z: anchors[2].roadEntryZ - 8,
      radius: 0,
      displayName: 'Meera Deshmukh',
      roleTitle: 'Morning Walker',
      appearance: { shirtColor: '#10b981', pantsColor: '#1e293b', hairStyle: 'textured', role: 'citizen' },
      sidewalkPath: [
        [anchors[2].x - 45, anchors[2].roadEntryZ - 8],
        [anchors[2].x + 45, anchors[2].roadEntryZ - 8],
      ],
    },
    {
      id: 'ped_bcs_1',
      x: anchors[5].x - 38,
      z: anchors[5].roadEntryZ - 8,
      radius: 0,
      displayName: 'Omkar Shinde',
      roleTitle: 'Gangapur Jogger',
      appearance: { shirtColor: '#e2e8f0', pantsColor: '#0f172a', hairStyle: 'textured', role: 'citizen' },
      sidewalkPath: [
        [anchors[5].x - 40, anchors[5].roadEntryZ - 8],
        [anchors[5].x + 36, anchors[5].roadEntryZ - 8],
      ],
    },
    {
      id: 'ped_ozar_1',
      x: anchors[4].x - 45,
      z: anchors[4].roadEntryZ + 10,
      radius: 0,
      displayName: 'Prakash Pawar',
      roleTitle: 'HAL Technician',
      appearance: { shirtColor: '#0284c7', pantsColor: '#1e293b', hairStyle: 'classic', role: 'worker' },
      sidewalkPath: [
        [anchors[4].x - 48, anchors[4].roadEntryZ + 10],
        [anchors[4].x + 48, anchors[4].roadEntryZ + 10],
      ],
    },
    {
      id: 'ped_matoshri_1',
      x: anchors[6].x - 38,
      z: anchors[6].z + 18,
      radius: 0,
      displayName: 'Neha Joshi',
      roleTitle: 'Campus Student',
      appearance: { shirtColor: '#14b8a6', pantsColor: '#1e293b', hairStyle: 'parted', role: 'student', hasBackpack: true },
      sidewalkPath: [
        [anchors[6].x - 36, anchors[6].z + 18],
        [anchors[6].x + 36, anchors[6].z + 18],
        [anchors[6].x + 6, anchors[6].z - 36],
      ],
    },
  ]);

  // Parked stealable vehicles outside Hospitals, Police Stations, Garages, Markets, Dwarka & Campuses
  const parkedFleet: Array<{ id: string; category: VehicleCategory; color?: number; x: number; z: number; yaw: number }> = [
    { id: 'parked_amb_0', category: 'ambulance', x: CITY_SERVICES.hospitals[0].x + 12, z: CITY_SERVICES.hospitals[0].z - 8, yaw: Math.PI },
    { id: 'parked_amb_1', category: 'ambulance', x: CITY_SERVICES.hospitals[1].x - 12, z: CITY_SERVICES.hospitals[1].z - 8, yaw: Math.PI },
    { id: 'parked_pol_0', category: 'police_car', x: CITY_SERVICES.policeStations[0].x + 11.4, z: CITY_SERVICES.policeStations[0].z + 0.4, yaw: 0 },
    { id: 'parked_pol_1', category: 'police_car', x: CITY_SERVICES.policeStations[1].x - 11.4, z: CITY_SERVICES.policeStations[1].z - 0.4, yaw: Math.PI },
    { id: 'parked_suv_garage_0', category: 'suv', color: 0x0ea5e9, x: CITY_SERVICES.garages[0].x + 4.4, z: CITY_SERVICES.garages[0].z - 12, yaw: Math.PI },
    { id: 'parked_sports_dwarka', category: 'sports', color: 0xdc2626, x: NASHIK_JUNCTIONS.dwarkaCircle[0] + 24, z: NASHIK_JUNCTIONS.dwarkaCircle[1] + 24, yaw: -Math.PI / 4 },
    { id: 'parked_moto_jail', category: 'motorcycle', color: 0xf97316, x: anchors[1].x - 18, z: anchors[1].z + 24, yaw: Math.PI / 2 },
    { id: 'parked_scooter_kkwagh', category: 'scooter', color: 0x38bdf8, x: anchors[2].x - 18, z: anchors[2].z + 24, yaw: Math.PI / 2 },
    { id: 'parked_auto_market', category: 'auto', color: 0xfacc15, x: CITY_SERVICES.markets[0].x + 11, z: CITY_SERVICES.markets[0].z + 7, yaw: 0 },
    { id: 'parked_van_ozar', category: 'van', color: 0x059669, x: anchors[4].x + 18, z: anchors[4].z + 24, yaw: 0 },
    { id: 'parked_hatch_bcs', category: 'hatchback', color: 0xe2e8f0, x: anchors[5].x - 18, z: anchors[5].z + 24, yaw: 0 },
  ];
  for (const pv of parkedFleet) {
    spawnVehicleActor({ ...pv, isParked: true });
  }

  // 8. World-Space Interactive Objects (Friends, Memories, Medals, Terminals, Bosses, Fuel, Houses, Services, Garages)
  const items = getCityInteractables(spectrumBranchId);
  for (const item of items) {
    if (item.kind === 'memory' && collectedMemories.includes(item.id)) continue;
    if (item.kind === 'medal' && item.achievementId && unlockedAchievements.includes(item.achievementId)) continue;

    let obj: THREE.Object3D;
    if (item.kind === 'fuel_station') {
      obj = buildFuelStationMesh(item.label, item.subtitle);
      obj.position.set(...item.position);
      addCollider(colliders, item.position[0] - 4.8, item.position[2] - 2.0, 0.8, 0.8, 4.4);
      addCollider(colliders, item.position[0] + 4.8, item.position[2] - 2.0, 0.8, 0.8, 4.4);
      addCollider(colliders, item.position[0] - 4.8, item.position[2] + 2.0, 0.8, 0.8, 4.4);
      addCollider(colliders, item.position[0] + 4.8, item.position[2] + 2.0, 0.8, 0.8, 4.4);
      addCollider(colliders, item.position[0] - 4.2, item.position[2] - 5.6, 4.6, 2.8, 3.0);
    } else if (
      item.kind === 'friend_house' ||
      item.kind === 'hospital' ||
      item.kind === 'police_station' ||
      item.kind === 'shop' ||
      item.kind === 'garage' ||
      item.kind === 'bus_stop' ||
      item.kind === 'combat_pad'
    ) {
      const markerGroup = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(item.kind === 'garage' ? 1.55 : 0.95, item.kind === 'garage' ? 1.95 : 1.25, 24),
        new THREE.MeshBasicMaterial({ color: item.color, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.09;
      markerGroup.add(ring);

      if (item.kind === 'combat_pad') {
        const padFloor = new THREE.Mesh(
          new THREE.BoxGeometry(8, 0.14, 8),
          new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.65 })
        );
        padFloor.position.y = 0.07;
        markerGroup.add(padFloor);
      }

      if (
        item.kind === 'hospital' ||
        item.kind === 'police_station' ||
        item.kind === 'shop' ||
        item.kind === 'garage' ||
        item.kind === 'combat_pad'
      ) {
        const roleShirt =
          item.kind === 'hospital'
            ? '#f8fafc'
            : item.kind === 'police_station'
              ? '#1e3a8a'
              : item.kind === 'garage'
                ? '#1e40af'
                : item.kind === 'combat_pad'
                  ? '#059669'
                  : '#f59e0b';
        const roleTitle =
          item.kind === 'hospital'
            ? 'Duty Doctor'
            : item.kind === 'police_station'
              ? 'Inspector'
              : item.kind === 'garage'
                ? 'Master Mechanic'
                : item.kind === 'combat_pad'
                  ? 'Sparring Coach'
                  : 'Shopkeeper';
        const npcRig = createRealisticNpcMesh(
          { shirtColor: roleShirt, pantsColor: '#0f172a', hairStyle: 'classic', glasses: item.kind === 'hospital' },
          item.color,
          true
        );
        const plateTex = createCompactNameplateTexture(
          item.kind === 'garage' ? 'Ramesh Mistry' : item.label.split(' ')[0],
          roleTitle,
          item.color
        );
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(2.1, 0.52),
          new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, side: THREE.DoubleSide })
        );
        plate.position.y = 2.42;
        npcRig.group.add(plate);
        if (item.kind === 'garage') {
          npcRig.group.position.set(2.4, 0, 0);
        }
        markerGroup.add(npcRig.group);
        npcActors.push({
          id: `npc_${item.id}`,
          rig: npcRig,
          homeX: item.position[0] + (item.kind === 'garage' ? 2.4 : 0),
          homeZ: item.position[2],
          patrolRadius: 0,
          phase: (item.position[0] + item.position[2]) * 0.2,
          interactRadius: item.radius + 1.0,
          isAmbient: false,
          displayName:
            item.kind === 'combat_pad'
              ? 'Coach Vikram'
              : item.kind === 'garage'
                ? 'Ramesh Mistry'
                : item.label.split(' ')[0],
          roleTitle,
          isFriendly: item.kind !== 'combat_pad',
          hp: 100,
          maxHp: 100,
          combatState: item.kind === 'combat_pad' ? 'sparring' : 'calm',
          staggerTimer: 0,
          recoveryTimer: 0,
          attackCooldown: 0,
          knockVx: 0,
          knockVz: 0,
        });
      }

      markerGroup.position.set(...item.position);
      obj = markerGroup;
    } else if (item.kind === 'npc') {
      const appearance: NpcAppearanceConfig = item.npcAppearance ?? {
        shirtColor: item.color,
        pantsColor: '#1e293b',
        hairStyle: 'classic',
        hasBackpack: false,
        patrolRadius: 0,
      };
      const npcRig = createRealisticNpcMesh(appearance, item.color, true);
      const plateTex = createCompactNameplateTexture(item.label.split(' (')[0], item.subtitle, item.color);
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 0.56),
        new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, side: THREE.DoubleSide })
      );
      plate.position.y = 2.45;
      npcRig.group.add(plate);
      npcRig.group.position.set(...item.position);
      obj = npcRig.group;

      npcActors.push({
        id: item.id,
        rig: npcRig,
        homeX: item.position[0],
        homeZ: item.position[2],
        patrolRadius: appearance.patrolRadius ?? 0,
        phase: (item.position[0] + item.position[2]) * 0.25,
        interactRadius: item.radius + 1.2,
        isAmbient: false,
        displayName: item.label.split(' (')[0],
        roleTitle: item.subtitle,
        isFriendly: true,
        hp: 100,
        maxHp: 100,
        combatState: 'calm',
        staggerTimer: 0,
        recoveryTimer: 0,
        attackCooldown: 0,
        knockVx: 0,
        knockVz: 0,
      });
    } else if (item.kind === 'memory' || item.kind === 'medal') {
      const g = new THREE.Group();
      const orb = new THREE.Mesh(
        item.kind === 'medal' ? new THREE.CylinderGeometry(0.52, 0.52, 0.16, 20) : new THREE.OctahedronGeometry(0.5, 1),
        new THREE.MeshStandardMaterial({
          color: item.color,
          emissive: item.color,
          emissiveIntensity: 0.78,
          roughness: 0.2,
          metalness: 0.65,
        })
      );
      if (item.kind === 'medal') orb.rotation.x = Math.PI / 2;
      orb.position.y = 1.3;
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.04, 8, 24),
        new THREE.MeshBasicMaterial({ color: item.color, transparent: true, opacity: 0.65 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.08;
      g.add(orb, halo);
      g.position.set(...item.position);
      animatedObjects.push({
        update: (elapsed) => {
          orb.rotation.y = elapsed * 1.5;
          orb.position.y = 1.3 + Math.sin(elapsed * 2.2) * 0.16;
        },
      });
      obj = g;
    } else if (item.kind === 'boss') {
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.85, 0.55, 8),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.7 })
      );
      plinth.position.y = 0.275;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.9, 0),
        new THREE.MeshStandardMaterial({ color: item.color, emissive: item.color, emissiveIntensity: 0.85, roughness: 0.18, metalness: 0.45 })
      );
      crystal.position.y = 2.05;
      const signTex = createSignTexture(item.label, 'CHALLENGE · PRESS E', '#090d16', item.color, '#ffffff');
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.1), new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }));
      sign.position.y = 3.55;
      g.add(plinth, crystal, sign);
      g.position.set(...item.position);
      animatedObjects.push({
        update: (elapsed) => {
          crystal.rotation.y = elapsed * 1.2;
          crystal.position.y = 2.05 + Math.sin(elapsed * 2.1) * 0.16;
        },
      });
      obj = g;
    } else {
      obj = createTerminalMesh(item.color, item.label, item.subtitle);
      obj.position.set(...item.position);
      addCollider(colliders, item.position[0], item.position[2], 1.5, 0.9, 2.2);
    }

    worldGroup.add(obj);
    interactableMeshes.set(item.id, obj);
  }

  // 9. Pre-Allocated Glowing 3D GPS Route Ribbon across Nashik City (Zero GC thrashing)
  const MAX_GPS_POINTS = 96;
  const gpsBuffer = new Float32Array(MAX_GPS_POINTS * 3);
  const gpsGeo = new THREE.BufferGeometry();
  const gpsPosAttr = new THREE.BufferAttribute(gpsBuffer, 3);
  gpsPosAttr.setUsage(THREE.DynamicDrawUsage);
  gpsGeo.setAttribute('position', gpsPosAttr);
  gpsGeo.setDrawRange(0, 0);

  const gpsMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });
  const gpsRouteLine = new THREE.Line(gpsGeo, gpsMat);
  gpsRouteLine.frustumCulled = false;
  worldGroup.add(gpsRouteLine);

  const updateGpsRouteLine = (waypoints: Array<[number, number]>) => {
    if (waypoints.length < 2) {
      gpsRouteLine.visible = false;
      gpsGeo.setDrawRange(0, 0);
      return;
    }
    gpsRouteLine.visible = true;
    const count = Math.min(MAX_GPS_POINTS, waypoints.length);
    for (let i = 0; i < count; i++) {
      gpsBuffer[i * 3] = waypoints[i][0];
      gpsBuffer[i * 3 + 1] = 0.35;
      gpsBuffer[i * 3 + 2] = waypoints[i][1];
    }
    gpsPosAttr.needsUpdate = true;
    gpsGeo.setDrawRange(0, count);
  };

  const updateStreaming = (focusX: number, focusZ: number, detailRadius = 350) => {
    for (const chunk of districtChunks) {
      const dist = Math.hypot(chunk.centerX - focusX, chunk.centerZ - focusZ);
      const showDetail = dist <= detailRadius;
      chunk.detailGroup.visible = showDetail;
      chunk.lodShellGroup.visible = !showDetail;
    }
  };

  const dispose = () => {
    isDisposed = true;
    worldGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh || (child as THREE.Line).isLine) {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!m) return;
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) std.map.dispose();
          if (std.bumpMap) std.bumpMap.dispose();
          if (std.roughnessMap) std.roughnessMap.dispose();
          m.dispose();
        });
      }
    });
  };

  return {
    worldGroup,
    colliders,
    surfaceZones,
    doors,
    animatedObjects,
    npcActors,
    vehicleActors,
    roadMaterial,
    roadGraph,
    districtChunks,
    interactableMeshes,
    voxelGroup,
    gpsRouteLine,
    updateGpsRouteLine,
    updateStreaming,
    dispose,
  };
}
