import * as THREE from 'three';
import { InstitutionAssetDef, InstitutionDoorBlueprint } from '../data/institutionAssets';
import { attachInstitutionGlbLod } from './institutionAssetLoader';
import {
  createChalkboardTexture,
  createSignTexture,
  createWhiteboardTexture,
} from './proceduralMaterials';
import {
  addRotatedCollider,
  addRotatedSurfaceZone,
  ColliderBox,
  InteractableDoor,
  SurfaceZone,
} from './worldBuilder';

function transformLocalXZ(ox: number, oz: number, lx: number, lz: number, rotY: number): [number, number] {
  if (Math.abs(rotY) < 0.0001) return [ox + lx, oz + lz];
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [ox + lx * c + lz * s, oz - lx * s + lz * c];
}

function registerRotatedDoorCollider(
  colliders: ColliderBox[],
  ox: number,
  oz: number,
  lx: number,
  lz: number,
  lw: number,
  ld: number,
  rotY: number,
  topY: number,
  doorId: string
): ColliderBox {
  const beforeLen = colliders.length;
  addRotatedCollider(colliders, ox, oz, lx, lz, lw, ld, rotY, topY);
  const box = colliders[beforeLen];
  box.doorId = doorId;
  box.disabled = false;
  return box;
}

function buildHingedDoorAssembly(
  doorSpec: InstitutionDoorBlueprint,
  institutionId: string,
  bx: number,
  bz: number,
  buildingRotY: number,
  colliders: ColliderBox[],
  doors: InteractableDoor[]
): THREE.Group {
  const holder = new THREE.Group();
  holder.position.set(doorSpec.localX, doorSpec.baseElevation, doorSpec.localZ);
  holder.rotation.y = doorSpec.wallYaw;

  const pivots: Array<{ mesh: THREE.Object3D; sign: 1 | -1 }> = [];
  const isWood = doorSpec.style === 'double_wood' || doorSpec.style === 'single_panel';
  const frameColor = isWood ? 0x5c3416 : 0x1e293b;
  const frameMat = new THREE.MeshStandardMaterial({
    color: frameColor,
    roughness: isWood ? 0.58 : 0.34,
    metalness: isWood ? 0.08 : 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.14,
    metalness: 0.55,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 });

  const dh = doorSpec.height - 0.08;
  const dw = doorSpec.width - 0.16;

  if (doorSpec.style === 'single_panel') {
    const pivot = new THREE.Group();
    pivot.position.set(-dw / 2, 0, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 0.09), frameMat);
    panel.position.set(dw / 2, dh / 2, 0);
    panel.castShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.16), handleMat);
    handle.position.set(dw - 0.16, 1.05, 0);
    pivot.add(panel, handle);
    holder.add(pivot);
    pivots.push({ mesh: pivot, sign: -1 });
  } else {
    const leafW = dw / 2 - 0.03;
    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(side * (dw / 2), 0, 0);

      const dir = -side; // left leaf (-1) extends +X; right leaf (+1) extends -X
      if (doorSpec.style === 'double_glass') {
        const stileOuter = new THREE.Mesh(new THREE.BoxGeometry(0.1, dh, 0.09), frameMat);
        stileOuter.position.set(dir * 0.05, dh / 2, 0);
        const stileInner = new THREE.Mesh(new THREE.BoxGeometry(0.1, dh, 0.09), frameMat);
        stileInner.position.set(dir * (leafW - 0.05), dh / 2, 0);
        const railBot = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.28, 0.09), frameMat);
        railBot.position.set(dir * (leafW / 2), 0.14, 0);
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.16, 0.09), frameMat);
        railTop.position.set(dir * (leafW / 2), dh - 0.08, 0);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.18, dh - 0.44, 0.04), glassMat);
        pane.position.set(dir * (leafW / 2), dh / 2 + 0.06, 0);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 8), handleMat);
        handle.position.set(dir * (leafW - 0.16), 1.15, 0.09);
        const handleBack = handle.clone();
        handleBack.position.z = -0.09;
        pivot.add(stileOuter, stileInner, railBot, railTop, pane, handle, handleBack);
      } else {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, dh, 0.1), frameMat);
        leaf.position.set(dir * (leafW / 2), dh / 2, 0);
        leaf.castShadow = true;
        const inset = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.28, 0.9, 0.04), glassMat);
        inset.position.set(dir * (leafW / 2), dh * 0.68, 0);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 8), handleMat);
        handle.position.set(dir * (leafW - 0.16), 1.12, 0.09);
        const handleBack = handle.clone();
        handleBack.position.z = -0.09;
        pivot.add(leaf, inset, handle, handleBack);
      }

      holder.add(pivot);
      // Left hinge (-1) swings inward/outward with -1, Right hinge (+1) mirrors with +1
      pivots.push({ mesh: pivot, sign: side === -1 ? -1 : 1 });
    }
  }

  const [wx, wz] = transformLocalXZ(bx, bz, doorSpec.localX, doorSpec.localZ, buildingRotY);
  const colW = Math.abs(doorSpec.wallYaw) > 0.4 ? 0.45 : doorSpec.width;
  const colD = Math.abs(doorSpec.wallYaw) > 0.4 ? doorSpec.width : 0.45;
  const collider = registerRotatedDoorCollider(
    colliders,
    bx,
    bz,
    doorSpec.localX,
    doorSpec.localZ,
    colW,
    colD,
    buildingRotY,
    doorSpec.baseElevation + doorSpec.height,
    doorSpec.id
  );

  doors.push({
    id: doorSpec.id,
    label: doorSpec.label,
    institutionId,
    worldX: wx,
    worldZ: wz,
    baseY: doorSpec.baseElevation,
    isOpen: false,
    currentAngle: 0,
    openAngle: Math.PI * 0.47,
    pivots,
    collider,
  });

  return holder;
}

