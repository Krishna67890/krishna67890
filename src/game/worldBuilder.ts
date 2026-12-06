import * as THREE from 'three';
import { WORLD_INTERACTABLES, getWorldConfig } from '../data/krishnaData';
import { NpcAppearanceConfig, WorldId, WorldInteractable } from '../types/game';
import { AnimatedNpcRig, createRealisticNpcMesh } from './playerModel';
import {
  applyWindSwayShader,
  createBuildingFacadePbr,
  createChalkboardTexture,
  createGroundTexture,
  createNoticeBoardTexture,
  createSignTexture,
  createTerracottaRoofTexture,
  createWhiteboardTexture,
  createWindowMullionTexture,
} from './proceduralMaterials';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  disabled?: boolean;
  doorId?: string;
}

export interface InteractableDoor {
  id: string;
  label: string;
  institutionId: string;
  worldX: number;
  worldZ: number;
  baseY: number;
  isOpen: boolean;
  currentAngle: number;
  openAngle: number;
  pivots: Array<{ mesh: THREE.Object3D; sign: 1 | -1 }>;
  collider: ColliderBox;
}

export interface SurfaceZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  getY: (x: number, z: number) => number;
}

export interface NpcPatrolActor {
  id: string;
  rig: AnimatedNpcRig;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  phase: number;
  interactRadius: number;
  isAmbient: boolean;
  displayName: string;
  roleTitle: string;
  isFriendly: boolean;
  hp: number;
  maxHp: number;
  combatState: 'calm' | 'sparring' | 'guarding' | 'staggered' | 'recovering' | 'alert';
  staggerTimer: number;
  recoveryTimer: number;
  attackCooldown: number;
  knockVx: number;
  knockVz: number;
  sidewalkPath?: Array<[number, number]>;
  pathProgress?: number;
  pathDir?: 1 | -1;
}

export interface BuiltWorld {
  worldGroup: THREE.Group;
  colliders: ColliderBox[];
  surfaceZones: SurfaceZone[];
  animatedObjects: Array<{ update: (elapsed: number, dt: number) => void }>;
  npcActors: NpcPatrolActor[];
  interactableMeshes: Map<string, THREE.Object3D>;
  voxelGroup: THREE.Group;
  dispose: () => void;
}

export function addCollider(colliders: ColliderBox[], cx: number, cz: number, w: number, d: number, topY = 4) {
  colliders.push({
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
    topY,
  });
}

function transformLocalXZ(ox: number, oz: number, lx: number, lz: number, rotY: number): [number, number] {
  if (Math.abs(rotY) < 0.0001) return [ox + lx, oz + lz];
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [ox + lx * c + lz * s, oz - lx * s + lz * c];
}

export function addRotatedCollider(
  colliders: ColliderBox[],
  ox: number,
  oz: number,
  lx: number,
  lz: number,
  lw: number,
  ld: number,
  rotY: number,
  topY = 4
) {
  const [wx, wz] = transformLocalXZ(ox, oz, lx, lz, rotY);
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));
  const ww = lw * c + ld * s;
  const wd = lw * s + ld * c;
  addCollider(colliders, wx, wz, ww, wd, topY);
}

export function addRotatedSurfaceZone(
  surfaceZones: SurfaceZone[],
  ox: number,
  oz: number,
  lx: number,
  lz: number,
  lw: number,
  ld: number,
  rotY: number,
  getYLocal: (localX: number, localZ: number) => number
) {
  const [wx, wz] = transformLocalXZ(ox, oz, lx, lz, rotY);
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const ww = lw * Math.abs(cosR) + ld * Math.abs(sinR);
  const wd = lw * Math.abs(sinR) + ld * Math.abs(cosR);
  surfaceZones.push({
    minX: wx - ww / 2,
    maxX: wx + ww / 2,
    minZ: wz - wd / 2,
    maxZ: wz + wd / 2,
    getY: (px, pz) => {
      const dx = px - ox;
      const dz = pz - oz;
      const localX = dx * cosR - dz * sinR;
      const localZ = dx * sinR + dz * cosR;
      return getYLocal(localX, localZ);
    },
  });
}

function addWalkableStairs(opts: {
  parent: THREE.Group;
  surfaceZones: SurfaceZone[];
  x: number;
  zStart: number;
  zEnd: number;
  width: number;
  yStart: number;
  yEnd: number;
  steps: number;
  stepColor?: number;
  withRailings?: boolean;
}) {
  const {
    parent,
    surfaceZones,
    x,
    zStart,
    zEnd,
    width,
    yStart,
    yEnd,
    steps,
    stepColor = 0x94a3b8,
    withRailings = true,
  } = opts;
  const mat = new THREE.MeshStandardMaterial({ color: stepColor, roughness: 0.72, metalness: 0.1 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });

  const minZ = Math.min(zStart, zEnd);
  const maxZ = Math.max(zStart, zEnd);
  const totalDepth = maxZ - minZ;
  const stepDepth = totalDepth / steps;
  const stepRise = (yEnd - yStart) / steps;

  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const sz = THREE.MathUtils.lerp(zStart, zEnd, t);
    const sh = yStart + (i + 1) * stepRise;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, sh, stepDepth + 0.04), mat);
    mesh.position.set(x, sh / 2, sz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  if (withRailings) {
    const slopeAngle = Math.atan2(yEnd - yStart, Math.abs(zEnd - zStart));
    const railLen = Math.hypot(yEnd - yStart, Math.abs(zEnd - zStart));
    const midZ = (zStart + zEnd) / 2;
    const midY = (yStart + yEnd) / 2 + 0.92;
    for (const side of [-1, 1]) {
      const rx = x + side * (width / 2 - 0.08);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, railLen), railMat);
      rail.position.set(rx, midY, midZ);
      rail.rotation.x = zEnd < zStart ? slopeAngle : -slopeAngle;
      parent.add(rail);

      for (const endT of [0.1, 0.5, 0.9]) {
        const pz = THREE.MathUtils.lerp(zStart, zEnd, endT);
        const py = THREE.MathUtils.lerp(yStart, yEnd, endT);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.92, 8), railMat);
        post.position.set(rx, py + 0.46, pz);
        parent.add(post);
      }
    }
  }

  surfaceZones.push({
    minX: x - width / 2,
    maxX: x + width / 2,
    minZ,
    maxZ,
    getY: (_px, pz) => {
      const progress = THREE.MathUtils.clamp((pz - zStart) / (zEnd - zStart), 0, 1);
      return THREE.MathUtils.lerp(yStart, yEnd, progress);
    },
  });
}

export function addParkingZone(
  worldGroup: THREE.Group,
  colliders: ColliderBox[],
  cx: number,
  cz: number,
  carColors: number[]
) {
  const padMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(14, 0.08, 9), padMat);
  pad.position.set(cx, 0.04, cz);
  pad.receiveShadow = true;
  worldGroup.add(pad);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  for (let i = -1; i <= 2; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 5.2), lineMat);
    line.position.set(cx - 5 + i * 3.4, 0.09, cz);
    worldGroup.add(line);
  }

  carColors.forEach((col, idx) => {
    const vx = cx - 3.3 + idx * 3.4;
    const car = new THREE.Group();
    car.position.set(vx, 0.08, cz);

    const bodyMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 3.7), bodyMat);
    chassis.position.y = 0.48;
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.55, 1.9), glassMat);
    cabin.position.set(0, 1.02, -0.15);
    car.add(chassis, cabin);

    for (const [wx, wz] of [
      [-0.86, 1.15],
      [0.86, 1.15],
      [-0.86, -1.15],
      [0.86, -1.15],
    ]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.3, wz);
      car.add(wheel);
    }

    worldGroup.add(car);
    addCollider(colliders, vx, cz, 2.0, 3.9, 1.8);
  });
}

export function addCampusNoticeBoard(
  worldGroup: THREE.Group,
  colliders: ColliderBox[],
  x: number,
  z: number,
  heading: string,
  lines: string[],
  accentHex: string
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.4 });
  for (const sx of [-1.45, 1.45]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.6, 10), frameMat);
    post.position.set(sx, 1.3, 0);
    post.castShadow = true;
    g.add(post);
  }
  const boardTex = createNoticeBoardTexture(heading, lines, accentHex);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 1.85, 0.14),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.4 })
  );
  board.position.set(0, 1.85, 0);
  board.castShadow = true;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.65), frameMat);
  canopy.position.set(0, 2.84, 0.12);
  g.add(board, canopy);
  worldGroup.add(g);
  addCollider(colliders, x, z, 3.2, 0.6, 2.8);
}

