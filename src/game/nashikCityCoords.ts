import { SPECTRUM_BRANCHES, WORLDS } from '../data/krishnaData';
import { FriendHouseDef, SpectrumBranchId, WorldId } from '../types/game';

/**
 * Real Nashik geographic projection into one unified continuous 3D city space.
 * Center: (20.025° N, 73.855° E) — between Dwarka, Nashik Road, Ozar, and Eklahareshivar.
 * Scale: ~65 city units per real kilometer.
 */
export const CITY_CENTER_LAT = 20.025;
export const CITY_CENTER_LON = 73.855;
export const CITY_UNITS_PER_KM = 65;

export const CITY_HALF_EXTENT_X = 950;
export const CITY_HALF_EXTENT_Z = 900;

/** Godavari River East-West Channel in continuous city coordinates */
export const GODAVARI_RIVER_Z = 82;
export const GODAVARI_RIVER_WIDTH = 32;

export function geoToCityXZ(lat: number, lon: number): [number, number] {
  const x = (lon - CITY_CENTER_LON) * 104.0 * CITY_UNITS_PER_KM;
  const z = -(lat - CITY_CENTER_LAT) * 110.57 * CITY_UNITS_PER_KM;
  return [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
}

/** Key verified/modeled Nashik highway junctions in continuous city coordinates */
export const NASHIK_JUNCTIONS = {
  dwarkaCircle: geoToCityXZ(19.997, 73.803), // Dwarka Circle hub (~ -351.5, +201.2)
  jailRoadJunction: geoToCityXZ(19.969, 73.833), // Nashik Road / Jail Road (~ -148.7, +402.5)
  adgaonNaka: geoToCityXZ(20.042, 73.858), // NH-60 North-East Adgaon Naka (~ +20.3, -122.2)
  godavariBridgeWest: geoToCityXZ(20.008, 73.798), // Holkar / Ramwadi Bridge (~ -385.3, +122.2)
  godavariBridgeEast: geoToCityXZ(20.015, 73.845), // Tapovan / Aur-Hwy Bridge (~ -67.6, +71.9)
  ozarTurnoff: geoToCityXZ(20.088, 73.922), // Ozar Township turnoff (~ +452.9, -452.8)
  eklahareTurnoff: geoToCityXZ(19.992, 73.882), // Nashik–Aurangabad Hwy approach (~ +182.5, +237.2)
};

export interface InstitutionAnchor {
  id: WorldId;
  x: number;
  z: number;
  roadEntryX: number;
  roadEntryZ: number;
  parkingSpot: [number, number, number];
  spawnOnFoot: [number, number, number];
}

export function getInstitutionAnchor(
  worldId: WorldId,
  spectrumBranchId: SpectrumBranchId = 'pending'
): InstitutionAnchor {
  const w = WORLDS.find((item) => item.id === worldId) ?? WORLDS[0];
  let lat = w.geo.lat;
  let lon = w.geo.lon;

  if (worldId === 3) {
    const branch = SPECTRUM_BRANCHES.find((b) => b.id === spectrumBranchId) ?? SPECTRUM_BRANCHES[0];
    lat = branch.lat;
    lon = branch.lon;
  }

  const [x, zRaw] = geoToCityXZ(lat, lon);
  // Ensure optional Spectrum branch pins stay clear of the Godavari river channel
  const riverClearMinZ = GODAVARI_RIVER_Z + GODAVARI_RIVER_WIDTH / 2 + 42;
  const riverClearMaxZ = GODAVARI_RIVER_Z - GODAVARI_RIVER_WIDTH / 2 - 42;
  const z =
    zRaw > riverClearMaxZ && zRaw < riverClearMinZ
      ? zRaw >= GODAVARI_RIVER_Z
        ? riverClearMinZ
        : riverClearMaxZ
      : zRaw;

  const frontageOffsetZ = worldId === 6 ? 54 : 32;
  const gateOffsetZ = worldId === 6 ? 38 : 20;
  return {
    id: worldId,
    x,
    z,
    roadEntryX: x,
    roadEntryZ: z + frontageOffsetZ,
    parkingSpot: [x + (worldId === 6 ? 20 : 12), 0.08, z + gateOffsetZ - 1],
    spawnOnFoot: [x, 0.03, z + gateOffsetZ + 5],
  };
}

export function getAllInstitutionAnchors(
  spectrumBranchId: SpectrumBranchId = 'pending'
): Record<WorldId, InstitutionAnchor> {
  return {
    1: getInstitutionAnchor(1, spectrumBranchId),
    2: getInstitutionAnchor(2, spectrumBranchId),
    3: getInstitutionAnchor(3, spectrumBranchId),
    4: getInstitutionAnchor(4, spectrumBranchId),
    5: getInstitutionAnchor(5, spectrumBranchId),
    6: getInstitutionAnchor(6, spectrumBranchId),
  };
}

/**
 * Fictional open-world residences for Krishna's 7 friends in Nashik.
 * Placed cleanly on setback residential lots away from roads & campus lots.
 */
export const FRIEND_HOUSES: FriendHouseDef[] = [
  {
    id: 'house_praful',
    friendName: 'Praful Rawale',
    eraLabel: 'Holy Flower Childhood Friend',
    nearestWorldId: 1,
    cityX: -84,
    cityZ: 340,
    facingYaw: 0,
    wallColor: 0xfde68a,
    roofColor: 0xb45309,
    accentHex: '#f59e0b',
    neighborhoodLabel: 'Jail Road Enclave (Fictional Game Residence)',
    interiorNote: 'Warm study table, childhood photos, and cricket bat rack.',
  },
  {
    id: 'house_malhar',
    friendName: 'Malhar Gund',
    eraLabel: 'K.K. Wagh School Friend',
    nearestWorldId: 2,
    cityX: -292,
    cityZ: 436,
    facingYaw: Math.PI,
    wallColor: 0xdbeafe,
    roofColor: 0x1d4ed8,
    accentHex: '#38bdf8',
    neighborhoodLabel: 'Wadala Shivar Homes (Fictional Game Residence)',
    interiorNote: 'Bookshelf, dual study desk, and early HTML sketch notes.',
  },
  {
    id: 'house_tejas',
    friendName: 'Tejas Gholap',
    eraLabel: 'K.K. Wagh School Friend',
    nearestWorldId: 2,
    cityX: -418,
    cityZ: 436,
    facingYaw: Math.PI,
    wallColor: 0xd1fae5,
    roofColor: 0x047857,
    accentHex: '#10b981',
    neighborhoodLabel: 'DGP Nagar Block (Fictional Game Residence)',
    interiorNote: 'Clean desktop monitor setup, chessboard, and veranda plants.',
  },
  {
    id: 'house_vivaan',
    friendName: 'Vivaan Rautela',
    eraLabel: 'BCS Crossroads Friend',
    nearestWorldId: 5,
    cityX: -512,
    cityZ: 298,
    facingYaw: Math.PI / 2,
    wallColor: 0xe9d5ff,
    roofColor: 0x6d28d9,
    accentHex: '#a855f7',
    neighborhoodLabel: 'Gangapur Sector (Fictional Game Residence)',
    interiorNote: 'Guitar stand, engineering career notes, and lounge sofa.',
  },
  {
    id: 'house_aniket',
    friendName: 'Aniket Kardile',
    eraLabel: 'HAL Ozar & MCOERC Friend',
    nearestWorldId: 4,
    cityX: 112,
    cityZ: -162,
    facingYaw: 0,
    wallColor: 0xffedd5,
    roofColor: 0xc2410c,
    accentHex: '#f97316',
    neighborhoodLabel: 'Adgaon–Ozar Homes (Fictional Game Residence)',
    interiorNote: 'React/Next.js notebook desk, college bag, and coffee counter.',
  },
  {
    id: 'house_keshav',
    friendName: 'Keshav',
    eraLabel: 'HAL Ozar Junior College Friend',
    nearestWorldId: 4,
    cityX: 552,
    cityZ: -490,
    facingYaw: Math.PI / 2,
    wallColor: 0xfef3c7,
    roofColor: 0xa16207,
    accentHex: '#eab308',
    neighborhoodLabel: 'Ozar Township Villas (Fictional Game Residence)',
    interiorNote: 'CET physics books, warm lamp desk, and badminton racket.',
  },
  {
    id: 'house_tanmay',
    friendName: 'Tanmay Patil',
    eraLabel: 'MCOERC Engineering Friend',
    nearestWorldId: 6,
    cityX: 248,
    cityZ: 184,
    facingYaw: 0,
    wallColor: 0xcffafe,
    roofColor: 0x0e7490,
    accentHex: '#22d3ee',
    neighborhoodLabel: 'Eklahareshivar Villas (Fictional Game Residence)',
    interiorNote: 'Multi-monitor coding desk, Git stickers, and beanbag corner.',
  },
];

export const CITY_SERVICES = {
  hospitals: [
    {
      id: 'hosp_dwarka',
      name: 'Nashik City Civil Hospital',
      subtitle: 'Dwarka Central Medical Wing · Emergency & Care',
      x: -182,
      z: 288,
      facingYaw: Math.PI,
    },
    {
      id: 'hosp_matoshri',
      name: 'Eklahareshivar Health Clinic',
      subtitle: 'Near Matoshri Campus · First Aid & Recovery',
      x: 266,
      z: 350,
      facingYaw: Math.PI,
    },
  ],
  policeStations: [
    {
      id: 'police_dwarka',
      name: 'Nashik Central Police HQ',
      subtitle: 'Dwarka Traffic & Law Enforcement Station',
      x: -242,
      z: 232,
      facingYaw: 0,
    },
    {
      id: 'police_nashik_rd',
      name: 'Nashik Road Police Chowki',
      subtitle: 'Jail Road Jurisdiction · Fine Settlement Desk',
      x: -174,
      z: 468,
      facingYaw: Math.PI,
    },
  ],
  garages: [
    {
      id: 'garage_dwarka',
      name: 'Dwarka Highway Auto Works & Customs',
      subtitle: 'Free 100% Repair & Refuel, Vehicle Swap & Respray Booth',
      x: -130,
      z: 288,
      facingYaw: Math.PI,
      worldId: 1 as WorldId,
    },
    {
      id: 'garage_jail',
      name: 'Jail Road Pitstop & Motors Garage',
      subtitle: 'Full Mechanical Service, Fleet Switch & Paint Shop',
      x: -64,
      z: 468,
      facingYaw: Math.PI,
      worldId: 1 as WorldId,
    },
    {
      id: 'garage_matoshri',
      name: 'Eklahareshivar Engineering Motors',
      subtitle: 'Matoshri Corridor Service Bay, Diagnostics & Respray',
      x: 320,
      z: 350,
      facingYaw: Math.PI,
      worldId: 6 as WorldId,
    },
  ],
  markets: [
    {
      id: 'shop_dwarka_mart',
      name: 'Dwarka Central Bazaar & Cafe',
      subtitle: 'Snacks, Misal & Cold Coffee (₹80 restores Health/Stamina)',
      x: -304,
      z: 232,
      facingYaw: 0,
    },
    {
      id: 'shop_jail_plaza',
      name: 'Jail Road Book & Chai Plaza',
      subtitle: 'Student Books, Stationery & Refreshments',
      x: -224,
      z: 468,
      facingYaw: Math.PI,
    },
    {
      id: 'shop_adgaon_dhaba',
      name: 'NH-60 Adgaon Highway Dhaba & Mart',
      subtitle: 'Highway Meals & Travel Supplies',
      x: 94,
      z: -44,
      facingYaw: Math.PI,
    },
  ],
  busStops: [
    { id: 'bus_dwarka', label: 'Dwarka Circle City Bus Stand', x: -344, z: 240, worldId: 1 as WorldId },
    { id: 'bus_jail_rd', label: 'Jail Road Bus & Auto Stop', x: -104, z: 407, worldId: 1 as WorldId },
    { id: 'bus_kkwagh', label: 'Wadala Shivar / K.K. Wagh Stop', x: -354, z: 405, worldId: 2 as WorldId },
    { id: 'bus_ozar', label: 'Ozar Township Bus Stop', x: 656, z: -498, worldId: 4 as WorldId },
    { id: 'bus_matoshri', label: 'Matoshri Highway Gate Stop', x: 352, z: 303, worldId: 6 as WorldId },
  ],
  parks: [
    { id: 'park_godavari', name: 'Godavari Riverside Park & Sparring Pad', x: -212, z: 26, w: 38, d: 28 },
    { id: 'park_dwarka', name: 'Dwarka Green Square', x: -246, z: 304, w: 26, d: 20 },
  ],
  constructionZones: [{ id: 'const_central', x: 14, z: 168, w: 22, d: 18 }],
};

export interface CityZoneRegion {
  id: string;
  name: string;
  subtitle: string;
  kind: 'urban' | 'village' | 'river';
  x: number;
  z: number;
  rx: number;
  rz: number;
  color: string;
}

export const CITY_ZONE_REGIONS: CityZoneRegion[] = [
  {
    id: 'zone_dwarka',
    name: 'DWARKA CITY CENTER',
    subtitle: 'Police HQ · Civil Hospital · Central Bazaar · NH-60 Circle',
    kind: 'urban',
    x: -265,
    z: 228,
    rx: 155,
    rz: 98,
    color: '#38bdf8',
  },
  {
    id: 'zone_nashik_road',
    name: 'NASHIK ROAD / JAIL RD',
    subtitle: 'Holy Flower School · Jail Rd Plaza · Police Chowki',
    kind: 'urban',
    x: -145,
    z: 418,
    rx: 135,
    rz: 95,
    color: '#f59e0b',
  },
  {
    id: 'zone_wadala',
    name: 'WADALA / DGP NAGAR',
    subtitle: 'K.K. Wagh School · Residential Enclaves',
    kind: 'urban',
    x: -375,
    z: 405,
    rx: 118,
    rz: 92,
    color: '#60a5fa',
  },
  {
    id: 'zone_gangapur',
    name: 'GANGAPUR / COLLEGE RD',
    subtitle: 'BCS Crossroads · Commercial & Student Hub',
    kind: 'urban',
    x: -485,
    z: 245,
    rx: 110,
    rz: 112,
    color: '#a855f7',
  },
  {
    id: 'zone_panchavati',
    name: 'PANCHAVATI & GODAVARI GHAT',
    subtitle: 'Ram Ghat · Holkar & Tapovan River Bridges',
    kind: 'river',
    x: -205,
    z: 45,
    rx: 190,
    rz: 55,
    color: '#06b6d4',
  },
  {
    id: 'zone_adgaon_village',
    name: 'ADGAON VILLAGE & FARMS',
    subtitle: 'Rural Fields · Highway Dhaba · Gram Settlement',
    kind: 'village',
    x: 150,
    z: -155,
    rx: 215,
    rz: 165,
    color: '#84cc16',
  },
  {
    id: 'zone_ozar_village',
    name: 'OZAR GAOTHAN VILLAGE & FARMS',
    subtitle: 'Tiled Village Homes · Mandir Chowk · Vineyards · HAL Township',
    kind: 'village',
    x: 640,
    z: -510,
    rx: 260,
    rz: 230,
    color: '#22c55e',
  },
  {
    id: 'zone_eklahare_rural',
    name: 'EKLAHARESHIVAR RURAL & VINEYARDS',
    subtitle: 'Agricultural Belt · Grape Farms · Matoshri Corridor',
    kind: 'village',
    x: 470,
    z: 215,
    rx: 260,
    rz: 240,
    color: '#4ade80',
  },
  {
    id: 'zone_north_farms',
    name: 'NORTH NASHIK ORCHARD BELT',
    subtitle: 'Mango & Grape Plantations · Country Roads',
    kind: 'village',
    x: -380,
    z: -240,
    rx: 290,
    rz: 220,
    color: '#65a30d',
  },
];

export interface VillageLandmarkDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  facingYaw: number;
  hasTemple?: boolean;
  hasWaterTank?: boolean;
  cropKind: 'grape_vineyard' | 'sugarcane_wheat' | 'orchard';
}

