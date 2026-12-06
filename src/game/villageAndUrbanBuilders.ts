import * as THREE from 'three';
import { UrbanCommercialStripDef, VillageLandmarkDef } from './nashikCityCoords';
import { createGroundTexture, createSignTexture, createTerracottaRoofTexture } from './proceduralMaterials';
import { addCollider, addRotatedCollider, ColliderBox } from './worldBuilder';

/**
 * Builds an authentic Nashik rural village settlement cluster:
 * - Warm mud-brick & whitewashed village homes with pitched Mangalore-tile roofs & front ota veranda
 * - Banyan tree stone chowk platform + optional village Mandir (temple with saffron flag)
 * - Optional Gram Panchayat elevated water tank
 * - Instanced agricultural vineyard trellises / sugarcane-wheat rows & haystacks
 * - Kirana & village chai kiosk with readable signboard
 */
export function buildVillageCluster(
  def: VillageLandmarkDef,
  anisotropy: number,
  colliders: ColliderBox[]
): THREE.Group {
  const root = new THREE.Group();
  root.position.set(def.x, 0, def.z);
  root.rotation.y = def.facingYaw;

  const ox = def.x;
  const oz = def.z;
  const yaw = def.facingYaw;

  const soilTex = createGroundTexture('#7a5b3a', '#5f4429', 'grass', anisotropy, 4, 4);
  const villageGround = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 38),
    new THREE.MeshStandardMaterial({ map: soilTex, roughness: 0.94 })
  );
  villageGround.rotation.x = -Math.PI / 2;
  villageGround.position.set(0, 0.025, 0);
  villageGround.receiveShadow = true;
  root.add(villageGround);

  const roofTex = createTerracottaRoofTexture(anisotropy);
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 });
  const limeWallColors = [0xfef3c7, 0xfde68a, 0xe7e5e4, 0xffedd5];

  const addVillageCottage = (lx: number, lz: number, w: number, d: number, wallCol: number, rotLocal = 0) => {
    const c = new THREE.Group();
    c.position.set(lx, 0, lz);
    c.rotation.y = rotLocal;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.42, d + 1.4), stoneMat);
    plinth.position.set(0, 0.21, 0.4);
    plinth.receiveShadow = true;
    c.add(plinth);

    const wallH = 3.1;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, wallH, d),
      new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.86 })
    );
    body.position.set(0, 0.42 + wallH / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    c.add(body);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.9, 4),
      roofMat
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 0.42 + wallH + 0.92, 0);
    roof.castShadow = true;
    c.add(roof);

    // Front veranda wooden posts & blue wood door
    for (const px of [-w * 0.36, w * 0.36]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, wallH, 8), woodMat);
      post.position.set(px, 0.42 + wallH / 2, d / 2 + 0.65);
      c.add(post);
    }
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.05, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.72 })
    );
    door.position.set(0, 0.42 + 1.02, d / 2 + 0.04);
    c.add(door);

    const winMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
    for (const wx of [-w * 0.28, w * 0.28]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.14), winMat);
      win.position.set(wx, 1.95, d / 2 + 0.04);
      c.add(win);
    }

    root.add(c);
    addRotatedCollider(colliders, ox, oz, lx, lz, w + 0.4, d + 0.6, yaw + rotLocal, 4.5);
  };

  addVillageCottage(-13, -7, 6.2, 5.2, limeWallColors[0]);
  addVillageCottage(13, -7, 6.6, 5.0, limeWallColors[1]);
  addVillageCottage(-13, 8, 5.6, 4.8, limeWallColors[2], Math.PI);

  // Kirana & Gram Chai Stall + Signboard
  const kirana = new THREE.Group();
  kirana.position.set(12.5, 0, 8.5);
  const kBody = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 3.0, 4.4),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.82 })
  );
  kBody.position.set(0, 1.5, 0);
  kBody.castShadow = true;
  kirana.add(kBody);

  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(6.0, 0.14, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 })
  );
  awning.position.set(0, 2.45, -2.5);
  awning.rotation.x = -0.22;
  kirana.add(awning);

  const kSignTex = createSignTexture(def.name, 'Gram Kirana & Fresh Tea Stall', '#14532d', '#fbbf24', '#ffffff');
  const kSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 1.05),
    new THREE.MeshBasicMaterial({ map: kSignTex, side: THREE.DoubleSide })
  );
  kSign.position.set(0, 3.55, -2.1);
  kSign.rotation.y = Math.PI;
  kirana.add(kSign);
  root.add(kirana);
  addRotatedCollider(colliders, ox, oz, 12.5, 8.5, 5.8, 4.8, yaw, 3.6);

  // Central Banyan Tree + Stone Ota Chowk Platform
  const ota = new THREE.Mesh(
    new THREE.CylinderGeometry(3.6, 3.9, 0.65, 16),
    new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 })
  );
  ota.position.set(0, 0.325, 1.5);
  ota.receiveShadow = true;
  ota.castShadow = true;
  root.add(ota);
  addRotatedCollider(colliders, ox, oz, 0, 1.5, 2.4, 2.4, yaw, 4.0);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.05, 4.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x573b26, roughness: 0.92 })
  );
  trunk.position.set(0, 2.5, 1.5);
  trunk.castShadow = true;
  root.add(trunk);

  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 });
  for (const [cx, cy, cz, cr] of [
    [0, 5.4, 1.5, 3.3],
    [-2.0, 4.9, 1.0, 2.4],
    [2.1, 4.9, 1.8, 2.4],
    [0, 5.0, -0.4, 2.2],
  ] as Array<[number, number, number, number]>) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), canopyMat);
    leaf.position.set(cx, cy, cz);
    leaf.castShadow = true;
    root.add(leaf);
  }

  // Village Chowk Name Board
  const chowkTex = createSignTexture(def.name, def.subtitle, '#1c1917', '#84cc16', '#f7fee7');
  const chowkBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 1.35),
    new THREE.MeshBasicMaterial({ map: chowkTex, side: THREE.DoubleSide })
  );
  chowkBoard.position.set(0, 2.4, 14.2);
  root.add(chowkBoard);
  for (const px of [-2.8, 2.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), woodMat);
    post.position.set(px, 1.3, 14.2);
    root.add(post);
  }

  // Optional Rural Mandir (Village Temple with Shikhara & Saffron Flag)
  if (def.hasTemple) {
    const mandir = new THREE.Group();
    mandir.position.set(0, 0, -10.5);
    const mBase = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.7, 5.2),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 })
    );
    mBase.position.y = 0.35;
    const mSanctum = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 3.0, 3.8),
      new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.72 })
    );
    mSanctum.position.y = 2.2;
    mSanctum.castShadow = true;

    const mShikhara = new THREE.Mesh(
      new THREE.ConeGeometry(2.4, 3.4, 4),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.58 })
    );
    mShikhara.rotation.y = Math.PI / 4;
    mShikhara.position.y = 5.35;
    mShikhara.castShadow = true;

    const kalash = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 })
    );
    kalash.position.y = 7.25;

    const flagPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6 })
    );
    flagPole.position.set(0, 8.0, 0);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.45, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.25 })
    );
    flag.position.set(0.45, 8.5, 0);

    mandir.add(mBase, mSanctum, mShikhara, kalash, flagPole, flag);
    root.add(mandir);
    addRotatedCollider(colliders, ox, oz, 0, -10.5, 5.4, 5.4, yaw, 7.5);
  }

  // Optional Gram Panchayat Elevated Water Tank
  if (def.hasWaterTank) {
    const tankGrp = new THREE.Group();
    tankGrp.position.set(-18.5, 0, -11.5);
    const legMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
    for (const [lx, lz] of [
      [-1.1, -1.1],
      [1.1, -1.1],
      [-1.1, 1.1],
      [1.1, 1.1],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), legMat);
      leg.position.set(lx, 3.1, lz);
      leg.castShadow = true;
      tankGrp.add(leg);
    }
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.0, 2.8, 14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.55 })
    );
    bowl.position.y = 7.4;
    bowl.castShadow = true;
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(2.4, 1.0, 14),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 })
    );
    cap.position.y = 9.25;
    tankGrp.add(bowl, cap);
    root.add(tankGrp);
    addRotatedCollider(colliders, ox, oz, -18.5, -11.5, 3.2, 3.2, yaw, 9.5);
  }

  // Agricultural Crop Plots / Grapevine Trellises / Haystacks (Instanced for 60 FPS)
  const fieldPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 14),
    new THREE.MeshStandardMaterial({ color: 0x4d3a23, roughness: 0.96 })
  );
  fieldPatch.rotation.x = -Math.PI / 2;
  fieldPatch.position.set(0, 0.035, -22.5);
  fieldPatch.receiveShadow = true;
  root.add(fieldPatch);

  if (def.cropKind === 'grape_vineyard') {
    const postGeo = new THREE.BoxGeometry(0.14, 1.65, 0.14);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
    const canopyGeo = new THREE.BoxGeometry(0.85, 0.48, 10.6);
    const canopyVineMat = new THREE.MeshStandardMaterial({ color: 0x228b22, roughness: 0.85 });

    const rowXs = [-9, -6, -3, 0, 3, 6, 9];
    const posts = new THREE.InstancedMesh(postGeo, postMat, rowXs.length * 4);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyVineMat, rowXs.length);
    const dummy = new THREE.Object3D();
    let pIdx = 0;
    rowXs.forEach((rx, rIdx) => {
      dummy.position.set(rx, 1.65, -22.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      canopies.setMatrixAt(rIdx, dummy.matrix);

      for (const pz of [-27.5, -24.2, -20.8, -17.5]) {
        dummy.position.set(rx, 0.82, pz);
        dummy.updateMatrix();
        posts.setMatrixAt(pIdx++, dummy.matrix);
      }
    });
    posts.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    root.add(posts, canopies);
  } else {
    const stalkGeo = new THREE.ConeGeometry(0.32, def.cropKind === 'orchard' ? 2.4 : 1.35, 6);
    const stalkMat = new THREE.MeshStandardMaterial({
      color: def.cropKind === 'orchard' ? 0x15803d : 0x65a30d,
      roughness: 0.86,
    });
    const count = 42;
    const crops = new THREE.InstancedMesh(stalkGeo, stalkMat, count);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let ix = -10; ix <= 10; ix += 3.3) {
      for (let iz = -27; iz <= -18; iz += 2.2) {
        if (idx >= count) break;
        dummy.position.set(ix, def.cropKind === 'orchard' ? 1.2 : 0.65, iz);
        dummy.scale.set(1, 0.9 + (idx % 3) * 0.14, 1);
        dummy.updateMatrix();
        crops.setMatrixAt(idx++, dummy.matrix);
      }
    }
    crops.count = idx;
    crops.instanceMatrix.needsUpdate = true;
    root.add(crops);
  }

  // Rural Golden Haystacks beside farm edge
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.92 });
  for (const [hx, hz] of [
    [-14.5, -18.5],
    [-16.2, -21.2],
  ]) {
    const hay = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), hayMat);
    hay.scale.set(1.2, 0.85, 1.2);
    hay.position.set(hx, 0.75, hz);
    hay.castShadow = true;
    root.add(hay);
  }

  return root;
}