export function buildEnterableBuilding(opts: {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  doorWidth: number;
  facadeStyle:
    | 'stucco_ochre'
    | 'kkwagh_brick'
    | 'urban_concrete'
    | 'hal_plaster'
    | 'bcs_facade'
    | 'matoshri_stone';
  roofHex: number;
  trimHex: number;
  accentHex: string;
  signTitle: string;
  signSub: string;
  boardHeading: string;
  boardLine1: string;
  boardLine2: string;
  boardKind?: 'chalkboard' | 'whiteboard';
  anisotropy: number;
  colliders: ColliderBox[];
  surfaceZones: SurfaceZone[];
  withDesks?: boolean;
  withWalkableUpperLanding?: boolean;
  withReception?: boolean;
  withPorchSteps?: boolean;
  litWindows?: boolean;
  rotationY?: number;
  roofStyle?: 'flat' | 'terracotta_gable';
}): THREE.Group {
  const {
    x,
    z,
    w,
    d,
    h,
    doorWidth,
    facadeStyle,
    roofHex,
    trimHex,
    accentHex,
    signTitle,
    signSub,
    boardHeading,
    boardLine1,
    boardLine2,
    boardKind = 'chalkboard',
    anisotropy,
    colliders,
    surfaceZones,
    withDesks = true,
    withWalkableUpperLanding = false,
    withReception = false,
    withPorchSteps = false,
    litWindows = false,
    rotationY = 0,
    roofStyle = 'flat',
  } = opts;

  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotationY;

  const wallPbr = createBuildingFacadePbr(facadeStyle, anisotropy, 3, 2);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallPbr.map,
    bumpMap: wallPbr.bumpMap,
    bumpScale: 0.04,
    roughnessMap: wallPbr.roughnessMap,
    roughness: 0.85,
    metalness: 0.04,
  });

  const floorPbr = createBuildingFacadePbr('classroom_tile', anisotropy, 4, 3);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorPbr.map,
    bumpMap: floorPbr.bumpMap,
    bumpScale: 0.02,
    roughness: 0.6,
    metalness: 0.05,
  });

  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.5, metalness: 0.15 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.55, metalness: 0.22 });
  const winTex = createWindowMullionTexture(anisotropy, litWindows);
  const winMat = new THREE.MeshStandardMaterial({
    map: winTex,
    roughness: 0.18,
    metalness: 0.55,
    emissive: litWindows ? 0xfbbf24 : 0x0c4a6e,
    emissiveIntensity: litWindows ? 0.28 : 0.08,
  });

  const wallT = 0.42;
  const doorH = 3.2;
  const baseElevation = withPorchSteps ? 0.45 : 0;

  const interiorFloor = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.4, 0.14 + baseElevation, d + 0.4),
    floorMat
  );
  interiorFloor.position.set(0, (0.14 + baseElevation) / 2, 0);
  interiorFloor.receiveShadow = true;
  group.add(interiorFloor);

  const veranda = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.2, 0.14 + baseElevation, 3.2),
    trimMat
  );
  veranda.position.set(0, (0.14 + baseElevation) / 2, d / 2 + 1.6);
  veranda.receiveShadow = true;
  group.add(veranda);

  // Always register walkable interior floor + veranda surface zone so player never sinks
  addRotatedSurfaceZone(
    surfaceZones,
    x,
    z,
    0,
    1.6,
    w + 0.8,
    d + 3.4,
    rotationY,
    () => baseElevation + 0.08
  );

  if (withPorchSteps) {
    addWalkableStairs({
      parent: group,
      surfaceZones: [],
      x: 0,
      zStart: d / 2 + 4.9,
      zEnd: d / 2 + 3.2,
      width: doorWidth + 1.4,
      yStart: 0,
      yEnd: baseElevation + 0.08,
      steps: 3,
      stepColor: trimHex,
      withRailings: true,
    });
    const zStairStart = d / 2 + 4.9;
    const zStairEnd = d / 2 + 3.2;
    addRotatedSurfaceZone(
      surfaceZones,
      x,
      z,
      0,
      (zStairStart + zStairEnd) / 2,
      doorWidth + 1.4,
      Math.abs(zStairStart - zStairEnd),
      rotationY,
      (_lx, lz) => {
        const progress = THREE.MathUtils.clamp((lz - zStairStart) / (zStairEnd - zStairStart), 0, 1);
        return THREE.MathUtils.lerp(0, baseElevation + 0.08, progress);
      }
    );
  }

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), wallMat);
  backWall.position.set(0, h / 2, -d / 2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);
  addRotatedCollider(colliders, x, z, 0, -d / 2, w, wallT + 0.25, rotationY, h);

  // Left & Right walls
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
  leftWall.position.set(-w / 2, h / 2, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  group.add(leftWall);
  addRotatedCollider(colliders, x, z, -w / 2, 0, wallT + 0.25, d, rotationY, h);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
  rightWall.position.set(w / 2, h / 2, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);
  addRotatedCollider(colliders, x, z, w / 2, 0, wallT + 0.25, d, rotationY, h);

  // Front wall split around open doorway
  const sideW = (w - doorWidth) / 2;
  if (sideW > 0.2) {
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, wallT), wallMat);
    fLeft.position.set(-doorWidth / 2 - sideW / 2, h / 2, d / 2);
    fLeft.castShadow = true;
    fLeft.receiveShadow = true;
    group.add(fLeft);
    addRotatedCollider(
      colliders,
      x,
      z,
      -doorWidth / 2 - sideW / 2,
      d / 2,
      sideW,
      wallT + 0.25,
      rotationY,
      h
    );

    const fRight = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, wallT), wallMat);
    fRight.position.set(doorWidth / 2 + sideW / 2, h / 2, d / 2);
    fRight.castShadow = true;
    fRight.receiveShadow = true;
    group.add(fRight);
    addRotatedCollider(
      colliders,
      x,
      z,
      doorWidth / 2 + sideW / 2,
      d / 2,
      sideW,
      wallT + 0.25,
      rotationY,
      h
    );
  }

  const lintelH = h - doorH - baseElevation;
  if (lintelH > 0.2) {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorWidth, lintelH, wallT), wallMat);
    lintel.position.set(0, baseElevation + doorH + lintelH / 2, d / 2);
    lintel.castShadow = true;
    group.add(lintel);
  }

  // Door frame & swung-open doors
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.65 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, doorH, 0.52), frameMat);
    post.position.set(s * (doorWidth / 2), baseElevation + doorH / 2, d / 2);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.12, doorH - 0.1, 1.0), frameMat);
    leaf.position.set(s * (doorWidth / 2 - 0.08), baseElevation + doorH / 2, d / 2 - 0.55);
    group.add(post, leaf);
  }

  // Veranda pillars, roof slab, parapet & optional terracotta gable crown
  for (const px of [-w / 2 + 0.6, -doorWidth / 2 - 0.4, doorWidth / 2 + 0.4, w / 2 - 0.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, h, 12), trimMat);
    col.position.set(px, h / 2, d / 2 + 2.5);
    col.castShadow = true;
    group.add(col);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.55, d + 3.6), roofMat);
  roof.position.set(0, h + 0.28, 1.2);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  if (roofStyle === 'terracotta_gable') {
    const tileTex = createTerracottaRoofTexture(anisotropy, 6, 3);
    const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.72 });
    const slopeLen = d * 0.58;
    const slopeTilt = 0.34;
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.24, slopeLen), tileMat);
      slope.position.set(0, h + 0.55 + Math.sin(slopeTilt) * (slopeLen * 0.44), side * (d * 0.24));
      slope.rotation.x = side * slopeTilt;
      slope.castShadow = true;
      group.add(slope);
    }
  }

  const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.65, 0.35), trimMat);
  parapet.position.set(0, h + 0.85, d / 2 + 2.8);
  group.add(parapet);

  // Exterior multi-story windows with mullions & sills
  const floors = h > 7.5 ? 2 : 1;
  for (let f = 0; f < floors; f++) {
    const wy = f === 0 ? baseElevation + 2.1 : baseElevation + 5.4;
    const offsets = [-w * 0.34, w * 0.34];
    for (const wx of offsets) {
      if (Math.abs(wx) < doorWidth / 2 + 0.9 && f === 0) continue;
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.4, 0.14), winMat);
      win.position.set(wx, wy, d / 2 + 0.18);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.12, 0.28), trimMat);
      sill.position.set(wx, wy - 0.74, d / 2 + 0.2);
      group.add(win, sill);
    }
    if (floors === 2) {
      const centerWin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 0.14), winMat);
      centerWin.position.set(0, wy, d / 2 + 0.18);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.28), trimMat);
      sill.position.set(0, wy - 0.74, d / 2 + 0.2);
      group.add(centerWin, sill);
    }
  }

  // Interior ceiling light
  const lightBar = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.5, 0.08, 0.45),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffbeb, emissiveIntensity: 0.9 })
  );
  lightBar.position.set(0, baseElevation + 3.65, 0);
  group.add(lightBar);

  // Interior classroom chalkboard or whiteboard
  const boardTex =
    boardKind === 'whiteboard'
      ? createWhiteboardTexture(boardHeading, boardLine1, boardLine2)
      : createChalkboardTexture(boardHeading, boardLine1, boardLine2);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.85, 0.12),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.5 })
  );
  board.position.set(0, baseElevation + 2.2, -d / 2 + 0.3);
  group.add(board);

  // Classroom desks on sides (center aisle open)
  if (withDesks) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.65 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 });
    for (const side of [-1, 1]) {
      for (const rz of [-2.4, 0.2]) {
        const dx = side * (w * 0.29);
        const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.75), woodMat);
        top.position.set(dx, baseElevation + 0.78, rz);
        top.castShadow = true;
        const legs = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.74, 0.6), legMat);
        legs.position.set(dx, baseElevation + 0.37, rz);
        group.add(top, legs);
      }
    }
  }

  if (withReception) {
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.05, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.2 })
    );
    desk.position.set(-w * 0.32, baseElevation + 0.525, 1.5);
    group.add(desk);
  }

  if (withWalkableUpperLanding) {
    const stairX = w * 0.34;
    addWalkableStairs({
      parent: group,
      surfaceZones: [],
      x: stairX,
      zStart: 2.2,
      zEnd: -2.0,
      width: 1.9,
      yStart: baseElevation,
      yEnd: baseElevation + 2.1,
      steps: 8,
      stepColor: 0x64748b,
      withRailings: true,
    });
    addRotatedSurfaceZone(
      surfaceZones,
      x,
      z,
      stairX,
      0.1,
      1.9,
      4.2,
      rotationY,
      (_lx, lz) => {
        const progress = THREE.MathUtils.clamp((lz - 2.2) / (-2.0 - 2.2), 0, 1);
        return THREE.MathUtils.lerp(baseElevation, baseElevation + 2.1, progress);
      }
    );

    const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 3.0), trimMat);
    balcony.position.set(stairX, baseElevation + 2.0, -3.5);
    balcony.receiveShadow = true;
    group.add(balcony);
    addRotatedSurfaceZone(
      surfaceZones,
      x,
      z,
      stairX,
      -3.5,
      3.2,
      3.0,
      rotationY,
      () => baseElevation + 2.1
    );
  }

  // Prominent Institutional Signboard
  const signTex = createSignTexture(signTitle, signSub, '#0b1120', accentHex, '#f8fafc');
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(w * 0.86, 9.2), 1.75, 0.22),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 })
  );
  sign.position.set(0, h + 1.05, d / 2 + 2.95);
  group.add(sign);

  return group;
}