export const VILLAGE_LANDMARKS: VillageLandmarkDef[] = [
  {
    id: 'village_ozar_gaothan',
    name: 'Ozar Gaothan Village Chowk & Mandir',
    subtitle: 'Banyan Ota · Village Mandir · Kirana & Tractor Shed',
    x: 748,
    z: -438,
    facingYaw: -Math.PI / 2,
    hasTemple: true,
    hasWaterTank: true,
    cropKind: 'grape_vineyard',
  },
  {
    id: 'village_adgaon_khed',
    name: 'Adgaon Khed Farmstead & Gram Tank',
    subtitle: 'Tiled Cottages · Gram Panchayat Water Tank · Crop Plots',
    x: 232,
    z: -78,
    facingYaw: Math.PI,
    hasTemple: false,
    hasWaterTank: true,
    cropKind: 'sugarcane_wheat',
  },
  {
    id: 'village_eklahare_wadi',
    name: 'Eklahareshivar Wadi & Vineyards',
    subtitle: 'Nashik Grape Trellises · Village Chai Tapri · Mandir',
    x: 545,
    z: 185,
    facingYaw: -Math.PI / 2,
    hasTemple: true,
    hasWaterTank: false,
    cropKind: 'grape_vineyard',
  },
  {
    id: 'village_panchavati_orchard',
    name: 'Godavari North Orchard & Farmhouse',
    subtitle: 'Riverside Groves · Mud-Brick Veranda · Rustic Cart Yard',
    x: -182,
    z: -138,
    facingYaw: 0,
    hasTemple: true,
    hasWaterTank: false,
    cropKind: 'orchard',
  },
];