export interface BuildInstitutionComplexOpts {
  asset: InstitutionAssetDef;
  anchorX: number;
  anchorZ: number;
  anisotropy: number;
  colliders: ColliderBox[];
  surfaceZones: SurfaceZone[];
  doors: InteractableDoor[];
  signSub: string;
  boardHeading: string;
  boardLine1: string;
  boardLine2: string;
  boardKind?: 'chalkboard' | 'whiteboard';
  isDisposed: () => boolean;
}

/**
 * Instantiates a realistic GLB architectural school/college complex inside a THREE.LOD wrapper,
 * complete with accurate multi-room interior colliders, walkable staircases + 1st floor mezzanine,
 * dynamic hinged interactable doors, exterior nameboards, and classroom boards.
 */
export function buildInstitutionComplex(opts: BuildInstitutionComplexOpts): THREE.Group {
  const {
    asset,
    anchorX,
    anchorZ,
    anisotropy,
    colliders,
    surfaceZones,
    doors,
    signSub,
    boardHeading,
    boardLine1,
    boardLine2,
    boardKind = 'whiteboard',
    isDisposed,
  } = opts;

  const [offX, offZ, rotY] = asset.anchorOffset;
  const x = anchorX + offX;
  const z = anchorZ + offZ;
  const s = asset.spec;
  const w = s.w;
  const d = s.d;
  const h = s.h;
  const baseY = s.baseElevation;
  const floor1Y = baseY + 4.35;
  const verD = 3.4;
  const wallT = 0.42;

  const group = new THREE.Group();
  group.name = `institution_${asset.id}`;
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  // 1. Load external .glb architectural model inside THREE.LOD
  attachInstitutionGlbLod(group, asset, isDisposed);

  // 2. Mount procedural Institution Fascia Board above Portico & Interior Classroom Board
  const signTex = createSignTexture(asset.name, signSub, '#0b1120', s.accentHex, '#f8fafc');
  const signW = Math.min(w * 0.72, 13.5);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(signW, 1.45, 0.2),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  const signZ = s.hasPortico ? d / 2 + verD + 1.85 : d / 2 + verD + 0.1;
  signBoard.position.set(0, floor1Y + 0.55, signZ);
  group.add(signBoard);

  const boardTex =
    boardKind === 'chalkboard'
      ? createChalkboardTexture(boardHeading, boardLine1, boardLine2)
      : createWhiteboardTexture(boardHeading, boardLine1, boardLine2);
  boardTex.anisotropy = anisotropy;
  const rightWingLab = Boolean(asset.doors[1] && asset.doors[1].localX > 0);
  const boardX = asset.id === 'mcoerc' ? -2.2 : asset.id === 'matoshri-nursing' ? 2.8 : asset.id === 'matoshri-pharmacy' ? -2.8 : rightWingLab ? -3.2 : 2.6;
  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 1.75, 0.1),
    new THREE.MeshBasicMaterial({ map: boardTex })
  );
  boardMesh.position.set(boardX, baseY + 2.05, -d / 2 + 0.34);
  group.add(boardMesh);

  // 3. Hinged Interactive Doors (linked to toggleable colliders)
  for (const doorSpec of asset.doors) {
    group.add(buildHingedDoorAssembly(doorSpec, asset.id, x, z, rotY, colliders, doors));
  }

  // 4. Register Walkable Floor, Veranda, Ramp, Steps, Staircase & 1st-Floor Mezzanine SurfaceZones
  addRotatedSurfaceZone(surfaceZones, x, z, 0, 1.7, w + 1.2, d + verD + 0.2, rotY, () => baseY + 0.08);

  const porticoW = s.doorWidth + 3.0;
  const stepZStart = d / 2 + verD + (s.hasPortico ? 3.5 : 1.7);
  const stepZEnd = d / 2 + verD + (s.hasPortico ? 1.8 : 0.0);
  const stairW = s.doorWidth + 1.4;
  addRotatedSurfaceZone(
    surfaceZones,
    x,
    z,
    0,
    (stepZStart + stepZEnd) / 2,
    stairW,
    Math.abs(stepZStart - stepZEnd),
    rotY,
    (_lx, lz) => {
      const progress = THREE.MathUtils.clamp((lz - stepZStart) / (stepZEnd - stepZStart), 0, 1);
      return THREE.MathUtils.lerp(0, baseY + 0.08, progress);
    }
  );

  if (s.hasRamp) {
    const rampX = porticoW / 2 + 1.55;
    const rampZStart = d / 2 + verD + 1.9;
    const rampZEnd = d / 2 + verD - 2.3;
    addRotatedSurfaceZone(
      surfaceZones,
      x,
      z,
      rampX,
      (rampZStart + rampZEnd) / 2,
      1.7,
      4.2,
      rotY,
      (_lx, lz) => {
        const progress = THREE.MathUtils.clamp((lz - rampZStart) / (rampZEnd - rampZStart), 0, 1);
        return THREE.MathUtils.lerp(0, baseY + 0.08, progress);
      }
    );
  }

  if (s.hasUpperFloorWalkable) {
    const stairXPos = asset.id === 'mcoerc' ? 5.4 : rightWingLab ? -w / 2 + 2.0 : w / 2 - 2.0;
    const zA = -3.4;
    const zB = 0.6;
    addRotatedSurfaceZone(
      surfaceZones,
      x,
      z,
      stairXPos,
      (zA + zB) / 2,
      2.1,
      zB - zA,
      rotY,
      (_lx, lz) => {
        const progress = THREE.MathUtils.clamp((lz - zA) / (zB - zA), 0, 1);
        return THREE.MathUtils.lerp(baseY + 0.08, floor1Y + 0.16, progress);
      }
    );
    // 1st-Floor Mezzanine Slab (getGroundHeightAt uses currentY check so walking beneath stays on ground floor!)
    addRotatedSurfaceZone(
      surfaceZones,
      x,
      z,
      0,
      d * 0.25,
      w - 0.5,
      d * 0.44,
      rotY,
      () => floor1Y + 0.16
    );
  }

  // 5. Register Accurate Wall, Partition, Column & Furniture Colliders
  const door0 = asset.doors[0];
  const doorW = door0 ? door0.width : s.doorWidth;
  // Back, Left, Right exterior walls
  addRotatedCollider(colliders, x, z, 0, -d / 2, w, wallT + 0.24, rotY, h);
  addRotatedCollider(colliders, x, z, -w / 2, 0, wallT + 0.24, d, rotY, h);
  addRotatedCollider(colliders, x, z, w / 2, 0, wallT + 0.24, d, rotY, h);
  // Front wall split around main entrance door
  const sideW = (w - doorW) / 2;
  if (sideW > 0.2) {
    addRotatedCollider(colliders, x, z, -doorW / 2 - sideW / 2, d / 2, sideW, wallT + 0.24, rotY, h);
    addRotatedCollider(colliders, x, z, doorW / 2 + sideW / 2, d / 2, sideW, wallT + 0.24, rotY, h);
  }

  // Portico columns
  if (s.hasPortico) {
    for (const px of [-porticoW / 2 + 0.45, porticoW / 2 - 0.45]) {
      for (const pz of [d / 2 + verD - 0.2, d / 2 + verD + 1.45]) {
        addRotatedCollider(colliders, x, z, px, pz, 0.72, 0.72, rotY, floor1Y);
      }
    }
  }

  // Interior Partition Walls (split around doors[1..] doorway gap)
  for (const intDoor of asset.doors.slice(1)) {
    const px = intDoor.localX;
    const pz = intDoor.localZ;
    const zMin = -d / 2 + 0.3;
    const zMax = d / 2 - 0.3;
    const gapMin = pz - intDoor.width / 2;
    const gapMax = pz + intDoor.width / 2;
    if (gapMin > zMin + 0.2) {
      addRotatedCollider(colliders, x, z, px, (zMin + gapMin) / 2, 0.4, gapMin - zMin, rotY, floor1Y);
    }
    if (zMax > gapMax + 0.2) {
      addRotatedCollider(colliders, x, z, px, (gapMax + zMax) / 2, 0.4, zMax - gapMax, rotY, floor1Y);
    }
  }

  // Reception counter + furniture colliders
  addRotatedCollider(colliders, x, z, -1.9, d / 2 - 2.1, 2.3, 0.85, rotY, baseY + 1.2);
  if (asset.id === 'matoshri-nursing') {
    for (const bz of [-3.6, 0.2, 3.8]) {
      addRotatedCollider(colliders, x, z, -6.2, bz, 2.1, 1.0, rotY, baseY + 1.0);
    }
    addRotatedCollider(colliders, x, z, 2.8, -1.6, 3.4, 2.8, rotY, baseY + 1.1);
  } else if (asset.id === 'matoshri-pharmacy') {
    for (const bz of [-3.0, 1.2]) {
      addRotatedCollider(colliders, x, z, 5.6, bz, 3.5, 1.15, rotY, baseY + 1.1);
    }
    addRotatedCollider(colliders, x, z, 8.2, -1.2, 0.7, 4.9, rotY, baseY + 2.4);
    addRotatedCollider(colliders, x, z, -2.8, -1.6, 3.4, 2.8, rotY, baseY + 1.1);
  } else if (asset.id === 'mcoerc') {
    addRotatedCollider(colliders, x, z, -15.5, -3.2, 5.8, 0.9, rotY, baseY + 1.3);
    addRotatedCollider(colliders, x, z, -15.5, 1.8, 5.8, 0.9, rotY, baseY + 1.3);
    addRotatedCollider(colliders, x, z, 15.5, 0.2, 4.7, 1.9, rotY, baseY + 1.1);
    addRotatedCollider(colliders, x, z, -2.2, -2.8, 3.4, 2.8, rotY, baseY + 1.1);
  } else {
    const deskX = rightWingLab ? -3.2 : 2.6;
    const labX = rightWingLab ? 7.6 : -6.2;
    addRotatedCollider(colliders, x, z, deskX, -1.8, 3.4, 2.8, rotY, baseY + 1.1);
    addRotatedCollider(colliders, x, z, labX, -1.8, 0.9, 4.3, rotY, baseY + 1.3);
    addRotatedCollider(colliders, x, z, labX + (labX < 0 ? -1.8 : 1.8), 2.2, 0.7, 3.7, rotY, baseY + 2.2);
  }

  return group;
}
