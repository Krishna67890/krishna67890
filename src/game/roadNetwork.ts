import {
  CombatTargetTelemetry,
  RoadClass,
  RoadEdge,
  RoadNetworkGraph,
  RoadNode,
  SpectrumBranchId,
  TrafficSignalPhase,
  WorldId,
} from '../types/game';
import {
  CITY_SERVICES,
  FRIEND_HOUSES,
  GODAVARI_RIVER_WIDTH,
  GODAVARI_RIVER_Z,
  NASHIK_JUNCTIONS,
  getAllInstitutionAnchors,
  getFuelStationLocations,
} from './nashikCityCoords';

export interface RoadSegmentDef {
  id: string;
  name: string;
  width: number;
  points: Array<[number, number]>;
  hasMedian?: boolean;
  roadClass?: RoadClass;
  isRoundaboutArc?: boolean;
}

export interface RoadSnapResult {
  edge: RoadEdge;
  projX: number;
  projZ: number;
  t: number;
  dist: number;
}

export interface RoadPathResult {
  waypoints: Array<[number, number]>;
  nodeIds: string[];
  totalLength: number;
  snappedStart: RoadSnapResult;
  snappedEnd: RoadSnapResult;
}

export interface RoadNetworkValidationReport {
  valid: boolean;
  nodeCount: number;
  edgeCount: number;
  unreachableInstitutions: string[];
  isolatedNodes: string[];
  deadEndNodes: string[];
  disconnectedBuildings: string[];
  buildingIntersections: Array<{ edgeId: string; obstacleLabel: string }>;
  edgeCrossings: Array<{ edgeA: string; edgeB: string; x: number; z: number }>;
  edgeOverlaps: Array<{ edgeA: string; edgeB: string; dist: number }>;
  acuteJunctions: Array<{ nodeId: string; edgeA: string; edgeB: string; angleDeg: number }>;
}

const graphCache = new Map<SpectrumBranchId, RoadNetworkGraph>();

export function pointToSegmentProjection(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { x: number; z: number; t: number; dist: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 0.0001) {
    return { x: ax, z: az, t: 0, dist: Math.hypot(wx, wz) };
  }
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const x = ax + vx * t;
  const z = az + vz * t;
  return { x, z, t, dist: Math.hypot(px - x, pz - z) };
}

/**
 * Deterministic real-time traffic signal cycle for Nashik intersections.
 * 20s full cycle: 8s N-S Green, 2s N-S Amber, 8s E-W Green, 2s E-W Amber.
 */
export function getTrafficSignalPhase(elapsedSec: number, junctionOffsetSec = 0): TrafficSignalPhase {
  const cycle = ((elapsedSec + junctionOffsetSec) % 20 + 20) % 20;
  if (cycle < 8.0) return 'green_ns';
  if (cycle < 10.0) return 'amber_ns';
  if (cycle < 18.0) return 'green_ew';
  return 'amber_ew';
}

export function isTrafficAllowedAtSignal(
  dirX: number,
  dirZ: number,
  phase: TrafficSignalPhase
): boolean {
  const nsDominant = Math.abs(dirZ) >= Math.abs(dirX);
  if (nsDominant) return phase === 'green_ns';
  return phase === 'green_ew';
}

