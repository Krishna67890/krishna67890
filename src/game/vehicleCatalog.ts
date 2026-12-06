import * as THREE from 'three';
import { VehicleCategory } from '../types/game';
import { createPersonalCarRig, PersonalCarRig } from './carModel';
import { createContactShadowTexture } from './proceduralMaterials';

export interface VehicleSpec {
  category: VehicleCategory;
  label: string;
  topSpeed: number;
  reverseSpeed: number;
  accelLow: number;
  accelHigh: number;
  turnRate: number;
  drag: number;
  fuelBurn: number;
  collisionRadius: number;
  twoWheeler: boolean;
  openCabin: boolean;
  sirenCapable: boolean;
  defaultColor: number;
}

export const VEHICLE_SPECS: Record<VehicleCategory, VehicleSpec> = {
  personal_sedan: {
    category: 'personal_sedan',
    label: 'Personal Sedan (MH 15 KR 2026)',
    topSpeed: 39,
    reverseSpeed: -12,
    accelLow: 23,
    accelHigh: 14,
    turnRate: 1.0,
    drag: 1.85,
    fuelBurn: 0.34,
    collisionRadius: 1.45,
    twoWheeler: false,
    openCabin: false,
    sirenCapable: false,
    defaultColor: 0x1d4ed8,
  },
  hatchback: {
    category: 'hatchback',
    label: 'City Hatchback',
    topSpeed: 34,
    reverseSpeed: -11,
    accelLow: 21,
    accelHigh: 12.5,
    turnRate: 1.12,
    drag: 1.9,
    fuelBurn: 0.28,
    collisionRadius: 1.35,
    twoWheeler: false,
    openCabin: false,
    sirenCapable: false,
    defaultColor: 0xe2e8f0,
  },
  suv: {
    category: 'suv',
    label: 'Nashik Highway SUV',
    topSpeed: 37,
    reverseSpeed: -12,
    accelLow: 20,
    accelHigh: 13.5,
    turnRate: 0.92,
    drag: 1.75,
    fuelBurn: 0.42,
    collisionRadius: 1.6,
    twoWheeler: false,
    openCabin: false,
    sirenCapable: false,
    defaultColor: 0x334155,
  },
  sports: {
    category: 'sports',
    label: 'KRISHNA GT Sports Coupe',
    topSpeed: 48,
    reverseSpeed: -14,
    accelLow: 29,
    accelHigh: 18,
    turnRate: 1.18,
    drag: 1.65,
    fuelBurn: 0.48,
    collisionRadius: 1.45,
    twoWheeler: false,
    openCabin: false,
    sirenCapable: false,
    defaultColor: 0xdc2626,
  },
  scooter: {
    category: 'scooter',
    label: 'City Commuter Scooter',
    topSpeed: 28,
    reverseSpeed: -5,
    accelLow: 20,
    accelHigh: 11,
    turnRate: 1.38,
    drag: 2.2,
    fuelBurn: 0.18,
    collisionRadius: 0.78,
    twoWheeler: true,
    openCabin: true,
    sirenCapable: false,
    defaultColor: 0x38bdf8,
  },
  motorcycle: {
    category: 'motorcycle',
    label: 'Street Motorcycle',
    topSpeed: 41,
    reverseSpeed: -5,
    accelLow: 28,
    accelHigh: 16.5,
    turnRate: 1.34,
    drag: 2.0,
    fuelBurn: 0.22,
    collisionRadius: 0.82,
    twoWheeler: true,
    openCabin: true,
    sirenCapable: false,
    defaultColor: 0xf97316,
  },
  auto: {
    category: 'auto',
    label: 'Nashik Auto-Rickshaw',
    topSpeed: 26,
    reverseSpeed: -8,
    accelLow: 18.5,
    accelHigh: 10.5,
    turnRate: 1.42,
    drag: 2.3,
    fuelBurn: 0.25,
    collisionRadius: 1.05,
    twoWheeler: false,
    openCabin: true,
    sirenCapable: false,
    defaultColor: 0xfacc15,
  },
  bus: {
    category: 'bus',
    label: 'Citilinc City Bus',
    topSpeed: 25,
    reverseSpeed: -8,
    accelLow: 12.5,
    accelHigh: 8.5,
    turnRate: 0.68,
    drag: 1.5,
    fuelBurn: 0.55,
    collisionRadius: 2.35,
    twoWheeler: false,
    openCabin: false,
    sirenCapable: false,
    defaultColor: 0xdc2626,
  },
  police_car: {
    category: 'police_car',
    label: 'Nashik Police Patrol Interceptor',
    topSpeed: 43,
    reverseSpeed: -13,
    accelLow: 26,
    accelHigh: 16,
    turnRate: 1.08,
    drag: 1.75,
    fuelBurn: 0.36,
    collisionRadius: 1.45,
    twoWheeler: false,
    openCabin: false,
    sirenCapable: true,
    defaultColor: 0xf8fafc,
  },
  ambulance: {
    category: 'ambulance',
    label: 'Emergency Medical Ambulance',
    topSpeed: 36,
    reverseSpeed: -11,
    accelLow: 19,
    accelHigh: 13,
    turnRate: 0.88,
    drag: 1.7,
    fuelBurn: 0.44,
    collisionRadius: 1.75,
    twoWheeler: false,
    openCabin: false,
    sirenCapable: true,
    defaultColor: 0xf8fafc,
  },
  van: {
    category: 'van',
    label: 'Delivery & Campus Van',
    topSpeed: 31,
    reverseSpeed: -10,
    accelLow: 17,
    accelHigh: 11.5,
    turnRate: 0.9,
    drag: 1.8,
    fuelBurn: 0.38,
    collisionRadius: 1.65,
    twoWheeler: false,
    openCabin: false,
    sirenCapable: false,
    defaultColor: 0x059669,
  },
};

