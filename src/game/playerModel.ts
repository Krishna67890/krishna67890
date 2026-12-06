import * as THREE from 'three';
import { CharacterCustomization, NpcAppearanceConfig } from '../types/game';
import { createContactShadowTexture } from './proceduralMaterials';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'interact'
  | 'sit'
  | 'punch'
  | 'kick'
  | 'block'
  | 'dodge';

export type NpcAnimMode = 'idle' | 'walk' | 'run' | 'talk' | 'guard' | 'attack' | 'stagger' | 'knockdown';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightKneePivot: THREE.Group;
  contactShadow: THREE.Mesh;
  updateCustomization: (custom: CharacterCustomization) => void;
  animate: (
    state: PlayerAnimState,
    elapsed: number,
    dt: number,
    heightAboveGround: number,
    speedNorm?: number
  ) => void;
  dispose: () => void;
}

export interface AnimatedNpcRig {
  group: THREE.Group;
  animate: (modeOrMoving: boolean | NpcAnimMode, elapsed: number, dt: number) => void;
}

function buildHumanHead(
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  glassMat: THREE.Material
): {
  headGroup: THREE.Group;
  classicHair: THREE.Group;
  texturedHair: THREE.Group;
  partedHair: THREE.Group;
  glassesGroup: THREE.Group;
} {
  const headGroup = new THREE.Group();

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.12, 14), skinMat);
  neck.position.y = 0.04;
  neck.castShadow = true;
  headGroup.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.118, 22, 18), skinMat);
  cranium.scale.set(0.92, 1.06, 0.98);
  cranium.position.set(0, 0.19, 0);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.056, 0.095, 16), skinMat);
  jaw.scale.set(0.92, 1, 0.88);
  jaw.position.set(0, 0.125, 0.02);
  jaw.castShadow = true;
  headGroup.add(jaw);

  const earGeo = new THREE.SphereGeometry(0.024, 10, 10);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.scale.set(0.45, 1.15, 0.75);
  leftEar.position.set(-0.108, 0.185, -0.005);
  const rightEar = leftEar.clone();
  rightEar.position.x = 0.108;
  headGroup.add(leftEar, rightEar);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.048, 8), skinMat);
  nose.rotation.x = Math.PI * 0.38;
  nose.position.set(0, 0.175, 0.116);
  headGroup.add(nose);

  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.25 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });

  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), scleraMat);
    sclera.scale.set(1.15, 0.78, 0.65);
    sclera.position.set(side * 0.042, 0.198, 0.102);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 10), irisMat);
    iris.position.set(side * 0.042, 0.198, 0.111);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.009, 0.012), browMat);
    brow.position.set(side * 0.042, 0.222, 0.106);
    brow.rotation.z = side * -0.06;

    headGroup.add(sclera, iris, brow);
  }

  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.008, 0.01),
    new THREE.MeshStandardMaterial({ color: 0x9b5a4a, roughness: 0.6 })
  );
  mouth.position.set(0, 0.132, 0.102);
  headGroup.add(mouth);

  const classicHair = new THREE.Group();
  const cCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.124, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.57),
    hairMat
  );
  cCap.scale.set(0.95, 1.05, 1.02);
  cCap.position.set(0, 0.198, -0.008);
  cCap.rotation.x = -0.2;
  const cBack = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.088, 0.09, 14), hairMat);
  cBack.position.set(0, 0.15, -0.035);
  classicHair.add(cCap, cBack);
  headGroup.add(classicHair);

  const texturedHair = new THREE.Group();
  const tBase = cCap.clone();
  texturedHair.add(tBase);
  for (let i = 0; i < 9; i++) {
    const lock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.034, 0), hairMat);
    const angle = -0.85 + (i / 8) * 1.7;
    lock.position.set(Math.sin(angle) * 0.075, 0.285 + (i % 2) * 0.014, 0.03 + Math.cos(angle) * 0.045);
    lock.scale.set(1.2, 0.85, 1.1);
    texturedHair.add(lock);
  }
  headGroup.add(texturedHair);

  const partedHair = new THREE.Group();
  const pCap = cCap.clone();
  const pSweep = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.036, 0.11), hairMat);
  pSweep.position.set(0.022, 0.278, 0.048);
  pSweep.rotation.set(0.16, 0.1, -0.14);
  partedHair.add(pCap, pSweep);
  headGroup.add(partedHair);

  const glassesGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.028, 0.008), glassMat);
    frame.position.set(side * 0.044, 0.198, 0.123);
    const lens = new THREE.Mesh(
      new THREE.PlaneGeometry(0.038, 0.021),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.8 })
    );
    lens.position.set(side * 0.044, 0.198, 0.128);
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.007, 0.11), glassMat);
    temple.position.set(side * 0.068, 0.198, 0.068);
    glassesGroup.add(frame, lens, temple);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.008), glassMat);
  bridge.position.set(0, 0.202, 0.124);
  glassesGroup.add(bridge);
  headGroup.add(glassesGroup);

  return { headGroup, classicHair, texturedHair, partedHair, glassesGroup };
}

