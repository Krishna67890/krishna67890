import { WorldId } from '../types/game';

export type InstitutionKey =
  | 'holy-flower'
  | 'kk-wagh'
  | 'spectrum'
  | 'hal-ozar'
  | 'bcs-college'
  | 'mcoerc'
  | 'matoshri-nursing'
  | 'matoshri-pharmacy';

export type AssetProvenanceStatus = 'imported_real_scan' | 'reference_informed_temporary';

export interface InstitutionDoorBlueprint {
  id: string;
  label: string;
  /** Local coordinates inside building coordinate frame (before building world offset & rotY) */
  localX: number;
  localZ: number;
  width: number;
  height: number;
  baseElevation: number;
  /** 0 = front/back (+Z/-Z wall), Math.PI/2 = left/right partition wall */
  wallYaw: number;
  style: 'double_glass' | 'double_wood' | 'single_panel';
}

export interface InstitutionRoomDef {
  id: string;
  name: string;
  floor: 'Ground' | 'First';
  description: string;
}

export interface InstitutionWingSpec {
  w: number;
  d: number;
  h: number;
  floors: 2 | 3;
  doorWidth: number;
  baseElevation: number;
  facadeColorHex: number;
  trimColorHex: number;
  roofColorHex: number;
  accentHex: string;
  glassTintHex: number;
  roofStyle: 'flat_parapet' | 'terracotta_gable' | 'modern_canopy';
  hasRamp: boolean;
  hasPorchSteps: boolean;
  hasPortico: boolean;
  hasUpperFloorWalkable: boolean;
}

export interface InstitutionAssetDef {
  id: InstitutionKey;
  worldId: WorldId;
  slug: string;
  name: string;
  shortName: string;
  address: string;
  eraLabel: string;
  provenance: AssetProvenanceStatus;
  provenanceNote: string;
  architecturalBasis: string;
  missingReferencePhotos: string[];
  /** Offset [x, z, rotY] relative to getInstitutionAnchor(worldId) */
  anchorOffset: [number, number, number];
  /** Interactive destination hotspot inside or right in front of building */
  interiorFocusLocal: [number, number];
  runtimeGlbUrl: string;
  sourceGltfUrl: string;
  sourceSpecUrl: string;
  manifestUrl: string;
  spec: InstitutionWingSpec;
  doors: InstitutionDoorBlueprint[];
  rooms: InstitutionRoomDef[];
}