export interface VehicleRig extends PersonalCarRig {
  category: VehicleCategory;
  spec: VehicleSpec;
  setSirenActive?: (active: boolean) => void;
  setPaintColor: (hex: number) => void;
}

export function createVehicleRig(category: VehicleCategory, paintHex?: number): VehicleRig {
  const spec = VEHICLE_SPECS[category];
  if (category === 'personal_sedan') {
    const base = createPersonalCarRig(paintHex);
    return {
      ...base,
      category,
      spec,
    };
  }

  const color = paintHex ?? spec.defaultColor;
  const root = new THREE.Group();
  const bodyTiltGroup = new THREE.Group();
  root.add(bodyTiltGroup);

  const steeringWheel = new THREE.Group();
  const wheelMeshes: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];

  const shadowTex = createContactShadowTexture();
  const shadowW = category === 'bus' ? 3.2 : spec.twoWheeler ? 1.15 : 2.65;
  const shadowL = category === 'bus' ? 8.2 : spec.twoWheeler ? 2.4 : 4.75;
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowW, shadowL),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.45,
    roughness: 0.28,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.62, metalness: 0.25 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.36,
    roughness: 0.08,
    metalness: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.35,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.3,
  });
  const indLeftMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });
  const indRightMat = indLeftMat.clone();

  const addWheel = (wx: number, wy: number, wz: number, radius: number, width: number, front: boolean) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wy, wz);
    root.add(steerPivot);
    if (front) frontSteerPivots.push(steerPivot);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);
    wheelMeshes.push(spinGroup);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    spinGroup.add(tire, rim);
  };

  let cockpitCam = new THREE.Vector3(-0.36, 1.24, 0.06);
  let driverSeat = new THREE.Vector3(-0.36, 0.32, 0.04);
  let exitLeft = new THREE.Vector3(-1.7, 0, 0.1);
  let exitRight = new THREE.Vector3(1.7, 0, 0.1);
  let exitRear = new THREE.Vector3(0, 0, -2.85);
  let wheelRadius = 0.32;

  let sirenActive = false;
  let sirenRedMat: THREE.MeshStandardMaterial | null = null;
  let sirenBlueMat: THREE.MeshStandardMaterial | null = null;

  if (category === 'scooter' || category === 'motorcycle') {
    const isMoto = category === 'motorcycle';
    wheelRadius = isMoto ? 0.31 : 0.24;
    addWheel(0, wheelRadius, isMoto ? 0.72 : 0.62, wheelRadius, 0.14, true);
    addWheel(0, wheelRadius, isMoto ? -0.68 : -0.58, wheelRadius, 0.16, false);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, isMoto ? 0.34 : 0.26, isMoto ? 1.38 : 1.24),
      paintMat
    );
    frame.position.set(0, isMoto ? 0.62 : 0.42, 0);
    frame.castShadow = true;
    bodyTiltGroup.add(frame);

    const frontShield = new THREE.Mesh(
      new THREE.BoxGeometry(isMoto ? 0.34 : 0.44, isMoto ? 0.44 : 0.66, 0.22),
      paintMat
    );
    frontShield.position.set(0, isMoto ? 0.88 : 0.78, isMoto ? 0.48 : 0.46);
    frontShield.rotation.x = -0.22;
    bodyTiltGroup.add(frontShield);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.64), trimMat);
    seat.position.set(0, isMoto ? 0.82 : 0.72, -0.18);
    bodyTiltGroup.add(seat);

    steeringWheel.position.set(0, isMoto ? 1.06 : 1.04, isMoto ? 0.48 : 0.42);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.64, 8), trimMat);
    bar.rotation.z = Math.PI / 2;
    steeringWheel.add(bar);
    bodyTiltGroup.add(steeringWheel);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), headlightMat);
    hl.position.set(0, isMoto ? 0.96 : 0.94, isMoto ? 0.64 : 0.58);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.05), brakeMat);
    tl.position.set(0, isMoto ? 0.78 : 0.68, isMoto ? -0.78 : -0.7);
    bodyTiltGroup.add(hl, tl);

    cockpitCam = new THREE.Vector3(0, 1.52, -0.04);
    driverSeat = new THREE.Vector3(0, 0.46, -0.12);
    exitLeft = new THREE.Vector3(-1.05, 0, 0);
    exitRight = new THREE.Vector3(1.05, 0, 0);
    exitRear = new THREE.Vector3(0, 0, -1.5);
  } else if (category === 'auto') {
    wheelRadius = 0.23;
    addWheel(0, 0.23, 0.92, 0.23, 0.16, true);
    addWheel(-0.58, 0.23, -0.76, 0.23, 0.17, false);
    addWheel(0.58, 0.23, -0.76, 0.23, 0.17, false);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.56, 2.3), trimMat);
    lower.position.set(0, 0.5, 0);
    lower.castShadow = true;
    const yellowBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.26, 2.25), paintMat);
    yellowBody.position.set(0, 0.85, -0.05);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.12, 1.85), trimMat);
    roof.position.set(0, 1.66, -0.2);
    const frontApron = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.24), paintMat);
    frontApron.position.set(0, 0.78, 0.98);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.48, 0.06), glassMat);
    visor.position.set(0, 1.32, 0.86);
    visor.rotation.x = -0.28;
    for (const sx of [-0.58, 0.58]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 8), trimMat);
      post.position.set(sx, 1.25, -0.95);
      const frontPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 8), trimMat);
      frontPost.position.set(sx * 0.82, 1.28, 0.68);
      bodyTiltGroup.add(post, frontPost);
    }
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), headlightMat);
    hl.position.set(0, 0.68, 1.12);
    bodyTiltGroup.add(lower, yellowBody, roof, frontApron, visor, hl);

    steeringWheel.position.set(0, 1.0, 0.68);
    const hbar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.58, 8), trimMat);
    hbar.rotation.z = Math.PI / 2;
    steeringWheel.add(hbar);
    bodyTiltGroup.add(steeringWheel);

    cockpitCam = new THREE.Vector3(0, 1.34, 0.16);
    driverSeat = new THREE.Vector3(0, 0.42, 0.12);
    exitLeft = new THREE.Vector3(-1.3, 0, 0.1);
    exitRight = new THREE.Vector3(1.3, 0, 0.1);
    exitRear = new THREE.Vector3(0, 0, -1.85);
  } else if (category === 'bus') {
    wheelRadius = 0.44;
    for (const [wx, wz, front] of [
      [-1.12, 2.35, true],
      [1.12, 2.35, true],
      [-1.12, -2.35, false],
      [1.12, -2.35, false],
    ] as Array<[number, number, boolean]>) {
      addWheel(wx, 0.44, wz, 0.44, 0.28, front);
    }
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.25, 7.8), paintMat);
    hull.position.set(0, 1.56, 0);
    hull.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.26, 7.82), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    stripe.position.set(0, 1.15, 0);
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.78, 6.8), glassMat);
    winBand.position.set(0, 1.98, 0.15);
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.92, 0.08), glassMat);
    frontGlass.position.set(0, 1.94, 3.91);
    bodyTiltGroup.add(hull, stripe, winBand, frontGlass);
    for (const sx of [-0.85, 0.85]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.06), headlightMat);
      hl.position.set(sx, 0.72, 3.92);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), brakeMat);
      tl.position.set(sx, 0.78, -3.92);
      bodyTiltGroup.add(hl, tl);
    }
    cockpitCam = new THREE.Vector3(-0.62, 2.02, 3.35);
    driverSeat = new THREE.Vector3(-0.62, 1.12, 3.05);
    exitLeft = new THREE.Vector3(-2.0, 0, 2.2);
    exitRight = new THREE.Vector3(2.0, 0, 2.2);
    exitRear = new THREE.Vector3(0, 0, -4.6);
  } else {
    // 4-wheelers: hatchback, suv, sports, police_car, ambulance, van
    const isSports = category === 'sports';
    const isSuv = category === 'suv';
    const isAmbOrVan = category === 'ambulance' || category === 'van';
    const isHatch = category === 'hatchback';
    const isPolice = category === 'police_car';

    const bodyW = isAmbOrVan ? 2.0 : isSuv ? 1.94 : 1.84;
    const bodyL = isHatch ? 3.8 : isAmbOrVan ? 4.65 : isSports ? 4.35 : 4.28;
    const baseH = isSports ? 0.36 : isAmbOrVan ? 0.65 : isSuv ? 0.56 : 0.45;
    const cabH = isAmbOrVan ? 0.92 : isSuv ? 0.58 : isSports ? 0.4 : 0.48;
    const cabL = isAmbOrVan ? 3.3 : isHatch ? 2.2 : isSuv ? 2.45 : 1.95;
    const cabZ = isAmbOrVan ? -0.45 : isHatch ? -0.35 : isSuv ? -0.32 : -0.18;
    wheelRadius = isSuv || isAmbOrVan ? 0.35 : 0.32;

    const wz = bodyL * 0.32;
    const wx = bodyW * 0.48;
    for (const [xPos, zPos, front] of [
      [-wx, wz, true],
      [wx, wz, true],
      [-wx, -wz, false],
      [wx, -wz, false],
    ] as Array<[number, number, boolean]>) {
      addWheel(xPos, wheelRadius, zPos, wheelRadius, 0.22, front);
    }

    const base = new THREE.Mesh(new THREE.BoxGeometry(bodyW, baseH, bodyL), paintMat);
    base.position.set(0, wheelRadius + baseH * 0.52, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    bodyTiltGroup.add(base);

    const roofY = wheelRadius + baseH + cabH;
    const cabMat = isAmbOrVan ? paintMat : glassMat;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.86, cabH, cabL), cabMat);
    cabin.position.set(0, wheelRadius + baseH + cabH * 0.48, cabZ);
    cabin.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.84, 0.08, cabL - 0.16), paintMat);
    roof.position.set(0, roofY, cabZ);
    bodyTiltGroup.add(cabin, roof);

    if (isAmbOrVan) {
      const frontScreen = new THREE.Mesh(new THREE.PlaneGeometry(bodyW * 0.78, cabH * 0.68), glassMat);
      frontScreen.position.set(0, wheelRadius + baseH + cabH * 0.45, cabZ + cabL / 2 + 0.02);
      bodyTiltGroup.add(frontScreen);
    }

    if (isSports) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.26), trimMat);
      wing.position.set(0, wheelRadius + baseH + 0.22, -bodyL * 0.45);
      bodyTiltGroup.add(wing);
    }

    if (isPolice) {
      const doorBand = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW + 0.03, 0.26, 2.0),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 })
      );
      doorBand.position.set(0, wheelRadius + baseH * 0.54, 0);
      bodyTiltGroup.add(doorBand);
    }

    if (category === 'ambulance') {
      const redCrossMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.35 });
      for (const sx of [-bodyW / 2 - 0.02, bodyW / 2 + 0.02]) {
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.55, 0.16), redCrossMat);
        vBar.position.set(sx, wheelRadius + baseH + 0.38, -0.5);
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.55), redCrossMat);
        hBar.position.set(sx, wheelRadius + baseH + 0.38, -0.5);
        bodyTiltGroup.add(vBar, hBar);
      }
    }

    if (spec.sirenCapable) {
      sirenRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.35 });
      sirenBlueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.35 });
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.24), trimMat);
      barBase.position.set(0, roofY + 0.08, cabZ + 0.25);
      const podL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), sirenRedMat);
      podL.position.set(-0.28, roofY + 0.14, cabZ + 0.25);
      const podR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), sirenBlueMat);
      podR.position.set(0.28, roofY + 0.14, cabZ + 0.25);
      bodyTiltGroup.add(barBase, podL, podR);
    }

    for (const sx of [-bodyW * 0.34, bodyW * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.06), headlightMat);
      hl.position.set(sx, wheelRadius + baseH * 0.58, bodyL / 2 + 0.01);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.06), brakeMat);
      tl.position.set(sx, wheelRadius + baseH * 0.62, -bodyL / 2 - 0.01);
      const indMat = sx < 0 ? indRightMat : indLeftMat;
      const indF = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.07), indMat);
      indF.position.set(sx * 1.25, wheelRadius + baseH * 0.58, bodyL / 2 + 0.01);
      const indR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.07), indMat);
      indR.position.set(sx * 1.25, wheelRadius + baseH * 0.62, -bodyL / 2 - 0.01);
      bodyTiltGroup.add(hl, tl, indF, indR);
    }

    steeringWheel.position.set(-0.36, wheelRadius + baseH + 0.18, 0.38);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 18), trimMat);
    steeringWheel.add(rim);
    bodyTiltGroup.add(steeringWheel);

    cockpitCam = new THREE.Vector3(-0.36, roofY - 0.18, cabZ + 0.32);
    driverSeat = new THREE.Vector3(-0.36, wheelRadius + 0.05, cabZ + 0.24);
    exitLeft = new THREE.Vector3(-bodyW * 0.92, 0, 0.1);
    exitRight = new THREE.Vector3(bodyW * 0.92, 0, 0.1);
    exitRear = new THREE.Vector3(0, 0, -bodyL * 0.68);
  }

  let wheelSpin = 0;

  const smokeGroup = new THREE.Group();
  smokeGroup.position.set(0, 1.0, 1.2);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.44, depthWrite: false });
  const smokePuffs: THREE.Mesh[] = [];
  for (let p = 0; p < 3; p++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.2 + p * 0.06, 7, 5), smokeMat);
    puff.position.set((p - 1) * 0.14, p * 0.3, -p * 0.15);
    smokeGroup.add(puff);
    smokePuffs.push(puff);
  }
  smokeGroup.visible = false;
  bodyTiltGroup.add(smokeGroup);

  const animate: VehicleRig['animate'] = ({
    speed,
    steerAngle,
    throttle,
    braking,
    headlightsOn,
    indicator = 0,
    damageLevel = 0,
    dt,
    elapsed,
  }) => {
    wheelSpin += (speed / wheelRadius) * dt;
    wheelMeshes.forEach((w) => {
      w.rotation.x = wheelSpin;
    });
    frontSteerPivots.forEach((p) => {
      p.rotation.y = THREE.MathUtils.damp(p.rotation.y, steerAngle, 16, dt);
    });
    if (spec.twoWheeler || category === 'auto') {
      steeringWheel.rotation.y = THREE.MathUtils.damp(steeringWheel.rotation.y, steerAngle, 14, dt);
      bodyTiltGroup.rotation.z = THREE.MathUtils.damp(
        bodyTiltGroup.rotation.z,
        spec.twoWheeler ? -steerAngle * Math.min(Math.abs(speed) * 0.022, 0.26) : -steerAngle * 0.07,
        10,
        dt
      );
    } else {
      steeringWheel.rotation.z = THREE.MathUtils.damp(steeringWheel.rotation.z, -steerAngle * 2.1, 14, dt);
      const targetPitch = braking ? 0.032 : throttle > 0 ? -0.02 * throttle : 0;
      const targetRoll = -steerAngle * Math.min(Math.abs(speed) * 0.009, 0.085);
      const speedVib = Math.abs(speed) > 1 ? Math.sin(elapsed * 24) * 0.005 * Math.min(1, Math.abs(speed) / 26) : 0;
      bodyTiltGroup.rotation.x = THREE.MathUtils.damp(bodyTiltGroup.rotation.x, targetPitch, 10, dt);
      bodyTiltGroup.rotation.z = THREE.MathUtils.damp(bodyTiltGroup.rotation.z, targetRoll, 10, dt);
      bodyTiltGroup.position.y = THREE.MathUtils.damp(bodyTiltGroup.position.y, speedVib, 16, dt);
    }

    headlightMat.emissiveIntensity = headlightsOn ? 2.2 : 0.32;
    brakeMat.emissiveIntensity = braking ? 2.6 : headlightsOn ? 0.85 : 0.28;

    const blinkPulse = Math.sin(elapsed * 8.5) > 0 ? 2.8 : 0.1;
    indLeftMat.emissiveIntensity = indicator === -1 ? blinkPulse : 0;
    indRightMat.emissiveIntensity = indicator === 1 ? blinkPulse : 0;

    smokeGroup.visible = damageLevel > 0.55;
    if (smokeGroup.visible) {
      smokePuffs.forEach((puff, idx) => {
        const phase = (elapsed * 1.4 + idx * 0.33) % 1;
        puff.position.y = phase * 1.0;
        puff.scale.setScalar(0.6 + phase * 1.0);
      });
    }

    if (sirenRedMat && sirenBlueMat) {
      if (sirenActive) {
        const pulse = Math.sin(elapsed * 14) > 0;
        sirenRedMat.emissiveIntensity = pulse ? 3.2 : 0.15;
        sirenBlueMat.emissiveIntensity = pulse ? 0.15 : 3.2;
      } else {
        sirenRedMat.emissiveIntensity = 0.25;
        sirenBlueMat.emissiveIntensity = 0.25;
      }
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
  };

  return {
    category,
    spec,
    root,
    bodyTiltGroup,
    steeringWheel,
    cockpitCameraLocalPos: cockpitCam,
    driverSeatLocalPos: driverSeat,
    exitDoorLocalOffset: exitLeft,
    exitDoorRightOffset: exitRight,
    exitDoorRearOffset: exitRear,
    setSirenActive: (active) => {
      sirenActive = active;
    },
    setPaintColor: (hex: number) => {
      paintMat.color.setHex(hex);
    },
    animate,
    dispose,
  };
}
