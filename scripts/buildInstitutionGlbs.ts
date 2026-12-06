import fs from 'fs';
import path from 'path';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { INSTITUTION_ASSETS, InstitutionAssetDef } from '../src/data/institutionAssets';

interface MaterialDef {
  name: string;
  color: number;
  roughness: number;
  metalness: number;
  opacity?: number;
  emissive?: number;
  emissiveIntensity?: number;
  doubleSided?: boolean;
}

type BucketMap = Record<string, THREE.BufferGeometry[]>;

function pushBox(
  buckets: BucketMap,
  mat: string,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  if (w <= 0.005 || h <= 0.005 || d <= 0.005) return;
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  (buckets[mat] ??= []).push(g);
}

function pushCylinder(
  buckets: BucketMap,
  mat: string,
  rTop: number,
  rBot: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  (buckets[mat] ??= []).push(g);
}

/** Builds a detailed wall span along X with genuine recessed window bays + chhajja sunshades */
function addWindowedWallX(opts: {
  buckets: BucketMap;
  xStart: number;
  xEnd: number;
  z: number;
  yBottom: number;
  wallHeight: number;
  wallThickness: number;
  bays: number;
  facadeMat: string;
  trimMat: string;
  glassMat: string;
  mullionMat: string;
  outwardSignZ: 1 | -1;
}) {
  const {
    buckets,
    xStart,
    xEnd,
    z,
    yBottom,
    wallHeight,
    wallThickness,
    bays,
    facadeMat,
    trimMat,
    glassMat,
    mullionMat,
    outwardSignZ,
  } = opts;
  const span = xEnd - xStart;
  if (span < 0.6) return;
  if (bays <= 0 || span < 2.2) {
    pushBox(buckets, facadeMat, span, wallHeight, wallThickness, (xStart + xEnd) / 2, yBottom + wallHeight / 2, z);
    return;
  }

  const sillH = Math.min(1.05, wallHeight * 0.25);
  const headH = Math.min(0.85, wallHeight * 0.22);
  const winH = Math.max(0.8, wallHeight - sillH - headH);

  // Continuous spandrel & header bands
  pushBox(buckets, facadeMat, span, sillH, wallThickness, (xStart + xEnd) / 2, yBottom + sillH / 2, z);
  pushBox(
    buckets,
    facadeMat,
    span,
    headH,
    wallThickness,
    (xStart + xEnd) / 2,
    yBottom + sillH + winH + headH / 2,
    z
  );

  const bayW = span / bays;
  const pierW = Math.max(0.45, Math.min(0.95, bayW * 0.28));
  const winW = Math.max(0.7, bayW - pierW);

  for (let i = 0; i < bays; i++) {
    const cx = xStart + (i + 0.5) * bayW;
    // Left & right piers for this bay
    pushBox(
      buckets,
      facadeMat,
      pierW / 2,
      winH,
      wallThickness,
      cx - winW / 2 - pierW / 4,
      yBottom + sillH + winH / 2,
      z
    );
    pushBox(
      buckets,
      facadeMat,
      pierW / 2,
      winH,
      wallThickness,
      cx + winW / 2 + pierW / 4,
      yBottom + sillH + winH / 2,
      z
    );

    // Window sill ledge + chhajja sunshade on exterior side
    const wy = yBottom + sillH + winH / 2;
    pushBox(buckets, trimMat, winW + 0.22, 0.1, wallThickness + 0.22, cx, yBottom + sillH + 0.03, z + outwardSignZ * 0.08);
    pushBox(
      buckets,
      trimMat,
      winW + 0.36,
      0.1,
      0.56,
      cx,
      yBottom + sillH + winH + 0.07,
      z + outwardSignZ * (wallThickness / 2 + 0.25)
    );

    // Recessed glass pane
    pushBox(buckets, glassMat, winW - 0.12, winH - 0.12, 0.06, cx, wy, z);

    // Aluminum perimeter frame + cross mullions
    pushBox(buckets, mullionMat, winW, 0.08, 0.14, cx, yBottom + sillH + winH - 0.04, z);
    pushBox(buckets, mullionMat, winW, 0.08, 0.14, cx, yBottom + sillH + 0.04, z);
    pushBox(buckets, mullionMat, 0.07, winH, 0.14, cx - winW / 2 + 0.035, wy, z);
    pushBox(buckets, mullionMat, 0.07, winH, 0.14, cx + winW / 2 - 0.035, wy, z);
    pushBox(buckets, mullionMat, 0.05, winH, 0.12, cx, wy, z);
    pushBox(buckets, mullionMat, winW, 0.05, 0.12, cx, wy + winH * 0.14, z);
  }
}