export function createStreetAndGate(opts: {
  worldGroup: THREE.Group;
  colliders: ColliderBox[];
  centerX?: number;
  roadZ: number;
  gateZ: number;
  width: number;
  gateTitle: string;
  gateSub: string;
  accentHex: string;
  wallHex: number;
  anisotropy: number;
  skipRoad?: boolean;
}) {
  const {
    worldGroup,
    colliders,
    centerX = 0,
    roadZ,
    gateZ,
    width,
    gateTitle,
    gateSub,
    accentHex,
    wallHex,
    anisotropy,
    skipRoad = false,
  } = opts;

  if (!skipRoad) {
    const asphaltTex = createGroundTexture('#1f2937', '#374151', 'asphalt', anisotropy, 6, 1);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 26, 8.4),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.84, metalness: 0.05 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(centerX, 0.03, roadZ);
    road.receiveShadow = true;
    worldGroup.add(road);

    const walkMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    for (const sz of [roadZ - 5.1, roadZ + 5.1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(width + 26, 0.14, 2.0), walkMat);
      sw.position.set(centerX, 0.07, sz);
      sw.receiveShadow = true;
      worldGroup.add(sw);
    }
  }
  // When skipRoad=true, roadNetwork.ts renders campus_wX_entry cleanly without z-fighting apron duplicates.

  const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.8 });
  const gateOpen = 10.4;
  const sideLen = (width - gateOpen) / 2;
  for (const s of [-1, 1]) {
    const cx = centerX + s * (gateOpen / 2 + sideLen / 2);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(sideLen, 2.1, 0.45), wallMat);
    seg.position.set(cx, 1.05, gateZ);
    seg.castShadow = true;
    seg.receiveShadow = true;
    worldGroup.add(seg);
    addCollider(colliders, cx, gateZ, sideLen, 0.65, 2.5);
  }

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
  for (const s of [-1, 1]) {
    const px = centerX + s * (gateOpen / 2);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.4, 0.9), pillarMat);
    p.position.set(px, 2.2, gateZ);
    p.castShadow = true;
    worldGroup.add(p);
    addCollider(colliders, px, gateZ, 1.0, 1.0, 4.4);
  }

  const signTex = createSignTexture(gateTitle, gateSub, '#0b1120', accentHex, '#f8fafc');
  const arch = new THREE.Mesh(
    new THREE.BoxGeometry(gateOpen + 1.4, 1.5, 0.45),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 })
  );
  arch.position.set(centerX, 4.65, gateZ);
  worldGroup.add(arch);
}

export function createInstancedTrees(
  worldGroup: THREE.Group,
  positions: Array<[number, number]>,
  foliageHex: number,
  colliders: ColliderBox[],
  windTimeUniform: { value: number }
) {
  if (positions.length === 0) return;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 3.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const crownGeo = new THREE.IcosahedronGeometry(1.55, 1);
  const crownMat = new THREE.MeshStandardMaterial({ color: foliageHex, roughness: 0.78 });
  applyWindSwayShader(crownMat, windTimeUniform, 0.065);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const crownsA = new THREE.InstancedMesh(crownGeo, crownMat, positions.length);
  const crownsB = new THREE.InstancedMesh(crownGeo, crownMat, positions.length);
  const crownsC = new THREE.InstancedMesh(crownGeo, crownMat, positions.length);
  trunks.castShadow = true;
  crownsA.castShadow = true;
  crownsB.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  positions.forEach(([tx, tz], i) => {
    const s = 0.88 + (i % 4) * 0.1;
    const rotY = (i * 1.37) % (Math.PI * 2);
    dummy.position.set(tx, 1.55 * s, tz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    // Lower wide canopy
    dummy.position.set(tx, 3.35 * s, tz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(s * 1.25, s * 0.85, s * 1.25);
    dummy.updateMatrix();
    crownsA.setMatrixAt(i, dummy.matrix);

    // Upper crown
    dummy.position.set(tx + Math.cos(rotY) * 0.45 * s, 4.45 * s, tz + Math.sin(rotY) * 0.45 * s);
    dummy.scale.set(s * 0.92, s * 0.88, s * 0.92);
    dummy.updateMatrix();
    crownsB.setMatrixAt(i, dummy.matrix);

    // Side organic lobe
    dummy.position.set(tx - Math.sin(rotY) * 0.7 * s, 3.7 * s, tz + Math.cos(rotY) * 0.7 * s);
    dummy.scale.set(s * 0.82, s * 0.76, s * 0.82);
    dummy.updateMatrix();
    crownsC.setMatrixAt(i, dummy.matrix);

    color.setHex(foliageHex).offsetHSL(0, 0, ((i % 3) - 1) * 0.05);
    crownsA.setColorAt(i, color);
    color.offsetHSL(0.01, 0, 0.04);
    crownsB.setColorAt(i, color);
    color.offsetHSL(-0.01, 0, -0.02);
    crownsC.setColorAt(i, color);
    addCollider(colliders, tx, tz, 0.85, 0.85, 4);
  });

  for (const im of [trunks, crownsA, crownsB, crownsC]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }
  worldGroup.add(trunks, crownsA, crownsB, crownsC);
}

export function createLodStreetLamps(worldGroup: THREE.Group, positions: Array<[number, number]>) {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 0.9 });

  for (const [lx, lz] of positions) {
    const lod = new THREE.LOD();
    lod.position.set(lx, 0, lz);

    const hi = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.4, 10), poleMat);
    pole.position.y = 2.2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.1), poleMat);
    arm.position.set(0.32, 4.35, 0);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), bulbMat);
    lantern.position.set(0.62, 4.22, 0);
    hi.add(pole, arm, lantern);

    const lo = new THREE.Group();
    const loPole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.4, 0.16), poleMat);
    loPole.position.y = 2.2;
    const loGlow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), bulbMat);
    loGlow.position.y = 4.35;
    lo.add(loPole, loGlow);

    lod.addLevel(hi, 0);
    lod.addLevel(lo, 45);
    worldGroup.add(lod);
  }
}

export function buildResidentialHouse(opts: {
  x: number;
  z: number;
  rotationY: number;
  wallHex: number;
  roofHex: number;
  accentHex: string;
  friendName: string;
  eraLabel: string;
  anisotropy: number;
  colliders: ColliderBox[];
  surfaceZones: SurfaceZone[];
}): THREE.Group {
  const { x, z, rotationY, wallHex, roofHex, accentHex, friendName, eraLabel, anisotropy, colliders, surfaceZones } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotationY;

  const w = 11;
  const d = 10;
  const h = 4.4;
  const doorW = 2.8;
  const wallT = 0.34;

  const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const tileTex = createTerracottaRoofTexture(anisotropy, 4, 2);
  const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, map: tileTex, roughness: 0.7 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });
  const winMat = new THREE.MeshStandardMaterial({
    map: createWindowMullionTexture(anisotropy, true),
    roughness: 0.2,
    metalness: 0.45,
    emissive: 0xfde68a,
    emissiveIntensity: 0.16,
  });

  // Floor & front veranda pad (walkable surface)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.16, d + 2.6), floorMat);
  floor.position.set(0, 0.08, 1.1);
  floor.receiveShadow = true;
  g.add(floor);
  addRotatedSurfaceZone(surfaceZones, x, z, 0, 1.1, w + 0.4, d + 2.6, rotationY, () => 0.16);

  // Back, left, right walls
  const backW = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), wallMat);
  backW.position.set(0, h / 2, -d / 2);
  backW.castShadow = true;
  backW.receiveShadow = true;
  g.add(backW);
  addRotatedCollider(colliders, x, z, 0, -d / 2, w, wallT + 0.2, rotationY, h);

  for (const sx of [-1, 1]) {
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
    sideW.position.set(sx * (w / 2), h / 2, 0);
    sideW.castShadow = true;
    sideW.receiveShadow = true;
    g.add(sideW);
    addRotatedCollider(colliders, x, z, sx * (w / 2), 0, wallT + 0.2, d, rotationY, h);
  }

  // Front wall split around doorway
  const frontSegW = (w - doorW) / 2;
  for (const sx of [-1, 1]) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, h, wallT), wallMat);
    seg.position.set(sx * (doorW / 2 + frontSegW / 2), h / 2, d / 2);
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
    addRotatedCollider(
      colliders,
      x,
      z,
      sx * (doorW / 2 + frontSegW / 2),
      d / 2,
      frontSegW,
      wallT + 0.2,
      rotationY,
      h
    );
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - 2.9, wallT), wallMat);
  lintel.position.set(0, 2.9 + (h - 2.9) / 2, d / 2);
  g.add(lintel);

  // Porch overhang & pitched terracotta roof
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 2.6), trimMat);
  porchRoof.position.set(0, 3.25, d / 2 + 1.25);
  porchRoof.castShadow = true;
  g.add(porchRoof);
  for (const px of [-2.2, 2.2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.15, 8), trimMat);
    col.position.set(px, 1.65, d / 2 + 2.3);
    g.add(col);
  }

  const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.28, d + 1.2), trimMat);
  slab.position.set(0, h + 0.14, 0);
  slab.castShadow = true;
  g.add(slab);

  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.22, d * 0.6), roofMat);
    slope.position.set(0, h + 1.05, side * (d * 0.25));
    slope.rotation.x = side * 0.36;
    slope.castShadow = true;
    g.add(slope);
  }

  // Front windows
  for (const wx of [-3.3, 3.3]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 0.14), winMat);
    win.position.set(wx, 2.1, d / 2 + 0.15);
    g.add(win);
  }

  // Interior furniture (sofa, table, study desk + monitor, bed, kitchen counter)
  const sofa = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 0.95), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 }));
  sofa.position.set(-3.2, 0.56, 1.4);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.78, 0.85), woodMat);
  desk.position.set(3.4, 0.55, -2.8);
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.08), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.35 }));
  monitor.position.set(3.4, 1.22, -3.0);
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.52, 2.6), woodMat);
  bedFrame.position.set(-3.4, 0.42, -3.0);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.24, 2.4), new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.8 }));
  mattress.position.set(-3.4, 0.72, -3.0);
  const ceilLight = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef3c7, emissiveIntensity: 0.9 }));
  ceilLight.position.set(0, h - 0.35, 0);
  g.add(sofa, desk, monitor, bedFrame, mattress, ceilLight);

  // Compound perimeter wall with wide front gate opening
  const compMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
  const lotW = 15;
  const lotD = 15;
  const backWallC = new THREE.Mesh(new THREE.BoxGeometry(lotW, 1.35, 0.3), compMat);
  backWallC.position.set(0, 0.675, -lotD / 2 - 0.5);
  g.add(backWallC);
  addRotatedCollider(colliders, x, z, 0, -lotD / 2 - 0.5, lotW, 0.45, rotationY, 1.5);
  for (const sx of [-1, 1]) {
    const sideC = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.35, lotD + 2.5), compMat);
    sideC.position.set(sx * (lotW / 2), 0.675, 0.8);
    g.add(sideC);
    addRotatedCollider(colliders, x, z, sx * (lotW / 2), 0.8, 0.45, lotD + 2.5, rotationY, 1.5);

    const frontC = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.35, 0.3), compMat);
    frontC.position.set(sx * 5.2, 0.675, lotD / 2 + 2.0);
    g.add(frontC);
    addRotatedCollider(colliders, x, z, sx * 5.2, lotD / 2 + 2.0, 4.4, 0.45, rotationY, 1.5);
  }

  // Nameplate over porch
  const signTex = createSignTexture(`${friendName}’s Home`, eraLabel, '#0b1120', accentHex, '#f8fafc');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.05, 0.16), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 3.85, d / 2 + 2.5);
  g.add(sign);

  return g;
}

