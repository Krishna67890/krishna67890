import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getCityInteractables } from '../data/krishnaData';
import { audioEngine } from '../game/audioEngine';
import { AtmospherePreset, createEnvironmentAtmosphere, EnvironmentAtmosphere } from '../game/environmentAtmosphere';
import { buildNashikCityScene, BuiltNashikCity, CityVehicleActor } from '../game/nashikCityBuilder';
import {
  CITY_HALF_EXTENT_X,
  CITY_HALF_EXTENT_Z,
  CITY_SERVICES,
  FRIEND_HOUSES,
  NASHIK_JUNCTIONS,
  getAllInstitutionAnchors,
  getFuelStationLocations,
} from '../game/nashikCityCoords';
import {
  computeCityGpsRoute,
  getTrafficSignalPhase,
  isTrafficAllowedAtSignal,
  snapToRoadGraph,
} from '../game/roadNetwork';
import { createPlayerRig, PlayerAnimState, PlayerRig } from '../game/playerModel';
import { createVehicleRig, VEHICLE_SPECS, VehicleRig } from '../game/vehicleCatalog';
import { ColliderBox, InteractableDoor, NpcPatrolActor, SurfaceZone } from '../game/worldBuilder';
import {
  CharacterCustomization,
  CombatTargetTelemetry,
  DrivingCameraMode,
  GameSettings,
  RoadEdge,
  RoadNetworkGraph,
  ScreenMode,
  SpectrumBranchId,
  VehicleCategory,
  WantedLevel,
  WorldId,
  WorldInteractable,
} from '../types/game';

export interface TouchInputState {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
  handbrake: boolean;
  jumpRequested: boolean;
  interactRequested: boolean;
  vehicleToggleRequested: boolean;
  hornRequested: boolean;
  headlightToggleRequested: boolean;
  cameraToggleRequested: boolean;
  punchRequested: boolean;
  kickRequested: boolean;
  blockHeld: boolean;
  dodgeRequested: boolean;
  lockTargetRequested?: boolean;
  doorToggleRequested?: boolean;
  unstuckRequested?: boolean;
  freeLookToggleRequested?: boolean;
}

interface GameCanvas3DProps {
  worldId: WorldId;
  spectrumBranchId: SpectrumBranchId;
  activeGpsTargetId: WorldId;
  screenMode: ScreenMode;
  isPaused: boolean;
  initialPosition: [number, number, number];
  initialYaw: number;
  carPosition: [number, number, number];
  carYaw: number;
  carFuel: number;
  isDriving: boolean;
  activeVehicleCategory: VehicleCategory;
  personalCarColor: string;
  health: number;
  stamina: number;
  wantedLevel: WantedLevel;
  drivingCameraMode: DrivingCameraMode;
  teleportNonce: number;
  refuelNonce: number;
  garageSpawnNonce: number;
  customization: CharacterCustomization;
  settings: GameSettings;
  collectedMemories: string[];
  unlockedAchievements: string[];
  builtBlocks: Array<[number, number, number, string]>;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  onNearestInteractableChange: (item: WorldInteractable | null) => void;
  onNearestDoorChange?: (door: { id: string; label: string; isOpen: boolean } | null) => void;
  onInteract: (item: WorldInteractable) => void;
  onToggleDrive: (
    entering: boolean,
    px: number,
    py: number,
    pz: number,
    pyaw: number,
    cx: number,
    cy: number,
    cz: number,
    cyaw: number
  ) => void;
  onVehicleSwitched?: (category: VehicleCategory, isStolen: boolean, vehicleLabel: string) => void;
  onWantedChange?: (level: WantedLevel) => void;
  onHealthStaminaChange?: (health: number, stamina: number) => void;
  onFaintAtHospital?: (hospX: number, hospZ: number, hospName: string) => void;
  onCombatTargetChange?: (target: CombatTargetTelemetry | null) => void;
  onActionToast?: (msg: string) => void;
  onToggleDrivingCamera: () => void;
  onVehicleTelemetry: (
    speedKmh: number,
    gear: 'R' | 'N' | 'D',
    fuel: number,
    headlightsOn: boolean,
    nearCar: boolean,
    vehicleLabel?: string,
    nearVehicleLabel?: string | null,
    vehicleHp?: number,
    indicator?: -1 | 0 | 1
  ) => void;
  onCityLocationUpdate: (campusId: WorldId | null, gpsDistUnits: number) => void;
  onPlayerMoveTick: (
    px: number,
    py: number,
    pz: number,
    pyaw: number,
    cx: number,
    cy: number,
    cz: number,
    cyaw: number,
    distFootDelta: number,
    distCarDelta: number,
    fuel: number
  ) => void;
  onMinimapUpdate?: (
    px: number,
    pz: number,
    pyaw: number,
    cx: number,
    cz: number,
    cyaw: number
  ) => void;
}

const _moveDir = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();
const _localOffset = new THREE.Vector3();

const graphEdgeLookupCache = new WeakMap<RoadNetworkGraph, Map<string, RoadEdge>>();

function getGraphEdgeMap(graph: RoadNetworkGraph): Map<string, RoadEdge> {
  let map = graphEdgeLookupCache.get(graph);
  if (!map) {
    map = new Map<string, RoadEdge>();
    for (let i = 0; i < graph.edges.length; i++) {
      map.set(graph.edges[i].id, graph.edges[i]);
    }
    graphEdgeLookupCache.set(graph, map);
  }
  return map;
}

function parseHexColorInt(hex: string, fallback = 0x1d4ed8): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const parsed = parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const SPATIAL_CELL_SIZE = 40;
interface SpatialHashData {
  cells: Map<number, Array<{ box: ColliderBox; id: number }>>;
  stamps: Uint32Array;
  stampCounter: number;
}
const spatialHashCache = new WeakMap<ColliderBox[], SpatialHashData>();
const _spatialCandidates: ColliderBox[] = [];
const _colRes = { x: 0, z: 0, hit: false, normX: 0, normZ: 0 };

function cellHashKey(cx: number, cz: number): number {
  return ((cx + 256) << 12) ^ (cz + 256);
}

function getColliderSpatialHash(colliders: ColliderBox[]): SpatialHashData {
  let data = spatialHashCache.get(colliders);
  if (!data) {
    const cells = new Map<number, Array<{ box: ColliderBox; id: number }>>();
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      const entry = { box, id: i };
      const minCX = Math.floor(box.minX / SPATIAL_CELL_SIZE);
      const maxCX = Math.floor(box.maxX / SPATIAL_CELL_SIZE);
      const minCZ = Math.floor(box.minZ / SPATIAL_CELL_SIZE);
      const maxCZ = Math.floor(box.maxZ / SPATIAL_CELL_SIZE);
      for (let cx = minCX; cx <= maxCX; cx++) {
        for (let cz = minCZ; cz <= maxCZ; cz++) {
          const k = cellHashKey(cx, cz);
          let bucket = cells.get(k);
          if (!bucket) {
            bucket = [];
            cells.set(k, bucket);
          }
          bucket.push(entry);
        }
      }
    }
    data = { cells, stamps: new Uint32Array(Math.max(1, colliders.length)), stampCounter: 1 };
    spatialHashCache.set(colliders, data);
  }
  return data;
}

function querySpatialHashBox(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  colliders: ColliderBox[]
): ColliderBox[] {
  _spatialCandidates.length = 0;
  if (colliders.length === 0) return _spatialCandidates;
  const hash = getColliderSpatialHash(colliders);
  hash.stampCounter = (hash.stampCounter + 1) >>> 0;
  if (hash.stampCounter === 0) {
    hash.stamps.fill(0);
    hash.stampCounter = 1;
  }
  const stamp = hash.stampCounter;
  const minCX = Math.floor(minX / SPATIAL_CELL_SIZE);
  const maxCX = Math.floor(maxX / SPATIAL_CELL_SIZE);
  const minCZ = Math.floor(minZ / SPATIAL_CELL_SIZE);
  const maxCZ = Math.floor(maxZ / SPATIAL_CELL_SIZE);
  for (let cx = minCX; cx <= maxCX; cx++) {
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      const bucket = hash.cells.get(cellHashKey(cx, cz));
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const entry = bucket[i];
        if (hash.stamps[entry.id] !== stamp) {
          hash.stamps[entry.id] = stamp;
          _spatialCandidates.push(entry.box);
        }
      }
    }
  }
  return _spatialCandidates;
}

function getGroundHeightAt(x: number, z: number, zones: SurfaceZone[], currentY = 0.8): number {
  let maxY = 0;
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      const y = zone.getY(x, z);
      if (y <= currentY + 1.35 && y > maxY) maxY = y;
    }
  }
  return maxY;
}

function resolveCircleCollisions(
  x: number,
  y: number,
  z: number,
  radius: number,
  colliders: ColliderBox[]
): typeof _colRes {
  let nx = x;
  let nz = z;
  let hit = false;
  let normX = 0;
  let normZ = 0;
  const candidates = querySpatialHashBox(x - radius - 2.5, x + radius + 2.5, z - radius - 2.5, z + radius + 2.5, colliders);

  // Two relaxation passes eliminate corner snagging between adjoining walls
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < candidates.length; i++) {
      const box = candidates[i];
      if (box.disabled || y >= box.topY - 0.15) continue;
      const closestX = Math.max(box.minX, Math.min(nx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(nz, box.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          const cx = dx / dist;
          const cz = dz / dist;
          nx += cx * push;
          nz += cz * push;
          normX += cx;
          normZ += cz;
        } else {
          // Inside AABB: push toward nearest edge
          const penLeft = Math.abs(nx - box.minX);
          const penRight = Math.abs(box.maxX - nx);
          const penTop = Math.abs(nz - box.minZ);
          const penBottom = Math.abs(box.maxZ - nz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) {
            nx = box.minX - radius;
            normX -= 1;
          } else if (minPen === penRight) {
            nx = box.maxX + radius;
            normX += 1;
          } else if (minPen === penTop) {
            nz = box.minZ - radius;
            normZ -= 1;
          } else {
            nz = box.maxZ + radius;
            normZ += 1;
          }
        }
      }
    }
  }

  const nLen = Math.hypot(normX, normZ);
  if (nLen > 0.001) {
    normX /= nLen;
    normZ /= nLen;
  }

  _colRes.x = THREE.MathUtils.clamp(nx, -CITY_HALF_EXTENT_X + 12, CITY_HALF_EXTENT_X - 12);
  _colRes.z = THREE.MathUtils.clamp(nz, -CITY_HALF_EXTENT_Z + 12, CITY_HALF_EXTENT_Z - 12);
  _colRes.hit = hit;
  _colRes.normX = normX;
  _colRes.normZ = normZ;
  return _colRes;
}

function getCameraObstacleFraction(
  targetX: number,
  targetY: number,
  targetZ: number,
  desiredPos: THREE.Vector3,
  colliders: ColliderBox[]
): number {
  const dx = desiredPos.x - targetX;
  const dy = desiredPos.y - targetY;
  const dz = desiredPos.z - targetZ;
  const segLenSq = dx * dx + dy * dy + dz * dz;
  if (segLenSq < 0.04) return 1.0;

  let bestT = 1.0;
  const pad = 0.28;
  const candidates = querySpatialHashBox(
    Math.min(targetX, desiredPos.x) - 1,
    Math.max(targetX, desiredPos.x) + 1,
    Math.min(targetZ, desiredPos.z) - 1,
    Math.max(targetZ, desiredPos.z) + 1,
    colliders
  );

  for (let i = 0; i < candidates.length; i++) {
    const b = candidates[i];
    if (b.disabled) continue;
    if (b.topY < Math.min(targetY, desiredPos.y) + 0.1) continue;
    if (b.topY < 1.1) continue;

    const minX = b.minX - pad;
    const maxX = b.maxX + pad;
    const minY = -0.2;
    const maxY = b.topY + 0.15;
    const minZ = b.minZ - pad;
    const maxZ = b.maxZ + pad;

    let tmin = 0;
    let tmax = bestT;

    const checkAxis = (orig: number, dir: number, bmin: number, bmax: number): boolean => {
      if (Math.abs(dir) < 1e-6) {
        return orig >= bmin && orig <= bmax;
      }
      let t1 = (bmin - orig) / dir;
      let t2 = (bmax - orig) / dir;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      return tmin <= tmax;
    };

    if (!checkAxis(targetX, dx, minX, maxX)) continue;
    if (!checkAxis(targetY, dy, minY, maxY)) continue;
    if (!checkAxis(targetZ, dz, minZ, maxZ)) continue;

    if (tmin > 0.04 && tmin < bestT) {
      bestT = Math.max(0.24, tmin - 0.05);
    }
  }

  return bestT;
}

function samplePolylinePoint(
  path: Array<[number, number]>,
  progress: number
): { x: number; z: number; yaw: number; nx: number; nz: number } {
  if (path.length < 2) return { x: 0, z: 0, yaw: 0, nx: 1, nz: 0 };
  const totalSegs = path.length - 1;
  const clamped = ((progress % 1) + 1) % 1;
  const pingPong = clamped < 0.5 ? clamped * 2 : (1 - clamped) * 2;
  const scaled = pingPong * totalSegs;
  const idx = Math.min(totalSegs - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const [x1, z1] = path[idx];
  const [x2, z2] = path[idx + 1];
  const forward = clamped < 0.5;
  const dx = forward ? x2 - x1 : x1 - x2;
  const dz = forward ? z2 - z1 : z1 - z2;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: THREE.MathUtils.lerp(x1, x2, localT),
    z: THREE.MathUtils.lerp(z1, z2, localT),
    yaw: Math.atan2(dx, dz),
    nx: -dz / len,
    nz: dx / len,
  };
}