/** Builds a detailed wall span along Z with genuine recessed window bays */
function addWindowedWallZ(opts: {
  buckets: BucketMap;
  x: number;
  zStart: number;
  zEnd: number;
  yBottom: number;
  wallHeight: number;
  wallThickness: number;
  bays: number;
  facadeMat: string;
  trimMat: string;
  glassMat: string;
  mullionMat: string;
  outwardSignX: 1 | -1;
}) {
  const {
    buckets,
    x,
    zStart,
    zEnd,
    yBottom,
    wallHeight,
    wallThickness,
    bays,
    facadeMat,
    trimMat,
    glassMat,
    mullionMat,
    outwardSignX,
  } = opts;
  const span = zEnd - zStart;
  if (span < 0.6) return;
  if (bays <= 0 || span < 2.2) {
    pushBox(buckets, facadeMat, wallThickness, wallHeight, span, x, yBottom + wallHeight / 2, (zStart + zEnd) / 2);
    return;
  }

  const sillH = Math.min(1.05, wallHeight * 0.25);
  const headH = Math.min(0.85, wallHeight * 0.22);
  const winH = Math.max(0.8, wallHeight - sillH - headH);

  pushBox(buckets, facadeMat, wallThickness, sillH, span, x, yBottom + sillH / 2, (zStart + zEnd) / 2);
  pushBox(
    buckets,
    facadeMat,
    wallThickness,
    headH,
    span,
    x,
    yBottom + sillH + winH + headH / 2,
    (zStart + zEnd) / 2
  );

  const bayD = span / bays;
  const pierD = Math.max(0.45, Math.min(0.95, bayD * 0.28));
  const winD = Math.max(0.7, bayD - pierD);

  for (let i = 0; i < bays; i++) {
    const cz = zStart + (i + 0.5) * bayD;
    pushBox(
      buckets,
      facadeMat,
      wallThickness,
      winH,
      pierD / 2,
      x,
      yBottom + sillH + winH / 2,
      cz - winD / 2 - pierD / 4
    );
    pushBox(
      buckets,
      facadeMat,
      wallThickness,
      winH,
      pierD / 2,
      x,
      yBottom + sillH + winH / 2,
      cz + winD / 2 + pierD / 4
    );

    const wy = yBottom + sillH + winH / 2;
    pushBox(buckets, trimMat, wallThickness + 0.22, 0.1, winD + 0.22, x + outwardSignX * 0.08, yBottom + sillH + 0.03, cz);
    pushBox(
      buckets,
      trimMat,
      0.56,
      0.1,
      winD + 0.36,
      x + outwardSignX * (wallThickness / 2 + 0.25),
      yBottom + sillH + winH + 0.07,
      cz
    );

    pushBox(buckets, glassMat, 0.06, winH - 0.12, winD - 0.12, x, wy, cz);
    pushBox(buckets, mullionMat, 0.14, 0.08, winD, x, yBottom + sillH + winH - 0.04, cz);
    pushBox(buckets, mullionMat, 0.14, 0.08, winD, x, yBottom + sillH + 0.04, cz);
    pushBox(buckets, mullionMat, 0.14, winH, 0.07, x, wy, cz - winD / 2 + 0.035);
    pushBox(buckets, mullionMat, 0.14, winH, 0.07, x, wy, cz + winD / 2 - 0.035);
    pushBox(buckets, mullionMat, 0.12, winH, 0.05, x, wy, cz);
  }
}

function addClassroomDeskCluster(
  buckets: BucketMap,
  x: number,
  y: number,
  z: number,
  rows: number,
  cols: number,
  rowSpacing = 1.9,
  colSpacing = 2.0
) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dx = x + (c - (cols - 1) / 2) * colSpacing;
      const dz = z + (r - (rows - 1) / 2) * rowSpacing;
      // Desk top + metal legs
      pushBox(buckets, 'wood_furnishings', 1.35, 0.06, 0.56, dx, y + 0.76, dz);
      pushBox(buckets, 'metal_railings', 0.05, 0.74, 0.05, dx - 0.58, y + 0.37, dz - 0.22);
      pushBox(buckets, 'metal_railings', 0.05, 0.74, 0.05, dx + 0.58, y + 0.37, dz - 0.22);
      pushBox(buckets, 'metal_railings', 0.05, 0.74, 0.05, dx - 0.58, y + 0.37, dz + 0.22);
      pushBox(buckets, 'metal_railings', 0.05, 0.74, 0.05, dx + 0.58, y + 0.37, dz + 0.22);
      // Bench behind desk
      pushBox(buckets, 'wood_furnishings', 1.28, 0.05, 0.34, dx, y + 0.44, dz + 0.45);
      pushBox(buckets, 'wood_furnishings', 1.28, 0.32, 0.05, dx, y + 0.66, dz + 0.6);
    }
  }
}

function addComputerWorkstations(buckets: BucketMap, x: number, y: number, z: number, count: number, axis: 'x' | 'z') {
  for (let i = 0; i < count; i++) {
    const offset = (i - (count - 1) / 2) * 1.45;
    const cx = axis === 'x' ? x + offset : x;
    const cz = axis === 'z' ? z + offset : z;
    const rot = axis === 'z' ? Math.PI / 2 : 0;
    // Table
    pushBox(buckets, 'wood_furnishings', 1.32, 0.06, 0.72, cx, y + 0.74, cz, 0, rot, 0);
    pushBox(buckets, 'metal_railings', 1.2, 0.72, 0.06, cx, y + 0.36, cz, 0, rot, 0);
    // Monitor stand + wide screen
    pushBox(buckets, 'metal_railings', 0.14, 0.18, 0.12, cx, y + 0.85, cz, 0, rot, 0);
    pushBox(buckets, 'mullion_dark', 0.64, 0.38, 0.04, cx, y + 1.1, cz, 0, rot, 0);
    pushBox(buckets, 'screen_glow', 0.58, 0.32, 0.02, cx, y + 1.1, cz + (axis === 'x' ? 0.025 : 0), 0, rot, 0);
  }
}