/**
 * Builds an urban commercial Nashik street block with twin ground-floor shops,
 * striped shopfront awnings, readable illuminated signage, upper residential floor balconies,
 * rooftop solar/HVAC units, and sidewalk bollards.
 */
export function buildUrbanCommercialStrip(
  def: UrbanCommercialStripDef,
  anisotropy: number,
  colliders: ColliderBox[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.facingYaw;

  const ox = def.x;
  const oz = def.z;
  const yaw = def.facingYaw;

  const plinthTex = createGroundTexture('#64748b', '#475569', 'pavement', anisotropy, 3, 2);
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 15),
    new THREE.MeshStandardMaterial({ map: plinthTex, roughness: 0.86 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.03;
  plaza.receiveShadow = true;
  g.add(plaza);

  const mainBody = new THREE.Mesh(
    new THREE.BoxGeometry(20, 8.2, 10.5),
    new THREE.MeshStandardMaterial({ color: def.wallColor, roughness: 0.72 })
  );
  mainBody.position.set(0, 4.1, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);
  addRotatedCollider(colliders, ox, oz, 0, 0, 20.4, 11.0, yaw, 8.6);

  // Dark showroom glass bays + colorful canopies on ground floor
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x334155,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.65,
  });

  const shops = [
    { x: -5.0, title: def.shopA, sub: 'Open · Nashik City Hub', canopyHex: 0x0284c7, accent: def.accentHex },
    { x: 5.0, title: def.shopB, sub: 'Snacks · Tech · Services', canopyHex: 0xd97706, accent: '#fbbf24' },
  ];

  for (const s of shops) {
    const windowBay = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.5, 0.2), glassMat);
    windowBay.position.set(s.x, 1.55, 5.26);
    g.add(windowBay);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 0.18, 1.8),
      new THREE.MeshStandardMaterial({ color: s.canopyHex, roughness: 0.5 })
    );
    canopy.position.set(s.x, 3.0, 6.0);
    canopy.rotation.x = 0.18;
    g.add(canopy);

    const signTex = createSignTexture(s.title, s.sub, '#090f1a', s.accent, '#f8fafc');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 1.15, 0.2),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    sign.position.set(s.x, 3.82, 5.36);
    g.add(sign);
  }

  // Upper floor balconies & warm evening windows
  const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.45 });
  const warmWinMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.28,
    roughness: 0.3,
  });
  for (const bx of [-6.4, 0, 6.4]) {
    const balcFloor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 1.2), railMat);
    balcFloor.position.set(bx, 5.0, 5.8);
    const balcRail = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 0.1), railMat);
    balcRail.position.set(bx, 5.5, 6.35);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.18), warmWinMat);
    win.position.set(bx, 6.1, 5.28);
    g.add(balcFloor, balcRail, win);
  }

  // Rooftop AC units & solar water heater tank
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.3 });
  for (const hx of [-6, 6]) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 1.4), hvacMat);
    hvac.position.set(hx, 8.65, 0);
    g.add(hvac);
  }

  // Sidewalk steel bollards
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.5, roughness: 0.4 });
  for (const bx of [-8.5, -3.2, 3.2, 8.5]) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.85, 8), bollardMat);
    bollard.position.set(bx, 0.425, 7.1);
    g.add(bollard);
    addRotatedCollider(colliders, ox, oz, bx, 7.1, 0.3, 0.3, yaw, 0.9);
  }

  return g;
}

/**
 * Adds a high-detail roadside Indian fuel pump & convenience kiosk + overhead highway gantry markers
 * where extra city polish is desired. Notice we already have FuelStations in nashikCityBuilder — this
 * builds roadside green-blue distance signboards along main Nashik highways!
 */
export function buildHighwayDirectionSign(
  x: number,
  z: number,
  yaw: number,
  heading: string,
  destinations: string,
  colliders: ColliderBox[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;

  const postMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.35 });
  for (const px of [-2.4, 2.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 5.2, 8), postMat);
    post.position.set(px, 2.6, 0);
    g.add(post);
  }

  const signTex = createSignTexture(heading, destinations, '#065f46', '#f8fafc', '#fde047');
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 1.5, 0.18),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  board.position.set(0, 4.4, 0);
  g.add(board);

  addCollider(colliders, x, z, 5.2, 0.8, 5.2);
  return g;
}