export function buildNashikRoadGraph(spectrumBranchId: SpectrumBranchId = 'pending'): RoadNetworkGraph {
  const cached = graphCache.get(spectrumBranchId);
  if (cached) return cached;

  const a = getAllInstitutionAnchors(spectrumBranchId);
  const j = NASHIK_JUNCTIONS;
  const westBridgeX = j.godavariBridgeWest[0];
  const eastBridgeX = j.godavariBridgeEast[0];
  const bridgeSouthZ = GODAVARI_RIVER_Z + GODAVARI_RIVER_WIDTH / 2 + 16; // 114
  const bridgeNorthZ = GODAVARI_RIVER_Z - GODAVARI_RIVER_WIDTH / 2 - 16; // 50
  const [dcx, dcz] = j.dwarkaCircle;
  const dwarkaR = 20.0; // True circular roundabout centerline inside Dwarka asphalt ring

  const nodes: Record<string, RoadNode> = {};
  const edges: RoadEdge[] = [];

  const addNode = (node: RoadNode) => {
    nodes[node.id] = node;
  };

  const addEdge = (edge: RoadEdge) => {
    if (!nodes[edge.from] || !nodes[edge.to]) {
      throw new Error(`RoadEdge ${edge.id} references missing node (${edge.from} -> ${edge.to})`);
    }
    edges.push(edge);
  };

  // 1. Dwarka Circle Roundabout (4 Cardinal Junction Nodes + 4 Orthogonal Approach Nodes)
  addNode({ id: 'dwarka_n', x: dcx, z: dcz - dwarkaR, kind: 'roundabout', label: 'Dwarka North', signalControlled: true });
  addNode({ id: 'dwarka_e', x: dcx + dwarkaR, z: dcz, kind: 'roundabout', label: 'Dwarka East', signalControlled: true });
  addNode({ id: 'dwarka_s', x: dcx, z: dcz + dwarkaR, kind: 'roundabout', label: 'Dwarka South', signalControlled: true });
  addNode({ id: 'dwarka_w', x: dcx - dwarkaR, z: dcz, kind: 'roundabout', label: 'Dwarka West', signalControlled: true });

  addNode({ id: 'dwarka_n_app', x: dcx, z: 146, kind: 'intersection', label: 'Dwarka NH-60 North Gate' });
  addNode({ id: 'dwarka_e_app', x: -286, z: dcz, kind: 'waypoint', label: 'Dwarka East Approach' });
  addNode({ id: 'dwarka_s_app', x: dcx, z: 260, kind: 'intersection', label: 'Dwarka Civic Crossing' });
  addNode({ id: 'dwarka_w_app', x: -400, z: dcz, kind: 'intersection', label: 'Dwarka West Gate' });

  // 2. Major City Highway & Arterial Junctions (Monotonic West->East along Jail Road!)
  addNode({ id: 'jail_jct', x: -104, z: a[1].roadEntryZ, kind: 'intersection', label: 'Jail Road Junction', signalControlled: true });
  addNode({ id: 'adgaon_naka', x: j.adgaonNaka[0], z: j.adgaonNaka[1], kind: 'intersection', label: 'Adgaon Naka NH-60', signalControlled: true });
  addNode({ id: 'ozar_turnoff', x: j.ozarTurnoff[0], z: j.ozarTurnoff[1], kind: 'intersection', label: 'Ozar Turnoff', signalControlled: false });
  addNode({ id: 'eklahare_turnoff', x: j.eklahareTurnoff[0], z: j.eklahareTurnoff[1], kind: 'intersection', label: 'Eklahareshivar Junction', signalControlled: true });

  // 3. Godavari River Bridges (Holkar West & NH-60 East)
  addNode({ id: 'bridge_w_s', x: westBridgeX, z: bridgeSouthZ, elevationY: 0.08, kind: 'bridge_end', label: 'Holkar Bridge South' });
  addNode({ id: 'bridge_w_n', x: westBridgeX, z: bridgeNorthZ, elevationY: 0.08, kind: 'bridge_end', label: 'Holkar Bridge North' });
  addNode({ id: 'bridge_e_s', x: eastBridgeX, z: bridgeSouthZ, elevationY: 0.08, kind: 'bridge_end', label: 'NH-60 Bridge South' });
  addNode({ id: 'bridge_e_n', x: eastBridgeX, z: bridgeNorthZ, elevationY: 0.08, kind: 'bridge_end', label: 'NH-60 Bridge North' });

  // 4. Intermediate Corridor & Neighborhood Nodes
  addNode({ id: 'dwarka_sw', x: dcx, z: 304, kind: 'intersection', label: 'Dwarka South Avenue' });
  addNode({ id: 'wadala_e', x: -280, z: a[1].roadEntryZ, kind: 'intersection', label: 'Wadala East Link' });
  addNode({ id: 'jail_west_mid', x: -206, z: a[1].roadEntryZ, kind: 'intersection', label: 'Jail Road Civic Junction' });
  addNode({ id: 'jail_east_ext', x: -44, z: 420, kind: 'intersection', label: 'Jail Road South-East' });

  addNode({ id: 'nh60_fuel_t', x: -262, z: 146, kind: 'intersection', label: 'NH-60 Dwarka Fuel Turn' });
  addNode({ id: 'nh60_sw', x: -140, z: 146, kind: 'waypoint', label: 'NH-60 Dwarka Approach' });
  addNode({ id: 'nh60_bridge_se', x: eastBridgeX, z: 146, kind: 'waypoint', label: 'NH-60 Bridge Turn' });
  addNode({ id: 'aurangabad_mid', x: -110, z: dcz, kind: 'intersection', label: 'Aurangabad Hwy West' });
  addNode({ id: 'north_park_edge', x: -265, z: bridgeNorthZ, kind: 'intersection', label: 'Godavari North Bank' });
  addNode({ id: 'north_park_gate', x: -212, z: bridgeNorthZ, kind: 'service', label: 'Godavari Park Entrance' });
  addNode({ id: 'north_bank_w', x: -265, z: -45, kind: 'waypoint' });
  addNode({ id: 'north_bank_m', x: -150, z: -45, kind: 'intersection', label: 'Panchavati Link' });
  addNode({ id: 'ring_east_mid', x: 58, z: 30, kind: 'intersection', label: 'Tapovan East Ring' });
  addNode({ id: 'eklahare_north_loop', x: 420, z: 120, kind: 'waypoint', label: 'Eklahare Outer Ring' });

  // 5. Institutional Campus Frontage, Gate, Hub & Parking Nodes (All 8 Institutions!)
  // W1: Holy Flower
  addNode({ id: 'w1_road', x: a[1].x, z: a[1].roadEntryZ, kind: 'campus_frontage', worldId: 1, label: 'Holy Flower Frontage' });
  addNode({ id: 'w1_gate', x: a[1].x, z: a[1].z + 18.5, kind: 'campus_gate', worldId: 1, label: 'Holy Flower Gate' });
  addNode({ id: 'w1_parking', x: a[1].parkingSpot[0], z: a[1].parkingSpot[2], kind: 'parking', worldId: 1, label: 'Holy Flower Parking' });

  // W2: K.K. Wagh
  addNode({ id: 'w2_road_e', x: a[2].x + 50, z: a[2].roadEntryZ, kind: 'intersection', worldId: 2 });
  addNode({ id: 'w2_road', x: a[2].x, z: a[2].roadEntryZ, kind: 'campus_frontage', worldId: 2, label: 'K.K. Wagh Frontage' });
  addNode({ id: 'w2_road_w', x: a[2].x - 52, z: a[2].roadEntryZ, kind: 'waypoint', worldId: 2 });
  addNode({ id: 'w2_gate', x: a[2].x, z: a[2].z + 20, kind: 'campus_gate', worldId: 2, label: 'K.K. Wagh Gate' });
  addNode({ id: 'w2_parking', x: a[2].parkingSpot[0], z: a[2].parkingSpot[2], kind: 'parking', worldId: 2, label: 'K.K. Wagh Parking' });

  // W3: Spectrum Classes (Dynamic branch placement)
  addNode({ id: 'w3_road_w', x: a[3].x - 42, z: a[3].roadEntryZ, kind: 'intersection', worldId: 3 });
  addNode({ id: 'w3_road', x: a[3].x, z: a[3].roadEntryZ, kind: 'campus_frontage', worldId: 3, label: 'Spectrum Frontage' });
  addNode({ id: 'w3_road_e', x: a[3].x + 42, z: a[3].roadEntryZ, kind: 'intersection', worldId: 3 });
  addNode({ id: 'w3_gate', x: a[3].x, z: a[3].z + 18, kind: 'campus_gate', worldId: 3, label: 'Spectrum Gate' });
  addNode({ id: 'w3_parking', x: a[3].parkingSpot[0], z: a[3].parkingSpot[2], kind: 'parking', worldId: 3, label: 'Spectrum Parking' });

  // W4: HAL Ozar College
  addNode({ id: 'w4_road_w', x: a[4].x - 56, z: a[4].roadEntryZ, kind: 'intersection', worldId: 4 });
  addNode({ id: 'w4_road', x: a[4].x, z: a[4].roadEntryZ, kind: 'campus_frontage', worldId: 4, label: 'HAL Ozar Frontage' });
  addNode({ id: 'w4_road_e', x: a[4].x + 56, z: a[4].roadEntryZ, kind: 'intersection', worldId: 4 });
  addNode({ id: 'w4_loop_ne', x: a[4].x + 92, z: a[4].z - 36, kind: 'waypoint', worldId: 4 });
  addNode({ id: 'w4_loop_n', x: a[4].x - 28, z: a[4].z - 52, kind: 'waypoint', worldId: 4 });
  addNode({ id: 'w4_loop_nw', x: a[4].x - 85, z: a[4].z - 20, kind: 'waypoint', worldId: 4 });
  addNode({ id: 'w4_gate', x: a[4].x, z: a[4].z + 20, kind: 'campus_gate', worldId: 4, label: 'HAL Ozar Gate' });
  addNode({ id: 'w4_parking', x: a[4].parkingSpot[0], z: a[4].parkingSpot[2], kind: 'parking', worldId: 4, label: 'HAL Ozar Parking' });

  // W5: BCS College
  addNode({ id: 'w5_road_e', x: -400, z: a[5].roadEntryZ, kind: 'waypoint', worldId: 5 });
  addNode({ id: 'w5_road', x: a[5].x, z: a[5].roadEntryZ, kind: 'campus_frontage', worldId: 5, label: 'BCS Frontage' });
  addNode({ id: 'w5_road_w', x: a[5].x - 48, z: a[5].roadEntryZ, kind: 'intersection', worldId: 5 });
  addNode({ id: 'w5_nw', x: a[5].x - 48, z: 150, kind: 'intersection', worldId: 5 });
  addNode({ id: 'w5_bridge_bend', x: westBridgeX - 58, z: bridgeSouthZ + 22, kind: 'waypoint', worldId: 5 });
  addNode({ id: 'w5_gate', x: a[5].x, z: a[5].z + 18, kind: 'campus_gate', worldId: 5, label: 'BCS Gate' });
  addNode({ id: 'w5_parking', x: a[5].parkingSpot[0], z: a[5].parkingSpot[2], kind: 'parking', worldId: 5, label: 'BCS Parking' });

  // W6: Matoshri Education Campus (Main Gate + Internal Loop connecting Nursing, Pharmacy, MCOERC)
  addNode({ id: 'w6_hwy_w', x: 260, z: a[6].roadEntryZ, kind: 'intersection', worldId: 6 });
  addNode({ id: 'w6_road', x: a[6].x, z: a[6].roadEntryZ, kind: 'campus_frontage', worldId: 6, label: 'Matoshri Highway Gate Turn' });
  addNode({ id: 'w6_hwy_fuel', x: 452, z: a[6].roadEntryZ, kind: 'intersection', worldId: 6, label: 'Matoshri Fuel Junction' });
  addNode({ id: 'w6_hwy_e', x: a[6].x + 130, z: a[6].roadEntryZ, kind: 'intersection', worldId: 6 });
  addNode({ id: 'w6_gate', x: a[6].x, z: a[6].z + 38, kind: 'campus_gate', worldId: 6, label: 'Matoshri Main Gate' });
  addNode({ id: 'w6_plaza', x: a[6].x, z: a[6].z + 14, kind: 'campus_hub', worldId: 6, label: 'Matoshri Central Plaza' });
  addNode({ id: 'w6_nursing', x: a[6].x - 34, z: a[6].z + 14, kind: 'campus_gate', worldId: 6, label: 'Matoshri Nursing Entrance' });
  addNode({ id: 'w6_pharmacy', x: a[6].x + 34, z: a[6].z + 14, kind: 'campus_gate', worldId: 6, label: 'Matoshri Pharmacy Entrance' });
  addNode({ id: 'w6_mcoerc', x: a[6].x, z: a[6].z - 42, kind: 'campus_gate', worldId: 6, label: 'MCOERC Engineering Entrance' });
  addNode({ id: 'w6_parking', x: a[6].x + 22, z: a[6].z + 31, kind: 'parking', worldId: 6, label: 'Matoshri Campus Parking' });

  // 6. Residential Loop & Service Driveway Nodes (All 7 Friend Houses + Hospitals + Police + Garages + Markets + Fuel + Bus)
  addNode({ id: 'res_dgp_nw', x: -464, z: a[2].roadEntryZ, kind: 'intersection', label: 'DGP Nagar North' });
  addNode({ id: 'res_dgp_w', x: -464, z: 414, kind: 'waypoint', label: 'DGP Nagar West' });
  addNode({ id: 'res_tejas_front', x: -418, z: 414, kind: 'residential', label: 'Tejas Gholap Street' });
  addNode({ id: 'res_kk_bus', x: -354, z: 414, kind: 'service', label: 'Wadala / K.K. Wagh Bus Stop' });
  addNode({ id: 'res_malhar_front', x: -292, z: 414, kind: 'residential', label: 'Malhar Gund Street' });
  addNode({ id: 'res_vivaan_front', x: -487.4, z: 298, kind: 'residential', label: 'Vivaan Rautela Lane' });
  addNode({ id: 'res_praful_front', x: -84, z: 362, kind: 'residential', label: 'Praful Rawale Lane' });
  addNode({ id: 'res_aniket_front', x: 112, z: -138, kind: 'residential', label: 'Aniket Kardile Lane' });
  addNode({ id: 'res_aniket_e', x: 175, z: -130, kind: 'waypoint' });
  addNode({ id: 'ozar_svc_w', x: 579.4, z: -490, kind: 'intersection', label: 'Ozar South Service West' });
  addNode({ id: 'svc_fuel_ozar_t', x: 618, z: -490, kind: 'intersection', label: 'Ozar Fuel Turn' });
  addNode({ id: 'ozar_svc_e', x: 691.4, z: -490, kind: 'waypoint', label: 'Ozar South Service East' });
  addNode({ id: 'svc_fuel_ozar', x: 618, z: -475, kind: 'service', label: 'Ozar Fuel Station' });
  addNode({ id: 'res_tanmay_front', x: 248, z: 212, kind: 'residential', label: 'Tanmay Patil Street' });

  // Dwarka Civic Street (z = 260) & Fuel Bay
  addNode({ id: 'svc_dwarka_fuel', x: -262, z: 132, kind: 'service', label: 'Dwarka Fuel Station' });
  addNode({ id: 'svc_shop_dwarka', x: -304, z: 260, kind: 'intersection', label: 'Dwarka Bazaar Front' });
  addNode({ id: 'svc_pol_dwarka', x: -242, z: 260, kind: 'service', label: 'Central Police HQ Gate' });
  addNode({ id: 'svc_hosp_dwarka', x: -182, z: 260, kind: 'service', label: 'Civil Hospital Gate' });
  addNode({ id: 'svc_garage_dwarka', x: -130, z: 260, kind: 'service', label: 'Dwarka Auto Works Bay' });
  addNode({ id: 'svc_bus_dwarka', x: dcx, z: 240, kind: 'service', label: 'Dwarka Bus Stand' });

  // Nashik Road / Jail Road Civic Lane (z = 446)
  addNode({ id: 'svc_shop_jail', x: -224, z: 446, kind: 'intersection', label: 'Jail Road Plaza' });
  addNode({ id: 'svc_pol_nashik_rd', x: -174, z: 446, kind: 'service', label: 'Nashik Rd Police Chowki' });
  addNode({ id: 'svc_fuel_jail_t', x: -120, z: 446, kind: 'intersection', label: 'Jail Road Fuel Turn' });
  addNode({ id: 'svc_fuel_jail', x: -120, z: 458, kind: 'service', label: 'Jail Road Fuel Station' });
  addNode({ id: 'svc_garage_jail', x: -64, z: 446, kind: 'service', label: 'Jail Road Pitstop Garage' });

  // Adgaon Dhaba & Matoshri Clinic / Garage / Fuel
  addNode({ id: 'svc_shop_adgaon', x: 94, z: -68, kind: 'intersection', label: 'Adgaon Highway Dhaba' });
  addNode({ id: 'svc_hosp_matoshri', x: 266, z: 324, kind: 'intersection', label: 'Eklahare Clinic Front' });
  addNode({ id: 'svc_garage_matoshri', x: 320, z: 324, kind: 'service', label: 'Eklahareshivar Garage Bay' });
  addNode({ id: 'w6_road_s', x: a[6].x, z: 324, kind: 'waypoint', label: 'Matoshri Service East' });
  addNode({ id: 'svc_fuel_matoshri', x: 452, z: 315, kind: 'service', label: 'Matoshri Fuel Station' });

  // ========== CONNECT ALL EDGES (ZERO CROSSINGS, ZERO OVERLAPS, ZERO STUBS) ==========

  // Dwarka Roundabout Ring (True circular arc rendering!)
  const ringIds: Array<[string, string, string]> = [
    ['dwarka_ring_ne', 'dwarka_n', 'dwarka_e'],
    ['dwarka_ring_es', 'dwarka_e', 'dwarka_s'],
    ['dwarka_ring_sw', 'dwarka_s', 'dwarka_w'],
    ['dwarka_ring_wn', 'dwarka_w', 'dwarka_n'],
  ];
  for (const [id, from, to] of ringIds) {
    addEdge({
      id,
      name: 'Dwarka Circle Roundabout',
      from,
      to,
      width: 13,
      lanes: 2,
      speedLimit: 35,
      roadClass: 'arterial',
      bidirectional: true,
      hasSidewalk: true,
      isRoundaboutArc: true,
    });
  }

  // Orthogonal Roundabout Approaches
  addEdge({
    id: 'dwarka_app_n',
    name: 'NH-60 Dwarka Approach',
    from: 'dwarka_n',
    to: 'dwarka_n_app',
    width: 16,
    lanes: 4,
    speedLimit: 45,
    roadClass: 'highway',
    bidirectional: true,
    hasMedian: true,
    hasSidewalk: true,
    hasCrosswalkAtStart: true,
  });
  addEdge({
    id: 'dwarka_app_e',
    name: 'Aurangabad Hwy Dwarka Approach',
    from: 'dwarka_e',
    to: 'dwarka_e_app',
    width: 16,
    lanes: 4,
    speedLimit: 45,
    roadClass: 'highway',
    bidirectional: true,
    hasMedian: true,
    hasSidewalk: true,
    hasCrosswalkAtStart: true,
  });
  addEdge({
    id: 'dwarka_app_s1',
    name: 'Dwarka South Bus Corridor',
    from: 'dwarka_s',
    to: 'svc_bus_dwarka',
    width: 15,
    lanes: 4,
    speedLimit: 40,
    roadClass: 'arterial',
    bidirectional: true,
    hasMedian: true,
    hasSidewalk: true,
    hasCrosswalkAtStart: true,
  });
  addEdge({
    id: 'dwarka_app_s2',
    name: 'Dwarka South Civic Approach',
    from: 'svc_bus_dwarka',
    to: 'dwarka_s_app',
    width: 15,
    lanes: 4,
    speedLimit: 45,
    roadClass: 'arterial',
    bidirectional: true,
    hasMedian: true,
    hasSidewalk: true,
    hasCrosswalkAtEnd: true,
  });
  addEdge({
    id: 'dwarka_app_w',
    name: 'Dwarka–Gangapur Approach',
    from: 'dwarka_w',
    to: 'dwarka_w_app',
    width: 14,
    lanes: 4,
    speedLimit: 45,
    roadClass: 'arterial',
    bidirectional: true,
    hasMedian: true,
    hasSidewalk: true,
    hasCrosswalkAtStart: true,
  });

  // Jail Road & Nashik-Pune Road Corridor (W1 Holy Flower, strictly West -> East)
  const jailSegs: Array<[string, string, string, boolean]> = [
    ['jail_1', 'dwarka_s_app', 'dwarka_sw', true],
    ['jail_3', 'wadala_e', 'jail_west_mid', true],
    ['jail_4', 'jail_west_mid', 'w1_road', true],
    ['jail_5', 'w1_road', 'jail_jct', true],
    ['jail_6', 'jail_jct', 'jail_east_ext', true],
  ];
  for (const [id, from, to, hasCrosswalk] of jailSegs) {
    addEdge({
      id,
      name: 'Jail Road & Nashik–Pune Road Corridor',
      from,
      to,
      width: 15,
      lanes: 4,
      speedLimit: 55,
      roadClass: 'arterial',
      bidirectional: true,
      hasMedian: true,
      hasSidewalk: true,
      hasCrosswalkAtStart: hasCrosswalk,
      hasCrosswalkAtEnd: hasCrosswalk,
    });
  }

  // Wadala Shivar & DGP Nagar Avenue (W2 K.K. Wagh)
  addEdge({
    id: 'wadala_a',
    name: 'Wadala Shivar Avenue',
    from: 'dwarka_sw',
    to: 'w2_road_e',
    width: 13,
    lanes: 2,
    speedLimit: 45,
    roadClass: 'arterial',
    bidirectional: true,
    hasSidewalk: true,
    hasCrosswalkAtEnd: true,
  });
  addEdge({
    id: 'wadala_b',
    name: 'Wadala Shivar Avenue',
    from: 'w2_road_e',
    to: 'w2_road',
    width: 13,
    lanes: 2,
    speedLimit: 40,
    roadClass: 'arterial',
    bidirectional: true,
    hasSidewalk: true,
    hasSpeedBreaker: true,
  });
  addEdge({
    id: 'wadala_c',
    name: 'Wadala Shivar Avenue',
    from: 'w2_road',
    to: 'w2_road_w',
    width: 13,
    lanes: 2,
    speedLimit: 40,
    roadClass: 'arterial',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'wadala_d',
    name: 'Wadala–DGP West Corner',
    from: 'w2_road_w',
    to: 'res_dgp_nw',
    width: 12,
    lanes: 2,
    speedLimit: 40,
    roadClass: 'residential',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'wadala_east_link',
    name: 'Wadala–Jail Road Link',
    from: 'w2_road_e',
    to: 'wadala_e',
    width: 13,
    lanes: 2,
    speedLimit: 45,
    roadClass: 'arterial',
    bidirectional: true,
    hasSidewalk: true,
  });

  // DGP Nagar & Residential Loop (Tejas, K.K. Wagh Bus Stop, Malhar, Vivaan, Praful)
  addNode({ id: 'res_vivaan_s', x: -487.4, z: 338, kind: 'intersection', worldId: 5 });
  const resSouthChain: Array<[string, string, string]> = [
    ['res_dgp_turn', 'res_dgp_nw', 'res_dgp_w'],
    ['res_s_1', 'res_dgp_w', 'res_tejas_front'],
    ['res_s_2', 'res_tejas_front', 'res_kk_bus'],
    ['res_s_3', 'res_kk_bus', 'res_malhar_front'],
    ['res_s_4', 'res_malhar_front', 'wadala_e'],
    ['res_s_5', 'jail_jct', 'res_praful_front'],
    ['res_s_6', 'res_praful_front', 'eklahare_turnoff'],
    ['res_s_7', 'res_dgp_nw', 'res_vivaan_s'],
    ['res_s_7b', 'res_vivaan_s', 'res_vivaan_front'],
    ['res_s_8', 'res_vivaan_front', 'w5_road_w'],
  ];
  for (const [id, from, to] of resSouthChain) {
    addEdge({
      id,
      name: 'Nashik Residential & DGP Nagar Loop',
      from,
      to,
      width: 10.5,
      lanes: 2,
      speedLimit: 35,
      roadClass: 'residential',
      bidirectional: true,
      hasSidewalk: true,
    });
  }

  // Nashik Road / Jail Road Civic Lane (Plaza -> Police Chowki -> Fuel -> Garage -> Jail East)
  addEdge({
    id: 'jail_svc_0',
    name: 'Jail Road Civic Approach',
    from: 'jail_west_mid',
    to: 'svc_shop_jail',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'jail_svc_1',
    name: 'Jail Road Civic Lane',
    from: 'svc_shop_jail',
    to: 'svc_pol_nashik_rd',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'jail_svc_2',
    name: 'Jail Road Civic Lane',
    from: 'svc_pol_nashik_rd',
    to: 'svc_fuel_jail_t',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'jail_svc_3',
    name: 'Jail Road Fuel Spur',
    from: 'svc_fuel_jail_t',
    to: 'svc_fuel_jail',
    width: 9.5,
    lanes: 2,
    speedLimit: 25,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: false,
  });
  addEdge({
    id: 'jail_svc_4',
    name: 'Jail Road Garage Lane',
    from: 'svc_fuel_jail_t',
    to: 'svc_garage_jail',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'jail_svc_5',
    name: 'Jail Road Civic North Link',
    from: 'svc_fuel_jail_t',
    to: 'jail_jct',
    width: 10.5,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'jail_svc_6',
    name: 'Jail Road East Link',
    from: 'svc_garage_jail',
    to: 'jail_east_ext',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'secondary',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'jail_east_eklahare',
    name: 'Nashik Road–Eklahare Outer Ring',
    from: 'jail_east_ext',
    to: 'svc_hosp_matoshri',
    width: 12,
    lanes: 2,
    speedLimit: 50,
    roadClass: 'secondary',
    bidirectional: true,
    hasSidewalk: true,
  });

  // Central Nashik / Gangapur–Holkar Bridge Road (W5 BCS + Godavari West Bridge)
  const bcsChain: Array<[string, string, string, boolean]> = [
    ['bcs_1', 'dwarka_w_app', 'w5_road_e', false],
    ['bcs_2', 'w5_road_e', 'w5_road', false],
    ['bcs_3', 'w5_road', 'w5_road_w', false],
    ['bcs_5', 'w5_nw', 'w5_bridge_bend', false],
    ['bcs_6', 'w5_bridge_bend', 'bridge_w_s', false],
    ['bcs_bridge_w', 'bridge_w_s', 'bridge_w_n', true],
    ['bcs_7', 'bridge_w_n', 'north_park_edge', false],
    ['bcs_8', 'north_park_edge', 'north_bank_w', false],
    ['bcs_9', 'north_bank_w', 'north_bank_m', false],
    ['bcs_10', 'north_bank_m', 'adgaon_naka', false],
  ];
  for (const [id, from, to, isBridge] of bcsChain) {
    addEdge({
      id,
      name: isBridge ? 'Holkar / Ramwadi Godavari Bridge' : 'Gangapur–Holkar Bridge Road',
      from,
      to,
      width: 14,
      lanes: 4,
      speedLimit: isBridge ? 45 : 55,
      roadClass: isBridge ? 'bridge' : 'arterial',
      bidirectional: true,
      hasMedian: !isBridge,
      hasSidewalk: true,
      isBridge,
      hasCrosswalkAtStart: isBridge,
      hasCrosswalkAtEnd: isBridge,
    });
  }
  if (spectrumBranchId === 'gangapur_road' || spectrumBranchId === 'canada_corner') {
    addNode({ id: 'w3_bcs_t', x: a[5].x - 48, z: a[3].roadEntryZ, kind: 'intersection', worldId: 3, label: 'College Road T-Junction' });
    addEdge({
      id: 'bcs_4a',
      name: 'Gangapur–Holkar Bridge Road',
      from: 'w5_road_w',
      to: 'w3_bcs_t',
      width: 14,
      lanes: 4,
      speedLimit: 55,
      roadClass: 'arterial',
      bidirectional: true,
      hasMedian: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'bcs_4b',
      name: 'Gangapur–Holkar Bridge Road',
      from: 'w3_bcs_t',
      to: 'w5_nw',
      width: 14,
      lanes: 4,
      speedLimit: 55,
      roadClass: 'arterial',
      bidirectional: true,
      hasMedian: true,
      hasSidewalk: true,
    });
  } else {
    addEdge({
      id: 'bcs_4',
      name: 'Gangapur–Holkar Bridge Road',
      from: 'w5_road_w',
      to: 'w5_nw',
      width: 14,
      lanes: 4,
      speedLimit: 55,
      roadClass: 'arterial',
      bidirectional: true,
      hasMedian: true,
      hasSidewalk: true,
    });
  }

  // Godavari Park Promenade Road along North Bank
  addEdge({
    id: 'park_spur_w',
    name: 'Godavari Park Promenade Road',
    from: 'north_park_edge',
    to: 'north_park_gate',
    width: 10,
    lanes: 2,
    speedLimit: 30,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
    hasSpeedBreaker: true,
  });
  addEdge({
    id: 'park_spur_e',
    name: 'Godavari Park Promenade Road',
    from: 'north_park_gate',
    to: 'bridge_e_n',
    width: 10,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });

  // NH-60 Mumbai–Agra / HAL Ozar Highway (East Godavari Bridge + Adgaon Naka + Ozar Loop)
  const nh60Chain: Array<[string, string, string, boolean]> = [
    ['nh60_1', 'dwarka_n_app', 'nh60_fuel_t', false],
    ['nh60_1b', 'nh60_fuel_t', 'nh60_sw', false],
    ['nh60_2', 'nh60_sw', 'nh60_bridge_se', false],
    ['nh60_2b', 'nh60_bridge_se', 'bridge_e_s', false],
    ['nh60_bridge_e', 'bridge_e_s', 'bridge_e_n', true],
    ['nh60_3', 'bridge_e_n', 'adgaon_naka', false],
    ['nh60_4', 'adgaon_naka', 'ozar_turnoff', false],
    ['nh60_5', 'ozar_turnoff', 'w4_road_w', false],
    ['nh60_6', 'w4_road_w', 'w4_road', false],
    ['nh60_7', 'w4_road', 'w4_road_e', false],
    ['nh60_8', 'w4_road_e', 'w4_loop_ne', false],
    ['nh60_9', 'w4_loop_ne', 'w4_loop_n', false],
    ['nh60_10', 'w4_loop_n', 'w4_loop_nw', false],
    ['nh60_11', 'w4_loop_nw', 'w4_road_w', false],
  ];
  for (const [id, from, to, isBridge] of nh60Chain) {
    addEdge({
      id,
      name: isBridge ? 'NH-60 Godavari Bridge' : 'NH-60 Mumbai–Agra / HAL Ozar Highway',
      from,
      to,
      width: 17,
      lanes: 4,
      speedLimit: isBridge ? 55 : 75,
      roadClass: isBridge ? 'bridge' : 'highway',
      bidirectional: true,
      hasMedian: !isBridge,
      hasSidewalk: true,
      isBridge,
      hasCrosswalkAtStart: isBridge,
      hasCrosswalkAtEnd: isBridge,
    });
  }

  // NH-60 Dwarka Fuel Bay Spur
  addEdge({
    id: 'nh60_fuel_spur',
    name: 'Dwarka Fuel & EV Forecourt',
    from: 'nh60_fuel_t',
    to: 'svc_dwarka_fuel',
    width: 10,
    lanes: 2,
    speedLimit: 25,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: false,
  });

  // Ozar South Service Loop (Keshav's House + Ozar Fuel Bay + Bus Stop)
  addEdge({
    id: 'ozar_svc_1',
    name: 'Ozar Township Service Street',
    from: 'w4_road_w',
    to: 'ozar_svc_w',
    width: 10.5,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'residential',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'ozar_svc_2',
    name: 'Ozar Township Service Street',
    from: 'ozar_svc_w',
    to: 'svc_fuel_ozar_t',
    width: 10.5,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'ozar_svc_fuel_spur',
    name: 'Ozar Fuel Forecourt Spur',
    from: 'svc_fuel_ozar_t',
    to: 'svc_fuel_ozar',
    width: 9.5,
    lanes: 2,
    speedLimit: 25,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: false,
  });
  addEdge({
    id: 'ozar_svc_3',
    name: 'Ozar Township Service Street',
    from: 'svc_fuel_ozar_t',
    to: 'ozar_svc_e',
    width: 10.5,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'ozar_svc_4',
    name: 'Ozar Township Service Street',
    from: 'ozar_svc_e',
    to: 'w4_road_e',
    width: 10.5,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });

  // Adgaon Residential & Dhaba Loop (Aniket's House + Adgaon Highway Dhaba)
  addEdge({
    id: 'adgaon_res_1',
    name: 'Adgaon–Ozar Homes Loop',
    from: 'adgaon_naka',
    to: 'svc_shop_adgaon',
    width: 10.5,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'adgaon_res_2',
    name: 'Adgaon–Ozar Homes Loop',
    from: 'svc_shop_adgaon',
    to: 'res_aniket_front',
    width: 10.5,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'residential',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'adgaon_res_3',
    name: 'Adgaon–Ozar Homes Loop',
    from: 'res_aniket_front',
    to: 'res_aniket_e',
    width: 10.5,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'residential',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'adgaon_res_4',
    name: 'Adgaon–Ozar East Ring Connector',
    from: 'res_aniket_e',
    to: 'ring_east_mid',
    width: 10.5,
    lanes: 2,
    speedLimit: 40,
    roadClass: 'secondary',
    bidirectional: true,
    hasSidewalk: true,
  });

  // Nashik-Aurangabad Highway & Matoshri Loop (W6)
  const aurChain: Array<[string, string]> = [
    ['dwarka_e_app', 'aurangabad_mid'],
    ['aurangabad_mid', 'eklahare_turnoff'],
    ['eklahare_turnoff', 'w6_hwy_w'],
    ['w6_hwy_w', 'w6_road'],
    ['w6_road', 'w6_hwy_fuel'],
    ['w6_hwy_fuel', 'w6_hwy_e'],
  ];
  aurChain.forEach(([from, to], idx) => {
    addEdge({
      id: `aur_hwy_${idx}`,
      name: 'Nashik–Aurangabad Highway (Matoshri Corridor)',
      from,
      to,
      width: 17,
      lanes: 4,
      speedLimit: 70,
      roadClass: 'highway',
      bidirectional: true,
      hasMedian: true,
      hasSidewalk: true,
      hasCrosswalkAtEnd: to === 'w6_road',
    });
  });

  // East Ring Connector & Matoshri Clinic / Garage / Fuel / Tanmay House
  addEdge({
    id: 'east_ring_1',
    name: 'Adgaon–Eklahareshivar Link Road',
    from: 'bridge_e_n',
    to: 'ring_east_mid',
    width: 12,
    lanes: 2,
    speedLimit: 50,
    roadClass: 'secondary',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'east_ring_2',
    name: 'Adgaon–Eklahareshivar Link Road',
    from: 'ring_east_mid',
    to: 'eklahare_turnoff',
    width: 12,
    lanes: 2,
    speedLimit: 50,
    roadClass: 'secondary',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'east_ring_outer_1',
    name: 'Eklahareshivar East Bypass',
    from: 'w6_hwy_e',
    to: 'eklahare_north_loop',
    width: 12,
    lanes: 2,
    speedLimit: 55,
    roadClass: 'secondary',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'east_ring_outer_2',
    name: 'Eklahareshivar East Bypass',
    from: 'eklahare_north_loop',
    to: 'ring_east_mid',
    width: 12,
    lanes: 2,
    speedLimit: 55,
    roadClass: 'secondary',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'tanmay_res_1',
    name: 'Eklahareshivar Villas Lane',
    from: 'eklahare_turnoff',
    to: 'res_tanmay_front',
    width: 10,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'residential',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'tanmay_res_2',
    name: 'Eklahareshivar Villas Lane',
    from: 'res_tanmay_front',
    to: 'w6_hwy_w',
    width: 10,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'residential',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'matoshri_svc_1',
    name: 'Matoshri Service Road',
    from: 'w6_hwy_w',
    to: 'svc_hosp_matoshri',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'matoshri_svc_2',
    name: 'Matoshri Service Road',
    from: 'svc_hosp_matoshri',
    to: 'svc_garage_matoshri',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'matoshri_svc_3',
    name: 'Matoshri Service Road',
    from: 'svc_garage_matoshri',
    to: 'w6_road_s',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'matoshri_svc_4',
    name: 'Matoshri Service Road',
    from: 'w6_road_s',
    to: 'w6_road',
    width: 11,
    lanes: 2,
    speedLimit: 35,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: true,
  });
  addEdge({
    id: 'matoshri_fuel_spur',
    name: 'Matoshri Fuel Forecourt Spur',
    from: 'w6_hwy_fuel',
    to: 'svc_fuel_matoshri',
    width: 10,
    lanes: 2,
    speedLimit: 25,
    roadClass: 'service',
    bidirectional: true,
    hasSidewalk: false,
  });

  // Dwarka Civic Street (z = 260, clean orthogonal E-W corridor serving Bazaar, Police HQ, Hospital, Auto Garage)
  const dwarkaSvcEdges: Array<[string, string, string]> = [
    ['dsvc_1', 'dwarka_s_app', 'svc_shop_dwarka'],
    ['dsvc_2', 'svc_shop_dwarka', 'svc_pol_dwarka'],
    ['dsvc_3', 'svc_pol_dwarka', 'svc_hosp_dwarka'],
    ['dsvc_4', 'svc_hosp_dwarka', 'svc_garage_dwarka'],
    ['dsvc_5', 'svc_garage_dwarka', 'aurangabad_mid'],
  ];
  for (const [id, from, to] of dwarkaSvcEdges) {
    addEdge({
      id,
      name: 'Dwarka Civic & Hospital Street',
      from,
      to,
      width: 11,
      lanes: 2,
      speedLimit: 35,
      roadClass: 'service',
      bidirectional: true,
      hasSidewalk: true,
      hasCrosswalkAtStart: from === 'svc_hosp_dwarka',
    });
  }

  // Spectrum Classes Dynamic Road Connector (Zero parallel overlaps or building crossings for all 4 branch pins!)
  addEdge({
    id: 'spec_main_w',
    name: 'Spectrum Coaching Road',
    from: 'w3_road_w',
    to: 'w3_road',
    width: 12,
    lanes: 2,
    speedLimit: 40,
    roadClass: 'secondary',
    bidirectional: true,
    hasSidewalk: true,
    hasSpeedBreaker: true,
  });

  if (spectrumBranchId === 'gangapur_road' || spectrumBranchId === 'canada_corner') {
    const outerX = a[3].x - 52;
    addNode({ id: 'spec_west_nw', x: outerX, z: a[3].roadEntryZ, kind: 'waypoint', worldId: 3 });
    addNode({ id: 'spec_west_sw', x: outerX, z: 338, kind: 'waypoint', worldId: 3 });
    addEdge({
      id: 'spec_main_e',
      name: 'Gangapur–College Road T-Link',
      from: 'w3_road',
      to: 'w3_bcs_t',
      width: 12,
      lanes: 2,
      speedLimit: 45,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    // Connect w3_road_e cleanly to w3_road (already unused otherwise) or remove unused w3_road_e node
    delete nodes['w3_road_e'];
    addEdge({
      id: 'spec_branch_conn_w1',
      name: 'College Road West Bypass',
      from: 'w3_road_w',
      to: 'spec_west_nw',
      width: 11,
      lanes: 2,
      speedLimit: 40,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'spec_branch_conn_w2',
      name: 'College Road West Bypass',
      from: 'spec_west_nw',
      to: 'spec_west_sw',
      width: 11,
      lanes: 2,
      speedLimit: 40,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'spec_branch_conn_w3',
      name: 'College Road South Loop',
      from: 'spec_west_sw',
      to: 'res_vivaan_s',
      width: 11,
      lanes: 2,
      speedLimit: 40,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
  } else if (spectrumBranchId === 'nashik_road') {
    addEdge({
      id: 'spec_main_e',
      name: 'Spectrum Coaching Road',
      from: 'w3_road',
      to: 'w3_road_e',
      width: 12,
      lanes: 2,
      speedLimit: 40,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addNode({ id: 'jail_sw_corner', x: -264, z: 446, kind: 'waypoint', worldId: 3 });
    addNode({ id: 'jail_s_w', x: -264, z: a[3].roadEntryZ, kind: 'waypoint', worldId: 3 });
    addNode({ id: 'jail_s_e', x: -44, z: a[3].roadEntryZ, kind: 'waypoint', worldId: 3 });
    addEdge({
      id: 'spec_branch_conn_w0',
      name: 'Jail Road–Spectrum West Link',
      from: 'svc_shop_jail',
      to: 'jail_sw_corner',
      width: 12,
      lanes: 2,
      speedLimit: 45,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'spec_branch_conn_w1',
      name: 'Jail Road–Spectrum West Link',
      from: 'jail_sw_corner',
      to: 'jail_s_w',
      width: 12,
      lanes: 2,
      speedLimit: 45,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'spec_branch_conn_w2',
      name: 'Jail Road–Spectrum West Link',
      from: 'jail_s_w',
      to: 'w3_road_w',
      width: 12,
      lanes: 2,
      speedLimit: 45,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'spec_branch_conn_e1',
      name: 'Nashik–Pune Road South',
      from: 'w3_road_e',
      to: 'jail_s_e',
      width: 12,
      lanes: 2,
      speedLimit: 45,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'spec_branch_conn_e2',
      name: 'Nashik–Pune Road South',
      from: 'jail_s_e',
      to: 'jail_east_ext',
      width: 12,
      lanes: 2,
      speedLimit: 45,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
  } else {
    addEdge({
      id: 'spec_main_e',
      name: 'Spectrum Coaching Road',
      from: 'w3_road',
      to: 'w3_road_e',
      width: 12,
      lanes: 2,
      speedLimit: 40,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'spec_branch_conn_w',
      name: 'Spectrum Central Avenue North',
      from: 'svc_shop_dwarka',
      to: 'w3_road_w',
      width: 12,
      lanes: 2,
      speedLimit: 40,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
    addEdge({
      id: 'spec_branch_conn_e',
      name: 'Spectrum Central Link East',
      from: 'w3_road_e',
      to: 'jail_west_mid',
      width: 12,
      lanes: 2,
      speedLimit: 40,
      roadClass: 'secondary',
      bidirectional: true,
      hasSidewalk: true,
    });
  }

  // ========== CAMPUS ACCESS DRIVEWAYS, GATES, PARKING & MATOSHRI INTERNAL LOOP ==========
  const addCampusDriveway = (
    worldId: WorldId,
    frontageId: string,
    gateId: string,
    parkingId: string,
    campusName: string
  ) => {
    addEdge({
      id: `campus_w${worldId}_entry`,
      name: `${campusName} Gate Driveway`,
      from: frontageId,
      to: gateId,
      width: 9.2,
      lanes: 2,
      speedLimit: 25,
      roadClass: 'campus_access',
      bidirectional: true,
      hasSidewalk: true,
      hasCrosswalkAtStart: true,
      hasCrosswalkAtEnd: true,
      hasSpeedBreaker: true,
    });
    addEdge({
      id: `campus_w${worldId}_park`,
      name: `${campusName} Parking Bay Spur`,
      from: gateId,
      to: parkingId,
      width: 7.4,
      lanes: 2,
      speedLimit: 20,
      roadClass: 'campus_access',
      bidirectional: true,
      hasSidewalk: false,
    });
  };

  addCampusDriveway(1, 'w1_road', 'w1_gate', 'w1_parking', 'Holy Flower School');
  addCampusDriveway(2, 'w2_road', 'w2_gate', 'w2_parking', 'K.K. Wagh School');
  addCampusDriveway(3, 'w3_road', 'w3_gate', 'w3_parking', 'Spectrum Classes');
  addCampusDriveway(4, 'w4_road', 'w4_gate', 'w4_parking', 'HAL Ozar College');
  addCampusDriveway(5, 'w5_road', 'w5_gate', 'w5_parking', 'BCS College');
  addCampusDriveway(6, 'w6_road', 'w6_gate', 'w6_parking', 'Matoshri Campus');

  // Matoshri Internal Campus Boulevard & Loop (Main Gate -> Central Plaza -> Nursing / Pharmacy / MCOERC)
  addEdge({
    id: 'w6_int_boulevard',
    name: 'Matoshri Central Boulevard',
    from: 'w6_gate',
    to: 'w6_plaza',
    width: 9.0,
    lanes: 2,
    speedLimit: 25,
    roadClass: 'campus_internal',
    bidirectional: true,
    hasSidewalk: true,
    hasCrosswalkAtStart: true,
    hasCrosswalkAtEnd: true,
  });
  addEdge({
    id: 'w6_int_nursing',
    name: 'Matoshri Nursing Wing Road',
    from: 'w6_plaza',
    to: 'w6_nursing',
    width: 8.0,
    lanes: 2,
    speedLimit: 20,
    roadClass: 'campus_internal',
    bidirectional: true,
    hasSidewalk: true,
    hasCrosswalkAtEnd: true,
  });
  addEdge({
    id: 'w6_int_pharmacy',
    name: 'Matoshri Pharmacy Wing Road',
    from: 'w6_plaza',
    to: 'w6_pharmacy',
    width: 8.0,
    lanes: 2,
    speedLimit: 20,
    roadClass: 'campus_internal',
    bidirectional: true,
    hasSidewalk: true,
    hasCrosswalkAtEnd: true,
  });
  addEdge({
    id: 'w6_int_mcoerc',
    name: 'MCOERC Engineering Avenue',
    from: 'w6_plaza',
    to: 'w6_mcoerc',
    width: 9.0,
    lanes: 2,
    speedLimit: 20,
    roadClass: 'campus_internal',
    bidirectional: true,
    hasSidewalk: true,
    hasCrosswalkAtEnd: true,
  });
  addEdge({
    id: 'w6_int_park_loop',
    name: 'Matoshri Parking Connector',
    from: 'w6_parking',
    to: 'w6_plaza',
    width: 7.2,
    lanes: 2,
    speedLimit: 20,
    roadClass: 'campus_internal',
    bidirectional: true,
    hasSidewalk: false,
  });

  // Build adjacency table weighted by Euclidean edge length
  const adjacency: RoadNetworkGraph['adjacency'] = {};
  for (const id of Object.keys(nodes)) {
    adjacency[id] = [];
  }
  for (const edge of edges) {
    const n1 = nodes[edge.from];
    const n2 = nodes[edge.to];
    const dist = Math.hypot(n2.x - n1.x, n2.z - n1.z);
    adjacency[edge.from].push({ edgeId: edge.id, to: edge.to, cost: dist });
    if (edge.bidirectional) {
      adjacency[edge.to].push({ edgeId: edge.id, to: edge.from, cost: dist });
    }
  }

  const graph: RoadNetworkGraph = { nodes, edges, adjacency };
  graphCache.set(spectrumBranchId, graph);
  return graph;
}

export function snapToRoadGraph(
  x: number,
  z: number,
  graph: RoadNetworkGraph,
  allowedClasses?: Set<RoadClass>
): RoadSnapResult {
  let best: RoadSnapResult | null = null;
  for (const edge of graph.edges) {
    if (allowedClasses && !allowedClasses.has(edge.roadClass)) continue;
    const n1 = graph.nodes[edge.from];
    const n2 = graph.nodes[edge.to];
    const proj = pointToSegmentProjection(x, z, n1.x, n1.z, n2.x, n2.z);
    if (!best || proj.dist < best.dist) {
      best = {
        edge,
        projX: proj.x,
        projZ: proj.z,
        t: proj.t,
        dist: proj.dist,
      };
    }
  }
  if (!best) {
    const first = graph.edges[0];
    const n1 = graph.nodes[first.from];
    return { edge: first, projX: n1.x, projZ: n1.z, t: 0, dist: Math.hypot(x - n1.x, z - n1.z) };
  }
  return best;
}

/**
 * A* shortest-path route solver over the continuous Nashik road graph.
 * Never cuts diagonally across buildings or fields: connects start -> snapped road edge -> A* graph nodes -> target edge -> target.
 */
export function findShortestRoadPath(
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number,
  graph: RoadNetworkGraph
): RoadPathResult {
  const startSnap = snapToRoadGraph(startX, startZ, graph);
  const endSnap = snapToRoadGraph(targetX, targetZ, graph);

  // Same edge shortcut: travel cleanly along the road edge itself
  if (startSnap.edge.id === endSnap.edge.id) {
    const waypoints: Array<[number, number]> = [[startX, startZ]];
    if (startSnap.dist > 1.0) waypoints.push([startSnap.projX, startSnap.projZ]);
    if (Math.hypot(endSnap.projX - startSnap.projX, endSnap.projZ - startSnap.projZ) > 0.5) {
      waypoints.push([endSnap.projX, endSnap.projZ]);
    }
    if (endSnap.dist > 1.0) waypoints.push([targetX, targetZ]);
    let total = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      total += Math.hypot(waypoints[i + 1][0] - waypoints[i][0], waypoints[i + 1][1] - waypoints[i][1]);
    }
    return {
      waypoints,
      nodeIds: [startSnap.edge.from, startSnap.edge.to],
      totalLength: total,
      snappedStart: startSnap,
      snappedEnd: endSnap,
    };
  }

  // Run A* from virtual start (connecting to startSnap.edge.from and .to) to virtual goal (from endSnap.edge.from and .to)
  const VIRTUAL_START = '__start__';
  const VIRTUAL_END = '__end__';

  const startN1 = graph.nodes[startSnap.edge.from];
  const startN2 = graph.nodes[startSnap.edge.to];
  const endN1 = graph.nodes[endSnap.edge.from];
  const endN2 = graph.nodes[endSnap.edge.to];

  const startEdges: Array<{ to: string; cost: number }> = [
    { to: startN2.id, cost: Math.hypot(startN2.x - startSnap.projX, startN2.z - startSnap.projZ) },
  ];
  if (startSnap.edge.bidirectional) {
    startEdges.push({ to: startN1.id, cost: Math.hypot(startN1.x - startSnap.projX, startN1.z - startSnap.projZ) });
  }

  const endIncoming = new Map<string, number>();
  endIncoming.set(endN1.id, Math.hypot(endSnap.projX - endN1.x, endSnap.projZ - endN1.z));
  if (endSnap.edge.bidirectional) {
    endIncoming.set(endN2.id, Math.hypot(endSnap.projX - endN2.x, endSnap.projZ - endN2.z));
  }

  const heuristic = (nodeId: string): number => {
    if (nodeId === VIRTUAL_END) return 0;
    const n = nodeId === VIRTUAL_START ? { x: startSnap.projX, z: startSnap.projZ } : graph.nodes[nodeId];
    return Math.hypot(endSnap.projX - n.x, endSnap.projZ - n.z);
  };

  const gScore = new Map<string, number>([[VIRTUAL_START, 0]]);
  const fScore = new Map<string, number>([[VIRTUAL_START, heuristic(VIRTUAL_START)]]);
  const cameFrom = new Map<string, string>();
  const openSet = new Set<string>([VIRTUAL_START]);
  const closedSet = new Set<string>();

  while (openSet.size > 0) {
    let current = '';
    let lowestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        current = id;
      }
    }
    if (!current) break;
    if (current === VIRTUAL_END) break;

    openSet.delete(current);
    closedSet.add(current);

    const neighbors: Array<{ to: string; cost: number }> =
      current === VIRTUAL_START
        ? startEdges
        : [...(graph.adjacency[current] ?? [])];

    const endCost = endIncoming.get(current);
    if (endCost !== undefined) {
      neighbors.push({ to: VIRTUAL_END, cost: endCost });
    }

    const curG = gScore.get(current) ?? Infinity;
    for (const nb of neighbors) {
      if (closedSet.has(nb.to)) continue;
      const tentativeG = curG + nb.cost;
      if (tentativeG < (gScore.get(nb.to) ?? Infinity)) {
        cameFrom.set(nb.to, current);
        gScore.set(nb.to, tentativeG);
        fScore.set(nb.to, tentativeG + heuristic(nb.to));
        openSet.add(nb.to);
      }
    }
  }

  const nodeIds: string[] = [];
  let trace: string | undefined = VIRTUAL_END;
  while (trace && trace !== VIRTUAL_START) {
    if (trace !== VIRTUAL_END) nodeIds.unshift(trace);
    trace = cameFrom.get(trace);
  }

  const waypoints: Array<[number, number]> = [[startX, startZ]];
  if (startSnap.dist > 1.2) {
    waypoints.push([startSnap.projX, startSnap.projZ]);
  }
  for (const nid of nodeIds) {
    const n = graph.nodes[nid];
    if (!n) continue;
    const prev = waypoints[waypoints.length - 1];
    if (Math.hypot(n.x - prev[0], n.z - prev[1]) > 0.75) {
      waypoints.push([n.x, n.z]);
    }
  }
  const last = waypoints[waypoints.length - 1];
  if (Math.hypot(endSnap.projX - last[0], endSnap.projZ - last[1]) > 0.75) {
    waypoints.push([endSnap.projX, endSnap.projZ]);
  }
  if (endSnap.dist > 1.2) {
    waypoints.push([targetX, targetZ]);
  }

  let totalLength = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    totalLength += Math.hypot(waypoints[i + 1][0] - waypoints[i][0], waypoints[i + 1][1] - waypoints[i][1]);
  }

  return {
    waypoints,
    nodeIds,
    totalLength,
    snappedStart: startSnap,
    snappedEnd: endSnap,
  };
}

/**
 * Derives visual RoadSegmentDef ribbons from the canonical connected graph
 * for 3D rendering, GPS minimap, and WorldMap3D synchronization.
 */
export function getNashikRoadNetwork(spectrumBranchId: SpectrumBranchId): RoadSegmentDef[] {
  const graph = buildNashikRoadGraph(spectrumBranchId);
  return graph.edges.map((e) => {
    const n1 = graph.nodes[e.from];
    const n2 = graph.nodes[e.to];
    return {
      id: e.id,
      name: e.name,
      width: e.width,
      points: [
        [n1.x, n1.z],
        [n2.x, n2.z],
      ],
      hasMedian: e.hasMedian,
      roadClass: e.roadClass,
      isRoundaboutArc: e.isRoundaboutArc,
    };
  });
}

/**
 * Computes A* road-following GPS route waypoints from any world position to any campus destination.
 */
export function computeCityGpsRoute(
  fromX: number,
  fromZ: number,
  targetWorldId: WorldId,
  spectrumBranchId: SpectrumBranchId
): Array<[number, number]> {
  const graph = buildNashikRoadGraph(spectrumBranchId);
  const targetNodeId = `w${targetWorldId}_gate`;
  const targetNode = graph.nodes[targetNodeId];
  const fallbackAnchor = getAllInstitutionAnchors(spectrumBranchId)[targetWorldId];
  const tx = targetNode ? targetNode.x : fallbackAnchor.roadEntryX;
  const tz = targetNode ? targetNode.z : fallbackAnchor.roadEntryZ;
  const result = findShortestRoadPath(fromX, fromZ, tx, tz, graph);
  return result.waypoints;
}

export function isClearOfRoads(
  x: number,
  z: number,
  extraPad: number,
  roads: RoadSegmentDef[]
): boolean {
  for (const r of roads) {
    const minDist = r.width * 0.5 + extraPad;
    for (let i = 0; i < r.points.length - 1; i++) {
      const d = pointToSegmentProjection(
        x,
        z,
        r.points[i][0],
        r.points[i][1],
        r.points[i + 1][0],
        r.points[i + 1][1]
      ).dist;
      if (d < minDist) return false;
    }
  }
  return true;
}

/**
 * Automated graph connectivity, dead-end, campus reachability, and obstacle-overlap validator.
 */
export function validateRoadNetwork(spectrumBranchId: SpectrumBranchId = 'pending'): RoadNetworkValidationReport {
  const graph = buildNashikRoadGraph(spectrumBranchId);
  const anchors = getAllInstitutionAnchors(spectrumBranchId);
  const nodeKeys = Object.keys(graph.nodes);

  // 1. Check isolated nodes & unintended dead-end roads
  const isolatedNodes: string[] = [];
  const deadEndNodes: string[] = [];
  const allowedTerminalKinds = new Set(['parking', 'campus_gate', 'service']);

  for (const nid of nodeKeys) {
    const deg = (graph.adjacency[nid] ?? []).length;
    if (deg === 0) isolatedNodes.push(nid);
    else if (deg === 1 && !allowedTerminalKinds.has(graph.nodes[nid].kind)) {
      deadEndNodes.push(nid);
    }
  }

  // 2. Check mutual reachability across ALL 8 Institutions (W1..W6 + Nursing, Pharmacy, MCOERC)
  const institutionNodeIds = [
    'w1_gate',
    'w2_gate',
    'w3_gate',
    'w4_gate',
    'w5_gate',
    'w6_gate',
    'w6_nursing',
    'w6_pharmacy',
    'w6_mcoerc',
  ];
  const unreachableInstitutions: string[] = [];
  const startId = institutionNodeIds[0];
  const visited = new Set<string>([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nb of graph.adjacency[cur] ?? []) {
      if (!visited.has(nb.to)) {
        visited.add(nb.to);
        queue.push(nb.to);
      }
    }
  }
  for (const instId of institutionNodeIds) {
    if (!visited.has(instId)) {
      unreachableInstitutions.push(instId);
    }
  }

  // 3. Check all Friend Houses, Hospitals, Police Stations, Markets, Bus Stops & Fuel Stations are within driveway distance of road graph
  const disconnectedBuildings: string[] = [];
  const checkProximity = (label: string, x: number, z: number, maxDist: number) => {
    const snap = snapToRoadGraph(x, z, graph);
    if (snap.dist > maxDist || !visited.has(snap.edge.from)) {
      disconnectedBuildings.push(`${label} (dist=${snap.dist.toFixed(1)}m)`);
    }
  };

  for (const fh of FRIEND_HOUSES) checkProximity(fh.id, fh.cityX, fh.cityZ, 30);
  for (const h of CITY_SERVICES.hospitals) checkProximity(h.id, h.x, h.z, 32);
  for (const p of CITY_SERVICES.policeStations) checkProximity(p.id, p.x, p.z, 32);
  for (const g of CITY_SERVICES.garages) checkProximity(g.id, g.x, g.z, 32);
  for (const m of CITY_SERVICES.markets) checkProximity(m.id, m.x, m.z, 32);
  for (const b of CITY_SERVICES.busStops) checkProximity(b.id, b.x, b.z, 24);
  getFuelStationLocations(spectrumBranchId).forEach(([fx, fz], idx) => checkProximity(`fuel_${idx}`, fx, fz, 22));

  // 4. Verify road edges never cut through main campus building cores, service buildings, or fuel stations
  const buildingFootprints: Array<{ label: string; x: number; z: number; rx: number; rz: number }> = [
    { label: 'Holy Flower Bldg', x: anchors[1].x - 4, z: anchors[1].z - 4, rx: 9, rz: 6 },
    { label: 'K.K. Wagh Bldg', x: anchors[2].x - 5, z: anchors[2].z - 4, rx: 10, rz: 6 },
    { label: 'Spectrum Bldg', x: anchors[3].x, z: anchors[3].z - 4, rx: 9, rz: 6 },
    { label: 'HAL Ozar Bldg', x: anchors[4].x, z: anchors[4].z - 5, rx: 12, rz: 6.5 },
    { label: 'BCS Bldg', x: anchors[5].x - 4, z: anchors[5].z - 4, rx: 9, rz: 6 },
    { label: 'Matoshri Nursing Bldg', x: anchors[6].x - 48, z: anchors[6].z + 14, rx: 8, rz: 9 },
    { label: 'Matoshri Pharmacy Bldg', x: anchors[6].x + 48, z: anchors[6].z + 14, rx: 8, rz: 9 },
    { label: 'MCOERC Main Bldg', x: anchors[6].x, z: anchors[6].z - 58, rx: 22, rz: 7 },
    { label: 'Dwarka Island Monument', x: NASHIK_JUNCTIONS.dwarkaCircle[0], z: NASHIK_JUNCTIONS.dwarkaCircle[1], rx: 10, rz: 10 },
  ];
  for (const fh of FRIEND_HOUSES) {
    buildingFootprints.push({ label: fh.id, x: fh.cityX, z: fh.cityZ, rx: 6, rz: 5.5 });
  }
  for (const h of CITY_SERVICES.hospitals) {
    buildingFootprints.push({ label: h.id, x: h.x, z: h.z, rx: 8.5, rz: 6.5 });
  }
  for (const p of CITY_SERVICES.policeStations) {
    buildingFootprints.push({ label: p.id, x: p.x, z: p.z, rx: 8.5, rz: 6.5 });
  }
  for (const g of CITY_SERVICES.garages) {
    buildingFootprints.push({ label: g.id, x: g.x, z: g.z, rx: 9.0, rz: 6.5 });
  }
  for (const m of CITY_SERVICES.markets) {
    buildingFootprints.push({ label: m.id, x: m.x, z: m.z, rx: 7.0, rz: 5.5 });
  }
  getFuelStationLocations(spectrumBranchId).forEach(([fx, fz], idx) => {
    buildingFootprints.push({ label: `fuel_${idx}`, x: fx, z: fz, rx: 6.5, rz: 4.5 });
  });

  const buildingIntersections: Array<{ edgeId: string; obstacleLabel: string }> = [];
  for (const edge of graph.edges) {
    if (edge.isRoundaboutArc) continue; // Curved circular roundabout does not cross the central island
    const n1 = graph.nodes[edge.from];
    const n2 = graph.nodes[edge.to];
    for (const b of buildingFootprints) {
      const proj = pointToSegmentProjection(b.x, b.z, n1.x, n1.z, n2.x, n2.z);
      const pad = edge.width * 0.45;
      if (Math.abs(proj.x - b.x) < b.rx + pad && Math.abs(proj.z - b.z) < b.rz + pad) {
        buildingIntersections.push({ edgeId: edge.id, obstacleLabel: b.label });
      }
    }
  }

  // 5. Verify zero non-adjacent road crossings and zero parallel overlaps
  const edgeCrossings: Array<{ edgeA: string; edgeB: string; x: number; z: number }> = [];
  const edgeOverlaps: Array<{ edgeA: string; edgeB: string; dist: number }> = [];
  const segSegDist = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    cx: number,
    cz: number,
    dx: number,
    dz: number
  ): number => {
    return Math.min(
      pointToSegmentProjection(ax, az, cx, cz, dx, dz).dist,
      pointToSegmentProjection(bx, bz, cx, cz, dx, dz).dist,
      pointToSegmentProjection(cx, cz, ax, az, bx, bz).dist,
      pointToSegmentProjection(dx, dz, ax, az, bx, bz).dist
    );
  };

  for (let i = 0; i < graph.edges.length; i++) {
    const e1 = graph.edges[i];
    const a1 = graph.nodes[e1.from];
    const a2 = graph.nodes[e1.to];
    for (let k = i + 1; k < graph.edges.length; k++) {
      const e2 = graph.edges[k];
      if (e1.from === e2.from || e1.from === e2.to || e1.to === e2.from || e1.to === e2.to) continue;
      const b1 = graph.nodes[e2.from];
      const b2 = graph.nodes[e2.to];

      const denom = (a2.x - a1.x) * (b2.z - b1.z) - (a2.z - a1.z) * (b2.x - b1.x);
      if (Math.abs(denom) > 1e-6) {
        const ua = ((b2.x - b1.x) * (a1.z - b1.z) - (b2.z - b1.z) * (a1.x - b1.x)) / denom;
        const ub = ((a2.x - a1.x) * (a1.z - b1.z) - (a2.z - a1.z) * (a1.x - b1.x)) / denom;
        if (ua > 0.01 && ua < 0.99 && ub > 0.01 && ub < 0.99) {
          edgeCrossings.push({
            edgeA: e1.id,
            edgeB: e2.id,
            x: a1.x + ua * (a2.x - a1.x),
            z: a1.z + ua * (a2.z - a1.z),
          });
          continue;
        }
      }

      if (e1.roadClass === 'campus_internal' && e2.roadClass === 'campus_internal') continue;
      const d = segSegDist(a1.x, a1.z, a2.x, a2.z, b1.x, b1.z, b2.x, b2.z);
      const minAllowed = (e1.width + e2.width) * 0.42;
      if (d < minAllowed) {
        edgeOverlaps.push({ edgeA: e1.id, edgeB: e2.id, dist: d });
      }
    }
  }

  // 6. Verify no sharp acute wedges (< 24 deg) at any junction
  const acuteJunctions: Array<{ nodeId: string; edgeA: string; edgeB: string; angleDeg: number }> = [];
  for (const nid of nodeKeys) {
    const n = graph.nodes[nid];
    const inc = graph.adjacency[nid] ?? [];
    if (inc.length < 2) continue;
    const dirs = inc.map((nb) => {
      const other = graph.nodes[nb.to];
      const len = Math.max(0.001, Math.hypot(other.x - n.x, other.z - n.z));
      return { edgeId: nb.edgeId, dx: (other.x - n.x) / len, dz: (other.z - n.z) / len };
    });
    for (let i = 0; i < dirs.length; i++) {
      for (let k = i + 1; k < dirs.length; k++) {
        const dot = Math.max(-1, Math.min(1, dirs[i].dx * dirs[k].dx + dirs[i].dz * dirs[k].dz));
        const angleDeg = (Math.acos(dot) * 180) / Math.PI;
        if (angleDeg < 24) {
          acuteJunctions.push({
            nodeId: nid,
            edgeA: dirs[i].edgeId,
            edgeB: dirs[k].edgeId,
            angleDeg,
          });
        }
      }
    }
  }

  return {
    valid:
      unreachableInstitutions.length === 0 &&
      isolatedNodes.length === 0 &&
      deadEndNodes.length === 0 &&
      disconnectedBuildings.length === 0 &&
      buildingIntersections.length === 0 &&
      edgeCrossings.length === 0 &&
      edgeOverlaps.length === 0 &&
      acuteJunctions.length === 0,
    nodeCount: nodeKeys.length,
    edgeCount: graph.edges.length,
    unreachableInstitutions,
    isolatedNodes,
    deadEndNodes,
    disconnectedBuildings,
    buildingIntersections,
    edgeCrossings,
    edgeOverlaps,
    acuteJunctions,
  };
}

export function clearRoadGraphCache(): void {
  graphCache.clear();
}

export type { CombatTargetTelemetry };