function buildInstitutionBuckets(asset: InstitutionAssetDef): {
  buckets: BucketMap;
  materials: Record<string, MaterialDef>;
} {
  const s = asset.spec;
  const w = s.w;
  const d = s.d;
  const h = s.h;
  const baseY = s.baseElevation;
  const floor1Y = baseY + 4.35; // 4.35m floor-to-floor clearance
  const hasFloor2 = h >= 11.4;
  const floor2Y = floor1Y + 4.0;
  const roofY = h;
  const wallT = 0.42;

  const materials: Record<string, MaterialDef> = {
    facade_wall: { name: 'facade_wall', color: s.facadeColorHex, roughness: 0.84, metalness: 0.04 },
    trim_stone: { name: 'trim_stone', color: s.trimColorHex, roughness: 0.52, metalness: 0.12 },
    roof_accent: { name: 'roof_accent', color: s.roofColorHex, roughness: 0.58, metalness: 0.18 },
    plinth_stone: { name: 'plinth_stone', color: 0x64748b, roughness: 0.88, metalness: 0.05 },
    interior_tile: { name: 'interior_tile', color: 0xe2e8f0, roughness: 0.42, metalness: 0.08 },
    reflective_glass: {
      name: 'reflective_glass',
      color: s.glassTintHex,
      roughness: 0.12,
      metalness: 0.65,
      opacity: 0.72,
      doubleSided: true,
    },
    mullion_dark: { name: 'mullion_dark', color: 0x1e293b, roughness: 0.38, metalness: 0.7 },
    metal_railings: { name: 'metal_railings', color: 0x334155, roughness: 0.35, metalness: 0.75 },
    wood_furnishings: { name: 'wood_furnishings', color: 0x854d0e, roughness: 0.68, metalness: 0.06 },
    screen_glow: {
      name: 'screen_glow',
      color: 0x0ea5e9,
      roughness: 0.25,
      metalness: 0.2,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
    },
    clinical_white: { name: 'clinical_white', color: 0xf8fafc, roughness: 0.45, metalness: 0.1 },
    lab_accent: { name: 'lab_accent', color: parseInt(s.accentHex.replace('#', ''), 16), roughness: 0.42, metalness: 0.2 },
  };

  const buckets: BucketMap = {};

  // 1. Plinth foundation + front veranda + interior tiled floor
  pushBox(buckets, 'plinth_stone', w + 0.9, baseY, d + 0.9, 0, baseY / 2, 0);
  pushBox(buckets, 'interior_tile', w - 0.15, 0.08, d - 0.15, 0, baseY + 0.04, 0);

  // Front covered veranda (depth 3.4m in front of z = +d/2)
  const verD = 3.4;
  pushBox(buckets, 'plinth_stone', w + 1.3, baseY, verD, 0, baseY / 2, d / 2 + verD / 2);
  pushBox(buckets, 'trim_stone', w + 1.36, 0.08, verD + 0.06, 0, baseY + 0.04, d / 2 + verD / 2);

  // Front Portico projection (center bay sticks forward 2.2m more)
  const porticoW = s.doorWidth + 3.0;
  if (s.hasPortico) {
    pushBox(buckets, 'plinth_stone', porticoW, baseY, 1.8, 0, baseY / 2, d / 2 + verD + 0.9);
    // Portico roof canopy at floor1Y level with cornice
    pushBox(buckets, 'trim_stone', porticoW + 0.6, 0.42, verD + 2.2, 0, floor1Y + 0.12, d / 2 + (verD + 1.8) / 2);
    pushBox(buckets, 'roof_accent', porticoW + 0.8, 0.24, verD + 2.4, 0, floor1Y + 0.45, d / 2 + (verD + 1.8) / 2);
    // Grand round portico columns + capitals & bases
    for (const px of [-porticoW / 2 + 0.45, porticoW / 2 - 0.45]) {
      for (const pz of [d / 2 + verD - 0.2, d / 2 + verD + 1.45]) {
        pushCylinder(buckets, 'trim_stone', 0.24, 0.28, floor1Y - baseY, 14, px, baseY + (floor1Y - baseY) / 2, pz);
        pushBox(buckets, 'trim_stone', 0.68, 0.22, 0.68, px, baseY + 0.11, pz);
        pushBox(buckets, 'trim_stone', 0.72, 0.22, 0.72, px, floor1Y - 0.11, pz);
      }
    }
    // Portico first-floor balcony parapet above entrance
    pushBox(buckets, 'trim_stone', porticoW + 0.2, 1.05, 0.16, 0, floor1Y + 0.98, d / 2 + verD + 1.65);
    pushBox(buckets, 'trim_stone', 0.16, 1.05, verD + 1.7, -porticoW / 2, floor1Y + 0.98, d / 2 + (verD + 1.7) / 2);
    pushBox(buckets, 'trim_stone', 0.16, 1.05, verD + 1.7, porticoW / 2, floor1Y + 0.98, d / 2 + (verD + 1.7) / 2);
  }

  // Front steps (centered) and accessible ramp (right side of portico)
  const stepsCount = 4;
  const stepZStart = d / 2 + verD + (s.hasPortico ? 3.5 : 1.7);
  const stepZEnd = d / 2 + verD + (s.hasPortico ? 1.8 : 0.0);
  const stairW = s.doorWidth + 1.4;
  for (let i = 0; i < stepsCount; i++) {
    const t = (i + 0.5) / stepsCount;
    const sz = THREE.MathUtils.lerp(stepZStart, stepZEnd, t);
    const sh = ((i + 1) / stepsCount) * (baseY + 0.06);
    pushBox(buckets, 'plinth_stone', stairW, sh, (stepZStart - stepZEnd) / stepsCount + 0.05, 0, sh / 2, sz);
  }
  if (s.hasRamp) {
    const rampX = porticoW / 2 + 1.55;
    const rampLen = 4.2;
    const rampAngle = Math.atan2(baseY + 0.04, rampLen);
    pushBox(
      buckets,
      'plinth_stone',
      1.6,
      0.16,
      rampLen,
      rampX,
      baseY * 0.5,
      d / 2 + verD - 0.2,
      rampAngle,
      0,
      0
    );
    // Ramp handrail
    pushBox(
      buckets,
      'metal_railings',
      0.06,
      0.06,
      rampLen,
      rampX + 0.72,
      baseY * 0.5 + 0.85,
      d / 2 + verD - 0.2,
      rampAngle,
      0,
      0
    );
    pushCylinder(buckets, 'metal_railings', 0.035, 0.035, 0.85, 8, rampX + 0.72, 0.42, d / 2 + verD + 1.7);
    pushCylinder(
      buckets,
      'metal_railings',
      0.035,
      0.035,
      0.85,
      8,
      rampX + 0.72,
      baseY + 0.42,
      d / 2 + verD - 2.1
    );
  }

  // Veranda rhythmic columns along front facade
  const colPositionsX: number[] = [];
  const halfSpan = w / 2 - 0.6;
  const colStep = w >= 36 ? 5.2 : 4.2;
  for (let cx = -halfSpan; cx <= halfSpan + 0.1; cx += colStep) {
    if (Math.abs(cx) > s.doorWidth / 2 + 0.65) colPositionsX.push(cx);
  }
  for (const cx of colPositionsX) {
    pushCylinder(buckets, 'trim_stone', 0.2, 0.23, roofY - baseY, 12, cx, baseY + (roofY - baseY) / 2, d / 2 + verD - 0.25);
    pushBox(buckets, 'trim_stone', 0.56, 0.2, 0.56, cx, baseY + 0.1, d / 2 + verD - 0.25);
  }

  // 2. Ground Floor Exterior Envelope with Recessed Windows & Open Main Doorway
  const groundWallH = floor1Y - baseY;
  const doorSpec = asset.doors[0];
  const doorW = doorSpec ? doorSpec.width : s.doorWidth;
  const doorH = doorSpec ? doorSpec.height : 3.2;

  // Front wall left & right of doorway
  const frontSideSpan = w / 2 - doorW / 2;
  const frontBaysPerSide = Math.max(1, Math.floor(frontSideSpan / 3.4));
  addWindowedWallX({
    buckets,
    xStart: -w / 2,
    xEnd: -doorW / 2,
    z: d / 2,
    yBottom: baseY,
    wallHeight: groundWallH,
    wallThickness: wallT,
    bays: frontBaysPerSide,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignZ: 1,
  });
  addWindowedWallX({
    buckets,
    xStart: doorW / 2,
    xEnd: w / 2,
    z: d / 2,
    yBottom: baseY,
    wallHeight: groundWallH,
    wallThickness: wallT,
    bays: frontBaysPerSide,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignZ: 1,
  });
  // Doorway header transom & structural jamb casing
  const headerH = groundWallH - doorH;
  if (headerH > 0.15) {
    pushBox(buckets, 'facade_wall', doorW, headerH, wallT, 0, baseY + doorH + headerH / 2, d / 2);
    pushBox(buckets, 'reflective_glass', doorW - 0.4, Math.min(0.65, headerH - 0.2), 0.1, 0, baseY + doorH + 0.35, d / 2);
  }
  pushBox(buckets, 'mullion_dark', 0.18, doorH, wallT + 0.1, -doorW / 2, baseY + doorH / 2, d / 2);
  pushBox(buckets, 'mullion_dark', 0.18, doorH, wallT + 0.1, doorW / 2, baseY + doorH / 2, d / 2);
  pushBox(buckets, 'mullion_dark', doorW + 0.32, 0.16, wallT + 0.12, 0, baseY + doorH + 0.04, d / 2);

  // Rear, Left, and Right Ground Walls
  const rearBays = Math.max(2, Math.floor(w / 3.6));
  addWindowedWallX({
    buckets,
    xStart: -w / 2,
    xEnd: w / 2,
    z: -d / 2,
    yBottom: baseY,
    wallHeight: groundWallH,
    wallThickness: wallT,
    bays: rearBays,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignZ: -1,
  });
  const sideBays = Math.max(2, Math.floor(d / 3.8));
  addWindowedWallZ({
    buckets,
    x: -w / 2,
    zStart: -d / 2,
    zEnd: d / 2,
    yBottom: baseY,
    wallHeight: groundWallH,
    wallThickness: wallT,
    bays: sideBays,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignX: -1,
  });
  addWindowedWallZ({
    buckets,
    x: w / 2,
    zStart: -d / 2,
    zEnd: d / 2,
    yBottom: baseY,
    wallHeight: groundWallH,
    wallThickness: wallT,
    bays: sideBays,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignX: 1,
  });

  // Horizontal stringcourse belt trim between floors
  pushBox(buckets, 'trim_stone', w + 0.45, 0.24, d + 0.45, 0, floor1Y, 0);

  // 3. Upper Floors (1st floor + optional 2nd floor) + Walkable 1st Floor Slab & Corridor Balcony
  const f1TopY = hasFloor2 ? floor2Y : roofY;
  const f1Height = f1TopY - floor1Y;

  // Walkable 1st floor mezzanine slab inside front half of building (stairwell opens behind z = 0.2)
  const mezzGap = 2.6;
  pushBox(buckets, 'interior_tile', w - 0.35, 0.24, d * 0.44, 0, floor1Y + 0.04, d * 0.25);
  // Mezzanine interior overlooking railing (along z = 0.05)
  pushBox(buckets, 'metal_railings', w - mezzGap - 2.4, 0.07, 0.07, -1.2, floor1Y + 1.05, 0.08);
  for (let rx = -w / 2 + 1.0; rx <= w / 2 - mezzGap - 1.4; rx += 1.2) {
    pushCylinder(buckets, 'metal_railings', 0.025, 0.025, 0.96, 6, rx, floor1Y + 0.56, 0.08);
  }

  // Upper floor exterior walls
  addWindowedWallX({
    buckets,
    xStart: -w / 2,
    xEnd: w / 2,
    z: d / 2,
    yBottom: floor1Y,
    wallHeight: f1Height,
    wallThickness: wallT,
    bays: rearBays,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignZ: 1,
  });
  addWindowedWallX({
    buckets,
    xStart: -w / 2,
    xEnd: w / 2,
    z: -d / 2,
    yBottom: floor1Y,
    wallHeight: f1Height,
    wallThickness: wallT,
    bays: rearBays,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignZ: -1,
  });
  addWindowedWallZ({
    buckets,
    x: -w / 2,
    zStart: -d / 2,
    zEnd: d / 2,
    yBottom: floor1Y,
    wallHeight: f1Height,
    wallThickness: wallT,
    bays: sideBays,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignX: -1,
  });
  addWindowedWallZ({
    buckets,
    x: w / 2,
    zStart: -d / 2,
    zEnd: d / 2,
    yBottom: floor1Y,
    wallHeight: f1Height,
    wallThickness: wallT,
    bays: sideBays,
    facadeMat: 'facade_wall',
    trimMat: 'trim_stone',
    glassMat: 'reflective_glass',
    mullionMat: 'mullion_dark',
    outwardSignX: 1,
  });

  if (hasFloor2) {
    pushBox(buckets, 'trim_stone', w + 0.45, 0.24, d + 0.45, 0, floor2Y, 0);
    const f2Height = roofY - floor2Y;
    addWindowedWallX({
      buckets,
      xStart: -w / 2,
      xEnd: w / 2,
      z: d / 2,
      yBottom: floor2Y,
      wallHeight: f2Height,
      wallThickness: wallT,
      bays: rearBays,
      facadeMat: 'facade_wall',
      trimMat: 'trim_stone',
      glassMat: 'reflective_glass',
      mullionMat: 'mullion_dark',
      outwardSignZ: 1,
    });
    addWindowedWallX({
      buckets,
      xStart: -w / 2,
      xEnd: w / 2,
      z: -d / 2,
      yBottom: floor2Y,
      wallHeight: f2Height,
      wallThickness: wallT,
      bays: rearBays,
      facadeMat: 'facade_wall',
      trimMat: 'trim_stone',
      glassMat: 'reflective_glass',
      mullionMat: 'mullion_dark',
      outwardSignZ: -1,
    });
    addWindowedWallZ({
      buckets,
      x: -w / 2,
      zStart: -d / 2,
      zEnd: d / 2,
      yBottom: floor2Y,
      wallHeight: f2Height,
      wallThickness: wallT,
      bays: sideBays,
      facadeMat: 'facade_wall',
      trimMat: 'trim_stone',
      glassMat: 'reflective_glass',
      mullionMat: 'mullion_dark',
      outwardSignX: -1,
    });
    addWindowedWallZ({
      buckets,
      x: w / 2,
      zStart: -d / 2,
      zEnd: d / 2,
      yBottom: floor2Y,
      wallHeight: f2Height,
      wallThickness: wallT,
      bays: sideBays,
      facadeMat: 'facade_wall',
      trimMat: 'trim_stone',
      glassMat: 'reflective_glass',
      mullionMat: 'mullion_dark',
      outwardSignX: 1,
    });
  }

  // 4. Roof Slab, Parapets, Architectural Cornices, Water Tanks & Solar Array
  pushBox(buckets, 'trim_stone', w + 1.5, 0.44, d + verD + 0.6, 0, roofY + 0.22, verD / 2 - 0.15);
  pushBox(buckets, 'roof_accent', w + 1.65, 0.22, d + verD + 0.75, 0, roofY + 0.55, verD / 2 - 0.15);

  if (s.roofStyle === 'terracotta_gable') {
    const slopeTilt = 0.28;
    const slopeZ = (d + verD) * 0.56;
    pushBox(buckets, 'roof_accent', w + 1.6, 0.26, slopeZ, 0, roofY + 1.3, -d * 0.16, slopeTilt, 0, 0);
    pushBox(buckets, 'roof_accent', w + 1.6, 0.26, slopeZ, 0, roofY + 1.3, d * 0.34, -slopeTilt, 0, 0);
  } else {
    // Parapet wall & coping
    const paraH = 0.95;
    pushBox(buckets, 'facade_wall', w + 1.2, paraH, 0.28, 0, roofY + 0.66 + paraH / 2, d / 2 + verD - 0.1);
    pushBox(buckets, 'facade_wall', w + 1.2, paraH, 0.28, 0, roofY + 0.66 + paraH / 2, -d / 2 - 0.1);
    pushBox(buckets, 'facade_wall', 0.28, paraH, d + verD, -w / 2 - 0.45, roofY + 0.66 + paraH / 2, verD / 2 - 0.15);
    pushBox(buckets, 'facade_wall', 0.28, paraH, d + verD, w / 2 + 0.45, roofY + 0.66 + paraH / 2, verD / 2 - 0.15);
    // Stairwell headroom & rooftop water tanks + solar panels
    pushBox(buckets, 'facade_wall', 4.2, 2.5, 4.0, w * 0.25, roofY + 1.8, -d * 0.2);
    pushBox(buckets, 'roof_accent', 4.6, 0.24, 4.4, w * 0.25, roofY + 3.1, -d * 0.2);
    for (const tx of [-w * 0.28, -w * 0.18]) {
      pushCylinder(buckets, 'mullion_dark', 0.68, 0.72, 1.5, 12, tx, roofY + 1.4, -d * 0.22);
    }
    for (let sx = -w * 0.1; sx <= w * 0.15; sx += 2.6) {
      pushBox(buckets, 'reflective_glass', 2.1, 0.08, 1.4, sx, roofY + 1.05, 0.2, 0.35, 0, 0);
      pushBox(buckets, 'metal_railings', 1.8, 0.45, 0.08, sx, roofY + 0.85, 0.2);
    }
  }

  // Central roof clock/crest pediment feature on main facade
  pushBox(buckets, 'trim_stone', 4.2, 1.35, 0.45, 0, roofY + 1.15, d / 2 + verD - 0.05);
  pushBox(buckets, 'lab_accent', 3.6, 0.75, 0.18, 0, roofY + 1.18, d / 2 + verD + 0.18);

  // 5. Interior Partition Walls (matching `doors[1..]` openings cleanly!) & Grand Staircase
  for (const intDoor of asset.doors.slice(1)) {
    const px = intDoor.localX;
    const pz = intDoor.localZ;
    // Split partition wall along Z around doorway opening at pz
    const zMin = -d / 2 + 0.3;
    const zMax = d / 2 - 0.3;
    const gapMin = pz - intDoor.width / 2;
    const gapMax = pz + intDoor.width / 2;
    if (gapMin > zMin + 0.2) {
      pushBox(
        buckets,
        'facade_wall',
        0.26,
        groundWallH,
        gapMin - zMin,
        px,
        baseY + groundWallH / 2,
        (zMin + gapMin) / 2
      );
    }
    if (zMax > gapMax + 0.2) {
      pushBox(
        buckets,
        'facade_wall',
        0.26,
        groundWallH,
        zMax - gapMax,
        px,
        baseY + groundWallH / 2,
        (gapMax + zMax) / 2
      );
    }
    // Door lintel & wood frame
    const lintH = groundWallH - intDoor.height;
    if (lintH > 0.1) {
      pushBox(buckets, 'facade_wall', 0.26, lintH, intDoor.width, px, baseY + intDoor.height + lintH / 2, pz);
    }
    pushBox(buckets, 'wood_furnishings', 0.34, intDoor.height, 0.12, px, baseY + intDoor.height / 2, gapMin);
    pushBox(buckets, 'wood_furnishings', 0.34, intDoor.height, 0.12, px, baseY + intDoor.height / 2, gapMax);
  }

  // Interior Staircase (rises from z = -3.4 up to z = +0.6 at floor1Y)
  if (s.hasUpperFloorWalkable) {
    const rightWingLab = Boolean(asset.doors[1] && asset.doors[1].localX > 0);
    const stairXPos = asset.id === 'mcoerc' ? 5.4 : rightWingLab ? -w / 2 + 2.0 : w / 2 - 2.0;
    const stSteps = 12;
    const zA = -3.4;
    const zB = 0.6;
    for (let i = 0; i < stSteps; i++) {
      const t = (i + 0.5) / stSteps;
      const sz = THREE.MathUtils.lerp(zA, zB, t);
      const sy = THREE.MathUtils.lerp(baseY, floor1Y + 0.08, (i + 1) / stSteps);
      pushBox(buckets, 'plinth_stone', 2.0, sy - baseY, (zB - zA) / stSteps + 0.04, stairXPos, (baseY + sy) / 2, sz);
    }
    // Handrail along stairs
    const rise = floor1Y - baseY;
    const run = zB - zA;
    const railSlope = Math.atan2(rise, run);
    const railLen = Math.hypot(rise, run);
    const railX = stairXPos > 0 ? stairXPos - 0.92 : stairXPos + 0.92;
    pushBox(
      buckets,
      'metal_railings',
      0.06,
      0.06,
      railLen,
      railX,
      (baseY + floor1Y) / 2 + 0.9,
      (zA + zB) / 2,
      -railSlope,
      0,
      0
    );
  }

  // 6. Rich Institution-Specific Interior Props & Furnishings
  // Reception Counter near front-left foyer (offset clear of central doorway path)
  pushBox(buckets, 'wood_furnishings', 2.2, 1.05, 0.72, -1.9, baseY + 0.525, d / 2 - 2.1);
  pushBox(buckets, 'trim_stone', 2.3, 0.08, 0.82, -1.9, baseY + 1.08, d / 2 - 2.1);
  pushBox(buckets, 'screen_glow', 0.48, 0.32, 0.05, -2.0, baseY + 1.32, d / 2 - 2.1);

  if (asset.id === 'matoshri-nursing') {
    for (const bz of [-3.6, 0.2, 3.8]) {
      pushBox(buckets, 'metal_railings', 2.1, 0.14, 0.98, -6.2, baseY + 0.52, bz);
      pushBox(buckets, 'clinical_white', 1.98, 0.18, 0.92, -6.2, baseY + 0.68, bz);
      pushBox(buckets, 'clinical_white', 0.42, 0.1, 0.68, -7.0, baseY + 0.82, bz);
      pushBox(buckets, 'metal_railings', 0.08, 0.95, 0.98, -7.25, baseY + 0.48, bz);
    }
    addClassroomDeskCluster(buckets, 2.8, baseY, -1.6, 2, 2);
  } else if (asset.id === 'matoshri-pharmacy') {
    for (const bz of [-3.0, 1.2]) {
      pushBox(buckets, 'clinical_white', 3.4, 0.88, 1.05, 5.6, baseY + 0.44, bz);
      pushBox(buckets, 'mullion_dark', 3.48, 0.06, 1.12, 5.6, baseY + 0.91, bz);
      for (const fx of [4.6, 5.5, 6.4]) {
        pushCylinder(buckets, 'reflective_glass', 0.06, 0.11, 0.28, 10, fx, baseY + 1.08, bz);
      }
    }
    pushBox(buckets, 'wood_furnishings', 0.55, 2.3, 4.8, 8.2, baseY + 1.15, -1.2);
    addClassroomDeskCluster(buckets, -2.8, baseY, -1.6, 2, 2);
  } else if (asset.id === 'mcoerc') {
    addComputerWorkstations(buckets, -15.5, baseY, -3.2, 4, 'x');
    addComputerWorkstations(buckets, -15.5, baseY, 1.8, 4, 'x');
    pushBox(buckets, 'wood_furnishings', 4.6, 0.08, 1.8, 15.5, baseY + 0.76, 0.2);
    pushBox(buckets, 'metal_railings', 3.8, 0.72, 0.8, 15.5, baseY + 0.36, 0.2);
    for (const bx of [13.5, 16.5, 19.5]) {
      pushBox(buckets, 'wood_furnishings', 0.65, 2.35, 3.8, bx, baseY + 1.18, -4.4);
    }
    addClassroomDeskCluster(buckets, -2.2, baseY, -2.8, 2, 2);
  } else {
    const rightWingLab = Boolean(asset.doors[1] && asset.doors[1].localX > 0);
    const deskX = rightWingLab ? -3.2 : 2.6;
    const labX = rightWingLab ? 7.6 : -6.2;
    addClassroomDeskCluster(buckets, deskX, baseY, -1.8, 2, 2);
    addComputerWorkstations(buckets, labX, baseY, -1.8, 3, 'z');
    pushBox(buckets, 'wood_furnishings', 0.55, 2.2, 3.6, labX + (labX < 0 ? -1.8 : 1.8), baseY + 1.1, 2.2);
  }

  return { buckets, materials };
}