export function buildServiceBuilding(opts: {
  kind: 'hospital' | 'police_station' | 'shop';
  x: number;
  z: number;
  rotationY?: number;
  title: string;
  subtitle: string;
  anisotropy: number;
  colliders: ColliderBox[];
  surfaceZones: SurfaceZone[];
}): THREE.Group {
  const { kind, x, z, rotationY = 0, title, subtitle, anisotropy, colliders, surfaceZones } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotationY;

  const isHosp = kind === 'hospital';
  const isPolice = kind === 'police_station';
  const w = isHosp ? 18 : isPolice ? 16 : 14;
  const d = isHosp ? 14 : isPolice ? 12 : 10;
  const h = isHosp ? 6.8 : isPolice ? 6.2 : 5.0;
  const doorW = isHosp ? 4.2 : 3.4;

  const wallHex = isHosp ? 0xf8fafc : isPolice ? 0xe2e8f0 : 0xfef3c7;
  const trimHex = isHosp ? 0x0d9488 : isPolice ? 0x1d4ed8 : 0xd97706;
  const accentHex = isHosp ? '#ef4444' : isPolice ? '#3b82f6' : '#f59e0b';

  const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.45, metalness: 0.2 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });
  const winMat = new THREE.MeshStandardMaterial({
    map: createWindowMullionTexture(anisotropy, true),
    roughness: 0.2,
    metalness: 0.5,
  });

  // Floor & front apron
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.16, d + 4.0), floorMat);
  floor.position.set(0, 0.08, 1.8);
  floor.receiveShadow = true;
  g.add(floor);
  addRotatedSurfaceZone(surfaceZones, x, z, 0, 1.8, w + 0.6, d + 4.0, rotationY, () => 0.16);

  // Perimeter walls with open wide doorway
  const backW = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.38), wallMat);
  backW.position.set(0, h / 2, -d / 2);
  backW.castShadow = true;
  g.add(backW);
  addRotatedCollider(colliders, x, z, 0, -d / 2, w, 0.6, rotationY, h);

  for (const sx of [-1, 1]) {
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.38, h, d), wallMat);
    sideW.position.set(sx * (w / 2), h / 2, 0);
    sideW.castShadow = true;
    g.add(sideW);
    addRotatedCollider(colliders, x, z, sx * (w / 2), 0, 0.6, d, rotationY, h);
  }

  const segW = (w - doorW) / 2;
  for (const sx of [-1, 1]) {
    const fSeg = new THREE.Mesh(new THREE.BoxGeometry(segW, h, 0.38), wallMat);
    fSeg.position.set(sx * (doorW / 2 + segW / 2), h / 2, d / 2);
    fSeg.castShadow = true;
    g.add(fSeg);
    addRotatedCollider(colliders, x, z, sx * (doorW / 2 + segW / 2), d / 2, segW, 0.6, rotationY, h);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - 3.3, 0.38), wallMat);
  lintel.position.set(0, 3.3 + (h - 3.3) / 2, d / 2);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 0.45, d + 1.0), trimMat);
  roof.position.set(0, h + 0.22, 0);
  roof.castShadow = true;
  const portico = new THREE.Mesh(new THREE.BoxGeometry(doorW + 3.2, 0.28, 3.6), trimMat);
  portico.position.set(0, 3.6, d / 2 + 1.8);
  portico.castShadow = true;
  g.add(lintel, roof, portico);

  for (const px of [-(doorW / 2 + 1.2), doorW / 2 + 1.2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.55, 10), wallMat);
    col.position.set(px, 1.78, d / 2 + 3.2);
    g.add(col);
  }

  for (const wx of [-w * 0.34, w * 0.34]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.5, 0.14), winMat);
    win.position.set(wx, 2.2, d / 2 + 0.18);
    g.add(win);
  }

  // Interior counter & props
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 1.0), trimMat);
  counter.position.set(0, 0.6, -1.6);
  g.add(counter);

  if (isHosp) {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.85 });
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.85, 0.24), redMat);
    vBar.position.set(0, h + 1.35, d / 2 + 0.25);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 0.24), redMat);
    hBar.position.set(0, h + 1.35, d / 2 + 0.25);
    g.add(vBar, hBar);

    // Emergency triage beds inside hospital lobby
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.7 });
    for (const bx of [-5.2, 5.2]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 1.1), wallMat);
      frame.position.set(bx, 0.4, -2.8);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.18, 0.98), bedMat);
      sheet.position.set(bx, 0.72, -2.8);
      g.add(frame, sheet);
    }
  }

  const signTex = createSignTexture(title, subtitle, '#0b1120', accentHex, '#f8fafc');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.82, 9.5), 1.35, 0.2), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 4.45, d / 2 + 3.3);
  g.add(sign);

  return g;
}

export function buildPoliceStationBuilding(opts: {
  x: number;
  z: number;
  rotationY?: number;
  title: string;
  subtitle: string;
  anisotropy: number;
  colliders: ColliderBox[];
  surfaceZones: SurfaceZone[];
  animatedObjects: Array<{ update: (elapsed: number, dt: number) => void }>;
}): THREE.Group {
  const { x, z, rotationY = 0, title, subtitle, anisotropy, colliders, surfaceZones, animatedObjects } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotationY;

  const w = 17;
  const d = 12;
  const h = 6.6;
  const doorW = 3.8;

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.68 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42, metalness: 0.25 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.72 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.62 });
  const winMat = new THREE.MeshStandardMaterial({
    map: createWindowMullionTexture(anisotropy, true),
    roughness: 0.18,
    metalness: 0.55,
  });

  // Stepped civic forecourt & walkable lobby pad
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 5.6, 0.22, d + 5.2), floorMat);
  plinth.position.set(1.6, 0.11, 2.0);
  plinth.receiveShadow = true;
  g.add(plinth);
  addRotatedSurfaceZone(surfaceZones, x, z, 1.6, 2.0, w + 5.6, d + 5.2, rotationY, () => 0.22);

  // Back, side, and split front walls around wide entrance
  const backW = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), wallMat);
  backW.position.set(0, h / 2 + 0.15, -d / 2);
  backW.castShadow = true;
  g.add(backW);
  addRotatedCollider(colliders, x, z, 0, -d / 2, w, 0.65, rotationY, h);

  for (const sx of [-1, 1]) {
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.4, h, d), wallMat);
    sideW.position.set(sx * (w / 2), h / 2 + 0.15, 0);
    sideW.castShadow = true;
    g.add(sideW);
    addRotatedCollider(colliders, x, z, sx * (w / 2), 0, 0.65, d, rotationY, h);
  }

  const segW = (w - doorW) / 2;
  for (const sx of [-1, 1]) {
    const fSeg = new THREE.Mesh(new THREE.BoxGeometry(segW, h, 0.4), wallMat);
    fSeg.position.set(sx * (doorW / 2 + segW / 2), h / 2 + 0.15, d / 2);
    fSeg.castShadow = true;
    g.add(fSeg);
    addRotatedCollider(colliders, x, z, sx * (doorW / 2 + segW / 2), d / 2, segW, 0.65, rotationY, h);

    // Blue police band & upper/lower windows
    const band = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.1, 0.52, 0.44), navyMat);
    band.position.set(sx * (doorW / 2 + segW / 2), 3.6, d / 2);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.65, 0.16), winMat);
    win.position.set(sx * (w * 0.34), 2.1, d / 2 + 0.18);
    g.add(band, win);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - 3.4, 0.4), wallMat);
  lintel.position.set(0, 3.4 + (h - 3.4) / 2, d / 2);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.55, d + 1.2), navyMat);
  roof.position.set(0, h + 0.42, 0);
  roof.castShadow = true;
  const portico = new THREE.Mesh(new THREE.BoxGeometry(doorW + 3.4, 0.34, 3.8), navyMat);
  portico.position.set(0, 3.7, d / 2 + 1.9);
  portico.castShadow = true;
  g.add(lintel, roof, portico);

  for (const px of [-(doorW / 2 + 1.3), doorW / 2 + 1.3]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 3.6, 10), wallMat);
    col.position.set(px, 1.85, d / 2 + 3.4);
    g.add(col);
  }

  // Side Patrol Carport Canopy
  const carportRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 7.6), trimMat);
  carportRoof.position.set(w / 2 + 2.8, 3.35, 0.4);
  carportRoof.castShadow = true;
  g.add(carportRoof);
  for (const pz of [-3.0, 3.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 8), trimMat);
    post.position.set(w / 2 + 5.1, 1.7, pz);
    g.add(post);
  }

  // Flagpole & Gold Crest
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 8), trimMat);
  pole.position.set(-w / 2 + 1.5, h + 2.3, d / 2 - 0.6);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.05), navyMat);
  flag.position.set(-w / 2 + 2.2, h + 3.85, d / 2 - 0.6);
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), goldMat);
  crest.position.set(0, h + 1.35, d / 2 + 0.15);
  g.add(pole, flag, crest);

  // Animated Red & Blue Rooftop Beacons
  const redBeaconMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.0 });
  const blueBeaconMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.3 });
  const beaconL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 10), redBeaconMat);
  beaconL.position.set(-2.2, h + 0.9, d / 2 + 0.15);
  const beaconR = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 10), blueBeaconMat);
  beaconR.position.set(2.2, h + 0.9, d / 2 + 0.15);
  g.add(beaconL, beaconR);

  animatedObjects.push({
    update: (elapsed) => {
      const flash = Math.sin(elapsed * 9.0) > 0;
      redBeaconMat.emissiveIntensity = flash ? 2.6 : 0.2;
      blueBeaconMat.emissiveIntensity = flash ? 0.2 : 2.6;
    },
  });

  // Interior Dispatch Desk & Monitors
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.05, 1.1), navyMat);
  desk.position.set(0, 0.7, -1.8);
  const dispatchWall = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.3, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.45 })
  );
  dispatchWall.position.set(0, 2.3, -d / 2 + 0.35);
  g.add(desk, dispatchWall);

  // Front Police Barriers & Cones
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
  for (const cx of [-5.8, 5.8]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 10), coneMat);
    cone.position.set(cx, 0.54, d / 2 + 3.6);
    g.add(cone);
  }

  const headerTex = createSignTexture('NASHIK CITY POLICE', '24x7 LAW & TRAFFIC HELPDESK', '#0f172a', '#3b82f6', '#facc15');
  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.25, 0.24), new THREE.MeshBasicMaterial({ map: headerTex }));
  roofHeader.position.set(0, h + 1.3, d / 2 + 0.55);
  const signTex = createSignTexture(title, subtitle, '#0b1120', '#3b82f6', '#f8fafc');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.25, 0.2), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 4.45, d / 2 + 3.6);
  g.add(roofHeader, sign);

  return g;
}