export const INSTITUTION_ASSETS: InstitutionAssetDef[] = [
  {
    id: 'holy-flower',
    worldId: 1,
    slug: '01-holy-flower-school',
    name: 'Holy Flower English Medium School',
    shortName: 'Holy Flower School',
    address: 'Shriram Nagar, Jail Road, Lokhande Mala, Nashik Road, Nashik',
    eraLabel: 'Nursery – 3rd Standard',
    provenance: 'reference_informed_temporary',
    provenanceNote:
      'Newly built modular 3D GLB model informed by urban pucca primary school records on Jail Road. Exact exterior photo scan not yet supplied.',
    architecturalBasis:
      'Two-level stucco-ochre primary block with covered front veranda, columned entrance portico, stepped plinth + accessible ramp, library corner, and activity classroom.',
    missingReferencePhotos: [
      'Street-side front elevation photo from Jail Road gate',
      'Compound entrance archway and nameboard close-up',
      'Courtyard/playground side view and upper-floor balcony',
      'Classroom and school library interior photos',
    ],
    anchorOffset: [-4, -4, 0],
    interiorFocusLocal: [0, -1],
    runtimeGlbUrl: '/assets/institutions/01-holy-flower-school/runtime/model.glb',
    sourceGltfUrl: '/assets/institutions/01-holy-flower-school/source/building-source.gltf',
    sourceSpecUrl: '/assets/institutions/01-holy-flower-school/source/architecture-spec.json',
    manifestUrl: '/assets/institutions/01-holy-flower-school/manifest.json',
    spec: {
      w: 18,
      d: 12,
      h: 8.8,
      floors: 2,
      doorWidth: 3.6,
      baseElevation: 0.42,
      facadeColorHex: 0xf4d59c,
      trimColorHex: 0xfef3c7,
      roofColorHex: 0xb45309,
      accentHex: '#f59e0b',
      glassTintHex: 0x38bdf8,
      roofStyle: 'terracotta_gable',
      hasRamp: true,
      hasPorchSteps: true,
      hasPortico: true,
      hasUpperFloorWalkable: true,
    },
    doors: [
      {
        id: 'hf_main_door',
        label: 'Main School Entrance',
        localX: 0,
        localZ: 6,
        width: 3.4,
        height: 3.1,
        baseElevation: 0.42,
        wallYaw: 0,
        style: 'double_wood',
      },
      {
        id: 'hf_lib_door',
        label: 'Library & Activity Room Door',
        localX: -3.2,
        localZ: -0.2,
        width: 1.8,
        height: 2.6,
        baseElevation: 0.42,
        wallYaw: Math.PI / 2,
        style: 'single_panel',
      },
    ],
    rooms: [
      { id: 'hf_foyer', name: 'Reception Foyer & Stairs', floor: 'Ground', description: 'Welcome desk, notice pinboard, and staircase to upper classrooms.' },
      { id: 'hf_class', name: 'Primary Classroom (Std 1–3)', floor: 'Ground', description: 'Wooden school desks, green chalkboard, and wall charts.' },
      { id: 'hf_library', name: 'Reading & Computer Corner', floor: 'Ground', description: 'Storybook shelves and starter computer stations.' },
      { id: 'hf_upper', name: '1st Floor Activity Gallery', floor: 'First', description: 'Balcony overlook and upper assembly corridor.' },
    ],
  },
  {
    id: 'kk-wagh',
    worldId: 2,
    slug: '02-kk-wagh-school',
    name: 'K.K. Wagh English Medium School',
    shortName: 'K.K. Wagh School',
    address: 'Wadala Shivar, DGP Nagar-1, Nashik, Maharashtra',
    eraLabel: '4th – 10th Standard (61%)',
    provenance: 'reference_informed_temporary',
    provenanceNote:
      'Newly built 3D GLB model informed by DGP Nagar campus records (multi-story institutional wing, veranda corridors, computer lab & assembly porch).',
    architecturalBasis:
      'Three-story brick-terracotta and cream-plaster institutional facade with prominent portico pillars, wide front steps + ramp, side-lit classrooms, computer lab, and principal office.',
    missingReferencePhotos: [
      'Full front elevation from DGP Nagar approach road',
      'Main entrance steps, porch columns, and institution crest/board',
      'Rear courtyard / sports ground wing elevation',
      'Computer lab and standard classroom interiors',
    ],
    anchorOffset: [-5, -4, 0],
    interiorFocusLocal: [0, -1],
    runtimeGlbUrl: '/assets/institutions/02-kk-wagh-school/runtime/model.glb',
    sourceGltfUrl: '/assets/institutions/02-kk-wagh-school/source/building-source.gltf',
    sourceSpecUrl: '/assets/institutions/02-kk-wagh-school/source/architecture-spec.json',
    manifestUrl: '/assets/institutions/02-kk-wagh-school/manifest.json',
    spec: {
      w: 22,
      d: 13,
      h: 10.6,
      floors: 3,
      doorWidth: 4.0,
      baseElevation: 0.48,
      facadeColorHex: 0xc86446,
      trimColorHex: 0xe2e8f0,
      roofColorHex: 0x1e3a8a,
      accentHex: '#38bdf8',
      glassTintHex: 0x60a5fa,
      roofStyle: 'flat_parapet',
      hasRamp: true,
      hasPorchSteps: true,
      hasPortico: true,
      hasUpperFloorWalkable: true,
    },
    doors: [
      {
        id: 'kkw_main_door',
        label: 'K.K. Wagh Main Entrance',
        localX: 0,
        localZ: 6.5,
        width: 3.8,
        height: 3.2,
        baseElevation: 0.48,
        wallYaw: 0,
        style: 'double_glass',
      },
      {
        id: 'kkw_lab_door',
        label: 'Computer Lab Door',
        localX: 4.2,
        localZ: -0.4,
        width: 1.9,
        height: 2.6,
        baseElevation: 0.48,
        wallYaw: Math.PI / 2,
        style: 'single_panel',
      },
    ],
    rooms: [
      { id: 'kkw_atrium', name: 'Reception & Honors Hall', floor: 'Ground', description: 'Trophy display, principal office window, and central stairs.' },
      { id: 'kkw_class10', name: 'Class 10 Board Classroom', floor: 'Ground', description: 'Rows of dual desks and Class 10 chalkboard.' },
      { id: 'kkw_complab', name: 'HTML & CSS Computer Lab', floor: 'Ground', description: 'Desktop workstations where web development began after 10th.' },
      { id: 'kkw_upper', name: 'First Floor Corridor & Hall', floor: 'First', description: 'Upper classroom gallery with balustrade overlooking veranda.' },
    ],
  },
  {
    id: 'spectrum',
    worldId: 3,
    slug: '03-spectrum-classes',
    name: 'Spectrum Classes',
    shortName: 'Spectrum Classes',
    address: 'Nashik Coaching Hub (Select Branch in Map)',
    eraLabel: '11th Standard (75%)',
    provenance: 'reference_informed_temporary',
    provenanceNote:
      'Newly built urban commercial coaching building GLB model. Exact branch facade awaits branch confirmation & photo reference.',
    architecturalBasis:
      'Contemporary urban concrete-and-glass coaching complex with double-height glazed storefront entrance, reception desk, ground lecture room, and walkable upper study hall.',
    missingReferencePhotos: [
      'Confirmed Nashik branch front street photo',
      'Building fascia signage & staircase lobby photo',
      'Lecture hall seating and whiteboard layout photo',
    ],
    anchorOffset: [0, -4, 0],
    interiorFocusLocal: [0, -1],
    runtimeGlbUrl: '/assets/institutions/03-spectrum-classes/runtime/model.glb',
    sourceGltfUrl: '/assets/institutions/03-spectrum-classes/source/building-source.gltf',
    sourceSpecUrl: '/assets/institutions/03-spectrum-classes/source/architecture-spec.json',
    manifestUrl: '/assets/institutions/03-spectrum-classes/manifest.json',
    spec: {
      w: 18,
      d: 12,
      h: 10.2,
      floors: 2,
      doorWidth: 4.0,
      baseElevation: 0.36,
      facadeColorHex: 0x94a3b8,
      trimColorHex: 0xe2e8f0,
      roofColorHex: 0x0f172a,
      accentHex: '#38bdf8',
      glassTintHex: 0x0ea5e9,
      roofStyle: 'modern_canopy',
      hasRamp: true,
      hasPorchSteps: true,
      hasPortico: true,
      hasUpperFloorWalkable: true,
    },
    doors: [
      {
        id: 'spec_main_door',
        label: 'Spectrum Entrance Doors',
        localX: 0,
        localZ: 6,
        width: 3.8,
        height: 3.2,
        baseElevation: 0.36,
        wallYaw: 0,
        style: 'double_glass',
      },
      {
        id: 'spec_study_door',
        label: 'Doubt & Study Room Door',
        localX: -3.4,
        localZ: -0.2,
        width: 1.8,
        height: 2.6,
        baseElevation: 0.36,
        wallYaw: Math.PI / 2,
        style: 'single_panel',
      },
    ],
    rooms: [
      { id: 'spec_reception', name: 'Counseling & Reception Desk', floor: 'Ground', description: 'Admissions counter and schedule bulletin.' },
      { id: 'spec_lecture', name: '11th Std Physics & Maths Hall', floor: 'Ground', description: 'Tiered study benches and wide marker whiteboard.' },
      { id: 'spec_study', name: 'JavaScript & Doubt Corner', floor: 'Ground', description: 'Quiet desk cluster with self-study references.' },
      { id: 'spec_upper', name: '2nd Floor Lecture Gallery', floor: 'First', description: 'Walkable upper floor reached by internal stairwell.' },
    ],
  },
  {
    id: 'hal-ozar',
    worldId: 4,
    slug: '04-hal-ozar-college',
    name: 'HAL Ozar Junior College',
    shortName: 'HAL Ozar College',
    address: 'HAL Township, Ozar, Nashik, Maharashtra',
    eraLabel: '12th Standard (57%) & CET Prep',
    provenance: 'reference_informed_temporary',
    provenanceNote:
      'Newly built 3D GLB model based on G.E.S. H.A.L. High School & Junior College township architecture (long cream-terracotta wing, central porch, science & lecture wings).',
    architecturalBasis:
      'Wide township academic building with warm cream plaster walls, terracotta-orange band trim, projected portico with twin stairs + ramp, chemistry/physics lab wing, and upper corridor.',
    missingReferencePhotos: [
      'Front campus elevation from HAL Township main road',
      'Main entrance porch and G.E.S. H.A.L. signage photo',
      'Science laboratory wing and side veranda photos',
      'Courtyard and assembly ground photos',
    ],
    anchorOffset: [0, -5, 0],
    interiorFocusLocal: [0, -1],
    runtimeGlbUrl: '/assets/institutions/04-hal-ozar-college/runtime/model.glb',
    sourceGltfUrl: '/assets/institutions/04-hal-ozar-college/source/building-source.gltf',
    sourceSpecUrl: '/assets/institutions/04-hal-ozar-college/source/architecture-spec.json',
    manifestUrl: '/assets/institutions/04-hal-ozar-college/manifest.json',
    spec: {
      w: 24,
      d: 13,
      h: 10.0,
      floors: 2,
      doorWidth: 4.2,
      baseElevation: 0.48,
      facadeColorHex: 0xeddcc4,
      trimColorHex: 0xfef3c7,
      roofColorHex: 0x9a3412,
      accentHex: '#f97316',
      glassTintHex: 0x38bdf8,
      roofStyle: 'flat_parapet',
      hasRamp: true,
      hasPorchSteps: true,
      hasPortico: true,
      hasUpperFloorWalkable: true,
    },
    doors: [
      {
        id: 'hal_main_door',
        label: 'HAL Ozar Main Entrance',
        localX: 0,
        localZ: 6.5,
        width: 4.0,
        height: 3.2,
        baseElevation: 0.48,
        wallYaw: 0,
        style: 'double_wood',
      },
      {
        id: 'hal_sci_door',
        label: 'Science & React Prep Room Door',
        localX: 4.8,
        localZ: -0.4,
        width: 1.9,
        height: 2.6,
        baseElevation: 0.48,
        wallYaw: Math.PI / 2,
        style: 'single_panel',
      },
    ],
    rooms: [
      { id: 'hal_atrium', name: 'Junior College Foyer', floor: 'Ground', description: 'CET bulletin board and reception counter.' },
      { id: 'hal_lecture', name: '12th Science Lecture Hall', floor: 'Ground', description: 'Study benches and React/Next.js project whiteboard.' },
      { id: 'hal_scilab', name: 'Physics & Chemistry Lab', floor: 'Ground', description: 'Apparatus benches, reagent racks, and lab terminal.' },
      { id: 'hal_upper', name: '1st Floor Library & Veranda', floor: 'First', description: 'Walkable upper floor study hall overlooking campus lawn.' },
    ],
  },
  {
    id: 'bcs-college',
    worldId: 5,
    slug: '05-bcs-college',
    name: 'BCS College (4-Month Chapter)',
    shortName: 'BCS College',
    address: 'Central Nashik Corridor (Confirm Exact Campus in Map)',
    eraLabel: 'BCS (4 Months) → Redirection',
    provenance: 'reference_informed_temporary',
    provenanceNote:
      'Newly built modular CS college GLB placeholder awaiting user confirmation of specific BCS college campus name and exterior photographs.',
    architecturalBasis:
      'Modern violet-slate urban computer science block with cantilevered glass entry canopy, reception lobby, server/computer lab, seminar room, and walkable upper mezzanine.',
    missingReferencePhotos: [
      'Confirmed BCS College front facade photo',
      'Main entrance board and campus gate photo',
      'Computer science lab and seminar classroom photos',
    ],
    anchorOffset: [-4, -4, 0],
    interiorFocusLocal: [0, -1],
    runtimeGlbUrl: '/assets/institutions/05-bcs-college/runtime/model.glb',
    sourceGltfUrl: '/assets/institutions/05-bcs-college/source/building-source.gltf',
    sourceSpecUrl: '/assets/institutions/05-bcs-college/source/architecture-spec.json',
    manifestUrl: '/assets/institutions/05-bcs-college/manifest.json',
    spec: {
      w: 18,
      d: 12,
      h: 9.4,
      floors: 2,
      doorWidth: 3.8,
      baseElevation: 0.4,
      facadeColorHex: 0xd8ccf0,
      trimColorHex: 0xf3e8ff,
      roofColorHex: 0x4c1d95,
      accentHex: '#a855f7',
      glassTintHex: 0x818cf8,
      roofStyle: 'modern_canopy',
      hasRamp: true,
      hasPorchSteps: true,
      hasPortico: true,
      hasUpperFloorWalkable: true,
    },
    doors: [
      {
        id: 'bcs_main_door',
        label: 'BCS College Glass Doors',
        localX: 0,
        localZ: 6,
        width: 3.6,
        height: 3.1,
        baseElevation: 0.4,
        wallYaw: 0,
        style: 'double_glass',
      },
      {
        id: 'bcs_lab_door',
        label: 'BCS CS Lab Door',
        localX: -3.2,
        localZ: -0.2,
        width: 1.8,
        height: 2.6,
        baseElevation: 0.4,
        wallYaw: Math.PI / 2,
        style: 'single_panel',
      },
    ],
    rooms: [
      { id: 'bcs_lobby', name: 'Counseling & Lobby', floor: 'Ground', description: 'Academic redirection desk and campus bulletin.' },
      { id: 'bcs_cslab', name: 'BCS Computer Lab', floor: 'Ground', description: 'Workstations and whiteboard mapping engineering goals.' },
      { id: 'bcs_seminar', name: 'Seminar Classroom', floor: 'Ground', description: 'Desks and career decision discussion area.' },
      { id: 'bcs_upper', name: 'First Floor Study Deck', floor: 'First', description: 'Stairwell mezzanine overlooking the courtyard pavilion.' },
    ],
  },
  {
    id: 'mcoerc',
    worldId: 6,
    slug: '06-mcoerc-engineering',
    name: 'Matoshri College of Engineering & Research Centre (MCOERC)',
    shortName: 'MCOERC Engineering',
    address: 'Eklahareshivar, Off Nashik–Aurangabad Highway, Nashik',
    eraLabel: 'Engineering Chapters 7–10 (1st–3rd Yr IT)',
    provenance: 'reference_informed_temporary',
    provenanceNote:
      'Newly built multi-story stone-and-glass campus main block GLB informed by MCOERC Eklahareshivar campus overview. Detailed elevation photos needed for exact facade trim.',
    architecturalBasis:
      'Grand three-story institutional engineering complex with central double-height columned portico, flanked left/right departmental wings, grand stone steps + wheelchair ramp, IT labs, library wing, and walkable 1st-floor gallery.',
    missingReferencePhotos: [
      'Direct front elevation of MCOERC main administrative & engineering block',
      'Central entrance portico, emblem, and steps close-up',
      'Side wing corridors, inner courtyard/quad, and rooftop dome/parapet view',
      'IT Department computer lab, library, and seminar hall interiors',
    ],
    anchorOffset: [0, -58, 0],
    interiorFocusLocal: [0, -1],
    runtimeGlbUrl: '/assets/institutions/06-mcoerc-engineering/runtime/model.glb',
    sourceGltfUrl: '/assets/institutions/06-mcoerc-engineering/source/building-source.gltf',
    sourceSpecUrl: '/assets/institutions/06-mcoerc-engineering/source/architecture-spec.json',
    manifestUrl: '/assets/institutions/06-mcoerc-engineering/manifest.json',
    spec: {
      w: 44,
      d: 14,
      h: 13.2,
      floors: 3,
      doorWidth: 5.0,
      baseElevation: 0.55,
      facadeColorHex: 0xd9d2c5,
      trimColorHex: 0xd1fae5,
      roofColorHex: 0x064e3b,
      accentHex: '#10b981',
      glassTintHex: 0x2dd4bf,
      roofStyle: 'flat_parapet',
      hasRamp: true,
      hasPorchSteps: true,
      hasPortico: true,
      hasUpperFloorWalkable: true,
    },
    doors: [
      {
        id: 'mcoerc_main_door',
        label: 'MCOERC Grand Entrance',
        localX: 0,
        localZ: 7,
        width: 4.8,
        height: 3.4,
        baseElevation: 0.55,
        wallYaw: 0,
        style: 'double_glass',
      },
      {
        id: 'mcoerc_it_door',
        label: 'IT Lab Wing Door',
        localX: -9.5,
        localZ: 0,
        width: 2.2,
        height: 2.8,
        baseElevation: 0.55,
        wallYaw: Math.PI / 2,
        style: 'double_wood',
      },
      {
        id: 'mcoerc_ai_door',
        label: 'AI & Principal Wing Door',
        localX: 9.5,
        localZ: 0,
        width: 2.2,
        height: 2.8,
        baseElevation: 0.55,
        wallYaw: Math.PI / 2,
        style: 'double_wood',
      },
    ],
    rooms: [
      { id: 'mcoerc_atrium', name: 'Central Engineering Atrium', floor: 'Ground', description: 'Grand foyer, achievement board, and twin stair flight.' },
      { id: 'mcoerc_itlab', name: 'IT Department Computer Lab', floor: 'Ground', description: 'Full-stack, Android Studio & Game Dev dual workstations.' },
      { id: 'mcoerc_library', name: 'AI Research & Staff Wing', floor: 'Ground', description: 'Conference table, technical bookshelves, and research boards.' },
      { id: 'mcoerc_upper', name: '1st Floor Mezzanine Gallery', floor: 'First', description: 'Walkable upper corridor spanning all three bays.' },
    ],
  },
  {
    id: 'matoshri-nursing',
    worldId: 6,
    slug: '07-matoshri-nursing',
    name: 'Matoshri College of Nursing',
    shortName: 'Matoshri Nursing',
    address: 'Eklahareshivar Shared Campus (West Wing), Nashik',
    eraLabel: 'Matoshri Campus Institution',
    provenance: 'reference_informed_temporary',
    provenanceNote:
      'Newly built campus institution GLB model based on shared Matoshri Eklahareshivar campus layout. Front & clinical ward photographs needed.',
    architecturalBasis:
      'Two-story stone-and-teal healthcare academic building facing the inner Matoshri campus avenue, complete with ambulance-ready ramp + steps, reception, clinical demonstration ward with beds, and upper study corridor.',
    missingReferencePhotos: [
      'Front exterior elevation photo of Matoshri College of Nursing block',
      'Entrance porch, signage board, and wheelchair ramp photo',
      'Clinical skills ward and lecture hall interior photos',
    ],
    anchorOffset: [-48, 14, Math.PI / 2],
    interiorFocusLocal: [0, -1],
    runtimeGlbUrl: '/assets/institutions/07-matoshri-nursing/runtime/model.glb',
    sourceGltfUrl: '/assets/institutions/07-matoshri-nursing/source/building-source.gltf',
    sourceSpecUrl: '/assets/institutions/07-matoshri-nursing/source/architecture-spec.json',
    manifestUrl: '/assets/institutions/07-matoshri-nursing/manifest.json',
    spec: {
      w: 18,
      d: 16,
      h: 9.6,
      floors: 2,
      doorWidth: 3.6,
      baseElevation: 0.44,
      facadeColorHex: 0xd9e4e2,
      trimColorHex: 0xccfbf1,
      roofColorHex: 0x0f766e,
      accentHex: '#14b8a6',
      glassTintHex: 0x2dd4bf,
      roofStyle: 'flat_parapet',
      hasRamp: true,
      hasPorchSteps: true,
      hasPortico: true,
      hasUpperFloorWalkable: true,
    },
    doors: [
      {
        id: 'nursing_main_door',
        label: 'Nursing Wing Entrance',
        localX: 0,
        localZ: 8,
        width: 3.4,
        height: 3.1,
        baseElevation: 0.44,
        wallYaw: 0,
        style: 'double_glass',
      },
      {
        id: 'nursing_ward_door',
        label: 'Clinical Ward Door',
        localX: -3.2,
        localZ: 0,
        width: 1.9,
        height: 2.6,
        baseElevation: 0.44,
        wallYaw: Math.PI / 2,
        style: 'single_panel',
      },
    ],
    rooms: [
      { id: 'nursing_reception', name: 'Nursing Reception Desk', floor: 'Ground', description: 'Campus healthcare directory and clinical timetable.' },
      { id: 'nursing_ward', name: 'Clinical Demonstration Ward', floor: 'Ground', description: 'Practice hospital beds, vitals carts, and nursing charts.' },
      { id: 'nursing_class', name: 'Anatomy Lecture Room', floor: 'Ground', description: 'Study benches and anatomy diagram whiteboard.' },
      { id: 'nursing_upper', name: '1st Floor Nursing Hall', floor: 'First', description: 'Walkable upper corridor with railing.' },
    ],
  },
  {
    id: 'matoshri-pharmacy',
    worldId: 6,
    slug: '08-matoshri-pharmacy',
    name: 'Matoshri College of Pharmacy',
    shortName: 'Matoshri Pharmacy',
    address: 'Eklahareshivar Shared Campus (East Wing), Nashik',
    eraLabel: 'Matoshri Campus Institution',
    provenance: 'reference_informed_temporary',
    provenanceNote:
      'Newly built campus institution GLB model based on shared Matoshri Eklahareshivar campus layout. Front elevation & lab photographs needed.',
    architecturalBasis:
      'Two-story stone-and-cobalt pharmaceutical sciences wing facing West across the campus quad, with portico stairs + ramp, pharmaceutics chemistry lab, dispensary counter, and walkable upper hall.',
    missingReferencePhotos: [
      'Front exterior elevation photo of Matoshri College of Pharmacy block',
      'Entrance portico, wall signage, and campus courtyard view',
      'Pharmaceutical chemistry lab and dispensary interior photos',
    ],
    anchorOffset: [48, 14, -Math.PI / 2],
    interiorFocusLocal: [0, -1],
    runtimeGlbUrl: '/assets/institutions/08-matoshri-pharmacy/runtime/model.glb',
    sourceGltfUrl: '/assets/institutions/08-matoshri-pharmacy/source/building-source.gltf',
    sourceSpecUrl: '/assets/institutions/08-matoshri-pharmacy/source/architecture-spec.json',
    manifestUrl: '/assets/institutions/08-matoshri-pharmacy/manifest.json',
    spec: {
      w: 18,
      d: 16,
      h: 9.6,
      floors: 2,
      doorWidth: 3.6,
      baseElevation: 0.44,
      facadeColorHex: 0xdde3ed,
      trimColorHex: 0xdbeafe,
      roofColorHex: 0x1d4ed8,
      accentHex: '#60a5fa',
      glassTintHex: 0x3b82f6,
      roofStyle: 'flat_parapet',
      hasRamp: true,
      hasPorchSteps: true,
      hasPortico: true,
      hasUpperFloorWalkable: true,
    },
    doors: [
      {
        id: 'pharmacy_main_door',
        label: 'Pharmacy Wing Entrance',
        localX: 0,
        localZ: 8,
        width: 3.4,
        height: 3.1,
        baseElevation: 0.44,
        wallYaw: 0,
        style: 'double_glass',
      },
      {
        id: 'pharmacy_lab_door',
        label: 'Pharmaceutics Lab Door',
        localX: 3.2,
        localZ: 0,
        width: 1.9,
        height: 2.6,
        baseElevation: 0.44,
        wallYaw: Math.PI / 2,
        style: 'single_panel',
      },
    ],
    rooms: [
      { id: 'pharm_reception', name: 'Pharmacy Foyer & Dispensary', floor: 'Ground', description: 'Dispensing showcase counter and formulation notices.' },
      { id: 'pharm_lab', name: 'Pharmaceutics Chemistry Lab', floor: 'Ground', description: 'Workbenches, reagent shelves, and glassware models.' },
      { id: 'pharm_class', name: 'Pharmacology Seminar Room', floor: 'Ground', description: 'Academic desks and whiteboard.' },
      { id: 'pharm_upper', name: '1st Floor Research Corridor', floor: 'First', description: 'Walkable upper floor overlooking Matoshri Plaza.' },
    ],
  },
];

export function getInstitutionAssetById(id: InstitutionKey): InstitutionAssetDef {
  return INSTITUTION_ASSETS.find((item) => item.id === id) ?? INSTITUTION_ASSETS[0];
}