export function createPlayerRig(initial: CharacterCustomization): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc88d64, roughness: 0.62, metalness: 0.04 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: initial.shirtColor, roughness: 0.68, metalness: 0.08 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: initial.pantsColor, roughness: 0.78, metalness: 0.06 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.46, metalness: 0.2 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.05 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: initial.accentColor,
    emissive: initial.accentColor,
    emissiveIntensity: 0.18,
    roughness: 0.35,
    metalness: 0.3,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.85, metalness: 0.04 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.85 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.14 });

  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const makeLeg = (xOffset: number): { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(xOffset, 0.88, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.42, 14), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), pantsMat);
    knee.add(kneeCap);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.052, 0.39, 14), pantsMat);
    shin.position.y = -0.195;
    shin.castShadow = true;
    knee.add(shin);

    const foot = new THREE.Group();
    foot.position.set(0, -0.39, 0);
    knee.add(foot);

    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.08, 0.25), shoeMat);
    shoeUpper.position.set(0, -0.02, 0.042);
    shoeUpper.castShadow = true;
    foot.add(shoeUpper);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), shoeMat);
    toeCap.scale.set(1.0, 0.68, 1.2);
    toeCap.position.set(0, -0.025, 0.14);
    foot.add(toeCap);

    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.032, 0.275), soleMat);
    shoeSole.position.set(0, -0.055, 0.05);
    foot.add(shoeSole);

    const heelAccent = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.025, 0.07), accentMat);
    heelAccent.position.set(0, -0.02, -0.055);
    foot.add(heelAccent);

    return { hip, knee, foot };
  };

  const leftLeg = makeLeg(-0.105);
  const rightLeg = makeLeg(0.105);
  bodyPivot.add(leftLeg.hip, rightLeg.hip);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.88, 0);
  bodyPivot.add(torsoPivot);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.158, 0.14, 16), pantsMat);
  pelvis.scale.set(1.12, 1, 0.78);
  pelvis.position.y = 0.05;
  pelvis.castShadow = true;
  torsoPivot.add(pelvis);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.148, 0.48, 18), shirtMat);
  chest.scale.set(1.15, 1, 0.75);
  chest.position.y = 0.34;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torsoPivot.add(chest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 8, 18), shirtMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.575, 0.01);
  torsoPivot.add(collar);

  const hoodieDetail = new THREE.Group();
  const hoodRest = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.034, 10, 18, Math.PI * 1.3), shirtMat);
  hoodRest.rotation.set(Math.PI * 0.45, 0, Math.PI * 0.85);
  hoodRest.position.set(0, 0.56, -0.06);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.03), shirtMat);
  pocket.position.set(0, 0.2, 0.125);
  const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.015), accentMat);
  emblem.position.set(0, 0.44, 0.138);
  hoodieDetail.add(hoodRest, pocket, emblem);
  torsoPivot.add(hoodieDetail);

  const schoolTieGroup = new THREE.Group();
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.26, 0.018), accentMat);
  tie.position.set(0, 0.42, 0.138);
  const badgePocket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.016), accentMat);
  badgePocket.position.set(0.09, 0.45, 0.135);
  schoolTieGroup.add(tie, badgePocket);
  torsoPivot.add(schoolTieGroup);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.14), packMat);
  backpack.position.set(0, 0.35, -0.18);
  backpack.castShadow = true;
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.2, 0.04), packMat);
  packPocket.position.set(0, 0.27, -0.255);
  const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.02), accentMat);
  packTrim.position.set(0, 0.43, -0.255);
  torsoPivot.add(backpack, packPocket, packTrim);

  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.44, 0.24), packMat);
    strap.position.set(side * 0.105, 0.36, -0.015);
    torsoPivot.add(strap);
  }

  const badgeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
  const badgePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), badgeMat);
  badgePlane.position.set(0, 0.31, -0.278);
  badgePlane.rotation.y = Math.PI;
  torsoPivot.add(badgePlane);

  const makeArm = (xOffset: number): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOffset, 0.54, 0);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), shirtMat);
    shoulder.add(shoulderCap);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.26, 12), shirtMat);
    upperArm.position.y = -0.13;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.036, 0.24, 12), skinMat);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), skinMat);
    hand.scale.set(0.85, 1.15, 0.65);
    hand.position.y = -0.255;
    hand.castShadow = true;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArm = makeArm(-0.235);
  const rightArm = makeArm(0.235);
  torsoPivot.add(leftArm.shoulder, rightArm.shoulder);

  const { headGroup, classicHair, texturedHair, partedHair, glassesGroup } = buildHumanHead(
    skinMat,
    hairMat,
    glassMat
  );
  headGroup.position.set(0, 0.58, 0.01);
  torsoPivot.add(headGroup);

  let customTex: THREE.Texture | null = null;

  const updateCustomization = (custom: CharacterCustomization) => {
    shirtMat.color.set(custom.shirtColor);
    pantsMat.color.set(custom.pantsColor);
    accentMat.color.set(custom.accentColor);
    accentMat.emissive.set(custom.accentColor);

    hoodieDetail.visible = custom.outfitStyle === 'tech_hoodie';
    schoolTieGroup.visible = custom.outfitStyle === 'school';

    classicHair.visible = custom.hairStyle === 'classic';
    texturedHair.visible = custom.hairStyle === 'textured';
    partedHair.visible = custom.hairStyle === 'parted';
    glassesGroup.visible = custom.glasses;

    if (custom.customPhotoDataUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(custom.customPhotoDataUrl, (tex) => {
        if (customTex) customTex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        customTex = tex;
        badgeMat.map = tex;
        badgeMat.opacity = 1;
        badgeMat.needsUpdate = true;
      });
    } else {
      badgeMat.map = null;
      badgeMat.opacity = 0;
      badgeMat.needsUpdate = true;
    }
  };

  updateCustomization(initial);

  // Continuous gait phase integration eliminates foot-sliding / snapping on speed changes
  let gaitPhase = 0;
  let interactTimer = 0;

  const animate: PlayerRig['animate'] = (state, elapsed, dt, heightAboveGround, speedNorm) => {
    if (state === 'interact') {
      interactTimer = 0.42;
    } else if (interactTimer > 0) {
      interactTimer = Math.max(0, interactTimer - dt);
    }

    const isMovingState = state === 'walk' || state === 'run' || state === 'sprint';
    const norm =
      speedNorm !== undefined
        ? THREE.MathUtils.clamp(speedNorm, 0, 1.1)
        : state === 'sprint'
          ? 1.0
          : state === 'run'
            ? 0.62
            : state === 'walk'
              ? 0.34
              : 0;

    if (isMovingState) {
      // Stride frequency tracks actual ground velocity continuously so feet match floor contact
      const effectiveFreq = THREE.MathUtils.lerp(4.4, 12.2, Math.min(1, norm));
      gaitPhase += effectiveFreq * dt;
      if (gaitPhase > Math.PI * 200) gaitPhase -= Math.PI * 200;
    }

    let leftHipTarget = 0;
    let rightHipTarget = 0;
    let leftKneeTarget = 0.04;
    let rightKneeTarget = 0.04;
    let leftFootTarget = 0;
    let rightFootTarget = 0;
    let leftArmTarget = 0;
    let rightArmTarget = 0;
    let leftArmOutTarget = 0.04;
    let rightArmOutTarget = -0.04;
    let elbowBend = -0.16;
    let torsoLean = 0;
    let torsoTwist = 0;
    let bob = 0;

    if (isMovingState) {
      const amp = THREE.MathUtils.lerp(0.24, 0.78, Math.min(1, norm));
      const swing = Math.sin(gaitPhase) * amp;
      leftHipTarget = swing;
      rightHipTarget = -swing;

      // Knee lifts cleanly on swing-forward recovery leg and straightens slightly at ground plant
      const kneeLift = THREE.MathUtils.lerp(0.28, 0.92, Math.min(1, norm));
      leftKneeTarget = Math.max(0, -Math.cos(gaitPhase)) * kneeLift + 0.05;
      rightKneeTarget = Math.max(0, Math.cos(gaitPhase)) * kneeLift + 0.05;

      leftFootTarget = Math.sin(gaitPhase + 0.5) * 0.22 * Math.min(1, norm);
      rightFootTarget = Math.sin(gaitPhase + Math.PI + 0.5) * 0.22 * Math.min(1, norm);

      leftArmTarget = -swing * 0.76;
      rightArmTarget = swing * 0.76;
      elbowBend = THREE.MathUtils.lerp(-0.22, -1.04, Math.min(1, norm));
      torsoLean = THREE.MathUtils.lerp(0.03, 0.18, Math.min(1, norm));
      torsoTwist = Math.sin(gaitPhase) * THREE.MathUtils.lerp(0.03, 0.095, Math.min(1, norm));
      bob = Math.abs(Math.sin(gaitPhase)) * THREE.MathUtils.lerp(0.015, 0.062, Math.min(1, norm));
    } else if (state === 'jump') {
      leftHipTarget = -0.34;
      rightHipTarget = 0.28;
      leftKneeTarget = 0.82;
      rightKneeTarget = 0.42;
      leftFootTarget = 0.2;
      rightFootTarget = -0.15;
      leftArmTarget = -0.72;
      rightArmTarget = -0.58;
      leftArmOutTarget = 0.22;
      rightArmOutTarget = -0.22;
      elbowBend = -0.52;
      torsoLean = 0.08;
      bob = 0.02;
    } else if (state === 'fall') {
      leftHipTarget = -0.22;
      rightHipTarget = 0.18;
      leftKneeTarget = 0.58;
      rightKneeTarget = 0.48;
      leftFootTarget = 0.16;
      rightFootTarget = 0.12;
      leftArmTarget = -0.95;
      rightArmTarget = -0.95;
      leftArmOutTarget = 0.42;
      rightArmOutTarget = -0.42;
      elbowBend = -0.42;
      torsoLean = -0.05;
    } else if (state === 'land') {
      leftHipTarget = -0.22;
      rightHipTarget = -0.22;
      leftKneeTarget = 0.62;
      rightKneeTarget = 0.62;
      leftFootTarget = -0.18;
      rightFootTarget = -0.18;
      leftArmTarget = 0.26;
      rightArmTarget = 0.26;
      leftArmOutTarget = 0.16;
      rightArmOutTarget = -0.16;
      elbowBend = -0.56;
      torsoLean = 0.16;
      bob = -0.11;
    } else if (state === 'sit') {
      leftHipTarget = -1.32;
      rightHipTarget = -1.32;
      leftKneeTarget = 1.28;
      rightKneeTarget = 1.28;
      leftArmTarget = -0.76;
      rightArmTarget = -0.76;
      elbowBend = -0.58;
      torsoLean = -0.06;
      bob = -0.34;
    } else if (state === 'punch') {
      leftHipTarget = -0.18;
      rightHipTarget = 0.22;
      leftKneeTarget = 0.25;
      rightKneeTarget = 0.18;
      leftArmTarget = -0.75;
      rightArmTarget = -1.55;
      elbowBend = -0.12;
      torsoLean = 0.18;
      torsoTwist = -0.45;
      bob = -0.04;
    } else if (state === 'kick') {
      leftHipTarget = 0.12;
      rightHipTarget = -1.35;
      leftKneeTarget = 0.15;
      rightKneeTarget = 0.12;
      leftArmTarget = -0.55;
      rightArmTarget = 0.42;
      leftArmOutTarget = 0.35;
      rightArmOutTarget = -0.35;
      elbowBend = -0.65;
      torsoLean = -0.18;
      torsoTwist = 0.28;
      bob = 0.04;
    } else if (state === 'block') {
      leftHipTarget = -0.16;
      rightHipTarget = 0.16;
      leftKneeTarget = 0.28;
      rightKneeTarget = 0.28;
      leftArmTarget = -1.18;
      rightArmTarget = -1.18;
      leftArmOutTarget = -0.22;
      rightArmOutTarget = 0.22;
      elbowBend = -1.45;
      torsoLean = 0.08;
      bob = -0.06;
    } else if (state === 'dodge') {
      leftHipTarget = -0.52;
      rightHipTarget = 0.35;
      leftKneeTarget = 0.72;
      rightKneeTarget = 0.65;
      leftArmTarget = -0.65;
      rightArmTarget = 0.45;
      elbowBend = -0.9;
      torsoLean = 0.45;
      bob = -0.14;
    } else {
      // Relaxed natural idle breathing + slight weight shift
      bob = Math.sin(elapsed * 2.0) * 0.008;
      elbowBend = -0.14 - Math.sin(elapsed * 2.0) * 0.03;
      leftArmOutTarget = 0.06;
      rightArmOutTarget = -0.06;
      leftHipTarget = Math.sin(elapsed * 0.9) * 0.02;
      rightHipTarget = -Math.sin(elapsed * 0.9) * 0.02;
    }

    const d = 16;
    leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, leftHipTarget, d, dt);
    rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, rightHipTarget, d, dt);
    leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, leftKneeTarget, d, dt);
    rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, rightKneeTarget, d, dt);
    leftLeg.foot.rotation.x = THREE.MathUtils.damp(leftLeg.foot.rotation.x, leftFootTarget, d, dt);
    rightLeg.foot.rotation.x = THREE.MathUtils.damp(rightLeg.foot.rotation.x, rightFootTarget, d, dt);

    leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, leftArmTarget, d, dt);
    leftArm.shoulder.rotation.z = THREE.MathUtils.damp(leftArm.shoulder.rotation.z, leftArmOutTarget, d, dt);
    leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, elbowBend, d, dt);

    const rightTarget = interactTimer > 0 ? -1.12 : rightArmTarget;
    const rightElbowTarget = interactTimer > 0 ? -0.62 : elbowBend;
    rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, rightTarget, d, dt);
    rightArm.shoulder.rotation.z = THREE.MathUtils.damp(rightArm.shoulder.rotation.z, rightArmOutTarget, d, dt);
    rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, rightElbowTarget, d, dt);

    torsoPivot.rotation.x = THREE.MathUtils.damp(torsoPivot.rotation.x, torsoLean, 12, dt);
    torsoPivot.rotation.y = THREE.MathUtils.damp(torsoPivot.rotation.y, torsoTwist, 12, dt);
    bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, bob, d, dt);
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, Math.sin(elapsed * 0.65) * 0.06, 8, dt);

    contactShadow.position.y = -heightAboveGround + 0.025;
    const shadowScale = THREE.MathUtils.clamp(1 - heightAboveGround * 0.14, 0.45, 1.05);
    contactShadow.scale.setScalar(shadowScale);
    shadowMat.opacity = THREE.MathUtils.clamp(0.56 - heightAboveGround * 0.08, 0.14, 0.56);
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    });
    shadowTex.dispose();
    if (customTex) customTex.dispose();
  };

  return {
    root,
    bodyPivot,
    torsoPivot,
    headGroup,
    leftArmPivot: leftArm.shoulder,
    rightArmPivot: rightArm.shoulder,
    leftElbowPivot: leftArm.elbow,
    rightElbowPivot: rightArm.elbow,
    leftLegPivot: leftLeg.hip,
    rightLegPivot: rightLeg.hip,
    leftKneePivot: leftLeg.knee,
    rightKneePivot: rightLeg.knee,
    contactShadow,
    updateCustomization,
    animate,
    dispose,
  };
}