export function buildGarageBuilding(opts: {
  x: number;
  z: number;
  rotationY?: number;
  title: string;
  subtitle: string;
  colliders: ColliderBox[];
  surfaceZones: SurfaceZone[];
}): THREE.Group {
  const { x, z, rotationY = 0, title, subtitle, colliders, surfaceZones } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotationY;

  const w = 18;
  const d = 12;
  const h = 5.8;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.78 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4, metalness: 0.2 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.48, metalness: 0.65 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x3f4956, roughness: 0.85 });
  const liftMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.38, metalness: 0.5 });

  // Workshop Concrete Slab & Service Forecourt Apron
  const apron = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.16, d + 6.5), floorMat);
  apron.position.set(0, 0.08, 2.8);
  apron.receiveShadow = true;
  g.add(apron);
  addRotatedSurfaceZone(surfaceZones, x, z, 0, 2.8, w + 1.4, d + 6.5, rotationY, () => 0.16);

  // Back & Side Walls
  const backW = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.42), concreteMat);
  backW.position.set(0, h / 2, -d / 2);
  backW.castShadow = true;
  g.add(backW);
  addRotatedCollider(colliders, x, z, 0, -d / 2, w, 0.65, rotationY, h);

  for (const sx of [-1, 1]) {
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.42, h, d), concreteMat);
    sideW.position.set(sx * (w / 2), h / 2, 0);
    sideW.castShadow = true;
    g.add(sideW);
    addRotatedCollider(colliders, x, z, sx * (w / 2), 0, 0.65, d, rotationY, h);
  }

  // Front Structural Pillars creating 2 Wide Service Bays (Bay 1 Open, Bay 2 Half-Shuttered)
  for (const px of [-w / 2 + 0.6, 0, w / 2 - 0.6]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 0.55), steelMat);
    col.position.set(px, h / 2, d / 2);
    col.castShadow = true;
    g.add(col);
    addRotatedCollider(colliders, x, z, px, d / 2, 1.2, 0.7, rotationY, h);
  }
  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 1.5, 0.6), accentMat);
  frontHeader.position.set(0, h - 0.5, d / 2);
  frontHeader.castShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.42, d + 1.4), steelMat);
  roof.position.set(0, h + 0.21, 0);
  roof.castShadow = true;
  const halfShutter = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.85, 0.16), shutterMat);
  halfShutter.position.set(4.3, 4.1, d / 2);
  g.add(frontHeader, roof, halfShutter);

  // Bay 1: 2-Post Hydraulic Car Lift + Hoisted Chassis Silhouette
  for (const lx of [-6.4, -2.2]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.36), liftMat);
    post.position.set(lx, 1.9, -0.4);
    post.castShadow = true;
    g.add(post);
  }
  const liftBridge = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.18, 0.28), liftMat);
  liftBridge.position.set(-4.3, 3.8, -0.4);
  const hoistArms = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 3.4), steelMat);
  hoistArms.position.set(-4.3, 1.65, -0.4);
  const liftedCarBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.82, 0.55, 4.1),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25, metalness: 0.65 })
  );
  liftedCarBody.position.set(-4.3, 2.02, -0.4);
  const liftedCarCab = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.45, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.7 })
  );
  liftedCarCab.position.set(-4.3, 2.48, -0.55);
  g.add(liftBridge, hoistArms, liftedCarBody, liftedCarCab);

  // Interior Workbench, Red Tool Chest, Air Compressor, Oil Drums & Tire Stack
  const bench = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.95, 0.9), steelMat);
  bench.position.set(4.2, 0.55, -d / 2 + 0.8);
  const toolChest = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.2, 0.75),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.4 })
  );
  toolChest.position.set(7.4, 0.68, -d / 2 + 0.85);
  const compressor = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.15, 12), liftMat);
  compressor.rotation.z = Math.PI / 2;
  compressor.position.set(7.5, 0.52, -2.5);
  g.add(bench, toolChest, compressor);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  for (let t = 0; t < 3; t++) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), tireMat);
    tire.position.set(-7.6, 0.28 + t * 0.28, -d / 2 + 1.1);
    g.add(tire);
  }
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5, metalness: 0.4 });
  for (const dz of [-1.8, -0.7]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 12), drumMat);
    drum.position.set(7.6, 0.6, dz);
    g.add(drum);
  }

  // Yellow & Black Hazard Bollards outside Workshop Bays
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  for (const bx of [-8.2, 0, 8.2]) {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.9, 10), bollardMat);
    bol.position.set(bx, 0.52, d / 2 + 2.2);
    g.add(bol);
  }

  const signTex = createSignTexture(title, subtitle, '#0b1120', '#f97316', '#f8fafc');
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.35, 0.22), new THREE.MeshBasicMaterial({ map: signTex }));
  fascia.position.set(0, h + 0.45, d / 2 + 0.42);
  g.add(fascia);

  return g;
}

export function buildBusStopShelter(opts: {
  x: number;
  z: number;
  label: string;
  colliders: ColliderBox[];
}): THREE.Group {
  const { x, z, label, colliders } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.4, roughness: 0.1 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 2.8), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 }));
  pad.position.y = 0.07;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 2.4), roofMat);
  roof.position.set(0, 2.95, 0);
  roof.castShadow = true;
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 0.08), glassMat);
  backPanel.position.set(0, 1.5, -0.95);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.48, 0.55), steelMat);
  bench.position.set(0, 0.34, -0.45);
  g.add(pad, roof, backPanel, bench);

  for (const px of [-2.8, 2.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.95, 8), steelMat);
    post.position.set(px, 1.48, -0.9);
    g.add(post);
  }

  const signTex = createSignTexture(label, 'CITILINC CITY BUS & AUTO STAND · PRESS E', '#082f49', '#38bdf8', '#f8fafc');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 0.14), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 3.45, 0.95);
  g.add(sign);
  addCollider(colliders, x, z - 0.9, 5.8, 0.45, 3.0);

  return g;
}

export function buildConstructionSite(opts: {
  x: number;
  z: number;
  w: number;
  d: number;
  colliders: ColliderBox[];
}): THREE.Group {
  const { x, z, w, d, colliders } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x786552, roughness: 0.96 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.5 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), dirtMat);
  pad.position.y = 0.05;
  pad.receiveShadow = true;
  g.add(pad);

  // Unfinished steel frame
  for (const sx of [-4, 0, 4]) {
    for (const sz of [-3, 3]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.4, 0.35), steelMat);
      col.position.set(sx, 2.7, sz);
      col.castShadow = true;
      g.add(col);
    }
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.38, 7.0), steelMat);
  beam.position.set(0, 4.9, 0);
  g.add(beam);
  addCollider(colliders, x, z, 9.6, 7.4, 5.4);

  // Orange hazard cones around perimeter
  for (const [cx, cz] of [
    [-w / 2 + 1, -d / 2 + 1],
    [w / 2 - 1, -d / 2 + 1],
    [-w / 2 + 1, d / 2 - 1],
    [w / 2 - 1, d / 2 - 1],
  ]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 10), coneMat);
    cone.position.set(cx, 0.36, cz);
    g.add(cone);
  }

  const signTex = createSignTexture('ROADWORKS & CIVIC EXPANSION', 'DRIVE CAREFULLY · NASHIK INFRASTRUCTURE', '#1e293b', '#facc15', '#fef08a');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.1, 0.2), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 2.2, d / 2 - 0.5);
  g.add(sign);

  return g;
}

