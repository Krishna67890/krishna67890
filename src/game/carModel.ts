import * as THREE from 'three';
import { createContactShadowTexture } from './proceduralMaterials';

export interface PersonalCarRig {
  root: THREE.Group;
  bodyTiltGroup: THREE.Group;
  steeringWheel: THREE.Group;
  cockpitCameraLocalPos: THREE.Vector3;
  driverSeatLocalPos: THREE.Vector3;
  exitDoorLocalOffset: THREE.Vector3;
  exitDoorRightOffset: THREE.Vector3;
  exitDoorRearOffset: THREE.Vector3;
  animate: (params: {
    speed: number;
    steerAngle: number;
    throttle: number;
    braking: boolean;
    reversing: boolean;
    headlightsOn: boolean;
    indicator?: -1 | 0 | 1;
    damageLevel?: number;
    dt: number;
    elapsed: number;
  }) => void;
  setPaintColor: (hex: number) => void;
  dispose: () => void;
}

function createNumberPlateTexture(text: string, bg = '#f8fafc', fg = '#0f172a'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 26, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IND', 13, 40);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = fg;
    ctx.font = 'bold 28px monospace';
    ctx.fillText(text, 140, 42);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDashboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, 230, 108);
    ctx.strokeStyle = '#6366f1';
    ctx.strokeRect(264, 10, 238, 108);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('NASHIK NAV', 26, 42);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText('KRISHNACODERS OS', 26, 72);
    ctx.fillStyle = '#22c55e';
    ctx.fillText('GPS ONLINE', 26, 100);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('RPM / DRIVE', 284, 44);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(284, 62, 165, 16);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(452, 62, 30, 16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px monospace';
    ctx.fillText('MH 15 KR 2026', 284, 102);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPersonalCarRig(paintHex = 0x1d4ed8): PersonalCarRig {
  const root = new THREE.Group();
  const bodyTiltGroup = new THREE.Group();
  root.add(bodyTiltGroup);

  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.66,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 5.25), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // Materials (clearcoat metallic paint + fast reflective physical glass without expensive transmission pass)
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.62,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.56, metalness: 0.3 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.94,
    envMapIntensity: 1.35,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
    envMapIntensity: 1.25,
  });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.4 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.32,
    roughness: 0.06,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.08 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x172033, roughness: 0.72, metalness: 0.1 });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.35,
    roughness: 0.15,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.3,
    roughness: 0.25,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  const indLeftMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  const indRightMat = indLeftMat.clone();

  const plateTex = createNumberPlateTexture('MH 15 KR 2026');
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 });
  const dashTex = createDashboardTexture();
  const dashMat = new THREE.MeshStandardMaterial({
    map: dashTex,
    emissiveMap: dashTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });

  // Lower chassis tub & bumpers
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 4.35), trimMat);
  underbody.position.set(0, 0.36, 0);
  underbody.castShadow = true;
  bodyTiltGroup.add(underbody);

  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.46, 4.46), paintMat);
  mainBody.position.set(0, 0.64, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  bodyTiltGroup.add(mainBody);

  // Side skirts & wheel-arch flares for sleek sports-sedan silhouette
  for (const sx of [-0.95, 0.95]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 2.2), trimMat);
    skirt.position.set(sx, 0.38, 0);
    bodyTiltGroup.add(skirt);

    for (const wz of [1.42, -1.42]) {
      const flare = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.86), trimMat);
      flare.position.set(sx, 0.62, wz);
      bodyTiltGroup.add(flare);
    }
  }

  // Sloped front hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 1.38), paintMat);
  hood.position.set(0, 0.89, 1.44);
  hood.rotation.x = 0.08;
  hood.castShadow = true;
  bodyTiltGroup.add(hood);

  // Rear deck & spoiler
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.15, 0.84), paintMat);
  trunk.position.set(0, 0.91, -1.78);
  trunk.castShadow = true;
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.24), trimMat);
  spoiler.position.set(0, 1.07, -2.08);
  const spoilerStanchionL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.14), trimMat);
  spoilerStanchionL.position.set(-0.55, 1.0, -2.06);
  const spoilerStanchionR = spoilerStanchionL.clone();
  spoilerStanchionR.position.x = 0.55;
  bodyTiltGroup.add(trunk, spoiler, spoilerStanchionL, spoilerStanchionR);

  // Front grille & bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.26, 0.18), trimMat);
  frontBumper.position.set(0, 0.45, 2.24);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.22, 0.08), trimMat);
  grille.position.set(0, 0.66, 2.24);
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.035, 0.09), chromeMat);
  grilleBar.position.set(0, 0.67, 2.25);
  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), chromeMat);
  emblem.position.set(0, 0.72, 2.27);
  bodyTiltGroup.add(frontBumper, grille, grilleBar, emblem);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 0.2), trimMat);
  rearBumper.position.set(0, 0.44, -2.23);
  bodyTiltGroup.add(rearBumper);

  // Number plates front & rear
  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.12), plateMat);
  frontPlate.position.set(0, 0.46, 2.34);
  const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.12), plateMat);
  rearPlate.position.set(0, 0.54, -2.34);
  rearPlate.rotation.y = Math.PI;
  bodyTiltGroup.add(frontPlate, rearPlate);

  // Cabin Pillars & Roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.98), paintMat);
  roof.position.set(0, 1.48, -0.22);
  roof.castShadow = true;
  bodyTiltGroup.add(roof);

  for (const sx of [-0.66, 0.66]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.75), chromeMat);
    rail.position.set(sx, 1.54, -0.22);
    bodyTiltGroup.add(rail);
  }

  for (const sx of [-0.76, 0.76]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.7, 0.085), trimMat);
    aPillar.position.set(sx, 1.18, 0.85);
    aPillar.rotation.x = -0.56;
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.62, 0.12), trimMat);
    bPillar.position.set(sx * 1.04, 1.17, -0.22);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, 0.14), trimMat);
    cPillar.position.set(sx, 1.18, -1.25);
    cPillar.rotation.x = 0.45;
    bodyTiltGroup.add(aPillar, bPillar, cPillar);
  }

  // Transparent glass
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.78), glassMat);
  windshield.position.set(0, 1.18, 0.88);
  windshield.rotation.x = -0.56;
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.72), glassMat);
  rearGlass.position.set(0, 1.18, -1.28);
  rearGlass.rotation.x = 0.52;
  rearGlass.rotation.y = Math.PI;
  const sideWinL = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 0.48), glassMat);
  sideWinL.position.set(0.81, 1.19, -0.22);
  sideWinL.rotation.y = Math.PI / 2;
  const sideWinR = sideWinL.clone();
  sideWinR.position.x = -0.81;
  sideWinR.rotation.y = -Math.PI / 2;
  bodyTiltGroup.add(windshield, rearGlass, sideWinL, sideWinR);

  // Side mirrors
  for (const sx of [-0.98, 0.98]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.08), trimMat);
    stalk.position.set(sx * 0.92, 0.94, 0.64);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.12), paintMat);
    housing.position.set(sx, 0.96, 0.62);
    bodyTiltGroup.add(stalk, housing);
  }

  // Interior Cabin: floor, seats, dashboard, and RHD steering wheel
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 2.05), interiorMat);
  cabinFloor.position.set(0, 0.52, -0.15);
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.34, 0.44), interiorMat);
  dashBase.position.set(0, 0.88, 0.62);
  const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.24), dashMat);
  dashScreen.position.set(0, 0.94, 0.395);
  dashScreen.rotation.y = Math.PI;
  bodyTiltGroup.add(cabinFloor, dashBase, dashScreen);

  for (const sx of [-0.38, 0.38]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.48), seatMat);
    cushion.position.set(sx, 0.6, 0.02);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.12), seatMat);
    backrest.position.set(sx, 0.9, -0.2);
    backrest.rotation.x = -0.14;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), seatMat);
    headrest.position.set(sx, 1.24, -0.25);
    bodyTiltGroup.add(cushion, backrest, headrest);
  }

  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 10), trimMat);
  steeringColumn.position.set(-0.38, 0.92, 0.42);
  steeringColumn.rotation.x = Math.PI / 2 - 0.32;
  bodyTiltGroup.add(steeringColumn);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.38, 0.97, 0.28);
  steeringWheel.rotation.x = -0.32;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 10, 24), trimMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 14), chromeMat);
  wheelHub.rotation.x = Math.PI / 2;
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.026, 0.02), trimMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.02), trimMat);
  spokeV.position.y = -0.07;
  steeringWheel.add(wheelRim, wheelHub, spokeH, spokeV);
  bodyTiltGroup.add(steeringWheel);

  // Headlights, brake lights, reverse lights & light cones
  const beamCones: THREE.Mesh[] = [];
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), headlightMat);
    hl.position.set(sx, 0.69, 2.23);
    bodyTiltGroup.add(hl);

    const beamGeo = new THREE.ConeGeometry(1.55, 11, 14, 1, true);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.x = -Math.PI / 2 + 0.08;
    beam.position.set(sx, 0.45, 7.6);
    bodyTiltGroup.add(beam);
    beamCones.push(beam);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.06), brakeMat);
    tl.position.set(sx, 0.72, -2.23);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), reverseMat);
    rl.position.set(sx * 0.68, 0.64, -2.23);
    const indMat = sx < 0 ? indRightMat : indLeftMat;
    const indF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.07), indMat);
    indF.position.set(sx * 1.18, 0.67, 2.24);
    const indR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.07), indMat);
    indR.position.set(sx * 1.18, 0.72, -2.24);
    bodyTiltGroup.add(tl, rl, indF, indR);
  }

  // Hood damage smoke puffs (shown when vehicle HP is low)
  const smokeGroup = new THREE.Group();
  smokeGroup.position.set(0, 1.05, 1.55);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.45, depthWrite: false });
  const smokePuffs: THREE.Mesh[] = [];
  for (let p = 0; p < 3; p++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24 + p * 0.07, 8, 6), smokeMat);
    puff.position.set((p - 1) * 0.16, p * 0.35, -p * 0.18);
    smokeGroup.add(puff);
    smokePuffs.push(puff);
  }
  smokeGroup.visible = false;
  bodyTiltGroup.add(smokeGroup);

  // Wheels + suspension pivots
  const wheelMeshes: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const wheelPositions: Array<{ x: number; z: number; front: boolean }> = [
    { x: -0.92, z: 1.42, front: true },
    { x: 0.92, z: 1.42, front: true },
    { x: -0.92, z: -1.42, front: false },
    { x: 0.92, z: -1.42, front: false },
  ];

  wheelPositions.forEach((wp) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wp.x, 0.34, wp.z);
    root.add(steerPivot);
    if (wp.front) frontSteerPivots.push(steerPivot);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);
    wheelMeshes.push(spinGroup);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 22), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.25, 16), rimMat);
    rim.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.265, 12), chromeMat);
    hub.rotation.z = Math.PI / 2;
    spinGroup.add(tire, rim, hub);

    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.036, 0.39), trimMat);
      spoke.rotation.x = (s / 5) * Math.PI;
      spinGroup.add(spoke);
    }

    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.11), caliperMat);
    caliper.position.set(wp.x > 0 ? -0.04 : 0.04, 0.04, -0.14);
    steerPivot.add(caliper);
  });

  let wheelSpin = 0;

  const animate: PersonalCarRig['animate'] = ({
    speed,
    steerAngle,
    throttle,
    braking,
    reversing,
    headlightsOn,
    indicator = 0,
    damageLevel = 0,
    dt,
    elapsed,
  }) => {
    wheelSpin += (speed / 0.34) * dt;
    wheelMeshes.forEach((w) => {
      w.rotation.x = wheelSpin;
    });
    frontSteerPivots.forEach((p) => {
      p.rotation.y = THREE.MathUtils.damp(p.rotation.y, steerAngle, 16, dt);
    });
    steeringWheel.rotation.z = THREE.MathUtils.damp(steeringWheel.rotation.z, -steerAngle * 2.2, 16, dt);

    const targetPitch = braking ? 0.036 : throttle > 0 ? -0.022 * throttle : 0;
    const targetRoll = -steerAngle * Math.min(Math.abs(speed) * 0.009, 0.09);
    const speedVib = Math.abs(speed) > 1 ? Math.sin(elapsed * 26) * 0.006 * Math.min(1, Math.abs(speed) / 28) : 0;
    bodyTiltGroup.rotation.x = THREE.MathUtils.damp(bodyTiltGroup.rotation.x, targetPitch, 10, dt);
    bodyTiltGroup.rotation.z = THREE.MathUtils.damp(bodyTiltGroup.rotation.z, targetRoll, 10, dt);
    bodyTiltGroup.position.y = THREE.MathUtils.damp(bodyTiltGroup.position.y, speedVib, 16, dt);

    headlightMat.emissiveIntensity = headlightsOn ? 2.4 : 0.28;
    beamCones.forEach((b) => {
      b.visible = headlightsOn;
    });
    brakeMat.emissiveIntensity = braking ? 2.8 : headlightsOn ? 0.85 : 0.25;
    reverseMat.emissiveIntensity = reversing ? 2.2 : 0;

    const blinkPulse = Math.sin(elapsed * 8.5) > 0 ? 2.8 : 0.1;
    indLeftMat.emissiveIntensity = indicator === -1 ? blinkPulse : 0;
    indRightMat.emissiveIntensity = indicator === 1 ? blinkPulse : 0;

    smokeGroup.visible = damageLevel > 0.55;
    if (smokeGroup.visible) {
      smokePuffs.forEach((puff, idx) => {
        const phase = (elapsed * 1.4 + idx * 0.33) % 1;
        puff.position.y = phase * 1.1;
        puff.scale.setScalar(0.6 + phase * 1.1);
      });
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat.dispose());
      }
    });
    shadowTex.dispose();
    plateTex.dispose();
    dashTex.dispose();
  };

  return {
    root,
    bodyTiltGroup,
    steeringWheel,
    cockpitCameraLocalPos: new THREE.Vector3(-0.38, 1.24, 0.02),
    driverSeatLocalPos: new THREE.Vector3(-0.38, 0.32, 0.04),
    exitDoorLocalOffset: new THREE.Vector3(-1.75, 0, 0.1),
    exitDoorRightOffset: new THREE.Vector3(1.75, 0, 0.1),
    exitDoorRearOffset: new THREE.Vector3(0, 0, -2.95),
    animate,
    setPaintColor: (hex: number) => {
      paintMat.color.setHex(hex);
    },
    dispose,
  };
}

