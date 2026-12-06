import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { InstitutionAssetDef } from '../data/institutionAssets';
import { createSignTexture } from './proceduralMaterials';

interface CachedGlbEntry {
  scene: THREE.Group;
}

const loaderInstance = new GLTFLoader();
const glbCache = new Map<string, Promise<CachedGlbEntry>>();

function loadCachedGlb(url: string): Promise<CachedGlbEntry> {
  const existing = glbCache.get(url);
  if (existing) return existing;

  const promise = new Promise<CachedGlbEntry>((resolve, reject) => {
    loaderInstance.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const m = child as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
            m.frustumCulled = true;
          }
        });
        resolve({ scene: root });
      },
      undefined,
      (err) => {
        glbCache.delete(url);
        reject(err);
      }
    );
  });

  glbCache.set(url, promise);
  return promise;
}

/** Builds a medium-distance facade silhouette LOD so distant buildings drop vertex/material cost gracefully. */
function buildMediumDistanceSilhouette(asset: InstitutionAssetDef): THREE.Group {
  const { w, d, h, baseElevation, facadeColorHex, roofColorHex, trimColorHex } = asset.spec;
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: facadeColorHex, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColorHex, roughness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColorHex, roughness: 0.6 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - baseElevation, d), bodyMat);
  body.position.set(0, baseElevation + (h - baseElevation) / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;

  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.55, d + 3.6), roofMat);
  roof.position.set(0, h + 0.28, 1.4);

  const portico = new THREE.Mesh(new THREE.BoxGeometry(asset.spec.doorWidth + 3.0, 4.4, 2.8), trimMat);
  portico.position.set(0, 2.2, d / 2 + 2.1);

  g.add(body, roof, portico);
  return g;
}

/** Explicit non-silent diagnostic scaffold rendered ONLY if an external .glb fails to load. */
function buildMissingAssetNotice(asset: InstitutionAssetDef, reason: string): THREE.Group {
  const g = new THREE.Group();
  const { w, d, h } = asset.spec;
  const wireMat = new THREE.MeshBasicMaterial({ color: 0xf97316, wireframe: true });
  const wire = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wireMat);
  wire.position.set(0, h / 2, 0);

  const tex = createSignTexture(
    `GLB ASSET UNAVAILABLE: ${asset.shortName}`,
    `Expected ${asset.runtimeGlbUrl} (${reason})`,
    '#1c1917',
    '#f97316',
    '#fed7aa'
  );
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(14, w * 0.8), 2.2, 0.3),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  banner.position.set(0, 3.6, d / 2 + 1.2);
  g.add(wire, banner);
  return g;
}

/**
 * Loads an institution's runtime .glb architectural model from /public/assets/institutions/...
 * and attaches it inside a THREE.LOD wrapper onto `mountGroup`.
 * Never uses a silent primitive cube fallback on load failure.
 */
export function attachInstitutionGlbLod(
  mountGroup: THREE.Group,
  asset: InstitutionAssetDef,
  isDisposed: () => boolean
): void {
  const lod = new THREE.LOD();
  lod.name = `lod_${asset.id}`;

  const medLevel = buildMediumDistanceSilhouette(asset);
  const farEmpty = new THREE.Group();
  // Start with medium architectural LOD visible until the high-detail GLB resolves
  lod.addLevel(medLevel, 0);
  lod.addLevel(farEmpty, 410);
  mountGroup.add(lod);

  loadCachedGlb(asset.runtimeGlbUrl)
    .then(({ scene }) => {
      if (isDisposed()) return;
      const cloned = scene.clone(true);
      cloned.name = `glb_${asset.id}`;

      // Replace LOD level 0 with the detailed loaded GLB architectural model,
      // keep medium silhouette at 165m+, and cull beyond 410m (handed to campus beacon shell).
      while (lod.levels.length > 0) {
        const lvl = lod.levels[0];
        lod.remove(lvl.object);
        lod.levels.shift();
      }
      lod.addLevel(cloned, 0);
      lod.addLevel(medLevel, 165);
      lod.addLevel(farEmpty, 410);
    })
    .catch((err) => {
      if (isDisposed()) return;
      const message = err instanceof Error ? err.message : 'Load error';
      console.warn(`[InstitutionAssetLoader] Failed to load ${asset.runtimeGlbUrl}:`, err);
      while (lod.levels.length > 0) {
        const lvl = lod.levels[0];
        lod.remove(lvl.object);
        lod.levels.shift();
      }
      lod.addLevel(buildMissingAssetNotice(asset, message), 0);
      lod.addLevel(farEmpty, 410);
    });
}

export function clearInstitutionGlbCache(): void {
  glbCache.clear();
}