export function createTerminalMesh(colorHex: string, label: string, sub: string): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.7 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.35,
  });

  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 0.8), baseMat);
  desk.position.y = 0.475;
  desk.castShadow = true;
  g.add(desk);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 8, 24), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.96;
  g.add(ring);

  const screenTex = createSignTexture(label, sub, '#060c14', colorHex, '#e2e8f0');
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.0, 0.1),
    new THREE.MeshStandardMaterial({ map: screenTex, emissive: 0x0f172a, roughness: 0.25 })
  );
  screen.position.y = 1.75;
  screen.castShadow = true;
  g.add(screen);

  return g;
}

function createPortalArch(colorHex: string, label: string, sub: string): { group: THREE.Group; ring: THREE.Mesh } {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.75 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.85,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 2.2), frameMat);
  base.position.y = 0.14;
  g.add(base);

  for (const sx of [-2.2, 2.2]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.5, 0.85), frameMat);
    pillar.position.set(sx, 2.35, 0);
    g.add(pillar);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.55, 0.95), frameMat);
  lintel.position.set(0, 4.75, 0);
  g.add(lintel);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.09, 12, 36), glowMat);
  ring.position.set(0, 2.45, 0);
  g.add(ring);

  const core = new THREE.Mesh(
    new THREE.CircleGeometry(1.36, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  core.position.set(0, 2.45, 0);
  g.add(core);

  const signTex = createSignTexture(label, sub, '#060c14', colorHex, '#f8fafc');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.3), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 5.7, 0);
  g.add(sign);

  return { group: g, ring };
}

export function addAmbientStudents(
  worldGroup: THREE.Group,
  npcActors: NpcPatrolActor[],
  spots: Array<{
    id: string;
    x: number;
    z: number;
    appearance: NpcAppearanceConfig;
    radius: number;
    displayName?: string;
    roleTitle?: string;
    sidewalkPath?: Array<[number, number]>;
  }>
) {
  spots.forEach((s, idx) => {
    const rig = createRealisticNpcMesh(s.appearance, '#94a3b8', false);
    rig.group.position.set(s.x, 0, s.z);
    worldGroup.add(rig.group);
    npcActors.push({
      id: s.id,
      rig,
      homeX: s.x,
      homeZ: s.z,
      patrolRadius: s.radius,
      phase: idx * 1.9,
      interactRadius: 0,
      isAmbient: true,
      displayName: s.displayName ?? (s.appearance.role === 'citizen' ? 'Nashik Citizen' : 'Campus Student'),
      roleTitle: s.roleTitle ?? (s.appearance.role === 'citizen' ? 'Pedestrian' : 'Student'),
      isFriendly: false,
      hp: 100,
      maxHp: 100,
      combatState: 'calm',
      staggerTimer: 0,
      recoveryTimer: 0,
      attackCooldown: 0,
      knockVx: 0,
      knockVz: 0,
      sidewalkPath: s.sidewalkPath,
      pathProgress: (idx * 0.23) % 1,
      pathDir: idx % 2 === 0 ? 1 : -1,
    });
  });
}