export interface UrbanCommercialStripDef {
  id: string;
  name: string;
  shopA: string;
  shopB: string;
  x: number;
  z: number;
  facingYaw: number;
  wallColor: number;
  accentHex: string;
}

export const URBAN_COMMERCIAL_STRIPS: UrbanCommercialStripDef[] = [
  {
    id: 'urban_dwarka_plaza',
    name: 'Dwarka Tech & Medical Arcade',
    shopA: 'Sahyadri Medical & Pharmacy',
    shopB: 'Nashik Cyber & Coffee Bar',
    x: -206,
    z: 306,
    facingYaw: Math.PI,
    wallColor: 0xe2e8f0,
    accentHex: '#0ea5e9',
  },
  {
    id: 'urban_jail_complex',
    name: 'Jail Road Commercial Plaza',
    shopA: 'Nashik Electronics & Mobile',
    shopB: 'Misal & Student Fast Food',
    x: -112,
    z: 320,
    facingYaw: 0,
    wallColor: 0xf1e7d8,
    accentHex: '#f59e0b',
  },
  {
    id: 'urban_gangapur_hub',
    name: 'College Road Book & Cafe Row',
    shopA: 'Vidyarthi Engineering Books',
    shopB: 'Gangapur Cold Coffee Hub',
    x: -442,
    z: 322,
    facingYaw: 0,
    wallColor: 0xdbeafe,
    accentHex: '#a855f7',
  },
];

