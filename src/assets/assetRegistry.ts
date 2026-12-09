import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type AssetKey =
  | 'tree_conifer'
  | 'node_stone'
  | 'node_coal'
  | 'node_iron'
  | 'node_copper'
  | 'node_crystal';

interface RegisteredAsset {
  url: string;
}

const loader = new GLTFLoader();
const registeredUrls = new Map<AssetKey, RegisteredAsset>();
const sceneCache = new Map<AssetKey, Promise<THREE.Group | null>>();

/**
 * Registra un modello esterno `.glb` per una chiave di asset.
 * Se non registrato o in caso di errore di rete/caricamento, il sistema
 * ricade automaticamente sulla geometria PBR procedurale.
 */
export function registerAssetUrl(key: AssetKey, url: string): void {
  registeredUrls.set(key, { url });
  sceneCache.delete(key);
}

export function hasExternalAsset(key: AssetKey): boolean {
  return registeredUrls.has(key);
}

/**
 * Carica e mette in cache un modello `.glb` registrato, restituendo `null`
 * se non disponibile così che il chiamante usi il fallback procedurale PBR.
 */
export function loadAssetGLB(key: AssetKey): Promise<THREE.Group | null> {
  const entry = registeredUrls.get(key);
  if (!entry) return Promise.resolve(null);

  const cached = sceneCache.get(key);
  if (cached) return cached;

  const promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      entry.url,
      (gltf) => {
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        resolve(gltf.scene);
      },
      undefined,
      () => {
        resolve(null);
      }
    );
  });

  sceneCache.set(key, promise);
  return promise;
}

/**
 * Estrae la prima BufferGeometry da un GLB caricato oppure invoca la factory procedurale.
 */
export async function loadGeometryOrFallback(
  key: AssetKey,
  fallbackFactory: () => THREE.BufferGeometry
): Promise<THREE.BufferGeometry> {
  const group = await loadAssetGLB(key);
  if (group) {
    let found: THREE.BufferGeometry | null = null;
    group.traverse((obj) => {
      if (!found && obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
        found = obj.geometry.clone();
      }
    });
    if (found) return found;
  }
  return fallbackFactory();
}