export function createRealisticNpcMesh(
  appearance: NpcAppearanceConfig,
  accentHex: string,
  showMarker = true
): AnimatedNpcRig {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc88d64, roughness: 0.64 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: appearance.shirtColor, roughness: 0.68 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: appearance.pantsColor, roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });

  const bodyGroup = new THREE.Group();
  g.add(bodyGroup);

  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.44,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  g.add(contactShadow);

  const makeNpcLeg = (sx: number): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(sx, 0.84, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.064, 0.4, 12), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.05, 0.38, 12), pantsMat);
    shin.position.y = -0.19;
    shin.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.22), shoeMat);
    shoe.position.set(0, -0.4, 0.035);
    shoe.castShadow = true;
    knee.add(shin, shoe);

    bodyGroup.add(hip);
    return { hip, knee };
  };

  const leftLeg = makeNpcLeg(-0.1);
  const rightLeg = makeNpcLeg(0.1);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.145, 0.56, 16), shirtMat);
  torso.scale.set(1.12, 1, 0.75);
  torso.position.y = 1.14;
  torso.castShadow = true;
  bodyGroup.add(torso);

  if (appearance.hasBackpack) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.34, 0.13),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
    );
    pack.position.set(0, 1.15, -0.17);
    pack.castShadow = true;
    bodyGroup.add(pack);
  }

  const makeNpcArm = (sx: number): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx, 1.38, 0);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.24, 10), shirtMat);
    upper.position.y = -0.12;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.24, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.22, 10), skinMat);
    forearm.position.y = -0.11;
    forearm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), skinMat);
    hand.position.y = -0.23;
    elbow.add(forearm, hand);

    bodyGroup.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArm = makeNpcArm(-0.23);
  const rightArm = makeNpcArm(0.23);

  const { headGroup, classicHair, texturedHair, partedHair, glassesGroup } = buildHumanHead(
    skinMat,
    hairMat,
    glassMat
  );
  classicHair.visible = appearance.hairStyle === 'classic';
  texturedHair.visible = appearance.hairStyle === 'textured';
  partedHair.visible = appearance.hairStyle === 'parted';
  glassesGroup.visible = Boolean(appearance.glasses);
  headGroup.position.set(0, 1.44, 0);
  bodyGroup.add(headGroup);

  let diamond: THREE.Mesh | null = null;
  if (showMarker) {
    diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.095, 0),
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.78 })
    );
    diamond.position.y = 2.02;
    g.add(diamond);
  }

  let walkPhase = 0;

  const animate: AnimatedNpcRig['animate'] = (modeOrMoving, elapsed, dt) => {
    const mode: NpcAnimMode =
      typeof modeOrMoving === 'boolean' ? (modeOrMoving ? 'walk' : 'idle') : modeOrMoving;

    if (mode === 'walk') {
      walkPhase += 6.2 * dt;
    } else if (mode === 'run') {
      walkPhase += 10.4 * dt;
    }

    const moving = mode === 'walk' || mode === 'run';
    const swingAmp = mode === 'run' ? 0.72 : 0.42;
    const swing = moving ? Math.sin(walkPhase) * swingAmp : 0;
    const leftKnee = moving ? Math.max(0, -Math.cos(walkPhase)) * (mode === 'run' ? 0.78 : 0.46) + 0.05 : 0.04;
    const rightKnee = moving ? Math.max(0, Math.cos(walkPhase)) * (mode === 'run' ? 0.78 : 0.46) + 0.05 : 0.04;

    leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, swing, 14, dt);
    rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, -swing, 14, dt);
    leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, leftKnee, 14, dt);
    rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, rightKnee, 14, dt);

    if (mode === 'talk') {
      const gestureL = -0.35 + Math.sin(elapsed * 3.4) * 0.16;
      const gestureR = -0.58 + Math.cos(elapsed * 4.1) * 0.24;
      leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, gestureL, 10, dt);
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, gestureR, 10, dt);
      leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, -0.58, 10, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, -0.78, 10, dt);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, Math.sin(elapsed * 2.8) * 0.08, 8, dt);
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, Math.sin(elapsed * 1.4) * 0.1, 8, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0, 12, dt);
      bodyGroup.position.y = Math.sin(elapsed * 2.4) * 0.01;
    } else if (mode === 'guard') {
      leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, -1.12, 14, dt);
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, -1.12, 14, dt);
      leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, -1.35, 14, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, -1.35, 14, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0.08, 12, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, -0.04, 12, dt);
    } else if (mode === 'attack') {
      leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, -0.65, 18, dt);
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, -1.52, 18, dt);
      leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, -0.9, 18, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, -0.15, 18, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0.16, 16, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, -0.02, 16, dt);
    } else if (mode === 'stagger') {
      leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, -0.35, 16, dt);
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, 0.35, 16, dt);
      leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, -0.45, 16, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, -0.45, 16, dt);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, -0.25, 12, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, -0.26, 14, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, -0.06, 14, dt);
    } else if (mode === 'knockdown') {
      leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, -0.8, 12, dt);
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, -0.8, 12, dt);
      leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, 1.1, 12, dt);
      rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, 1.1, 12, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0.28, 12, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, -0.52, 12, dt);
    } else {
      leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, -swing * 0.78, 12, dt);
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, swing * 0.78, 12, dt);
      const elbowTarget = mode === 'run' ? -0.85 : mode === 'walk' ? -0.34 : -0.14;
      leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, elbowTarget, 12, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, elbowTarget, 12, dt);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, 0, 8, dt);
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, Math.sin(elapsed * 0.9) * 0.12, 8, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, mode === 'run' ? 0.14 : 0, 12, dt);
      bodyGroup.position.y =
        moving
          ? Math.abs(Math.sin(walkPhase)) * (mode === 'run' ? 0.045 : 0.025)
          : Math.sin(elapsed * 2.0) * 0.008;
    }

    if (diamond) {
      diamond.visible = mode !== 'knockdown';
      diamond.rotation.y = elapsed * 1.8;
      diamond.position.y = 2.02 + Math.sin(elapsed * 2.4) * 0.07;
    }
  };

  return { group: g, animate };
}