export function isVillageZoneXZ(x: number, z: number): boolean {
  for (const r of CITY_ZONE_REGIONS) {
    if (r.kind !== 'village') continue;
    const dx = (x - r.x) / r.rx;
    const dz = (z - r.z) / r.rz;
    if (dx * dx + dz * dz <= 1.0) return true;
  }
  return false;
}

export function getCityZoneAt(x: number, z: number): CityZoneRegion | null {
  let best: CityZoneRegion | null = null;
  let bestDist = Infinity;
  for (const r of CITY_ZONE_REGIONS) {
    const dx = (x - r.x) / r.rx;
    const dz = (z - r.z) / r.rz;
    const normD = dx * dx + dz * dz;
    if (normD <= 1.15 && normD < bestDist) {
      bestDist = normD;
      best = r;
    }
  }
  return best;
}

export function getFuelStationLocations(_spectrumBranchId: SpectrumBranchId): Array<[number, number]> {
  return [
    [-262, 120],
    [618, -464],
    [452, 326],
    [-120, 470],
  ];
}

export interface RoadSegmentDef {
  id: string;
  name: string;
  width: number;
  points: Array<[number, number]>;
  hasMedian?: boolean;
}

/**
 * Generates clean orthogonal-frontage Nashik arterial roads + neighborhood streets
 * so roads NEVER cut diagonally through buildings, houses, schools, colleges, or Spectrum.
 */