export function buildWorldScene(
  worldId: WorldId,
  anisotropy: number,
  collectedMemories: string[],
  unlockedAchievements: string[],
  builtBlocks: Array<[number, number, number, string]>
): BuiltWorld {
  const config = getWorldConfig(worldId);
  const worldGroup = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const surfaceZones: SurfaceZone[] = [];
  const animatedObjects: Array<{ update: (elapsed: number, dt: number) => void }> = [];
  const npcActors: NpcPatrolActor[] = [];
  const interactableMeshes = new Map<string, THREE.Object3D>();
  const voxelGroup = new THREE.Group();
  worldGroup.add(voxelGroup);

  const windTimeUniform = { value: 0 };
  animatedObjects.push({
    update: (elapsed) => {
      windTimeUniform.value = elapsed;
    },
  });

  const groundTex = createGroundTexture(
    config.groundColor,
    worldId === 3 ? '#64748b' : '#3a5735',
    worldId === 3 ? 'pavement' : 'grass',
    anisotropy,
    24,
    24
  );
  const terrain = new THREE.Mesh(
    new THREE.PlaneGeometry(config.boundsWidth * 3.0, config.boundsDepth * 3.0),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.9, metalness: 0.02 })
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  worldGroup.add(terrain);

  const paverTex = createGroundTexture('#94a3b8', '#64748b', 'campus_pavers', anisotropy, 6, 16);
  const walkway = new THREE.Mesh(
    new THREE.PlaneGeometry(10, config.boundsDepth * 0.78),
    new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  walkway.rotation.x = -Math.PI / 2;
  walkway.position.set(0, 0.02, -4);
  walkway.receiveShadow = true;
  worldGroup.add(walkway);

  // =========================================================================
  // WORLD 1: HOLY FLOWER ENGLISH MEDIUM SCHOOL (Jail Road, Nashik Road)
  // =========================================================================
  if (worldId === 1) {
    createStreetAndGate({
      worldGroup,
      colliders,
      roadZ: 26,
      gateZ: 18.5,
      width: 68,
      gateTitle: 'HOLY FLOWER ENGLISH MEDIUM SCHOOL',
      gateSub: 'Jail Road · Lokhande Mala · Nashik Road · Nursery – 3rd Std',
      accentHex: '#f59e0b',
      wallHex: 0xfde68a,
      anisotropy,
    });

    const school = buildEnterableBuilding({
      x: -4,
      z: -4,
      w: 18,
      d: 12,
      h: 7.4,
      doorWidth: 3.8,
      facadeStyle: 'stucco_ochre',
      roofHex: 0xb45309,
      trimHex: 0xfef3c7,
      accentHex: '#f59e0b',
      signTitle: 'Holy Flower English Medium School',
      signSub: 'Primary Wing · Nursery to 3rd Standard',
      boardHeading: 'HOLY FLOWER SCHOOL',
      boardLine1: 'Jail Road · Shriram Nagar · Nashik Road',
      boardLine2: 'Nursery – 3rd Std · Friend: Praful Rawale',
      boardKind: 'chalkboard',
      anisotropy,
      colliders,
      surfaceZones,
      withDesks: true,
    });
    worldGroup.add(school);

    // Residential Jail Road houses
    for (const [hx, hz, col] of [
      [-23, 34, 0xfed7aa],
      [23, 34, 0xe2e8f0],
      [-24, -12, 0xfde68a],
    ] as Array<[number, number, number]>) {
      const house = new THREE.Mesh(
        new THREE.BoxGeometry(9, 4.6, 8),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 })
      );
      house.position.set(hx, 2.3, hz);
      house.castShadow = true;
      house.receiveShadow = true;
      worldGroup.add(house);
      addCollider(colliders, hx, hz, 9, 8, 5);
    }

    // Playground around (15, 0, -14)
    const playgroundPad = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.95 })
    );
    playgroundPad.position.set(15, 0.05, -14);
    playgroundPad.receiveShadow = true;
    worldGroup.add(playgroundPad);

    const swingMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5, metalness: 0.35 });
    const swingTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.14), swingMat);
    swingTop.position.set(19, 3.0, -18);
    worldGroup.add(swingTop);
    for (const sx of [17, 21]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.1, 8), swingMat);
      post.position.set(sx, 1.55, -18);
      worldGroup.add(post);
    }

    createLodStreetLamps(worldGroup, [[-10, 21], [10, 21], [-10, 9], [10, 9]]);
    createInstancedTrees(
      worldGroup,
      [[-28, 12], [-28, -2], [27, 12], [27, -2], [-18, -22], [18, -25], [-12, 21], [12, 21]],
      0x2e7d32,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(worldGroup, npcActors, [
      { id: 'amb_w1_1', x: -11, z: 10, radius: 3.2, appearance: { shirtColor: '#f8fafc', pantsColor: '#1e293b', hairStyle: 'classic', hasBackpack: true } },
      { id: 'amb_w1_2', x: 11, z: -6, radius: 2.8, appearance: { shirtColor: '#fef3c7', pantsColor: '#334155', hairStyle: 'parted', hasBackpack: true } },
    ]);

    // =========================================================================
    // WORLD 2: K.K. WAGH ENGLISH MEDIUM SCHOOL (Wadala Shivar, DGP Nagar-1)
    // =========================================================================
  } else if (worldId === 2) {
    createStreetAndGate({
      worldGroup,
      colliders,
      roadZ: 27,
      gateZ: 20,
      width: 74,
      gateTitle: 'K.K. WAGH ENGLISH MEDIUM SCHOOL',
      gateSub: 'Survey No. 21/2/1 · Wadala Shivar · DGP Nagar-1 · Class 10: 61%',
      accentHex: '#38bdf8',
      wallHex: 0xcbd5e1,
      anisotropy,
    });

    const kkwaghMain = buildEnterableBuilding({
      x: -5,
      z: -4,
      w: 20,
      d: 12,
      h: 8.6,
      doorWidth: 4.0,
      facadeStyle: 'kkwagh_brick',
      roofHex: 0x1e3a8a,
      trimHex: 0xe2e8f0,
      accentHex: '#38bdf8',
      signTitle: 'K.K. Wagh English Medium School',
      signSub: '4th – 10th Standard · Class 10: 61% · Post-10th HTML & CSS',
      boardHeading: 'CLASS 10 (61%) → FIRST CODE',
      boardLine1: 'Wadala Shivar · Malhar Gund & Tejas Gholap',
      boardLine2: 'After 10th: Started HTML & CSS Web Dev',
      boardKind: 'chalkboard',
      anisotropy,
      colliders,
      surfaceZones,
      withDesks: true,
      withPorchSteps: true,
    });
    worldGroup.add(kkwaghMain);

    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.08, 18),
      new THREE.MeshStandardMaterial({ color: 0x3b7a47, roughness: 0.88 })
    );
    pitch.position.set(16, 0.04, -12);
    pitch.receiveShadow = true;
    worldGroup.add(pitch);

    for (const [bx, bz] of [
      [-26, 35],
      [26, 35],
      [-29, -15],
    ]) {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(10, 8.5, 9),
        new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.78 })
      );
      b.position.set(bx, 4.25, bz);
      b.castShadow = true;
      worldGroup.add(b);
      addCollider(colliders, bx, bz, 10, 9, 9);
    }

    createLodStreetLamps(worldGroup, [[-12, 22], [12, 22], [12, -2]]);
    createInstancedTrees(
      worldGroup,
      [[-28, 14], [-28, 0], [29, 14], [29, -2], [-20, -24], [20, -26], [-11, 22], [11, 22]],
      0x15803d,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(worldGroup, npcActors, [
      { id: 'amb_w2_1', x: -13, z: 12, radius: 3.0, appearance: { shirtColor: '#bae6fd', pantsColor: '#1e293b', hairStyle: 'textured', hasBackpack: true } },
      { id: 'amb_w2_2', x: 14, z: -2, radius: 3.4, appearance: { shirtColor: '#e0f2fe', pantsColor: '#0f172a', hairStyle: 'classic', glasses: true } },
    ]);

    // =========================================================================
    // WORLD 3: SPECTRUM CLASSES (11th Std 75%)
    // =========================================================================
  } else if (worldId === 3) {
    createStreetAndGate({
      worldGroup,
      colliders,
      roadZ: 25,
      gateZ: 18,
      width: 68,
      gateTitle: 'SPECTRUM CLASSES',
      gateSub: '11th Standard (75%) · Coaching Institute · Confirm Branch in Map [M]',
      accentHex: '#38bdf8',
      wallHex: 0x64748b,
      anisotropy,
    });

    const spectrumBuilding = buildEnterableBuilding({
      x: 0,
      z: -4,
      w: 18,
      d: 12,
      h: 9.8,
      doorWidth: 4.2,
      facadeStyle: 'urban_concrete',
      roofHex: 0x0f172a,
      trimHex: 0x94a3b8,
      accentHex: '#38bdf8',
      signTitle: 'Spectrum Classes',
      signSub: '11th Std: 75% · Reception, Classrooms & Upper Gallery',
      boardHeading: '11TH STD (75%) · FOUNDATIONS',
      boardLine1: 'Physics · Maths · JavaScript Curiosity',
      boardLine2: 'Walkable Stairs → 2nd Floor Gallery',
      boardKind: 'whiteboard',
      anisotropy,
      colliders,
      surfaceZones,
      withDesks: true,
      withReception: true,
      withWalkableUpperLanding: true,
      litWindows: true,
    });
    worldGroup.add(spectrumBuilding);

    for (const [sx, sz, title, sub] of [
      [-22, 2, 'Nashik Stationery & Xerox', '11th Notes & Lab Prints'],
      [22, 2, 'Cafe & Tech Books', 'JavaScript References'],
    ] as Array<[number, number, string, string]>) {
      const shop = new THREE.Mesh(
        new THREE.BoxGeometry(9, 4.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 })
      );
      shop.position.set(sx, 2.2, sz);
      shop.castShadow = true;
      worldGroup.add(shop);
      addCollider(colliders, sx, sz, 9, 8, 5);

      const sTex = createSignTexture(title, sub, '#0f172a', '#f59e0b', '#f8fafc');
      const sSign = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.2, 0.2), new THREE.MeshBasicMaterial({ map: sTex }));
      sSign.position.set(sx, 3.8, sz + 4.1);
      worldGroup.add(sSign);
    }

    createLodStreetLamps(worldGroup, [[-11, 20], [11, 20], [-11, 8], [11, 8]]);
    createInstancedTrees(
      worldGroup,
      [[-27, 14], [27, 14], [-25, -18], [26, -18], [-11, 21], [11, 21]],
      0x166534,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(worldGroup, npcActors, [
      { id: 'amb_w3_1', x: -12, z: 7, radius: 2.5, appearance: { shirtColor: '#f1f5f9', pantsColor: '#334155', hairStyle: 'parted', hasBackpack: true } },
    ]);

    // =========================================================================
    // WORLD 4: HAL OZAR COLLEGE (G.E.S. H.A.L. High School & Junior College)
    // =========================================================================
  } else if (worldId === 4) {
    createStreetAndGate({
      worldGroup,
      colliders,
      roadZ: 28,
      gateZ: 20,
      width: 74,
      gateTitle: 'HAL OZAR JUNIOR COLLEGE',
      gateSub: 'Ozar Township · 12th Std: 57% · CET Prep · Aniket Kardile & Keshav',
      accentHex: '#f97316',
      wallHex: 0xe7d3b8,
      anisotropy,
    });

    const halMain = buildEnterableBuilding({
      x: 0,
      z: -5,
      w: 24,
      d: 13,
      h: 9.2,
      doorWidth: 4.4,
      facadeStyle: 'hal_plaster',
      roofHex: 0x9a3412,
      trimHex: 0xfef3c7,
      accentHex: '#f97316',
      signTitle: 'HAL Ozar Junior College',
      signSub: '12th Std: 57% · CET Prep · React & Next.js (2 Websites)',
      boardHeading: 'HAL OZAR · 12TH & CET PREP',
      boardLine1: 'Friends: Aniket Kardile & Keshav',
      boardLine2: 'Built 2 Websites with React & Next.js',
      boardKind: 'whiteboard',
      anisotropy,
      colliders,
      surfaceZones,
      withDesks: true,
      withPorchSteps: true,
      litWindows: true,
    });
    worldGroup.add(halMain);

    addCampusNoticeBoard(
      worldGroup,
      colliders,
      -15,
      6.2,
      'HAL OZAR NOTICE BOARD',
      [
        'Class 12th Result: 57% Completed',
        'MHT-CET Practice Sessions',
        'Learned JS, React & Next.js',
        'Ozar Township Campus (20.1050°N)',
      ],
      '#f97316'
    );

    addParkingZone(worldGroup, colliders, -22, 12, [0xe2e8f0, 0x38bdf8, 0xf97316]);

    // Science Lawn around (16, 0, -14)
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.9 })
    );
    lawn.position.set(16, 0.05, -14);
    lawn.receiveShadow = true;
    worldGroup.add(lawn);

    createLodStreetLamps(worldGroup, [[-12, 22], [12, 22], [-14, 2], [14, 2]]);
    createInstancedTrees(
      worldGroup,
      [[-30, 14], [-30, -4], [30, 14], [30, -4], [-22, -24], [24, -26], [-11, 22], [11, 22]],
      0x15803d,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(worldGroup, npcActors, [
      { id: 'amb_w4_1', x: -12, z: 14, radius: 3.0, appearance: { shirtColor: '#fed7aa', pantsColor: '#1e293b', hairStyle: 'classic', hasBackpack: true } },
      { id: 'amb_w4_2', x: 14, z: 2, radius: 3.2, appearance: { shirtColor: '#f8fafc', pantsColor: '#334155', hairStyle: 'textured', glasses: true } },
    ]);

    // =========================================================================
    // WORLD 5: CET & BCS COLLEGE (4-Month Turning Point)
    // =========================================================================
  } else if (worldId === 5) {
    createStreetAndGate({
      worldGroup,
      colliders,
      roadZ: 26,
      gateZ: 18,
      width: 68,
      gateTitle: 'CET & BCS COLLEGE',
      gateSub: '4-Month Turning Point · Confirm Exact Campus in Map [M]',
      accentHex: '#a855f7',
      wallHex: 0xcbd5e1,
      anisotropy,
    });

    const bcsBuilding = buildEnterableBuilding({
      x: -4,
      z: -4,
      w: 18,
      d: 12,
      h: 8.4,
      doorWidth: 4.0,
      facadeStyle: 'bcs_facade',
      roofHex: 0x4c1d95,
      trimHex: 0xe9d5ff,
      accentHex: '#a855f7',
      signTitle: 'BCS Academic Block',
      signSub: '4 Months in BCS · Strategic Redirection Toward Engineering',
      boardHeading: 'BCS (4 MONTHS) → CLARITY',
      boardLine1: 'Not failure — a deliberate change in direction',
      boardLine2: 'Friend: Vivaan Rautela · Next: IT Engineering',
      boardKind: 'whiteboard',
      anisotropy,
      colliders,
      surfaceZones,
      withDesks: true,
      withReception: true,
      litWindows: true,
    });
    worldGroup.add(bcsBuilding);

    // Crossroads Pavilion around (13, 0, -13)
    const pavMat = new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.45, metalness: 0.25 });
    const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.35, 7.5), pavMat);
    pavRoof.position.set(13, 3.8, -13);
    pavRoof.castShadow = true;
    worldGroup.add(pavRoof);
    for (const [px, pz] of [
      [9.7, -9.7], [16.3, -9.7], [9.7, -16.3], [16.3, -16.3],
    ]) {
      const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.8, 10), pavMat);
      pCol.position.set(px, 1.9, pz);
      worldGroup.add(pCol);
    }

    createLodStreetLamps(worldGroup, [[-10, 20], [10, 20], [-11, 7], [11, 7]]);
    createInstancedTrees(
      worldGroup,
      [[-27, 14], [27, 14], [-25, -18], [26, -18], [-11, 21], [11, 21]],
      0x166534,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(worldGroup, npcActors, [
      { id: 'amb_w5_1', x: -12, z: 6, radius: 2.5, appearance: { shirtColor: '#e9d5ff', pantsColor: '#1e293b', hairStyle: 'classic', hasBackpack: true } },
    ]);

    // =========================================================================
    // WORLD 6: MATOSHRI EDUCATION CAMPUS (Nursing, Pharmacy, MCOERC Engineering)
    // =========================================================================
  } else if (worldId === 6) {
    createStreetAndGate({
      worldGroup,
      colliders,
      roadZ: 48,
      gateZ: 38,
      width: 126,
      gateTitle: 'MATOSHRI EDUCATION CAMPUS',
      gateSub: 'Eklahareshivar · Off Nashik–Aurangabad Hwy · Nursing · Pharmacy · MCOERC',
      accentHex: '#10b981',
      wallHex: 0xd6d3d1,
      anisotropy,
    });

    // Security Gatehouse beside main entrance
    const gateHouse = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 3.1, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
    );
    gateHouse.position.set(-7.5, 1.55, 34);
    gateHouse.castShadow = true;
    worldGroup.add(gateHouse);
    addCollider(colliders, -7.5, 34, 4.4, 3.8, 3.2);

    // Campus Parking Lot near Entrance East
    addParkingZone(worldGroup, colliders, 22, 31, [0x10b981, 0xf8fafc, 0x3b82f6]);

    // Campus East-West Loop Road connecting Nursing (West), Engineering (Center), Pharmacy (East)
    const loopTex = createGroundTexture('#334155', '#475569', 'campus_pavers', anisotropy, 14, 2);
    const crossRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(98, 8),
      new THREE.MeshStandardMaterial({ map: loopTex, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    crossRoad.rotation.x = -Math.PI / 2;
    crossRoad.position.set(0, 0.025, 14);
    crossRoad.receiveShadow = true;
    worldGroup.add(crossRoad);

    // 1. Matoshri College of Nursing (West at x = -48, z = 14)
    const nursingGroup = buildEnterableBuilding({
      x: -48,
      z: 14,
      w: 16,
      d: 18,
      h: 8.5,
      doorWidth: 3.6,
      facadeStyle: 'matoshri_stone',
      roofHex: 0x0f766e,
      trimHex: 0xccfbf1,
      accentHex: '#14b8a6',
      signTitle: 'Matoshri College of Nursing',
      signSub: 'Campus Institution 1 of 3 (Layout Est.)',
      boardHeading: 'MATOSHRI COLLEGE OF NURSING',
      boardLine1: 'Eklahareshivar Shared Campus',
      boardLine2: 'Clinical & Healthcare Education Wing',
      boardKind: 'whiteboard',
      anisotropy,
      colliders,
      surfaceZones,
      withDesks: false,
    });
    nursingGroup.rotation.y = Math.PI / 2;
    worldGroup.add(nursingGroup);

    // 2. Matoshri College of Pharmacy (East at x = 48, z = 14)
    const pharmacyGroup = buildEnterableBuilding({
      x: 48,
      z: 14,
      w: 16,
      d: 18,
      h: 8.5,
      doorWidth: 3.6,
      facadeStyle: 'matoshri_stone',
      roofHex: 0x1d4ed8,
      trimHex: 0xdbeafe,
      accentHex: '#60a5fa',
      signTitle: 'Matoshri College of Pharmacy',
      signSub: 'Campus Institution 2 of 3 (Layout Est.)',
      boardHeading: 'MATOSHRI COLLEGE OF PHARMACY',
      boardLine1: 'Eklahareshivar Shared Campus',
      boardLine2: 'Pharmaceutical Sciences & Labs',
      boardKind: 'whiteboard',
      anisotropy,
      colliders,
      surfaceZones,
      withDesks: false,
    });
    pharmacyGroup.rotation.y = -Math.PI / 2;
    worldGroup.add(pharmacyGroup);

    // 3. Grand MCOERC Engineering Complex (North Plaza at z = -58) with walkable porch steps
    const mcoercMain = buildEnterableBuilding({
      x: 0,
      z: -58,
      w: 44,
      d: 14,
      h: 11.5,
      doorWidth: 5.2,
      facadeStyle: 'matoshri_stone',
      roofHex: 0x064e3b,
      trimHex: 0xd1fae5,
      accentHex: '#10b981',
      signTitle: 'Matoshri College of Engineering & Research Centre',
      signSub: '1st Yr 6.68 SGPA · 2nd Yr 6.28 SGPA · 3rd Year IT (Sem 2)',
      boardHeading: 'MCOERC · KRISHNACODERS SUMMIT',
      boardLine1: 'Full-Stack · Android (10+) · Games (20+) · AI',
      boardLine2: 'Friends: Aniket Kardile & Tanmay Patil',
      boardKind: 'whiteboard',
      anisotropy,
      colliders,
      surfaceZones,
      withDesks: true,
      withPorchSteps: true,
      litWindows: true,
    });
    worldGroup.add(mcoercMain);

    addCampusNoticeBoard(
      worldGroup,
      colliders,
      11,
      20,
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
      worldGroup.add(g);
    };

    // Engineering Campus Wings
    makeWingCanopy(-10, -14, 11, 9, 0x0369a1, 'MCOERC IT Computer Lab', 'Ch 7 · React & Full-Stack', '#38bdf8');
    makeWingCanopy(-25, -22, 14, 14, 0x0f172a, '3rd Yr AI & Agents Wing', 'Ch 10 · 10 AI Projects & PolicyGuard', '#06b6d4');
    makeWingCanopy(20, -19, 19, 16, 0x312e81, 'Android (10+) & Games Studio (20+)', 'Ch 8–9 · Arcade & 3D Sandbox', '#f59e0b');
    makeWingCanopy(-34, -40, 12, 10, 0x1e3a8a, 'MCOERC Central Library', 'Engineering References & Quiet Study', '#60a5fa');
    makeWingCanopy(34, -40, 12, 10, 0x065f46, 'Engineering Research Labs', 'Systems, Linux & DevOps Prototypes', '#34d399');

    // Library bookshelves inside Library Canopy
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    for (const sx of [-37, -31]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.5, 4.5), shelfMat);
      shelf.position.set(sx, 1.25, -40);
      shelf.castShadow = true;
      worldGroup.add(shelf);
      addCollider(colliders, sx, -40, 1.3, 4.7, 2.5);
    }

    // Sandbox pad at (23, 0, -14) for 3D BlockQuest Builder
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.42, metalness: 0.3 })
    );
    pad.position.set(23, 0.07, -14);
    pad.receiveShadow = true;
    worldGroup.add(pad);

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

    // Floating holographic AI neural core above AI wing
    const aiCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.5, 1),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.75, wireframe: true })
    );
    aiCore.position.set(-25, 7.6, -22);
    worldGroup.add(aiCore);
    animatedObjects.push({
      update: (elapsed) => {
        aiCore.rotation.y = elapsed * 0.65;
        aiCore.rotation.x = elapsed * 0.3;
      },
    });

    createLodStreetLamps(worldGroup, [
      [-10, 32], [10, 32], [-10, 19], [10, 19], [-12, -2], [12, -2], [-12, -32], [12, -32],
    ]);
    createInstancedTrees(
      worldGroup,
      [
        [-60, 32], [-60, -10], [-58, -42], [60, 32], [60, -10], [58, -42],
        [-22, 27], [22, 27], [-46, -42], [46, -42], [-14, 42], [14, 42],
      ],
      0x166534,
      colliders,
      windTimeUniform
    );
    addAmbientStudents(worldGroup, npcActors, [
      { id: 'amb_w6_1', x: -14, z: 22, radius: 4.0, appearance: { shirtColor: '#38bdf8', pantsColor: '#1e293b', hairStyle: 'textured', hasBackpack: true } },
      { id: 'amb_w6_2', x: 15, z: 4, radius: 3.5, appearance: { shirtColor: '#f8fafc', pantsColor: '#0f172a', hairStyle: 'parted', glasses: true, hasBackpack: true } },
      { id: 'amb_w6_3', x: -34, z: -2, radius: 3.2, appearance: { shirtColor: '#10b981', pantsColor: '#1e293b', hairStyle: 'classic', hasBackpack: true } },
    ]);
  }

  // World interactables (animated friend NPCs, collectible memory orbs, medals, terminals, portals, bosses)
  const items: WorldInteractable[] = WORLD_INTERACTABLES.filter((i) => i.worldId === worldId);
  for (const item of items) {
    if (item.kind === 'memory' && collectedMemories.includes(item.id)) continue;
    if (item.kind === 'medal' && item.achievementId && unlockedAchievements.includes(item.achievementId)) continue;

    let obj: THREE.Object3D;
    if (item.kind === 'npc' || item.kind === 'signage') {
      if (item.kind === 'signage') {
        obj = createTerminalMesh(item.color, item.label, item.subtitle);
        obj.position.set(...item.position);
      } else {
        const appearance: NpcAppearanceConfig = item.npcAppearance ?? {
          shirtColor: item.color,
          pantsColor: '#1e293b',
          hairStyle: 'classic',
          hasBackpack: false,
          patrolRadius: 0,
        };
        const npcRig = createRealisticNpcMesh(appearance, item.color, true);
        const plateTex = createSignTexture(item.label.split(' (')[0], item.subtitle, '#0b1120', item.color, '#f8fafc');
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(2.5, 0.72),
          new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide })
        );
        plate.position.y = 2.55;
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
      }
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
    } else if (item.kind === 'portal') {
      const { group, ring } = createPortalArch(item.color, item.label, item.subtitle);
      group.position.set(...item.position);
      animatedObjects.push({
        update: (elapsed) => {
          ring.rotation.z = elapsed * 1.0;
        },
      });
      obj = group;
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

  const dispose = () => {
    worldGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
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
    animatedObjects,
    npcActors,
    interactableMeshes,
    voxelGroup,
    dispose,
  };
}