function mergeBucket(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geoms.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    if (!nonIdx.getAttribute('uv')) {
      const count = nonIdx.getAttribute('position').count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  if (!merged) throw new Error('mergeGeometries returned null');
  for (const g of geoms) g.dispose();
  return merged;
}

function exportBucketsToGltfAndGlb(
  asset: InstitutionAssetDef,
  buckets: BucketMap,
  materials: Record<string, MaterialDef>
): { glbBuffer: Buffer; gltfJson: string; triangleCount: number; meshNames: string[]; bounds: { min: number[]; max: number[] } } {
  const entries = Object.entries(buckets).filter(([, list]) => list.length > 0);
  const bufferParts: Buffer[] = [];
  let byteOffset = 0;

  const bufferViews: unknown[] = [];
  const accessors: unknown[] = [];
  const gltfMaterials: unknown[] = [];
  const meshes: unknown[] = [];
  const nodes: unknown[] = [];
  const meshNames: string[] = [];

  let totalTriangles = 0;
  const globalMin = [Infinity, Infinity, Infinity];
  const globalMax = [-Infinity, -Infinity, -Infinity];

  const pad4 = (len: number) => (4 - (len % 4)) % 4;

  entries.forEach(([matKey, geoms], idx) => {
    const merged = mergeBucket(geoms);
    const pos = merged.getAttribute('position') as THREE.BufferAttribute;
    const norm = merged.getAttribute('normal') as THREE.BufferAttribute;
    const uv = merged.getAttribute('uv') as THREE.BufferAttribute;

    totalTriangles += pos.count / 3;

    const posArr = new Float32Array(pos.array);
    const normArr = new Float32Array(norm.array);
    const uvArr = new Float32Array(uv.array);

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posArr.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = posArr[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
        if (v < globalMin[k]) globalMin[k] = v;
        if (v > globalMax[k]) globalMax[k] = v;
      }
    }

    const pushChunk = (typed: Float32Array): number => {
      const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
      const pad = pad4(buf.length);
      const viewIndex = bufferViews.length;
      bufferViews.push({
        buffer: 0,
        byteOffset,
        byteLength: buf.length,
        target: 34962, // ARRAY_BUFFER
      });
      bufferParts.push(buf);
      if (pad > 0) bufferParts.push(Buffer.alloc(pad));
      byteOffset += buf.length + pad;
      return viewIndex;
    };

    const posView = pushChunk(posArr);
    const normView = pushChunk(normArr);
    const uvView = pushChunk(uvArr);

    const posAccessor = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: 5126, // FLOAT
      count: pos.count,
      type: 'VEC3',
      min,
      max,
    });
    const normAccessor = accessors.length;
    accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: norm.count,
      type: 'VEC3',
    });
    const uvAccessor = accessors.length;
    accessors.push({
      bufferView: uvView,
      componentType: 5126,
      count: uv.count,
      type: 'VEC2',
    });

    const m = materials[matKey];
    const c = new THREE.Color(m.color);
    const matDef: Record<string, unknown> = {
      name: m.name,
      pbrMetallicRoughness: {
        baseColorFactor: [
          Number(c.r.toFixed(4)),
          Number(c.g.toFixed(4)),
          Number(c.b.toFixed(4)),
          m.opacity ?? 1.0,
        ],
        metallicFactor: m.metalness,
        roughnessFactor: m.roughness,
      },
      doubleSided: Boolean(m.doubleSided),
    };
    if (m.opacity !== undefined && m.opacity < 1) {
      matDef.alphaMode = 'BLEND';
    }
    if (m.emissive !== undefined) {
      const ec = new THREE.Color(m.emissive);
      const scale = m.emissiveIntensity ?? 1;
      matDef.emissiveFactor = [
        Number(Math.min(1, ec.r * scale).toFixed(4)),
        Number(Math.min(1, ec.g * scale).toFixed(4)),
        Number(Math.min(1, ec.b * scale).toFixed(4)),
      ];
    }
    gltfMaterials.push(matDef);

    const nodeName = `${asset.slug}_${matKey}`;
    meshNames.push(nodeName);
    meshes.push({
      name: nodeName,
      primitives: [
        {
          attributes: {
            POSITION: posAccessor,
            NORMAL: normAccessor,
            TEXCOORD_0: uvAccessor,
          },
          material: idx,
          mode: 4,
        },
      ],
    });
    nodes.push({
      name: nodeName,
      mesh: idx,
    });

    merged.dispose();
  });

  // Root architectural node wrapping all material parts
  const rootNodeIdx = nodes.length;
  nodes.push({
    name: `${asset.slug}_root`,
    children: entries.map((_, idx) => idx),
  });

  const binBuffer = Buffer.concat(bufferParts);

  const baseGltf = {
    asset: {
      version: '2.0',
      generator: 'KrishnaJourney-InstitutionArchBuilder/1.0',
      copyright: `${asset.name} (${asset.provenance})`,
    },
    scene: 0,
    scenes: [{ name: asset.name, nodes: [rootNodeIdx] }],
    nodes,
    meshes,
    materials: gltfMaterials,
    accessors,
    bufferViews,
  };

  // Runtime binary GLB
  const glbDoc = {
    ...baseGltf,
    buffers: [{ byteLength: binBuffer.length }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(glbDoc), 'utf8');
  const jsonPad = pad4(jsonBuf.length);
  if (jsonPad > 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

  const binPad = pad4(binBuffer.length);
  const binAligned = binPad > 0 ? Buffer.concat([binBuffer, Buffer.alloc(binPad, 0x00)]) : binBuffer;

  const totalLength = 12 + 8 + jsonBuf.length + 8 + binAligned.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonChunkHdr = Buffer.alloc(8);
  jsonChunkHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonChunkHdr.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binChunkHdr = Buffer.alloc(8);
  binChunkHdr.writeUInt32LE(binAligned.length, 0);
  binChunkHdr.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  const glbBuffer = Buffer.concat([header, jsonChunkHdr, jsonBuf, binChunkHdr, binAligned]);

  // Self-contained source GLTF with embedded base64 data URI
  const gltfDoc = {
    ...baseGltf,
    buffers: [
      {
        byteLength: binBuffer.length,
        uri: `data:application/octet-stream;base64,${binBuffer.toString('base64')}`,
      },
    ],
  };

  return {
    glbBuffer,
    gltfJson: JSON.stringify(gltfDoc, null, 2),
    triangleCount: Math.round(totalTriangles),
    meshNames,
    bounds: {
      min: globalMin.map((v) => Number(v.toFixed(3))),
      max: globalMax.map((v) => Number(v.toFixed(3))),
    },
  };
}

function main() {
  const outRoot = path.resolve(process.cwd(), 'public', 'assets', 'institutions');
  fs.mkdirSync(outRoot, { recursive: true });

  const registrySummaries: unknown[] = [];

  for (const asset of INSTITUTION_ASSETS) {
    const instDir = path.join(outRoot, asset.slug);
    const sourceDir = path.join(instDir, 'source');
    const runtimeDir = path.join(instDir, 'runtime');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.mkdirSync(runtimeDir, { recursive: true });

    const { buckets, materials } = buildInstitutionBuckets(asset);
    const exported = exportBucketsToGltfAndGlb(asset, buckets, materials);

    fs.writeFileSync(path.join(runtimeDir, 'model.glb'), exported.glbBuffer);
    fs.writeFileSync(path.join(sourceDir, 'building-source.gltf'), exported.gltfJson, 'utf8');
    fs.writeFileSync(
      path.join(sourceDir, 'architecture-spec.json'),
      JSON.stringify(
        {
          id: asset.id,
          worldId: asset.worldId,
          name: asset.name,
          address: asset.address,
          provenance: asset.provenance,
          provenanceNote: asset.provenanceNote,
          architecturalBasis: asset.architecturalBasis,
          missingReferencePhotos: asset.missingReferencePhotos,
          spec: asset.spec,
          doors: asset.doors,
          rooms: asset.rooms,
        },
        null,
        2
      ),
      'utf8'
    );

    const manifest = {
      id: asset.id,
      slug: asset.slug,
      name: asset.name,
      worldId: asset.worldId,
      provenance: asset.provenance,
      runtimeGlb: asset.runtimeGlbUrl,
      sourceGltf: asset.sourceGltfUrl,
      sourceSpec: asset.sourceSpecUrl,
      glbBytes: exported.glbBuffer.length,
      triangleCount: exported.triangleCount,
      meshParts: exported.meshNames,
      bounds: exported.bounds,
      rooms: asset.rooms,
      doors: asset.doors.map((d) => ({ id: d.id, label: d.label })),
      missingReferencePhotos: asset.missingReferencePhotos,
    };
    fs.writeFileSync(path.join(instDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
    registrySummaries.push(manifest);

    console.log(
      `[GLB Built] ${asset.slug}: ${(exported.glbBuffer.length / 1024).toFixed(1)} KB, ${exported.triangleCount} tris, ${exported.meshNames.length} draw-call parts`
    );
  }

  fs.writeFileSync(
    path.join(outRoot, 'registry.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalInstitutions: registrySummaries.length,
        institutions: registrySummaries,
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(`Done generating ${registrySummaries.length} institution GLB/GLTF packages under ${outRoot}`);
}

main();