export function getNashikRoadNetwork(spectrumBranchId: SpectrumBranchId): RoadSegmentDef[] {
  const a = getAllInstitutionAnchors(spectrumBranchId);
  const j = NASHIK_JUNCTIONS;
  const westBridgeX = j.godavariBridgeWest[0];
  const eastBridgeX = j.godavariBridgeEast[0];
  const bridgeSouthApproachZ = GODAVARI_RIVER_Z + GODAVARI_RIVER_WIDTH / 2 + 16; // 114
  const bridgeNorthExitZ = GODAVARI_RIVER_Z - GODAVARI_RIVER_WIDTH / 2 - 16; // 50

  const specEntryZ = a[3].roadEntryZ;
  const spectrumPoints: Array<[number, number]> =
    a[3].z < GODAVARI_RIVER_Z
      ? [
          [j.dwarkaCircle[0], j.dwarkaCircle[1]],
          [westBridgeX, bridgeSouthApproachZ],
          [westBridgeX, bridgeNorthExitZ],
          [a[3].x - 46, specEntryZ],
          [a[3].x, specEntryZ],
          [a[3].x + 46, specEntryZ],
          [eastBridgeX, bridgeNorthExitZ],
          [eastBridgeX, bridgeSouthApproachZ],
          [j.jailRoadJunction[0], j.jailRoadJunction[1]],
        ]
      : a[3].x < -380
        ? [
            [j.dwarkaCircle[0], j.dwarkaCircle[1]],
            [j.dwarkaCircle[0], specEntryZ],
            [a[3].x + 46, specEntryZ],
            [a[3].x, specEntryZ],
            [a[3].x - 62, specEntryZ],
          ]
        : [
            [j.dwarkaCircle[0], j.dwarkaCircle[1]],
            [-330, specEntryZ],
            [a[3].x - 46, specEntryZ],
            [a[3].x, specEntryZ],
            [a[3].x + 46, specEntryZ],
            [j.jailRoadJunction[0], j.jailRoadJunction[1]],
          ];

  return [
    {
      id: 'nashik_pune_jail_rd',
      name: 'Jail Road & Nashik–Pune Road Corridor',
      width: 15,
      hasMedian: true,
      points: [
        [a[1].x + 88, a[1].z + 125],
        [j.jailRoadJunction[0], j.jailRoadJunction[1]],
        [a[1].x + 42, a[1].roadEntryZ],
        [a[1].x, a[1].roadEntryZ],
        [a[1].x - 42, a[1].roadEntryZ],
        [-280, a[1].roadEntryZ],
        [-332, 290],
        [j.dwarkaCircle[0], j.dwarkaCircle[1]],
      ],
    },
    {
      id: 'wadala_dgp_rd',
      name: 'Wadala Shivar & DGP Nagar Avenue',
      width: 13,
      points: [
        [j.dwarkaCircle[0], j.dwarkaCircle[1]],
        [-326, 286],
        [a[2].x + 50, a[2].roadEntryZ],
        [a[2].x, a[2].roadEntryZ],
        [a[2].x - 52, a[2].roadEntryZ],
      ],
    },
    {
      id: 'spectrum_link_rd',
      name: 'Spectrum Coaching Connector Road',
      width: 12,
      points: spectrumPoints,
    },
    {
      id: 'bcs_college_gangapur_rd',
      name: 'Central Nashik / Gangapur–Holkar Bridge Road',
      width: 14,
      hasMedian: true,
      points: [
        [j.dwarkaCircle[0], j.dwarkaCircle[1]],
        [-392, a[5].roadEntryZ],
        [a[5].x, a[5].roadEntryZ],
        [a[5].x - 48, a[5].roadEntryZ],
        [a[5].x - 48, 175],
        [westBridgeX - 58, bridgeSouthApproachZ + 38],
        [westBridgeX, bridgeSouthApproachZ],
        [westBridgeX, bridgeNorthExitZ],
        [-220, -18],
        [j.adgaonNaka[0], j.adgaonNaka[1]],
      ],
    },
    {
      id: 'nh60_ozar_highway',
      name: 'NH-60 Mumbai–Agra / HAL Ozar Highway',
      width: 17,
      hasMedian: true,
      points: [
        [j.dwarkaCircle[0], j.dwarkaCircle[1]],
        [-140, 152],
        [eastBridgeX, bridgeSouthApproachZ],
        [eastBridgeX, bridgeNorthExitZ],
        [j.adgaonNaka[0], j.adgaonNaka[1]],
        [j.ozarTurnoff[0], j.ozarTurnoff[1]],
        [a[4].x - 56, a[4].roadEntryZ],
        [a[4].x, a[4].roadEntryZ],
        [a[4].x + 56, a[4].roadEntryZ],
        [a[4].x + 110, a[4].z - 30],
      ],
    },
    {
      id: 'nashik_aurangabad_hwy',
      name: 'Nashik–Aurangabad Highway (Matoshri Corridor)',
      width: 17,
      hasMedian: true,
      points: [
        [j.dwarkaCircle[0], j.dwarkaCircle[1]],
        [-110, 222],
        [j.eklahareTurnoff[0], j.eklahareTurnoff[1]],
        [a[6].x - 76, a[6].roadEntryZ],
        [a[6].x, a[6].roadEntryZ],
        [a[6].x + 170, a[6].roadEntryZ],
      ],
    },
    {
      id: 'ring_connector_east',
      name: 'Adgaon–Eklahareshivar Link Road',
      width: 12,
      points: [
        [j.adgaonNaka[0], j.adgaonNaka[1]],
        [eastBridgeX + 125, bridgeNorthExitZ - 20],
        [j.eklahareTurnoff[0], j.eklahareTurnoff[1]],
      ],
    },
    {
      id: 'residential_enclave_south_rd',
      name: 'Wadala–Jail Road Neighborhood Street',
      width: 10,
      points: [
        [-450, 398],
        [-292, 398],
        [-148.7, 402.5],
        [-84, 370],
      ],
    },
    {
      id: 'adgaon_homes_lane',
      name: 'Adgaon & Riverside Connector Lane',
      width: 10,
      points: [
        [j.adgaonNaka[0], j.adgaonNaka[1]],
        [112, -138],
        [170, -138],
      ],
    },
  ];
}