export const GameCanvas3D: React.FC<GameCanvas3DProps> = ({
  worldId,
  spectrumBranchId,
  activeGpsTargetId,
  screenMode,
  isPaused,
  initialPosition,
  initialYaw,
  carPosition,
  carYaw,
  carFuel,
  isDriving,
  activeVehicleCategory,
  personalCarColor,
  health,
  stamina,
  wantedLevel,
  drivingCameraMode,
  teleportNonce,
  refuelNonce,
  garageSpawnNonce,
  customization,
  settings,
  collectedMemories,
  unlockedAchievements,
  builtBlocks,
  touchInputRef,
  onNearestInteractableChange,
  onNearestDoorChange,
  onInteract,
  onToggleDrive,
  onVehicleSwitched,
  onWantedChange,
  onHealthStaminaChange,
  onFaintAtHospital,
  onCombatTargetChange,
  onActionToast,
  onToggleDrivingCamera,
  onVehicleTelemetry,
  onCityLocationUpdate,
  onPlayerMoveTick,
  onMinimapUpdate,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const screenModeRef = useRef(screenMode);
  const isPausedRef = useRef(isPaused);
  const settingsRef = useRef(settings);
  const worldIdRef = useRef(worldId);
  const branchRef = useRef(spectrumBranchId);
  const gpsTargetRef = useRef(activeGpsTargetId);
  const isDrivingRef = useRef(isDriving);
  const activeCatRef = useRef(activeVehicleCategory);
  const personalCarColorRef = useRef(personalCarColor);
  const drivingCamRef = useRef(drivingCameraMode);
  const onInteractRef = useRef(onInteract);
  const onNearestRef = useRef(onNearestInteractableChange);
  const onNearestDoorRef = useRef(onNearestDoorChange);
  const onToggleDriveRef = useRef(onToggleDrive);
  const onVehicleSwitchedRef = useRef(onVehicleSwitched);
  const onWantedChangeRef = useRef(onWantedChange);
  const onHealthStaminaRef = useRef(onHealthStaminaChange);
  const onFaintRef = useRef(onFaintAtHospital);
  const onCombatTargetRef = useRef(onCombatTargetChange);
  const onToastRef = useRef(onActionToast);
  const onToggleCamRef = useRef(onToggleDrivingCamera);
  const onTelemetryRef = useRef(onVehicleTelemetry);
  const onCityLocRef = useRef(onCityLocationUpdate);
  const onMoveTickRef = useRef(onPlayerMoveTick);
  const onMinimapRef = useRef(onMinimapUpdate);
  const collectedRef = useRef(collectedMemories);
  const achievementsRef = useRef(unlockedAchievements);

  screenModeRef.current = screenMode;
  isPausedRef.current = isPaused;
  settingsRef.current = settings;
  worldIdRef.current = worldId;
  branchRef.current = spectrumBranchId;
  gpsTargetRef.current = activeGpsTargetId;
  isDrivingRef.current = isDriving;
  activeCatRef.current = activeVehicleCategory;
  personalCarColorRef.current = personalCarColor;
  drivingCamRef.current = drivingCameraMode;
  onInteractRef.current = onInteract;
  onNearestRef.current = onNearestInteractableChange;
  onNearestDoorRef.current = onNearestDoorChange;
  onToggleDriveRef.current = onToggleDrive;
  onVehicleSwitchedRef.current = onVehicleSwitched;
  onWantedChangeRef.current = onWantedChange;
  onHealthStaminaRef.current = onHealthStaminaChange;
  onFaintRef.current = onFaintAtHospital;
  onCombatTargetRef.current = onCombatTargetChange;
  onToastRef.current = onActionToast;
  onToggleCamRef.current = onToggleDrivingCamera;
  onTelemetryRef.current = onVehicleTelemetry;
  onCityLocRef.current = onCityLocationUpdate;
  onMoveTickRef.current = onPlayerMoveTick;
  onMinimapRef.current = onMinimapUpdate;
  collectedRef.current = collectedMemories;
  achievementsRef.current = unlockedAchievements;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const atmosphereRef = useRef<EnvironmentAtmosphere | null>(null);
  const builtWorldRef = useRef<BuiltNashikCity | null>(null);
  const playerRigRef = useRef<PlayerRig | null>(null);
  const carRigRef = useRef<VehicleRig | null>(null);
  const activeActorRef = useRef<CityVehicleActor | null>(null);
  const isSoftwareGlRef = useRef(false);
  const clearInputsRef = useRef<() => void>(() => {});

  const healthRef = useRef(health);
  const staminaRef = useRef(stamina);
  const wantedRef = useRef<WantedLevel>(wantedLevel);

  const playerStateRef = useRef({
    x: initialPosition[0],
    y: initialPosition[1],
    z: initialPosition[2],
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: initialYaw,
    grounded: true,
    landTimer: 0,
    camYaw: initialYaw + Math.PI,
    camPitch: 0.28,
    camDist: 6.2,
    lastNearestId: '' as string,
  });

  // Personal vehicle saved parking coords (kept separate when stealing/driving NPC vehicles)
  const personalCarRef = useRef({
    x: carPosition[0],
    y: carPosition[1],
    z: carPosition[2],
    yaw: carYaw,
    fuel: carFuel,
    hp: 100,
  });

  // Active driving physics state (personal car OR stolen NPC vehicle)
  const carStateRef = useRef({
    x: carPosition[0],
    y: carPosition[1],
    z: carPosition[2],
    yaw: carYaw,
    speed: 0,
    steer: 0,
    fuel: carFuel,
    hp: 100,
    manualIndicator: 0 as -1 | 0 | 1,
    damageWarned: false,
    headlightsOn: false,
    manualHeadlights: false,
    camYawOffset: 0,
    lastNearCar: false,
    footDistAccum: 0,
    carDistAccum: 0,
  });

  const combatStateRef = useRef({
    action: 'none' as 'none' | 'punch' | 'kick' | 'dodge',
    timer: 0,
    cooldown: 0,
    hitChecked: false,
    dodgeVx: 0,
    dodgeVz: 0,
    lockedTargetId: null as string | null,
    targetSyncAccum: 0,
  });

  const wantedEscapeRef = useRef({
    escapeTimer: 0,
    policePinTimer: 0,
    sirenCooldown: 0,
  });

  useEffect(() => {
    healthRef.current = health;
  }, [health]);

  useEffect(() => {
    staminaRef.current = stamina;
  }, [stamina]);

  useEffect(() => {
    wantedRef.current = wantedLevel;
    if (wantedLevel === 0) {
      wantedEscapeRef.current.escapeTimer = 0;
      wantedEscapeRef.current.policePinTimer = 0;
    }
  }, [wantedLevel]);

  useEffect(() => {
    if (isPaused || screenMode !== 'playing') {
      clearInputsRef.current();
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
  }, [isPaused, screenMode]);

  useEffect(() => {
    playerRigRef.current?.updateCustomization(customization);
  }, [customization]);

  // Update lighting/sky atmosphere & weather on setting changes
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const atmo = atmosphereRef.current;
    if (!scene || !renderer || !atmo) return;
    atmo.setWeather(settings.weatherMode, 0);
    if (settings.timeOfDayOverride !== 'auto') {
      atmo.applyPreset(settings.timeOfDayOverride as AtmospherePreset, 0.0009, scene, renderer);
    }
  }, [settings.timeOfDayOverride, settings.weatherMode]);

  // Apply Graphics Quality & Shadow Settings reactively
  useEffect(() => {
    const renderer = rendererRef.current;
    const atmo = atmosphereRef.current;
    const camera = cameraRef.current;
    if (!renderer || !atmo || !camera) return;
    atmo.applyQualityTier(
      settings.graphicsQuality,
      isSoftwareGlRef.current,
      settings.shadowsEnabled,
      renderer,
      camera
    );
  }, [settings.shadowsEnabled, settings.graphicsQuality]);

  // Rebuild continuous city ONLY when spectrumBranchId changes
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;

    activeActorRef.current = null;
    const prevWorld = builtWorldRef.current;
    if (prevWorld) {
      scene.remove(prevWorld.worldGroup);
      prevWorld.dispose();
    }

    const anisotropy = renderer.capabilities.getMaxAnisotropy();
    const nextCity = buildNashikCityScene(
      spectrumBranchId,
      anisotropy,
      collectedRef.current,
      achievementsRef.current,
      builtBlocks
    );
    getColliderSpatialHash(nextCity.colliders);
    scene.add(nextCity.worldGroup);
    builtWorldRef.current = nextCity;
  }, [spectrumBranchId]);

  // Sync visibility of collected memories / unlocked medals without rebuilding the city
  useEffect(() => {
    const city = builtWorldRef.current;
    if (!city) return;
    const items = getCityInteractables(spectrumBranchId);
    for (const item of items) {
      const obj = city.interactableMeshes.get(item.id);
      if (!obj) continue;
      if (item.kind === 'memory') {
        obj.visible = !collectedMemories.includes(item.id);
      } else if (item.kind === 'medal' && item.achievementId) {
        obj.visible = !unlockedAchievements.includes(item.achievementId);
      }
    }
  }, [collectedMemories, unlockedAchievements, spectrumBranchId]);

  // Update built blocks in Matoshri Sandbox without rebuilding whole city
  useEffect(() => {
    const city = builtWorldRef.current;
    if (!city) return;
    while (city.voxelGroup.children.length > 0) {
      const child = city.voxelGroup.children[0] as THREE.Mesh;
      city.voxelGroup.remove(child);
      child.geometry?.dispose();
      (child.material as THREE.Material)?.dispose();
    }
    for (const [bx, by, bz, hex] of builtBlocks) {
      const blk = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.1, 1.1),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4, metalness: 0.2 })
      );
      blk.position.set(bx, by, bz);
      blk.castShadow = true;
      blk.receiveShadow = true;
      city.voxelGroup.add(blk);
    }
  }, [builtBlocks]);

  // Sync player & car position on fast-travel teleport, bus transit, hospital recovery, or slot load
  useEffect(() => {
    activeActorRef.current = null;
    playerStateRef.current.x = initialPosition[0];
    playerStateRef.current.y = initialPosition[1];
    playerStateRef.current.z = initialPosition[2];
    playerStateRef.current.vx = 0;
    playerStateRef.current.vy = 0;
    playerStateRef.current.vz = 0;
    playerStateRef.current.yaw = initialYaw;
    playerStateRef.current.camYaw = initialYaw + Math.PI;
    if (playerRigRef.current) {
      playerRigRef.current.root.position.set(initialPosition[0], initialPosition[1], initialPosition[2]);
      playerRigRef.current.root.rotation.y = initialYaw;
      playerRigRef.current.headGroup.visible = true;
    }

    personalCarRef.current = {
      x: carPosition[0],
      y: carPosition[1],
      z: carPosition[2],
      yaw: carYaw,
      fuel: carFuel,
      hp: 100,
    };

    carStateRef.current.x = carPosition[0];
    carStateRef.current.y = carPosition[1];
    carStateRef.current.z = carPosition[2];
    carStateRef.current.yaw = carYaw;
    carStateRef.current.speed = 0;
    carStateRef.current.fuel = carFuel;
    carStateRef.current.hp = 100;
    carStateRef.current.manualIndicator = 0;
    carStateRef.current.damageWarned = false;
    if (carRigRef.current) {
      carRigRef.current.root.position.set(carPosition[0], carPosition[1], carPosition[2]);
      carRigRef.current.root.rotation.y = carYaw;
    }
  }, [teleportNonce]);

  useEffect(() => {
    if (refuelNonce > 0) {
      carStateRef.current.fuel = 100;
      carStateRef.current.hp = 100;
      carStateRef.current.damageWarned = false;
      personalCarRef.current.fuel = 100;
      personalCarRef.current.hp = 100;
      if (activeActorRef.current) {
        activeActorRef.current.fuel = 100;
        activeActorRef.current.hp = 100;
      }
    }
  }, [refuelNonce]);

  // Apply live metallic respray paint color from GarageModal
  useEffect(() => {
    carRigRef.current?.setPaintColor?.(parseHexColorInt(personalCarColor));
  }, [personalCarColor]);

  // Swap personal vehicle model cleanly when changed from GarageModal without rebuilding city
  useEffect(() => {
    if (garageSpawnNonce <= 0) return;
    const scene = sceneRef.current;
    const oldRig = carRigRef.current;
    if (!scene) return;
    const nextRig = createVehicleRig(
      activeCatRef.current || 'personal_sedan',
      parseHexColorInt(personalCarColorRef.current)
    );
    const pc = personalCarRef.current;
    pc.fuel = 100;
    pc.hp = 100;
    nextRig.root.position.set(pc.x, pc.y, pc.z);
    nextRig.root.rotation.y = pc.yaw;
    scene.add(nextRig.root);
    carRigRef.current = nextRig;
    if (!activeActorRef.current) {
      carStateRef.current.fuel = 100;
      carStateRef.current.hp = 100;
      carStateRef.current.damageWarned = false;
    }
    if (oldRig) {
      scene.remove(oldRig.root);
      oldRig.dispose();
    }
  }, [garageSpawnNonce]);

  // Manage engine sound on drive toggle or pause
  useEffect(() => {
    if (screenMode === 'playing' && !isPaused && isDriving) {
      audioEngine.startEngineSound();
    } else {
      audioEngine.stopEngineSound();
    }
  }, [isDriving, screenMode, isPaused]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    isSoftwareGlRef.current = isSoftwareGl;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      55,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.15,
      1200
    );
    cameraRef.current = camera;

    const initialPreset: AtmospherePreset =
      settingsRef.current.timeOfDayOverride === 'auto'
        ? 'morning'
        : (settingsRef.current.timeOfDayOverride as AtmospherePreset);
    const atmo = createEnvironmentAtmosphere(initialPreset);
    atmo.setWeather(settingsRef.current.weatherMode, 0);
    atmo.applyQualityTier(
      settingsRef.current.graphicsQuality,
      isSoftwareGl,
      settingsRef.current.shadowsEnabled,
      renderer,
      camera
    );
    atmo.applyPreset(initialPreset, 0.0009, scene, renderer);
    scene.add(atmo.group);
    atmosphereRef.current = atmo;

    const rig = createPlayerRig(customization);
    rig.root.position.set(
      playerStateRef.current.x,
      playerStateRef.current.y,
      playerStateRef.current.z
    );
    scene.add(rig.root);
    playerRigRef.current = rig;

    const carRig = createVehicleRig(
      activeCatRef.current || 'personal_sedan',
      parseHexColorInt(personalCarColorRef.current)
    );
    carRig.root.position.set(
      carStateRef.current.x,
      carStateRef.current.y,
      carStateRef.current.z
    );
    carRig.root.rotation.y = carStateRef.current.yaw;
    scene.add(carRig.root);
    carRigRef.current = carRig;

    const initialCity = buildNashikCityScene(
      branchRef.current,
      renderer.capabilities.getMaxAnisotropy(),
      collectedRef.current,
      achievementsRef.current,
      builtBlocks
    );
    getColliderSpatialHash(initialCity.colliders);
    scene.add(initialCity.worldGroup);
    builtWorldRef.current = initialCity;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const keys: Record<string, boolean> = {};
    let draggingMouse = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    const clearAllInputs = () => {
      for (const code of Object.keys(keys)) {
        keys[code] = false;
      }
      draggingMouse = false;
      touchInputRef.current.moveX = 0;
      touchInputRef.current.moveY = 0;
      touchInputRef.current.lookDeltaX = 0;
      touchInputRef.current.lookDeltaY = 0;
      touchInputRef.current.handbrake = false;
      touchInputRef.current.blockHeld = false;
      playerStateRef.current.vx = 0;
      playerStateRef.current.vz = 0;
    };
    clearInputsRef.current = clearAllInputs;

    const snapPlayerToNearestRoad = () => {
      const city = builtWorldRef.current;
      if (!city) return;
      const ps = playerStateRef.current;
      const cs = carStateRef.current;
      const pc = personalCarRef.current;
      const zones = city.surfaceZones;

      if (isDrivingRef.current) {
        const snap = snapToRoadGraph(cs.x, cs.z, city.roadGraph);
        const n1 = city.roadGraph.nodes[snap.edge.from];
        const n2 = city.roadGraph.nodes[snap.edge.to];
        const gy = getGroundHeightAt(snap.projX, snap.projZ, zones);
        cs.x = snap.projX;
        cs.z = snap.projZ;
        cs.y = gy;
        cs.speed = 0;
        cs.steer = 0;
        if (n1 && n2) {
          cs.yaw = Math.atan2(n2.x - n1.x, n2.z - n1.z);
        }
        if (activeActorRef.current) {
          activeActorRef.current.x = cs.x;
          activeActorRef.current.y = cs.y;
          activeActorRef.current.z = cs.z;
          activeActorRef.current.yaw = cs.yaw;
        } else {
          pc.x = cs.x;
          pc.y = cs.y;
          pc.z = cs.z;
          pc.yaw = cs.yaw;
        }
        onToastRef.current?.(`Vehicle aligned onto ${snap.edge.name}`);
      } else {
        const snap = snapToRoadGraph(ps.x, ps.z, city.roadGraph);
        const gy = getGroundHeightAt(snap.projX, snap.projZ, zones);
        ps.x = snap.projX;
        ps.z = snap.projZ;
        ps.y = gy;
        ps.vx = 0;
        ps.vz = 0;
        ps.vy = 0;
        ps.grounded = true;
        onToastRef.current?.(`Moved safely to ${snap.edge.name}`);
      }
      audioEngine.playUiClick();
    };

    const togglePointerLook = () => {
      if (screenModeRef.current !== 'playing' || isPausedRef.current) return;
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
        onToastRef.current?.('Free Mouse Look: OFF (Drag mouse to rotate camera)');
      } else if (renderer.domElement.requestPointerLock) {
        try {
          renderer.domElement.requestPointerLock();
          onToastRef.current?.('Free Mouse Look: ON (Move mouse freely, Esc or [P] to exit)');
        } catch {
          onToastRef.current?.('Drag mouse on screen to rotate camera.');
        }
      }
    };

    const getActiveVehicleRig = (): VehicleRig => {
      return activeActorRef.current ? activeActorRef.current.rig : carRigRef.current ?? carRig;
    };

    const findNearestEntryVehicle = (): {
      type: 'personal' | 'actor';
      actor?: CityVehicleActor;
      dist: number;
      label: string;
    } | null => {
      const ps = playerStateRef.current;
      const pc = personalCarRef.current;
      const distPersonal = Math.hypot(ps.x - pc.x, ps.z - pc.z);
      const personalSpec = VEHICLE_SPECS[activeCatRef.current] ?? VEHICLE_SPECS.personal_sedan;
      let best: { type: 'personal' | 'actor'; actor?: CityVehicleActor; dist: number; label: string } | null =
        distPersonal <= 5.8
          ? { type: 'personal', dist: distPersonal, label: personalSpec.label }
          : null;

      const actors = builtWorldRef.current?.vehicleActors ?? [];
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (!a.alive) continue;
        const d = Math.hypot(ps.x - a.x, ps.z - a.z);
        if (d <= 5.5 && (!best || d < best.dist - 0.15)) {
          best = { type: 'actor', actor: a, dist: d, label: a.rig.spec.label };
        }
      }
      return best;
    };

    const findNearestInteractable = (): WorldInteractable | null => {
      const items = getCityInteractables(branchRef.current);
      const ps = playerStateRef.current;
      const actors = builtWorldRef.current?.npcActors ?? [];
      let nearest: WorldInteractable | null = null;
      let bestDist = Infinity;
      for (const it of items) {
        if (it.kind === 'memory' && collectedRef.current.includes(it.id)) continue;
        if (it.kind === 'medal' && it.achievementId && achievementsRef.current.includes(it.achievementId)) continue;
        let ix = it.position[0];
        let iz = it.position[2];
        if (it.kind === 'npc') {
          const actor = actors.find((a) => a.id === it.id);
          if (actor) {
            ix = actor.rig.group.position.x;
            iz = actor.rig.group.position.z;
          }
        }
        const dist = Math.hypot(ps.x - ix, ps.z - iz);
        if (dist <= it.radius && dist < bestDist) {
          bestDist = dist;
          nearest = it;
        }
      }
      return nearest;
    };

    const triggerHospitalFaint = () => {
      const ps = playerStateRef.current;
      let nearestHosp = CITY_SERVICES.hospitals[0];
      let bestD = Infinity;
      for (const h of CITY_SERVICES.hospitals) {
        const d = Math.hypot(ps.x - h.x, ps.z - h.z);
        if (d < bestD) {
          bestD = d;
          nearestHosp = h;
        }
      }
      if (isDrivingRef.current) {
        activeActorRef.current = null;
        carStateRef.current.speed = 0;
      }
      const exitX = nearestHosp.x;
      const exitZ = nearestHosp.z + 11;
      const zones = builtWorldRef.current?.surfaceZones ?? [];
      const gy = getGroundHeightAt(exitX, exitZ, zones);
      ps.x = exitX;
      ps.z = exitZ;
      ps.y = gy;
      ps.vx = 0;
      ps.vz = 0;
      ps.vy = 0;
      ps.yaw = 0;
      ps.camYaw = Math.PI;
      rig.headGroup.visible = true;
      healthRef.current = 100;
      staminaRef.current = 100;
      wantedRef.current = 0;
      wantedEscapeRef.current.escapeTimer = 0;
      wantedEscapeRef.current.policePinTimer = 0;
      onFaintRef.current?.(exitX, exitZ, nearestHosp.name);
    };

    const handleVehicleEnterExit = () => {
      if (screenModeRef.current !== 'playing' || isPausedRef.current) return;
      const ps = playerStateRef.current;
      const cs = carStateRef.current;
      const pc = personalCarRef.current;

      if (isDrivingRef.current) {
        const activeRig = getActiveVehicleRig();
        const sin = Math.sin(cs.yaw);
        const cos = Math.cos(cs.yaw);
        const colliders = builtWorldRef.current?.colliders ?? [];
        const zones = builtWorldRef.current?.surfaceZones ?? [];

        const candidates = [
          activeRig.exitDoorLocalOffset,
          activeRig.exitDoorRightOffset,
          activeRig.exitDoorRearOffset,
        ];
        let finalX = cs.x;
        let finalZ = cs.z;
        for (let c = 0; c < candidates.length; c++) {
          const off = candidates[c];
          const wx = cs.x + off.x * cos + off.z * sin;
          const wz = cs.z - off.x * sin + off.z * cos;
          const col = resolveCircleCollisions(wx, cs.y, wz, 0.45, colliders);
          finalX = col.x;
          finalZ = col.z;
          if (Math.hypot(col.x - wx, col.z - wz) < 0.35) break;
        }

        ps.x = finalX;
        ps.z = finalZ;
        ps.y = getGroundHeightAt(finalX, finalZ, zones);
        ps.yaw = cs.yaw;
        ps.camYaw = cs.yaw + Math.PI;
        cs.speed = 0;
        activeRig.setSirenActive?.(false);

        if (activeActorRef.current) {
          activeActorRef.current.x = cs.x;
          activeActorRef.current.y = cs.y;
          activeActorRef.current.z = cs.z;
          activeActorRef.current.yaw = cs.yaw;
          activeActorRef.current.fuel = cs.fuel;
          activeActorRef.current.hp = cs.hp;
          activeActorRef.current.speed = 0;
          activeActorRef.current.isParked = true;
          activeActorRef.current = null;
        } else {
          pc.x = cs.x;
          pc.y = cs.y;
          pc.z = cs.z;
          pc.yaw = cs.yaw;
          pc.fuel = cs.fuel;
          pc.hp = cs.hp;
        }
        cs.manualIndicator = 0;

        rig.headGroup.visible = true;
        audioEngine.playCarDoor();
        onToggleDriveRef.current(false, ps.x, ps.y, ps.z, ps.yaw, pc.x, pc.y, pc.z, pc.yaw);
      } else {
        const candidate = findNearestEntryVehicle();
        if (!candidate) return;

        cs.speed = 0;
        cs.steer = 0;
        cs.camYawOffset = 0;
        cs.manualIndicator = 0;
        cs.damageWarned = false;
        combatStateRef.current.lockedTargetId = null;
        onCombatTargetRef.current?.(null);
        audioEngine.playCarDoor();

        if (candidate.type === 'actor' && candidate.actor) {
          const actor = candidate.actor;
          activeActorRef.current = actor;
          actor.isParked = true;
          actor.speed = 0;
          cs.x = actor.x;
          cs.y = actor.y;
          cs.z = actor.z;
          cs.yaw = actor.yaw;
          cs.fuel = actor.fuel;
          cs.hp = actor.hp;

          const newlyStolen = !actor.isStolen;
          if (newlyStolen) {
            actor.isStolen = true;
            const bumped: WantedLevel = (actor.isPolice ? Math.max(wantedRef.current, 2) : Math.max(wantedRef.current, 1)) as WantedLevel;
            if (bumped !== wantedRef.current) {
              wantedRef.current = bumped;
              wantedEscapeRef.current.escapeTimer = 0;
              onWantedChangeRef.current?.(bumped);
            }
          }
          onVehicleSwitchedRef.current?.(actor.category, newlyStolen, actor.rig.spec.label);
          onToggleDriveRef.current(true, cs.x, cs.y, cs.z, cs.yaw, pc.x, pc.y, pc.z, pc.yaw);
        } else {
          activeActorRef.current = null;
          cs.x = pc.x;
          cs.y = pc.y;
          cs.z = pc.z;
          cs.yaw = pc.yaw;
          cs.fuel = pc.fuel;
          cs.hp = pc.hp;
          const personalSpec = VEHICLE_SPECS[activeCatRef.current] ?? VEHICLE_SPECS.personal_sedan;
          onVehicleSwitchedRef.current?.(personalSpec.category, false, personalSpec.label);
          onToggleDriveRef.current(true, cs.x, cs.y, cs.z, cs.yaw, pc.x, pc.y, pc.z, pc.yaw);
        }
      }
    };

    const findNearestDoor = (): { door: InteractableDoor; dist: number } | null => {
      const doors = builtWorldRef.current?.doors ?? [];
      const ps = playerStateRef.current;
      let best: InteractableDoor | null = null;
      let bestDist = Infinity;
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        if (Math.abs(ps.y - d.baseY) > 2.2) continue;
        const dist = Math.hypot(ps.x - d.worldX, ps.z - d.worldZ);
        if (dist <= 3.1 && dist < bestDist) {
          best = d;
          bestDist = dist;
        }
      }
      return best ? { door: best, dist: bestDist } : null;
    };

    const toggleDoorState = (door: InteractableDoor) => {
      door.isOpen = !door.isOpen;
      door.collider.disabled = door.isOpen;
      rig.animate('interact', clock.getElapsedTime(), 0.016, 0, 0);
      audioEngine.playInteract();
      onToastRef.current?.(`${door.isOpen ? 'Opened' : 'Closed'} ${door.label}`);
    };

    const triggerInteractOrVehicle = (forceVehicle = false) => {
      if (screenModeRef.current !== 'playing' || isPausedRef.current) return;
      if (forceVehicle || isDrivingRef.current) {
        handleVehicleEnterExit();
        return;
      }
      const nearDoorMatch = findNearestDoor();
      const nearest = findNearestInteractable();
      const ps = playerStateRef.current;
      const veh = findNearestEntryVehicle();

      if (nearDoorMatch) {
        const distItem = nearest
          ? Math.hypot(ps.x - nearest.position[0], ps.z - nearest.position[2])
          : Infinity;
        if (!nearest || (!nearDoorMatch.door.isOpen && nearDoorMatch.dist < distItem + 0.5) || nearDoorMatch.dist < distItem - 0.35) {
          toggleDoorState(nearDoorMatch.door);
          return;
        }
      }

      if (nearest) {
        const distItem = Math.hypot(ps.x - nearest.position[0], ps.z - nearest.position[2]);
        if (veh && veh.dist < 4.5 && veh.dist + 0.6 < distItem) {
          handleVehicleEnterExit();
          return;
        }
        rig.animate('interact', clock.getElapsedTime(), 0.016, 0, 0);
        audioEngine.playInteract();
        onInteractRef.current(nearest);
      } else if (veh) {
        handleVehicleEnterExit();
      }
    };

    const triggerCombatAction = (action: 'punch' | 'kick' | 'dodge') => {
      if (screenModeRef.current !== 'playing' || isPausedRef.current || isDrivingRef.current) return;
      const cs = combatStateRef.current;
      const ps = playerStateRef.current;
      if (cs.cooldown > 0 || !ps.grounded) return;

      const cost = action === 'dodge' ? 18 : action === 'kick' ? 12 : 8;
      if (staminaRef.current < cost) {
        onToastRef.current?.('Low stamina — wait a moment to recover.');
        return;
      }

      staminaRef.current = Math.max(0, staminaRef.current - cost);
      cs.action = action;
      cs.hitChecked = false;
      if (action === 'punch') {
        cs.timer = 0.34;
        cs.cooldown = 0.42;
      } else if (action === 'kick') {
        cs.timer = 0.44;
        cs.cooldown = 0.52;
      } else {
        cs.timer = 0.30;
        cs.cooldown = 0.56;
        cs.dodgeVx = Math.sin(ps.yaw) * 13.5;
        cs.dodgeVz = Math.cos(ps.yaw) * 13.5;
        audioEngine.playJump();
      }
    };

    const cycleLockTarget = () => {
      if (screenModeRef.current !== 'playing' || isPausedRef.current || isDrivingRef.current) return;
      const ps = playerStateRef.current;
      const actors = builtWorldRef.current?.npcActors ?? [];
      const candidates: Array<{ actor: NpcPatrolActor; dist: number }> = [];
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (a.combatState === 'recovering') continue;
        const d = Math.hypot(a.rig.group.position.x - ps.x, a.rig.group.position.z - ps.z);
        if (d <= 16) candidates.push({ actor: a, dist: d });
      }
      candidates.sort((a, b) => a.dist - b.dist);
      if (candidates.length === 0) {
        combatStateRef.current.lockedTargetId = null;
        onCombatTargetRef.current?.(null);
        onToastRef.current?.('No sparring or target NPC nearby.');
        return;
      }
      const curIdx = candidates.findIndex((c) => c.actor.id === combatStateRef.current.lockedTargetId);
      const next = candidates[(curIdx + 1) % candidates.length].actor;
      combatStateRef.current.lockedTargetId = next.id;
      const d = Math.hypot(next.rig.group.position.x - ps.x, next.rig.group.position.z - ps.z);
      onCombatTargetRef.current?.({
        id: next.id,
        name: next.displayName,
        role: next.roleTitle,
        hp: Math.round(next.hp),
        maxHp: next.maxHp,
        state: next.combatState,
        isFriendly: next.isFriendly,
        distance: d,
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement
      ) {
        return;
      }

      if (screenModeRef.current !== 'playing' || isPausedRef.current) return;

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (activeEl instanceof HTMLButtonElement) {
        activeEl.blur();
      }

      keys[e.code] = true;

      if (e.code === 'KeyE' && !e.repeat) {
        triggerInteractOrVehicle(false);
      } else if (e.code === 'KeyO' && !e.repeat && !isDrivingRef.current) {
        const nearDoorMatch = findNearestDoor();
        if (nearDoorMatch) toggleDoorState(nearDoorMatch.door);
      } else if (e.code === 'KeyV' && !e.repeat) {
        triggerInteractOrVehicle(true);
      } else if (e.code === 'KeyU' && !e.repeat) {
        snapPlayerToNearestRoad();
      } else if (e.code === 'KeyP' && !e.repeat) {
        togglePointerLook();
      } else if (e.code === 'KeyZ' && !e.repeat) {
        if (isDrivingRef.current) {
          carStateRef.current.camYawOffset = 0;
        } else {
          playerStateRef.current.camYaw = playerStateRef.current.yaw + Math.PI;
          playerStateRef.current.camPitch = 0.28;
        }
      } else if (e.code === 'KeyC' && !e.repeat && isDrivingRef.current) {
        onToggleCamRef.current();
      } else if (e.code === 'KeyF' && !e.repeat && isDrivingRef.current) {
        audioEngine.playCarHorn();
      } else if (e.code === 'KeyL' && !e.repeat && isDrivingRef.current) {
        carStateRef.current.manualHeadlights = !carStateRef.current.headlightsOn;
        carStateRef.current.headlightsOn = carStateRef.current.manualHeadlights;
      } else if (e.code === 'BracketLeft' && !e.repeat && isDrivingRef.current) {
        carStateRef.current.manualIndicator = carStateRef.current.manualIndicator === -1 ? 0 : -1;
      } else if (e.code === 'BracketRight' && !e.repeat && isDrivingRef.current) {
        carStateRef.current.manualIndicator = carStateRef.current.manualIndicator === 1 ? 0 : 1;
      } else if (e.code === 'KeyT' && !e.repeat && !isDrivingRef.current) {
        cycleLockTarget();
      } else if (e.code === 'KeyJ' && !e.repeat && !isDrivingRef.current) {
        triggerCombatAction('punch');
      } else if (e.code === 'KeyK' && !e.repeat && !isDrivingRef.current) {
        triggerCombatAction('kick');
      } else if (e.code === 'KeyQ' && !e.repeat && !isDrivingRef.current) {
        triggerCombatAction('dodge');
      } else if (e.code === 'Space' && !isDrivingRef.current) {
        const ps = playerStateRef.current;
        if (ps.grounded) {
          ps.vy = 7.8;
          ps.grounded = false;
          audioEngine.playJump();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (screenModeRef.current !== 'playing' || isPausedRef.current) return;
      if (e.button !== 0 && e.button !== 2) return;
      draggingMouse = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };

    const onMouseUp = () => {
      draggingMouse = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (screenModeRef.current !== 'playing' || isPausedRef.current) return;
      const sens = 0.0044 * settingsRef.current.cameraSensitivity;
      const isLocked = document.pointerLockElement === renderer.domElement;
      const dx = isLocked ? e.movementX : draggingMouse ? e.clientX - lastMouseX : 0;
      const dy = isLocked ? e.movementY : draggingMouse ? e.clientY - lastMouseY : 0;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      if (!dx && !dy) return;

      if (isDrivingRef.current) {
        carStateRef.current.camYawOffset = THREE.MathUtils.clamp(
          carStateRef.current.camYawOffset - dx * sens,
          -1.6,
          1.6
        );
      } else {
        playerStateRef.current.camYaw -= dx * sens;
        playerStateRef.current.camPitch = THREE.MathUtils.clamp(
          playerStateRef.current.camPitch + dy * sens,
          0.08,
          1.12
        );
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (screenModeRef.current !== 'playing' || isPausedRef.current) return;
      playerStateRef.current.camDist = THREE.MathUtils.clamp(
        playerStateRef.current.camDist + e.deltaY * 0.005,
        3.2,
        14.0
      );
    };

    const onWindowBlur = () => {
      clearAllInputs();
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearAllInputs();
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const onOrientationChange = () => window.setTimeout(onResize, 120);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrientationChange);
    document.addEventListener('fullscreenchange', onOrientationChange);

    const clock = new THREE.Clock();
    let frameId = 0;
    let footstepAccum = 0;
    let tickPersistAccum = 0;
    let cityUpdateAccum = 0;
    let atmoCycleAccum = 0;
    let telemetryAccum = 0;
    let minimapAccum = 0;
    let statsSyncAccum = 0;
    let lastSentGear: 'R' | 'N' | 'D' = 'N';
    let lastSentNear = false;
    let lastSentSpeed = -1;
    let lastSentFuel = -1;
    let lastSentHeadlights = false;
    let lastSentLabel = '';
    let lastSentNearLabel: string | null = null;
    let lastSentVehHp = -1;
    let lastSentIndicator: -1 | 0 | 1 = 0;
    let lastSentDriving = false;
    let lastSentHp = health;
    let lastSentStam = stamina;
    let lastNearDoorKey = '';
    let camObstacleScale = 1.0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = clock.getElapsedTime();
      const ps = playerStateRef.current;
      const cs = carStateRef.current;
      const pc = personalCarRef.current;
      const mode = screenModeRef.current;
      const city = builtWorldRef.current;
      const zones = city?.surfaceZones ?? [];
      const colliders = city?.colliders ?? [];

      const focusX = isDrivingRef.current ? cs.x : ps.x;
      const focusZ = isDrivingRef.current ? cs.z : ps.z;

      city?.animatedObjects.forEach((a) => a.update(elapsed, dt));
      if (city && city.doors.length > 0) {
        for (let i = 0; i < city.doors.length; i++) {
          const d = city.doors[i];
          const targetAngle = d.isOpen ? d.openAngle : 0;
          if (Math.abs(d.currentAngle - targetAngle) > 0.001) {
            d.currentAngle = THREE.MathUtils.damp(d.currentAngle, targetAngle, 9.5, dt);
            for (let p = 0; p < d.pivots.length; p++) {
              d.pivots[p].mesh.rotation.y = d.pivots[p].sign * d.currentAngle;
            }
          }
        }
      }
      atmo.update(elapsed, focusX, focusZ);

      // Update dynamic Auto Day/Night Cycle & Weather Wet Road Sheen every 0.35s
      atmoCycleAccum += dt;
      if (atmoCycleAccum >= 0.35) {
        atmoCycleAccum = 0;
        atmo.setWeather(settingsRef.current.weatherMode, elapsed);
        if (settingsRef.current.timeOfDayOverride === 'auto') {
          atmo.applyAutoCycle(elapsed, 0.0009, scene, renderer);
        }
        if (atmo.isNightMode() && !cs.manualHeadlights) {
          cs.headlightsOn = true;
        }
        if (city) {
          const raining = atmo.isRaining();
          const rainInt = atmo.getRainIntensity();
          city.roadMaterial.roughness = raining ? 0.28 : 0.86;
          city.roadMaterial.metalness = raining ? 0.34 * Math.max(0.5, rainInt) : 0.08;
        }
      }

      // Animate Nashik graph-following AI traffic (signal obedience + lane keeping + avoidance) & Police Pursuit AI
      if (city) {
        const wLvl = wantedRef.current;
        const signalPhase = getTrafficSignalPhase(elapsed);
        const edgeMap = getGraphEdgeMap(city.roadGraph);
        let minPoliceDist = Infinity;

        for (let i = 0; i < city.vehicleActors.length; i++) {
          const v = city.vehicleActors[i];
          if (!v.alive || v === activeActorRef.current) continue;

          if (v.isPolice && wLvl > 0 && mode === 'playing' && !isPausedRef.current) {
            const distP = Math.hypot(focusX - v.x, focusZ - v.z);
            if (distP < 260) {
              minPoliceDist = Math.min(minPoliceDist, distP);
              v.rig.setSirenActive?.(true);
              const desiredYaw = Math.atan2(focusX - v.x, focusZ - v.z);
              let yDiff = desiredYaw - v.yaw;
              while (yDiff > Math.PI) yDiff -= Math.PI * 2;
              while (yDiff < -Math.PI) yDiff += Math.PI * 2;
              v.yaw += yDiff * Math.min(1, 3.8 * dt);

              const targetSpd = distP > 7.5 ? 14 + wLvl * 4.5 : distP > 4.6 ? 5 : 0;
              v.speed = THREE.MathUtils.damp(v.speed, targetSpd, 4.5, dt);
              const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
              const nz = v.z + Math.cos(v.yaw) * v.speed * dt;
              const col = resolveCircleCollisions(nx, v.y + 0.2, nz, 1.45, colliders);
              v.x = col.x;
              v.z = col.z;
              v.y = getGroundHeightAt(v.x, v.z, zones);
              v.rig.root.position.set(v.x, v.y, v.z);
              v.rig.root.rotation.y = v.yaw;
              v.rig.animate({
                speed: v.speed,
                steerAngle: THREE.MathUtils.clamp(yDiff, -0.4, 0.4),
                throttle: targetSpd > 0 ? 0.8 : 0,
                braking: targetSpd === 0,
                reversing: false,
                headlightsOn: true,
                damageLevel: (100 - v.hp) / 100,
                dt,
                elapsed,
              });
              continue;
            }
          }

          if (v.isPolice) v.rig.setSirenActive?.(false);

          if (!v.isParked && v.edgeId) {
            const edge = edgeMap.get(v.edgeId);
            if (edge) {
              const nFrom = city.roadGraph.nodes[v.edgeDir === 1 ? edge.from : edge.to];
              const nTo = city.roadGraph.nodes[v.edgeDir === 1 ? edge.to : edge.from];
              const dx = nTo.x - nFrom.x;
              const dz = nTo.z - nFrom.z;
              let arcAngleDiff = 0;
              let arcStartAngle = 0;
              let arcCenterX = 0;
              let arcCenterZ = 0;
              let edgeLen = Math.hypot(dx, dz) || 1;
              let dirX = dx / edgeLen;
              let dirZ = dz / edgeLen;

              if (edge.isRoundaboutArc) {
                [arcCenterX, arcCenterZ] = NASHIK_JUNCTIONS.dwarkaCircle;
                arcStartAngle = Math.atan2(nFrom.z - arcCenterZ, nFrom.x - arcCenterX);
                const arcEndAngle = Math.atan2(nTo.z - arcCenterZ, nTo.x - arcCenterX);
                arcAngleDiff = arcEndAngle - arcStartAngle;
                while (arcAngleDiff > Math.PI) arcAngleDiff -= Math.PI * 2;
                while (arcAngleDiff < -Math.PI) arcAngleDiff += Math.PI * 2;
                const thetaNow = arcStartAngle + arcAngleDiff * v.edgeT;
                const sign = arcAngleDiff >= 0 ? 1 : -1;
                dirX = -Math.sin(thetaNow) * sign;
                dirZ = Math.cos(thetaNow) * sign;
                edgeLen = Math.max(10, Math.abs(arcAngleDiff) * 20.0);
              }

              let desiredSpeed = v.baseSpeed;
              v.stoppedAtSignal = false;

              // 1. Obey animated Red/Amber/Green signals at controlled intersections
              const distToNode = (1 - v.edgeT) * edgeLen;
              if (nTo.signalControlled && distToNode > 3.5 && distToNode < 24) {
                if (!isTrafficAllowedAtSignal(dirX, dirZ, signalPhase)) {
                  desiredSpeed = 0;
                  v.stoppedAtSignal = true;
                }
              }

              // 2. Brake for player/player-car ahead in lane
              if (desiredSpeed > 0) {
                const fdx = focusX - v.x;
                const fdz = focusZ - v.z;
                const ahead = fdx * dirX + fdz * dirZ;
                const lat = Math.abs(fdx * -dirZ + fdz * dirX);
                if (ahead > 0 && ahead < 13 && lat < 3.6) {
                  desiredSpeed = 0;
                }
              }

              // 3. Yield to AI vehicle ahead in same lane
              if (desiredSpeed > 0) {
                for (let j = 0; j < city.vehicleActors.length; j++) {
                  if (j === i) continue;
                  const ov = city.vehicleActors[j];
                  if (!ov.alive) continue;
                  const odx = ov.x - v.x;
                  const odz = ov.z - v.z;
                  if (Math.abs(odx) > 16 || Math.abs(odz) > 16) continue;
                  const ahead = odx * dirX + odz * dirZ;
                  const lat = Math.abs(odx * -dirZ + odz * dirX);
                  if (ahead > 0 && ahead < 10.5 && lat < 2.6) {
                    desiredSpeed = Math.min(desiredSpeed, Math.max(0, ov.speed * 0.7));
                    if (ahead < 6.5) desiredSpeed = 0;
                    break;
                  }
                }
              }

              // 4. Slow/stop for pedestrians crossing road ahead
              if (desiredSpeed > 0) {
                for (let p = 0; p < city.npcActors.length; p++) {
                  const np = city.npcActors[p].rig.group.position;
                  const ndx = np.x - v.x;
                  const ndz = np.z - v.z;
                  if (Math.abs(ndx) > 10 || Math.abs(ndz) > 10) continue;
                  const ahead = ndx * dirX + ndz * dirZ;
                  const lat = Math.abs(ndx * -dirZ + ndz * dirX);
                  if (ahead > 0 && ahead < 8.0 && lat < 2.3) {
                    desiredSpeed = 0;
                    break;
                  }
                }
              }

              v.speed = THREE.MathUtils.damp(v.speed, desiredSpeed, desiredSpeed < 0.5 ? 7.5 : 3.6, dt);
              v.edgeT += (v.speed * dt) / edgeLen;

              if (v.edgeT >= 1.0) {
                const adjList = city.roadGraph.adjacency[nTo.id] ?? [];
                const preferred = adjList.filter((a) => {
                  const nextE = edgeMap.get(a.edgeId);
                  return (
                    nextE &&
                    nextE.id !== v.edgeId &&
                    nextE.roadClass !== 'campus_access' &&
                    nextE.roadClass !== 'campus_internal' &&
                    nextE.roadClass !== 'service'
                  );
                });
                const fallback = adjList.filter((a) => a.edgeId !== v.edgeId);
                const pool = preferred.length > 0 ? preferred : fallback.length > 0 ? fallback : adjList;
                const nextConn = pool.length > 0 ? pool[(i + Math.floor(elapsed * 3)) % pool.length] : null;
                const nextEdge = nextConn ? edgeMap.get(nextConn.edgeId) : undefined;
                if (nextEdge) {
                  v.edgeId = nextEdge.id;
                  v.edgeDir = nextEdge.from === nTo.id ? 1 : -1;
                  v.edgeT = 0;
                  v.laneOffset = -(nextEdge.width * 0.24);
                } else {
                  v.edgeDir = v.edgeDir === 1 ? -1 : 1;
                  v.edgeT = 0;
                }
              } else {
                let targetX: number;
                let targetZ: number;
                if (edge.isRoundaboutArc) {
                  const theta = arcStartAngle + arcAngleDiff * v.edgeT;
                  const r = 20.0 + THREE.MathUtils.clamp(-v.laneOffset * 0.55, -4.0, 4.0);
                  targetX = arcCenterX + Math.cos(theta) * r;
                  targetZ = arcCenterZ + Math.sin(theta) * r;
                } else {
                  const perpX = -dirZ;
                  const perpZ = dirX;
                  targetX = THREE.MathUtils.lerp(nFrom.x, nTo.x, v.edgeT) + perpX * v.laneOffset;
                  targetZ = THREE.MathUtils.lerp(nFrom.z, nTo.z, v.edgeT) + perpZ * v.laneOffset;
                }
                v.x = THREE.MathUtils.damp(v.x, targetX, 10, dt);
                v.z = THREE.MathUtils.damp(v.z, targetZ, 10, dt);
                v.y = getGroundHeightAt(v.x, v.z, zones);
                const targetYaw = Math.atan2(dirX, dirZ);
                let yDiff = targetYaw - v.yaw;
                while (yDiff > Math.PI) yDiff -= Math.PI * 2;
                while (yDiff < -Math.PI) yDiff += Math.PI * 2;
                v.yaw += yDiff * Math.min(1, 7.5 * dt);
                v.rig.root.position.set(v.x, v.y, v.z);
                v.rig.root.rotation.y = v.yaw;
                v.rig.animate({
                  speed: v.speed,
                  steerAngle: THREE.MathUtils.clamp(yDiff * 0.8, -0.35, 0.35),
                  throttle: v.speed > 1 ? 0.75 : 0,
                  braking: desiredSpeed < 0.8,
                  reversing: false,
                  headlightsOn: atmo.isNightMode(),
                  damageLevel: (100 - v.hp) / 100,
                  dt,
                  elapsed,
                });
              }
            }
          }
        }

        // Police Pursuit Intercept & Wanted Decay
        if (wLvl > 0 && mode === 'playing' && !isPausedRef.current) {
          const esc = wantedEscapeRef.current;
          if (minPoliceDist < 5.2 && (!isDrivingRef.current || Math.abs(cs.speed) < 5.5)) {
            esc.policePinTimer += dt;
            if (esc.policePinTimer >= 2.2) {
              esc.policePinTimer = 0;
              const blocking = Boolean(keys['KeyB'] || touchInputRef.current.blockHeld) && !isDrivingRef.current;
              const dmg = blocking ? 6 : 14;
              healthRef.current = Math.max(0, healthRef.current - dmg);
              onToastRef.current?.(
                blocking
                  ? 'Braced against Police Takedown — break away or pay fine!'
                  : 'Intercepted by Nashik Patrol! Evade or visit Police Desk.'
              );
              if (healthRef.current <= 0) {
                triggerHospitalFaint();
              }
            }
          } else {
            esc.policePinTimer = Math.max(0, esc.policePinTimer - dt * 0.5);
          }

          if (minPoliceDist > 92) {
            esc.escapeTimer += dt;
            const clearTarget = 16 - wLvl * 2;
            if (esc.escapeTimer >= clearTarget) {
              esc.escapeTimer = 0;
              const nextW = (wLvl - 1) as WantedLevel;
              wantedRef.current = nextW;
              onWantedChangeRef.current?.(nextW);
              onToastRef.current?.(
                nextW === 0 ? 'Wanted Level Cleared — Patrol Search Ended!' : 'Patrol heat cooling down...'
              );
            }
          } else {
            esc.escapeTimer = Math.max(0, esc.escapeTimer - dt * 0.4);
          }
        }
      }

      // Update chunk streaming & road-following A* GPS route
      cityUpdateAccum += dt;
      if (city && cityUpdateAccum >= 0.25) {
        cityUpdateAccum = 0;
        const streamDist = settingsRef.current.graphicsQuality === 'low' ? 240 : 380;
        city.updateStreaming(focusX, focusZ, streamDist);

        const routePts = computeCityGpsRoute(focusX, focusZ, gpsTargetRef.current, branchRef.current);
        city.updateGpsRouteLine(routePts);

        const anchors = getAllInstitutionAnchors(branchRef.current);
        let detectedCampus: WorldId | null = null;
        let closestDist = Infinity;
        ([1, 2, 3, 4, 5, 6] as WorldId[]).forEach((cid) => {
          const a = anchors[cid];
          const d = Math.hypot(focusX - a.x, focusZ - a.z);
          const rad = cid === 6 ? 95 : 58;
          if (d <= rad && d < closestDist) {
            closestDist = d;
            detectedCampus = cid;
          }
        });

        let roadGpsDist = 0;
        if (routePts.length >= 2) {
          for (let r = 0; r < routePts.length - 1; r++) {
            roadGpsDist += Math.hypot(routePts[r + 1][0] - routePts[r][0], routePts[r + 1][1] - routePts[r][1]);
          }
        } else {
          const targetAnchor = anchors[gpsTargetRef.current];
          roadGpsDist = Math.hypot(focusX - targetAnchor.x, focusZ - targetAnchor.z);
        }
        onCityLocRef.current(detectedCampus, roadGpsDist);
      }

      // Update patrolling friend NPCs, sidewalk pedestrians (with vehicle avoidance), and combat NPC AI
      const npcActors = city?.npcActors ?? [];
      const combat = combatStateRef.current;
      for (let i = 0; i < npcActors.length; i++) {
        const actor = npcActors[i];
        const pos = actor.rig.group.position;
        const distToPlayer = Math.hypot(focusX - pos.x, focusZ - pos.z);
        if (distToPlayer > 140) continue;

        if (actor.attackCooldown > 0) actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);

        if (actor.combatState === 'recovering') {
          actor.recoveryTimer -= dt;
          if (Math.hypot(actor.knockVx, actor.knockVz) > 0.08) {
            pos.x += actor.knockVx * dt;
            pos.z += actor.knockVz * dt;
            actor.knockVx = THREE.MathUtils.damp(actor.knockVx, 0, 8, dt);
            actor.knockVz = THREE.MathUtils.damp(actor.knockVz, 0, 8, dt);
          }
          actor.rig.animate('knockdown', elapsed + actor.phase, dt);
          if (actor.recoveryTimer <= 0) {
            actor.hp = actor.maxHp;
            actor.combatState = actor.id.includes('combat') ? 'sparring' : 'calm';
            pos.x = actor.homeX;
            pos.z = actor.homeZ;
          }
          continue;
        }

        if (actor.staggerTimer > 0) {
          actor.staggerTimer -= dt;
          const nextX = pos.x + actor.knockVx * dt;
          const nextZ = pos.z + actor.knockVz * dt;
          const col = resolveCircleCollisions(nextX, 0, nextZ, 0.42, colliders);
          pos.x = col.x;
          pos.z = col.z;
          actor.knockVx = THREE.MathUtils.damp(actor.knockVx, 0, 9, dt);
          actor.knockVz = THREE.MathUtils.damp(actor.knockVz, 0, 9, dt);
          actor.rig.animate('stagger', elapsed + actor.phase, dt);
          continue;
        }

        const facingPlayer = !actor.isAmbient && mode === 'playing' && distToPlayer <= actor.interactRadius;

        // Sparring Coach or Alert NPC Counter-Attack AI
        const engagingCombat =
          mode === 'playing' &&
          !isPausedRef.current &&
          !isDrivingRef.current &&
          ((actor.combatState === 'sparring' && actor.hp < actor.maxHp && distToPlayer < 12) ||
            (actor.combatState === 'alert' && distToPlayer < 12));

        if (actor.id.includes('combat') && distToPlayer > 16 && actor.hp < actor.maxHp) {
          actor.hp = actor.maxHp;
        }

        let npcAnim: 'idle' | 'walk' | 'run' | 'talk' | 'guard' | 'attack' | 'stagger' | 'knockdown' = 'idle';

        if (engagingCombat) {
          const targetYaw = Math.atan2(ps.x - pos.x, ps.z - pos.z);
          let diff = targetYaw - actor.rig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          actor.rig.group.rotation.y += diff * Math.min(1, 10 * dt);

          if (distToPlayer > 2.25) {
            const step = (actor.combatState === 'alert' ? 4.2 : 3.2) * dt;
            const nx = pos.x + Math.sin(targetYaw) * step;
            const nz = pos.z + Math.cos(targetYaw) * step;
            const col = resolveCircleCollisions(nx, 0, nz, 0.4, colliders);
            pos.x = col.x;
            pos.z = col.z;
            npcAnim = 'walk';
          } else if (actor.attackCooldown <= 0) {
            npcAnim = 'attack';
            actor.attackCooldown = 1.65;
            if (combat.action !== 'dodge') {
              const isBlocking = Boolean(keys['KeyB'] || touchInputRef.current.blockHeld);
              const dmg = isBlocking ? 3 : actor.combatState === 'sparring' ? 8 : 11;
              healthRef.current = Math.max(0, healthRef.current - dmg);
              audioEngine.playInteract();
              if (healthRef.current <= 0) {
                triggerHospitalFaint();
              }
            }
          } else {
            npcAnim = 'guard';
          }
          actor.rig.animate(npcAnim, elapsed + actor.phase, dt);
          continue;
        }

        // Pedestrian Avoidance of nearby approaching vehicles
        let avoidingVehicle = false;
        if (actor.isAmbient && city) {
          for (let vIdx = 0; vIdx < city.vehicleActors.length; vIdx++) {
            const veh = city.vehicleActors[vIdx];
            if (Math.abs(veh.speed) < 1.5) continue;
            const vd = Math.hypot(pos.x - veh.x, pos.z - veh.z);
            if (vd < 6.5 && vd > 0.05) {
              avoidingVehicle = true;
              const awayX = (pos.x - veh.x) / vd;
              const awayZ = (pos.z - veh.z) / vd;
              const col = resolveCircleCollisions(pos.x + awayX * 2.2 * dt, 0, pos.z + awayZ * 2.2 * dt, 0.35, colliders);
              pos.x = col.x;
              pos.z = col.z;
              npcAnim = 'run';
              break;
            }
          }
          if (!avoidingVehicle && isDrivingRef.current && Math.abs(cs.speed) > 2.5) {
            const vd = Math.hypot(pos.x - cs.x, pos.z - cs.z);
            if (vd < 7.0 && vd > 0.05) {
              avoidingVehicle = true;
              const awayX = (pos.x - cs.x) / vd;
              const awayZ = (pos.z - cs.z) / vd;
              const col = resolveCircleCollisions(pos.x + awayX * 2.6 * dt, 0, pos.z + awayZ * 2.6 * dt, 0.35, colliders);
              pos.x = col.x;
              pos.z = col.z;
              npcAnim = 'run';
            }
          }
        }

        if (!avoidingVehicle) {
          if (facingPlayer) {
            const targetYaw = Math.atan2(focusX - pos.x, focusZ - pos.z);
            let diff = targetYaw - actor.rig.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            actor.rig.group.rotation.y += diff * Math.min(1, 8 * dt);
            npcAnim = 'talk';
          } else if (actor.sidewalkPath && actor.sidewalkPath.length >= 2) {
            actor.pathProgress = ((actor.pathProgress ?? 0) + dt * 0.032) % 1;
            const pt = samplePolylinePoint(actor.sidewalkPath, actor.pathProgress);
            const dx = pt.x - pos.x;
            const dz = pt.z - pos.z;
            if (dx * dx + dz * dz > 0.0002) {
              const walkYaw = Math.atan2(dx, dz);
              let diff = walkYaw - actor.rig.group.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              actor.rig.group.rotation.y += diff * Math.min(1, 8 * dt);
              pos.x = THREE.MathUtils.damp(pos.x, pt.x, 6, dt);
              pos.z = THREE.MathUtils.damp(pos.z, pt.z, 6, dt);
              npcAnim = 'walk';
            }
          } else if (actor.patrolRadius > 0.1) {
            const t = elapsed * (actor.isAmbient ? 0.55 : 0.42) + actor.phase;
            const nextX = actor.homeX + Math.cos(t) * actor.patrolRadius;
            const nextZ = actor.homeZ + Math.sin(t * 0.85) * actor.patrolRadius * 0.75;
            const dx = nextX - pos.x;
            const dz = nextZ - pos.z;
            if (dx * dx + dz * dz > 0.00001) {
              const walkYaw = Math.atan2(dx, dz);
              let diff = walkYaw - actor.rig.group.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              actor.rig.group.rotation.y += diff * Math.min(1, 8 * dt);
              pos.x = nextX;
              pos.z = nextZ;
              npcAnim = 'walk';
            }
          }
        }

        actor.rig.animate(npcAnim, elapsed + actor.phase, dt);
      }

      // Sync locked combat target HUD telemetry at ~8 Hz
      combat.targetSyncAccum += dt;
      if (combat.lockedTargetId && combat.targetSyncAccum >= 0.12) {
        combat.targetSyncAccum = 0;
        const locked = npcActors.find((a) => a.id === combat.lockedTargetId);
        const ld = locked ? Math.hypot(locked.rig.group.position.x - ps.x, locked.rig.group.position.z - ps.z) : Infinity;
        if (!locked || ld > 20 || isDrivingRef.current) {
          combat.lockedTargetId = null;
          onCombatTargetRef.current?.(null);
        } else {
          onCombatTargetRef.current?.({
            id: locked.id,
            name: locked.displayName,
            role: locked.roleTitle,
            hp: Math.round(locked.hp),
            maxHp: locked.maxHp,
            state: locked.combatState,
            isFriendly: locked.isFriendly,
            distance: ld,
          });
        }
      }

      if (mode === 'intro_cinematic' || mode === 'main_menu' || mode === 'final_cinematic') {
        const anchors = getAllInstitutionAnchors(branchRef.current);
        const anchor = anchors[worldIdRef.current];
        const angle = elapsed * (mode === 'main_menu' ? 0.14 : 0.22);
        const radius = worldIdRef.current === 6 ? 56 : 38;
        const camY = mode === 'final_cinematic' ? 18 : 13;
        camera.position.set(anchor.x + Math.sin(angle) * radius, camY, anchor.z + Math.cos(angle) * radius);
        camera.lookAt(anchor.x, 3.0, anchor.z - 4);
        rig.animate('idle', elapsed, dt, 0, 0);
      } else if (mode === 'character_intro') {
        camera.position.set(ps.x + 2.0, ps.y + 1.55, ps.z + 3.2);
        camera.lookAt(ps.x, ps.y + 1.18, ps.z);
        rig.animate('idle', elapsed, dt, 0, 0);
      } else if (mode === 'playing' && !isPausedRef.current) {
        const touch = touchInputRef.current;

        if (touch.interactRequested) {
          touch.interactRequested = false;
          triggerInteractOrVehicle(false);
        }
        if (touch.doorToggleRequested) {
          touch.doorToggleRequested = false;
          if (!isDrivingRef.current) {
            const nearDoorMatch = findNearestDoor();
            if (nearDoorMatch) toggleDoorState(nearDoorMatch.door);
          }
        }
        if (touch.vehicleToggleRequested) {
          touch.vehicleToggleRequested = false;
          triggerInteractOrVehicle(true);
        }
        if (touch.hornRequested) {
          touch.hornRequested = false;
          if (isDrivingRef.current) audioEngine.playCarHorn();
        }
        if (touch.headlightToggleRequested) {
          touch.headlightToggleRequested = false;
          cs.manualHeadlights = !cs.headlightsOn;
          cs.headlightsOn = cs.manualHeadlights;
        }
        if (touch.cameraToggleRequested) {
          touch.cameraToggleRequested = false;
          if (isDrivingRef.current) onToggleCamRef.current();
        }
        if (touch.punchRequested) {
          touch.punchRequested = false;
          triggerCombatAction('punch');
        }
        if (touch.kickRequested) {
          touch.kickRequested = false;
          triggerCombatAction('kick');
        }
        if (touch.dodgeRequested) {
          touch.dodgeRequested = false;
          triggerCombatAction('dodge');
        }
        if (touch.lockTargetRequested) {
          touch.lockTargetRequested = false;
          cycleLockTarget();
        }
        if (touch.unstuckRequested) {
          touch.unstuckRequested = false;
          snapPlayerToNearestRoad();
        }
        if (touch.freeLookToggleRequested) {
          touch.freeLookToggleRequested = false;
          togglePointerLook();
        }

        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        const pad = pads[0];

        if (isDrivingRef.current) {
          // ===============================================================
          // MULTI-VEHICLE DRIVING PHYSICS + CHASE & COCKPIT CAMERAS
          // ===============================================================
          const activeRig = getActiveVehicleRig();
          const spec = activeRig.spec;

          let throttleInput =
            Number(Boolean(keys['KeyW'] || keys['ArrowUp'])) -
            Number(Boolean(keys['KeyS'] || keys['ArrowDown']));
          let steerInput =
            Number(Boolean(keys['KeyA'] || keys['ArrowLeft'])) -
            Number(Boolean(keys['KeyD'] || keys['ArrowRight']));
          let handbrake = Boolean(keys['Space'] || touch.handbrake);

          if (Math.abs(touch.moveX) > 0.08) steerInput -= touch.moveX;
          if (Math.abs(touch.moveY) > 0.08) throttleInput -= touch.moveY;
          if (pad) {
            if (Math.abs(pad.axes[0]) > 0.15) steerInput -= pad.axes[0];
            if (Math.abs(pad.axes[1]) > 0.15) throttleInput -= pad.axes[1];
            if (pad.buttons[1]?.pressed) handbrake = true;
          }

          throttleInput = THREE.MathUtils.clamp(throttleInput, -1, 1);
          steerInput = THREE.MathUtils.clamp(steerInput, -1, 1);

          if (Math.abs(touch.lookDeltaX) > 0.01) {
            cs.camYawOffset = THREE.MathUtils.clamp(
              cs.camYawOffset - touch.lookDeltaX * 0.0045 * settingsRef.current.cameraSensitivity,
              -1.6,
              1.6
            );
            touch.lookDeltaX = 0;
            touch.lookDeltaY = 0;
          } else if (Math.abs(throttleInput) > 0.15) {
            cs.camYawOffset = THREE.MathUtils.damp(cs.camYawOffset, 0, 3.2, dt);
          }

          const hasFuel = cs.fuel > 0.5;
          const damageCap = cs.hp < 20 ? 11.5 : spec.topSpeed;
          const maxForward = Math.min(damageCap, hasFuel ? spec.topSpeed : Math.min(12.0, spec.topSpeed * 0.45));
          const maxReverse = spec.reverseSpeed;

          let braking = false;
          if (handbrake) {
            braking = true;
            cs.speed = THREE.MathUtils.damp(cs.speed, 0, 5.5, dt);
          } else if (throttleInput > 0.05) {
            if (cs.speed < -0.5) {
              braking = true;
              cs.speed = Math.min(0, cs.speed + 38 * dt);
            } else {
              const accelRate = cs.speed < maxForward * 0.42 ? spec.accelLow : spec.accelHigh;
              cs.speed = Math.min(maxForward, cs.speed + throttleInput * accelRate * dt);
            }
          } else if (throttleInput < -0.05) {
            if (cs.speed > 0.5) {
              braking = true;
              cs.speed = Math.max(0, cs.speed - 42 * dt);
            } else {
              cs.speed = Math.max(maxReverse, cs.speed + throttleInput * 16 * dt);
            }
          } else {
            cs.speed = THREE.MathUtils.damp(cs.speed, 0, spec.drag, dt);
          }

          if (Math.abs(throttleInput) > 0.1 && cs.fuel > 0) {
            cs.fuel = Math.max(0, cs.fuel - spec.fuelBurn * dt);
          }

          const speedRatio = Math.min(1, Math.abs(cs.speed) / Math.max(10, spec.topSpeed));
          const maxSteerAngle = THREE.MathUtils.lerp(0.62, 0.27, speedRatio) * spec.turnRate;
          const steerDamp = Math.abs(steerInput) < 0.05 ? 16.5 : 13.0;
          cs.steer = THREE.MathUtils.damp(cs.steer, steerInput * maxSteerAngle, steerDamp, dt);

          const turnFactor = Math.abs(cs.speed) > 0.25 ? (cs.speed / 2.95) * Math.sin(cs.steer) : 0;
          const driftMult = handbrake && Math.abs(cs.speed) > 8 ? 1.45 : 1.0;
          cs.yaw += turnFactor * driftMult * dt;

          const prevX = cs.x;
          const prevZ = cs.z;
          const nextX = cs.x + Math.sin(cs.yaw) * cs.speed * dt;
          const nextZ = cs.z + Math.cos(cs.yaw) * cs.speed * dt;

          const col = resolveCircleCollisions(nextX, cs.y + 0.2, nextZ, spec.collisionRadius, colliders);
          cs.x = col.x;
          cs.z = col.z;
          const vGroundY = getGroundHeightAt(cs.x, cs.z, zones);
          cs.y = THREE.MathUtils.damp(cs.y, vGroundY, 22, dt);
          if (col.hit) {
            const fwdX = Math.sin(cs.yaw);
            const fwdZ = Math.cos(cs.yaw);
            const headOnDot = Math.abs(fwdX * col.normX + fwdZ * col.normZ);
            const isGrazing = headOnDot < 0.52;
            const impactSpd = Math.abs(cs.speed);
            if (!isGrazing && impactSpd > 7.2) {
              const dmg = Math.min(18, (impactSpd - 6.0) * 1.35);
              cs.hp = Math.max(0, cs.hp - dmg);
              audioEngine.playCarHorn();
              if (cs.hp < 38 && !cs.damageWarned) {
                cs.damageWarned = true;
                onToastRef.current?.('Vehicle damaged! Drive to a Garage, Petrol Pump, or Hospital to repair.');
              }
            }
            cs.speed *= isGrazing ? 0.78 : 0.42;
          }

          const distCarDelta = Math.hypot(col.x - prevX, col.z - prevZ);
          cs.carDistAccum += distCarDelta;

          // Auto EV / Fuel Refill + Vehicle Repair at any Fuel Station or Hospital Bay
          const fuelStations = getFuelStationLocations(branchRef.current);
          for (const [fx, fz] of fuelStations) {
            if (Math.hypot(cs.x - fx, cs.z - fz) < 9.0) {
              if (cs.fuel < 99.5) cs.fuel = Math.min(100, cs.fuel + 35 * dt);
              if (cs.hp < 99.5) {
                cs.hp = Math.min(100, cs.hp + 28 * dt);
                if (cs.hp > 50) cs.damageWarned = false;
              }
            }
          }
          for (const h of CITY_SERVICES.hospitals) {
            if (Math.hypot(cs.x - h.x, cs.z - h.z) < 15.0 && cs.hp < 99.5) {
              cs.hp = Math.min(100, cs.hp + 25 * dt);
              if (cs.hp > 50) cs.damageWarned = false;
            }
          }

          const effectiveIndicator: -1 | 0 | 1 =
            cs.manualIndicator !== 0
              ? cs.manualIndicator
              : steerInput > 0.45
                ? -1
                : steerInput < -0.45
                  ? 1
                  : 0;

          activeRig.setSirenActive?.(spec.sirenCapable && (cs.headlightsOn || wantedRef.current > 0));
          activeRig.root.position.set(cs.x, cs.y, cs.z);
          activeRig.root.rotation.y = cs.yaw;
          activeRig.animate({
            speed: cs.speed,
            steerAngle: cs.steer,
            throttle: Math.max(0, throttleInput),
            braking,
            reversing: cs.speed < -0.4,
            headlightsOn: cs.headlightsOn,
            indicator: effectiveIndicator,
            damageLevel: (100 - cs.hp) / 100,
            dt,
            elapsed,
          });

          if (activeActorRef.current) {
            activeActorRef.current.x = cs.x;
            activeActorRef.current.y = cs.y;
            activeActorRef.current.z = cs.z;
            activeActorRef.current.yaw = cs.yaw;
            activeActorRef.current.fuel = cs.fuel;
            activeActorRef.current.hp = cs.hp;
          } else {
            pc.x = cs.x;
            pc.y = cs.y;
            pc.z = cs.z;
            pc.yaw = cs.yaw;
            pc.fuel = cs.fuel;
            pc.hp = cs.hp;
          }

          // Seat Krishna inside active vehicle driver seat
          const sin = Math.sin(cs.yaw);
          const cos = Math.cos(cs.yaw);
          const seat = activeRig.driverSeatLocalPos;
          const seatWorldX = cs.x + seat.x * cos + seat.z * sin;
          const seatWorldZ = cs.z - seat.x * sin + seat.z * cos;
          ps.x = seatWorldX;
          ps.y = cs.y + seat.y;
          ps.z = seatWorldZ;
          ps.yaw = cs.yaw;
          rig.root.position.set(ps.x, ps.y, ps.z);
          rig.root.rotation.y = cs.yaw;
          rig.headGroup.visible = spec.openCabin || drivingCamRef.current !== 'cockpit';
          rig.animate('sit', elapsed, dt, 0, 0);

          // Gentle stamina regen while seated
          staminaRef.current = Math.min(100, staminaRef.current + 12 * dt);

          audioEngine.updateEngineRpm(speedRatio, Math.abs(throttleInput) > 0.1);

          // Camera: Cockpit or Obstacle-Aware Chase with smooth damped pull-in
          if (drivingCamRef.current === 'cockpit') {
            _localOffset.copy(activeRig.cockpitCameraLocalPos);
            const camWX = cs.x + _localOffset.x * cos + _localOffset.z * sin;
            const camWZ = cs.z - _localOffset.x * sin + _localOffset.z * cos;
            camera.position.set(camWX, cs.y + _localOffset.y, camWZ);
            const lookYaw = cs.yaw + cs.camYawOffset;
            camera.lookAt(
              camWX + Math.sin(lookYaw) * 28,
              cs.y + _localOffset.y - 0.12,
              camWZ + Math.cos(lookYaw) * 28
            );
            const nextFov = THREE.MathUtils.damp(camera.fov, 64, 8, dt);
            if (Math.abs(nextFov - camera.fov) > 0.05) {
              camera.fov = nextFov;
              camera.updateProjectionMatrix();
            }
          } else {
            const chaseYaw = cs.yaw + cs.camYawOffset;
            const chaseDist = (spec.category === 'bus' ? 11.2 : spec.twoWheeler ? 6.2 : 8.4) + speedRatio * 1.4;
            const targetX = cs.x;
            const targetY = cs.y + 1.5;
            const targetZ = cs.z;
            const rawCamX = cs.x - Math.sin(chaseYaw) * chaseDist;
            const rawCamY = cs.y + (spec.category === 'bus' ? 4.4 : 3.2);
            const rawCamZ = cs.z - Math.cos(chaseYaw) * chaseDist;
            _desiredCamPos.set(rawCamX, rawCamY, rawCamZ);
            const hitT = getCameraObstacleFraction(targetX, targetY, targetZ, _desiredCamPos, colliders);
            camObstacleScale = THREE.MathUtils.damp(camObstacleScale, hitT, hitT < camObstacleScale ? 16 : 6, dt);
            _desiredCamPos.set(
              targetX + (rawCamX - targetX) * camObstacleScale,
              Math.max(cs.y + 0.65, targetY + (rawCamY - targetY) * camObstacleScale),
              targetZ + (rawCamZ - targetZ) * camObstacleScale
            );

            const dampLambda = settingsRef.current.reducedMotion ? 35 : 10.5;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, dampLambda, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, dampLambda, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, dampLambda, dt);
            _lookAtPos.set(cs.x + Math.sin(cs.yaw) * 4.2, cs.y + 1.35, cs.z + Math.cos(cs.yaw) * 4.2);
            camera.lookAt(_lookAtPos);
            const targetFov = 55 + speedRatio * 11;
            const nextFov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
            if (Math.abs(nextFov - camera.fov) > 0.05) {
              camera.fov = nextFov;
              camera.updateProjectionMatrix();
            }
          }

          if (ps.lastNearestId !== '') {
            ps.lastNearestId = '';
            onNearestRef.current(null);
          }
          if (lastNearDoorKey !== '') {
            lastNearDoorKey = '';
            onNearestDoorRef.current?.(null);
          }

          telemetryAccum += dt;
          const speedKmh = Math.round(Math.abs(cs.speed) * 3.0);
          const gear: 'R' | 'N' | 'D' = cs.speed < -0.4 ? 'R' : cs.speed > 0.4 ? 'D' : 'N';
          const roundedVehHp = Math.round(cs.hp);
          const changed =
            speedKmh !== lastSentSpeed ||
            gear !== lastSentGear ||
            Math.abs(cs.fuel - lastSentFuel) >= 0.5 ||
            cs.headlightsOn !== lastSentHeadlights ||
            !lastSentDriving ||
            spec.label !== lastSentLabel ||
            lastSentNearLabel !== null ||
            roundedVehHp !== lastSentVehHp ||
            effectiveIndicator !== lastSentIndicator;
          if ((telemetryAccum >= 0.085 && changed) || gear !== lastSentGear || !lastSentDriving) {
            telemetryAccum = 0;
            lastSentSpeed = speedKmh;
            lastSentGear = gear;
            lastSentFuel = cs.fuel;
            lastSentHeadlights = cs.headlightsOn;
            lastSentNear = true;
            lastSentDriving = true;
            lastSentLabel = spec.label;
            lastSentNearLabel = null;
            lastSentVehHp = roundedVehHp;
            lastSentIndicator = effectiveIndicator;
            onTelemetryRef.current(
              speedKmh,
              gear,
              cs.fuel,
              cs.headlightsOn,
              true,
              spec.label,
              null,
              roundedVehHp,
              effectiveIndicator
            );
          }
        } else {
          // ===============================================================
          // ON-FOOT WALKING, STAIRS, COMBAT & OBSTACLE-AVOIDING CAMERA
          // ===============================================================
          rig.headGroup.visible = true;
          const combat = combatStateRef.current;
          if (combat.cooldown > 0) combat.cooldown = Math.max(0, combat.cooldown - dt);

          let inputX = Number(Boolean(keys['KeyD'] || keys['ArrowRight'])) - Number(Boolean(keys['KeyA'] || keys['ArrowLeft']));
          let inputZ = Number(Boolean(keys['KeyW'] || keys['ArrowUp'])) - Number(Boolean(keys['KeyS'] || keys['ArrowDown']));
          const wantsSprint = Boolean(keys['ShiftLeft'] || keys['ShiftRight'] || touch.sprint);
          const isBlocking = Boolean(keys['KeyB'] || touch.blockHeld) && combat.action === 'none' && ps.grounded;

          if (Math.abs(touch.moveX) > 0.06 || Math.abs(touch.moveY) > 0.06) {
            inputX += touch.moveX;
            inputZ -= touch.moveY;
          }
          if (Math.abs(touch.lookDeltaX) > 0.01 || Math.abs(touch.lookDeltaY) > 0.01) {
            const sens = 0.0052 * settingsRef.current.cameraSensitivity;
            ps.camYaw -= touch.lookDeltaX * sens;
            ps.camPitch = THREE.MathUtils.clamp(ps.camPitch + touch.lookDeltaY * sens, 0.08, 1.12);
            touch.lookDeltaX = 0;
            touch.lookDeltaY = 0;
          }
          if (touch.jumpRequested) {
            touch.jumpRequested = false;
            if (ps.grounded) {
              ps.vy = 7.8;
              ps.grounded = false;
              audioEngine.playJump();
            }
          }
          if (pad) {
            if (Math.abs(pad.axes[0]) > 0.15) inputX += pad.axes[0];
            if (Math.abs(pad.axes[1]) > 0.15) inputZ -= pad.axes[1];
            if (Math.abs(pad.axes[2]) > 0.15) ps.camYaw -= pad.axes[2] * 2.2 * dt;
            if (pad.buttons[0]?.pressed && ps.grounded) {
              ps.vy = 7.8;
              ps.grounded = false;
              audioEngine.playJump();
            }
            if (pad.buttons[2]?.pressed) {
              triggerInteractOrVehicle(false);
            }
          }

          if (keys['KeyR']) ps.camYaw -= 1.8 * dt;

          const touchLooking = Math.abs(touch.lookDeltaX) > 0.01 || Math.abs(touch.lookDeltaY) > 0.01;
          if (
            !draggingMouse &&
            !touchLooking &&
            document.pointerLockElement !== renderer.domElement &&
            Math.abs(inputX) > 0.25 &&
            Math.abs(inputZ) >= 0
          ) {
            ps.camYaw -= THREE.MathUtils.clamp(inputX, -1, 1) * 0.72 * dt;
          }

          _camForward.set(-Math.sin(ps.camYaw), 0, -Math.cos(ps.camYaw));
          _camRight.set(Math.cos(ps.camYaw), 0, -Math.sin(ps.camYaw));
          _moveDir.set(0, 0, 0).addScaledVector(_camForward, inputZ).addScaledVector(_camRight, inputX);

          const mag = Math.min(1, _moveDir.length());
          const hasInput = mag > 0.06;
          const canSprint = wantsSprint && hasInput && !isBlocking && staminaRef.current > 3.5;

          if (canSprint) {
            staminaRef.current = Math.max(0, staminaRef.current - 13 * dt);
          } else if (combat.action === 'none' && !isBlocking) {
            staminaRef.current = Math.min(100, staminaRef.current + 16 * dt);
          }

          let targetVx = 0;
          let targetVz = 0;
          if (combat.action === 'dodge') {
            targetVx = combat.dodgeVx;
            targetVz = combat.dodgeVz;
          } else if (hasInput) {
            _moveDir.normalize();
            const maxSpeed = isBlocking ? 2.6 : canSprint ? 11.2 : 6.4;
            const attackPenalty = combat.action === 'punch' || combat.action === 'kick' ? 0.35 : 1.0;
            targetVx = _moveDir.x * maxSpeed * mag * attackPenalty;
            targetVz = _moveDir.z * maxSpeed * mag * attackPenalty;
          }

          const accel = hasInput || combat.action === 'dodge' ? 28.0 : 24.0;
          ps.vx = THREE.MathUtils.damp(ps.vx, targetVx, accel, dt);
          ps.vz = THREE.MathUtils.damp(ps.vz, targetVz, accel, dt);
          if (!hasInput && combat.action === 'none' && Math.hypot(ps.vx, ps.vz) < 0.16) {
            ps.vx = 0;
            ps.vz = 0;
          }

          // Resolve active melee strike window with hitbox, knockback, stagger, KO recovery & friendly guard (non-graphic)
          if (combat.action !== 'none') {
            combat.timer -= dt;
            if ((combat.action === 'punch' || combat.action === 'kick') && !combat.hitChecked && combat.timer <= 0.24) {
              combat.hitChecked = true;
              const fwdX = Math.sin(ps.yaw);
              const fwdZ = Math.cos(ps.yaw);
              const strikeReach = combat.action === 'kick' ? 2.55 : 2.25;
              const strikeDmg = combat.action === 'kick' ? 30 : 18;

              let targetActor: NpcPatrolActor | null = null;
              let bestTargetDist = Infinity;

              if (combat.lockedTargetId) {
                const locked = npcActors.find((a) => a.id === combat.lockedTargetId && a.combatState !== 'recovering');
                if (locked) {
                  const d = Math.hypot(locked.rig.group.position.x - ps.x, locked.rig.group.position.z - ps.z);
                  if (d <= strikeReach + 0.35) targetActor = locked;
                }
              }

              if (!targetActor) {
                for (let i = 0; i < npcActors.length; i++) {
                  const a = npcActors[i];
                  if (a.combatState === 'recovering') continue;
                  const dx = a.rig.group.position.x - ps.x;
                  const dz = a.rig.group.position.z - ps.z;
                  const d = Math.hypot(dx, dz);
                  if (d <= strikeReach && (dx * fwdX + dz * fwdZ) / Math.max(0.01, d) > 0.15 && d < bestTargetDist) {
                    bestTargetDist = d;
                    targetActor = a;
                  }
                }
              }

              if (targetActor) {
                if (targetActor.isFriendly) {
                  onToastRef.current?.(`${targetActor.displayName} is your ally — friendly zone!`);
                } else {
                  combat.lockedTargetId = targetActor.id;
                  targetActor.hp = Math.max(0, targetActor.hp - strikeDmg);
                  targetActor.staggerTimer = 0.44;
                  const kb = combat.action === 'kick' ? 6.8 : 4.2;
                  const tdx = targetActor.rig.group.position.x - ps.x;
                  const tdz = targetActor.rig.group.position.z - ps.z;
                  const td = Math.hypot(tdx, tdz) || 1;
                  targetActor.knockVx = (tdx / td) * kb;
                  targetActor.knockVz = (tdz / td) * kb;

                  if (targetActor.hp <= 0) {
                    targetActor.combatState = 'recovering';
                    targetActor.recoveryTimer = 7.5;
                    audioEngine.playCollectible();
                    onToastRef.current?.(
                      targetActor.id.includes('combat')
                        ? `Sparring victory! ${targetActor.displayName} is catching breath.`
                        : `${targetActor.displayName} knocked down — Patrol alerted!`
                    );
                  } else if (targetActor.id.includes('combat')) {
                    targetActor.combatState = 'sparring';
                    audioEngine.playInteract();
                  } else {
                    targetActor.combatState = 'alert';
                    const nextW = Math.min(3, wantedRef.current + 1) as WantedLevel;
                    if (nextW !== wantedRef.current) {
                      wantedRef.current = nextW;
                      wantedEscapeRef.current.escapeTimer = 0;
                      onWantedChangeRef.current?.(nextW);
                    }
                    onToastRef.current?.('Keep the peace! City Patrol alerted.');
                  }

                  onCombatTargetRef.current?.({
                    id: targetActor.id,
                    name: targetActor.displayName,
                    role: targetActor.roleTitle,
                    hp: Math.round(targetActor.hp),
                    maxHp: targetActor.maxHp,
                    state: targetActor.combatState,
                    isFriendly: targetActor.isFriendly,
                    distance: td,
                  });
                }
              }
            }
            if (combat.timer <= 0) {
              combat.action = 'none';
            }
          }

          const horizSpeed = Math.hypot(ps.vx, ps.vz);
          const moving = horizSpeed > 0.22;

          if (moving) {
            const prevX = ps.x;
            const prevZ = ps.z;
            const nextX = ps.x + ps.vx * dt;
            const nextZ = ps.z + ps.vz * dt;
            const col = resolveCircleCollisions(nextX, ps.y, nextZ, 0.45, colliders);
            ps.x = col.x;
            ps.z = col.z;
            cs.footDistAccum += Math.hypot(col.x - prevX, col.z - prevZ);

            if (hasInput && combat.action !== 'dodge') {
              const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
              let diff = targetYaw - ps.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              ps.yaw += diff * Math.min(1, 18.0 * dt);
            }

            if (ps.grounded && combat.action === 'none') {
              footstepAccum += dt * (horizSpeed > 8.2 ? 2.6 : horizSpeed > 4.2 ? 1.85 : 1.35);
              if (footstepAccum >= 0.72) {
                footstepAccum = 0;
                audioEngine.playFootstep(horizSpeed > 8.2);
              }
            }
          }

          const groundY = getGroundHeightAt(ps.x, ps.z, zones, ps.y);
          const wasAirborne = !ps.grounded;

          if (!ps.grounded || ps.y > groundY + 0.04) {
            if (ps.grounded && ps.y - groundY <= 0.55) {
              ps.y = THREE.MathUtils.damp(ps.y, groundY, 24, dt);
            } else {
              ps.grounded = false;
              ps.vy -= 21.0 * dt;
              ps.y += ps.vy * dt;
              if (ps.y <= groundY) {
                ps.y = groundY;
                ps.vy = 0;
                ps.grounded = true;
                if (wasAirborne) ps.landTimer = 0.16;
              }
            }
          } else if (groundY > ps.y && groundY - ps.y <= 0.68) {
            ps.y = THREE.MathUtils.damp(ps.y, groundY, 26, dt);
            ps.grounded = true;
          } else {
            ps.y = groundY;
            ps.grounded = true;
          }

          if (ps.landTimer > 0) ps.landTimer = Math.max(0, ps.landTimer - dt);

          rig.root.position.set(ps.x, ps.y, ps.z);
          rig.root.rotation.y = ps.yaw;

          let animState: PlayerAnimState = 'idle';
          if (combat.action !== 'none') {
            animState = combat.action;
          } else if (isBlocking) {
            animState = 'block';
          } else if (!ps.grounded) {
            animState = ps.vy < -1.2 ? 'fall' : 'jump';
          } else if (ps.landTimer > 0 && !moving) {
            animState = 'land';
          } else if (moving) {
            animState = horizSpeed > 8.2 ? 'sprint' : horizSpeed > 4.2 ? 'run' : 'walk';
          }
          const speedNorm = moving ? Math.min(1.05, horizSpeed / 11.2) : 0;
          rig.animate(animState, elapsed, dt, Math.max(0, ps.y - groundY), speedNorm);

          // Keep personal car idle animation synced
          (carRigRef.current ?? carRig).animate({
            speed: 0,
            steerAngle: 0,
            throttle: 0,
            braking: false,
            reversing: false,
            headlightsOn: false,
            dt,
            elapsed,
          });

          // Pull camera softly closer inside campus buildings or friend houses + damped wall ray check
          const anchors = getAllInstitutionAnchors(branchRef.current);
          let indoors = false;
          for (const cid of [1, 2, 3, 4, 5, 6] as WorldId[]) {
            const a = anchors[cid];
            if (cid === 6) {
              if (
                (Math.abs(ps.x - a.x) < 23 && Math.abs(ps.z - (a.z - 58)) < 8) ||
                (Math.abs(ps.x - (a.x - 48)) < 9 && Math.abs(ps.z - (a.z + 14)) < 10) ||
                (Math.abs(ps.x - (a.x + 48)) < 9 && Math.abs(ps.z - (a.z + 14)) < 10)
              ) {
                indoors = true;
                break;
              }
            } else {
              const bx = cid === 1 || cid === 5 ? a.x - 4 : cid === 2 ? a.x - 5 : a.x;
              const bz = cid === 4 ? a.z - 5 : a.z - 4;
              const halfW = cid === 4 ? 13 : cid === 2 ? 12 : 10;
              if (Math.abs(ps.x - bx) < halfW && Math.abs(ps.z - bz) < 7.5) {
                indoors = true;
                break;
              }
            }
          }
          if (!indoors) {
            for (const fh of FRIEND_HOUSES) {
              if (Math.abs(ps.x - fh.cityX) < 6.5 && Math.abs(ps.z - fh.cityZ) < 5.5) {
                indoors = true;
                break;
              }
            }
          }

          const targetCamDist = indoors ? Math.min(ps.camDist, 3.6) : ps.camDist;
          const effectivePitch = indoors ? Math.min(ps.camPitch, 0.24) : ps.camPitch;
          const horizDist = Math.cos(effectivePitch) * targetCamDist;
          const vertDist = Math.sin(effectivePitch) * targetCamDist;
          const targetX = ps.x;
          const targetY = ps.y + 1.32;
          const targetZ = ps.z;
          const rawCamX = ps.x + Math.sin(ps.camYaw) * horizDist;
          const rawCamY = Math.max(groundY + 0.65, ps.y + 1.48 + vertDist);
          const rawCamZ = ps.z + Math.cos(ps.camYaw) * horizDist;
          _desiredCamPos.set(rawCamX, rawCamY, rawCamZ);
          const hitT = getCameraObstacleFraction(targetX, targetY, targetZ, _desiredCamPos, colliders);
          camObstacleScale = THREE.MathUtils.damp(camObstacleScale, hitT, hitT < camObstacleScale ? 16 : 6, dt);
          _desiredCamPos.set(
            targetX + (rawCamX - targetX) * camObstacleScale,
            Math.max(groundY + 0.65, targetY + (rawCamY - targetY) * camObstacleScale),
            targetZ + (rawCamZ - targetZ) * camObstacleScale
          );

          const dampLambda = settingsRef.current.reducedMotion ? 40 : 12;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, dampLambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, dampLambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, dampLambda, dt);
          _lookAtPos.set(ps.x, ps.y + 1.32, ps.z);
          camera.lookAt(_lookAtPos);
          const nextFov = THREE.MathUtils.damp(camera.fov, 55, 8, dt);
          if (Math.abs(nextFov - camera.fov) > 0.05) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
          }

          const nearest = findNearestInteractable();
          const nextId = nearest ? nearest.id : '';
          if (nextId !== ps.lastNearestId) {
            ps.lastNearestId = nextId;
            onNearestRef.current(nearest);
          }

          const nearDoorMatch = findNearestDoor();
          const nextDoorKey = nearDoorMatch ? `${nearDoorMatch.door.id}:${nearDoorMatch.door.isOpen ? '1' : '0'}` : '';
          if (nextDoorKey !== lastNearDoorKey) {
            lastNearDoorKey = nextDoorKey;
            onNearestDoorRef.current?.(
              nearDoorMatch
                ? {
                    id: nearDoorMatch.door.id,
                    label: nearDoorMatch.door.label,
                    isOpen: nearDoorMatch.door.isOpen,
                  }
                : null
            );
          }

          const nearEntry = findNearestEntryVehicle();
          const nearAny = Boolean(nearEntry);
          const vehLabel = VEHICLE_SPECS[activeCatRef.current]?.label ?? VEHICLE_SPECS.personal_sedan.label;
          const nearLabel = nearEntry?.label ?? null;
          const roundedPcHp = Math.round(pc.hp);
          telemetryAccum += dt;
          const changed =
            lastSentSpeed !== 0 ||
            lastSentGear !== 'N' ||
            Math.abs(pc.fuel - lastSentFuel) >= 0.5 ||
            cs.headlightsOn !== lastSentHeadlights ||
            nearAny !== lastSentNear ||
            lastSentDriving ||
            vehLabel !== lastSentLabel ||
            nearLabel !== lastSentNearLabel ||
            roundedPcHp !== lastSentVehHp ||
            lastSentIndicator !== 0;
          if ((telemetryAccum >= 0.085 && changed) || nearAny !== lastSentNear || lastSentDriving) {
            telemetryAccum = 0;
            lastSentSpeed = 0;
            lastSentGear = 'N';
            lastSentFuel = pc.fuel;
            lastSentHeadlights = cs.headlightsOn;
            lastSentNear = nearAny;
            lastSentDriving = false;
            lastSentLabel = vehLabel;
            lastSentNearLabel = nearLabel;
            lastSentVehHp = roundedPcHp;
            lastSentIndicator = 0;
            cs.lastNearCar = nearAny;
            onTelemetryRef.current(
              0,
              'N',
              pc.fuel,
              cs.headlightsOn,
              nearAny,
              vehLabel,
              nearLabel,
              roundedPcHp,
              0
            );
          }
        }

        // Sync Health & Stamina to HUD at ~6 Hz or >= 2-point delta
        statsSyncAccum += dt;
        if (
          statsSyncAccum >= 0.16 &&
          (Math.abs(healthRef.current - lastSentHp) >= 0.9 || Math.abs(staminaRef.current - lastSentStam) >= 0.9)
        ) {
          statsSyncAccum = 0;
          lastSentHp = healthRef.current;
          lastSentStam = staminaRef.current;
          onHealthStaminaRef.current?.(Math.round(healthRef.current), Math.round(staminaRef.current));
        }

        minimapAccum += dt;
        if (minimapAccum >= 0.065) {
          minimapAccum = 0;
          onMinimapRef.current?.(ps.x, ps.z, ps.yaw, pc.x, pc.z, pc.yaw);
        }

        tickPersistAccum += dt;
        if (tickPersistAccum >= 2.2) {
          tickPersistAccum = 0;
          onMoveTickRef.current(
            ps.x,
            ps.y,
            ps.z,
            ps.yaw,
            pc.x,
            pc.y,
            pc.z,
            pc.yaw,
            cs.footDistAccum,
            cs.carDistAccum,
            pc.fuel
          );
          cs.footDistAccum = 0;
          cs.carDistAccum = 0;
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      audioEngine.stopEngineSound();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrientationChange);
      document.removeEventListener('fullscreenchange', onOrientationChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      builtWorldRef.current?.dispose();
      atmo.dispose();
      rig.dispose();
      carRigRef.current?.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#070b10] text-slate-100 p-6 text-center">
          <p className="font-display text-2xl font-semibold text-emerald-400">3D Graphics Context Interrupted</p>
          <p className="mt-2 max-w-md text-sm text-slate-300">
            WebGL lost its rendering context. Waiting for hardware recovery or reload the tab to resume.
          </p>
        </div>
      )}
    </div>
  );
};