export type TrafficVehicleVariant = 'sedan' | 'suv' | 'auto' | 'bus';

export function createTrafficVehicleMesh(
  variant: TrafficVehicleVariant,
  colorHex: number
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.7 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.9 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.8 });

  if (variant === 'auto') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.62, 2.25), darkMat);
    lower.position.y = 0.52;
    lower.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.82, 1.75), bodyMat);
    canopy.position.set(0, 1.22, -0.18);
    canopy.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.08), glassMat);
    visor.position.set(0, 1.14, 0.92);
    visor.rotation.x = -0.25;
    g.add(lower, canopy, visor);
    const wheelCoords = [
      [0, 0.22, 0.9],
      [-0.56, 0.22, -0.78],
      [0.56, 0.22, -0.78],
    ];
    wheelCoords.forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12), darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      g.add(w);
    });
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), headMat);
    hl.position.set(0, 0.62, 1.14);
    g.add(hl);
    return g;
  }

  if (variant === 'bus') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.18, 7.6), bodyMat);
    hull.position.y = 1.48;
    hull.castShadow = true;
    hull.receiveShadow = true;
    const winStrip = new THREE.Mesh(new THREE.BoxGeometry(2.41, 0.72, 6.7), glassMat);
    winStrip.position.set(0, 1.88, 0.15);
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.88, 0.08), glassMat);
    frontGlass.position.set(0, 1.85, 3.81);
    g.add(hull, winStrip, frontGlass);
    [
      [-1.08, 0.44, 2.3],
      [1.08, 0.44, 2.3],
      [-1.08, 0.44, -2.3],
      [1.08, 0.44, -2.3],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.28, 14), darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      g.add(w);
    });
    for (const sx of [-0.85, 0.85]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), headMat);
      hl.position.set(sx, 0.72, 3.82);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.06), tailMat);
      tl.position.set(sx, 0.78, -3.82);
      g.add(hl, tl);
    }
    return g;
  }

  const isSuv = variant === 'suv';
  const baseH = isSuv ? 0.56 : 0.44;
  const cabH = isSuv ? 0.56 : 0.45;
  const cabLen = isSuv ? 2.45 : 1.9;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.82, baseH, 4.18), bodyMat);
  base.position.y = 0.34 + baseH * 0.5;
  base.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, cabH, cabLen), glassMat);
  cabin.position.set(0, 0.34 + baseH + cabH * 0.48, isSuv ? -0.35 : -0.18);
  cabin.castShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, cabLen - 0.18), bodyMat);
  roof.position.set(0, 0.34 + baseH + cabH, isSuv ? -0.35 : -0.18);
  g.add(base, cabin, roof);

  [
    [-0.88, 0.32, 1.32],
    [0.88, 0.32, 1.32],
    [-0.88, 0.32, -1.32],
    [0.88, 0.32, -1.32],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14), darkMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    g.add(w);
  });

  for (const sx of [-0.65, 0.65]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.05), headMat);
    hl.position.set(sx, 0.62, 2.1);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.05), tailMat);
    tl.position.set(sx, 0.64, -2.1);
    g.add(hl, tl);
  }

  return g;
}