export function pointToRoadSegmentDist(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 0.0001) return Math.hypot(wx, wz);
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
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
      const d = pointToRoadSegmentDist(
        x,
        z,
        r.points[i][0],
        r.points[i][1],
        r.points[i + 1][0],
        r.points[i + 1][1]
      );
      if (d < minDist) return false;
    }
  }
  return true;
}

/**
 * Computes a road-following GPS path from any (x, z) city position to the selected institution.
 */
export function computeCityGpsRoute(
  fromX: number,
  fromZ: number,
  targetWorldId: WorldId,
  spectrumBranchId: SpectrumBranchId
): Array<[number, number]> {
  const anchor = getInstitutionAnchor(targetWorldId, spectrumBranchId);
  const dest: [number, number] = [anchor.roadEntryX, anchor.roadEntryZ];
  const distDirect = Math.hypot(dest[0] - fromX, dest[1] - fromZ);
  if (distDirect < 150) {
    return [[fromX, fromZ], dest];
  }

  const dwarka = NASHIK_JUNCTIONS.dwarkaCircle;
  const waypoints: Array<[number, number]> = [[fromX, fromZ]];
  const eastBridgeX = NASHIK_JUNCTIONS.godavariBridgeEast[0];
  const bridgeSouthApproachZ = GODAVARI_RIVER_Z + GODAVARI_RIVER_WIDTH / 2 + 16;
  const bridgeNorthExitZ = GODAVARI_RIVER_Z - GODAVARI_RIVER_WIDTH / 2 - 16;

  const nearDwarka = Math.hypot(fromX - dwarka[0], fromZ - dwarka[1]) < 240;
  if (!nearDwarka && fromZ > GODAVARI_RIVER_Z) {
    const hubs: Array<[number, number]> = [
      dwarka,
      NASHIK_JUNCTIONS.jailRoadJunction,
      NASHIK_JUNCTIONS.eklahareTurnoff,
    ];
    let bestHub = hubs[0];
    let bestD = Infinity;
    for (const h of hubs) {
      const d = Math.hypot(h[0] - fromX, h[1] - fromZ);
      if (d < bestD) {
        bestD = d;
        bestHub = h;
      }
    }
    if (bestD < distDirect * 0.85) {
      waypoints.push(bestHub);
    }
  }

  if (targetWorldId === 4) {
    if (fromZ > GODAVARI_RIVER_Z) {
      waypoints.push([eastBridgeX, bridgeSouthApproachZ]);
      waypoints.push([eastBridgeX, bridgeNorthExitZ]);
    }
    waypoints.push(NASHIK_JUNCTIONS.adgaonNaka);
    waypoints.push(NASHIK_JUNCTIONS.ozarTurnoff);
  } else if (targetWorldId === 6) {
    if (fromZ < GODAVARI_RIVER_Z) {
      waypoints.push(NASHIK_JUNCTIONS.adgaonNaka);
      waypoints.push([eastBridgeX, bridgeNorthExitZ]);
      waypoints.push([eastBridgeX, bridgeSouthApproachZ]);
    }
    waypoints.push(NASHIK_JUNCTIONS.eklahareTurnoff);
  } else if (targetWorldId === 1) {
    if (fromZ < GODAVARI_RIVER_Z) {
      waypoints.push([eastBridgeX, bridgeNorthExitZ]);
      waypoints.push([eastBridgeX, bridgeSouthApproachZ]);
    }
    waypoints.push(NASHIK_JUNCTIONS.jailRoadJunction);
  } else if (fromZ < GODAVARI_RIVER_Z) {
    waypoints.push([eastBridgeX, bridgeNorthExitZ]);
    waypoints.push([eastBridgeX, bridgeSouthApproachZ]);
  }

  waypoints.push(dest);
  return waypoints;
}

/**
 * Estimates real-world Nashik road distance in kilometers from city units.
 */
export function cityUnitsToRealKm(units: number): number {
  return units / CITY_UNITS_PER_KM;
}
