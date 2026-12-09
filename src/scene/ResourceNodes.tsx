import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { hasExternalAsset, loadGeometryOrFallback } from '../assets/assetRegistry';
import { GAME_CONFIG } from '../config/gameConfig';
import { getToolConfig } from '../config/resources';
import { getDistanceToRiver, getTerrainHeight, getTerrainSlope } from '../engine/terrain';
import { type ResourceNodeType, type WorldNode } from '../engine/worldNodes';
import { toolAnimState, triggerToolSwing } from '../store/harvestFeedback';
import { useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';
import { useSettingsStore, type FoliageDensity } from '../store/useSettingsStore';
import { getHoveredNode, setHoveredNode } from '../store/targetingState';

const SHRUB_COUNTS: Record<FoliageDensity, number> = {
  low: 160,
  medium: 380,
  high: 760,
};

const raycaster = new THREE.Raycaster();
const centerNdc = new THREE.Vector2(0, 0);
const dummy = new THREE.Object3D();
const zeroScale = new THREE.Vector3(0, 0, 0);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deforma deterministicamente una geometria rocciosa per sfaccettature naturali. */
function buildRockGeometry(radius: number, detail: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      Math.sin(vx * 3.7 + seed) * Math.cos(vy * 4.1 - seed) * Math.sin(vz * 3.3 + seed * 0.5);
    const factor = 1 + n * 0.18;
    pos.setXYZ(i, vx * factor, vy * factor * 0.82, vz * factor);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Cluster di 3 cristalli di quarzo fusi in un'unica BufferGeometry (InstancedMesh-ready). */
function buildCrystalClusterGeometry(): THREE.BufferGeometry {
  const c1 = new THREE.ConeGeometry(0.32, 1.55, 6);
  c1.translate(0, 0.72, 0);

  const c2 = new THREE.ConeGeometry(0.24, 1.15, 6);
  c2.rotateZ(0.38);
  c2.rotateY(0.8);
  c2.translate(0.32, 0.48, 0.14);

  const c3 = new THREE.ConeGeometry(0.22, 1.0, 6);
  c3.rotateZ(-0.42);
  c3.rotateX(0.25);
  c3.translate(-0.28, 0.42, -0.18);

  const merged = mergeGeometries([c1, c2, c3], false);
  c1.dispose();
  c2.dispose();
  c3.dispose();
  if (!merged) return new THREE.OctahedronGeometry(0.7, 0);
  merged.computeVertexNormals();
  return merged;
}

/** Venature metalliche sporgenti per Ferro e Rame (2 cristalli/blocchi fusi). */
function buildOreVeinGeometry(): THREE.BufferGeometry {
  const v1 = new THREE.IcosahedronGeometry(0.46, 0);
  v1.scale(1.25, 0.75, 0.9);
  v1.translate(0.38, 0.36, 0.22);

  const v2 = new THREE.IcosahedronGeometry(0.38, 0);
  v2.scale(0.95, 0.85, 1.2);
  v2.translate(-0.34, 0.28, -0.26);

  const v3 = new THREE.IcosahedronGeometry(0.32, 0);
  v3.translate(0.05, 0.56, -0.12);

  const merged = mergeGeometries([v1, v2, v3], false);
  v1.dispose();
  v2.dispose();
  v3.dispose();
  if (!merged) return new THREE.IcosahedronGeometry(0.45, 0);
  merged.computeVertexNormals();
  return merged;
}

/** Aggiunge oscillazione morbida del vento via vertex shader (onBeforeCompile) su InstancedMesh. */
function applyWindShader(
  mat: THREE.MeshStandardMaterial,
  timeUniform: { value: number },
  strength: number,
  cacheKey: string
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3][0] * 0.21 + instanceMatrix[3][2] * 0.17;
        #else
          float phase = 0.0;
        #endif
        float heightFactor = max(0.0, transformed.y - 0.5) * 0.22;
        float swayX = sin(uWindTime * 1.55 + phase) * ${strength.toFixed(4)} * heightFactor;
        float swayZ = cos(uWindTime * 1.2 + phase * 1.3) * ${(strength * 0.65).toFixed(4)} * heightFactor;
        transformed.x += swayX;
        transformed.z += swayZ;`
      );
  };
  mat.customProgramCacheKey = () => cacheKey;
}

/**
 * Nodi Risorse & Giacimenti Minerali PBR al 100% in InstancedMesh:
 * - Alberi (Legno) con movimento del vento via vertex shader
 * - Pietra, Carbone, Ferro, Rame, Quarzo/Cristalli emissivi (Bloom)
 * - Raycast mirato (1ª persona entro 6m / Strategica via hover mouse)
 */
export function ResourceNodes() {
  const { camera, pointer, gl } = useThree();
  const worldNodes = useGameStore((s) => s.worldNodes);
  const nodesVersion = useGameStore((s) => s.nodesVersion);
  const foliageDensity = useSettingsStore((s) => s.foliageDensity);

  const windTimeRef = useRef<{ value: number }>({ value: 0 });
  const raycastAccumRef = useRef(0);
  const hitCooldownRef = useRef(0);
  const mouseHeldRef = useRef(false);
  const lastShakenNodeRef = useRef<WorldNode | null>(null);
  const highlightRingRef = useRef<THREE.Mesh>(null);

  // Refs per InstancedMesh
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const stumpRef = useRef<THREE.InstancedMesh>(null);
  const canopyLowRef = useRef<THREE.InstancedMesh>(null);
  const canopyHighRef = useRef<THREE.InstancedMesh>(null);
  const stoneRef = useRef<THREE.InstancedMesh>(null);
  const coalRef = useRef<THREE.InstancedMesh>(null);
  const ironRockRef = useRef<THREE.InstancedMesh>(null);
  const ironVeinRef = useRef<THREE.InstancedMesh>(null);
  const copperRockRef = useRef<THREE.InstancedMesh>(null);
  const copperVeinRef = useRef<THREE.InstancedMesh>(null);
  const crystalRef = useRef<THREE.InstancedMesh>(null);
  const shrubRef = useRef<THREE.InstancedMesh>(null);

  // Partizione per categoria (O(1) lookup su raycast)
  const nodesByType = useMemo(() => {
    const groups: Record<ResourceNodeType, WorldNode[]> = {
      wood: [],
      stone: [],
      coal: [],
      iron: [],
      copper: [],
      crystal: [],
    };
    for (let i = 0; i < worldNodes.length; i++) {
      const n = worldNodes[i];
      groups[n.type].push(n);
    }
    return groups;
  }, [worldNodes]);

  // Cespugli decorativi controllati da foliageDensity
  const shrubs = useMemo(() => {
    const rand = mulberry32(99123);
    const half = GAME_CONFIG.world.size * 0.5 - 5;
    const waterLevel = GAME_CONFIG.world.waterLevel;
    const target = SHRUB_COUNTS[foliageDensity];
    const list: Array<{ x: number; y: number; z: number; s: number; ry: number; tint: THREE.Color }> = [];
    let attempts = 0;
    while (list.length < target && attempts < target * 10) {
      attempts++;
      const x = (rand() * 2 - 1) * half;
      const z = (rand() * 2 - 1) * half;
      const valleyDist = Math.hypot((x + 12) / 42, z / 46);
      if (valleyDist < 0.78) continue;
      const y = getTerrainHeight(x, z);
      if (y < waterLevel + 1.0 || y > 13.5) continue;
      if (getTerrainSlope(x, z) > 0.25 || getDistanceToRiver(x, z) < 12) continue;

      const shade = 0.8 + rand() * 0.35;
      list.push({
        x,
        y: y - 0.05,
        z,
        s: 0.45 + rand() * 0.55,
        ry: rand() * Math.PI * 2,
        tint: new THREE.Color().setRGB(0.28 * shade, 0.47 * shade, 0.24 * shade),
      });
    }
    return list;
  }, [foliageDensity]);

  // Geometrie e materiali PBR procedurali
  const assets = useMemo(() => {
    const dirtPbr = getProceduralPBR('dirt');
    const foliagePbr = getProceduralPBR('foliage');
    const rockPbr = getProceduralPBR('rock');

    // Alberi e Ceppi
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1.85, 7);
    trunkGeo.translate(0, 0.92, 0);

    const stumpGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.42, 7);
    stumpGeo.translate(0, 0.21, 0);

    const canopyLowGeo = new THREE.ConeGeometry(1.55, 3.2, 8);
    canopyLowGeo.translate(0, 2.85, 0);

    const canopyHighGeo = new THREE.ConeGeometry(1.08, 2.55, 8);
    canopyHighGeo.translate(0, 4.45, 0);

    const shrubGeo = new THREE.DodecahedronGeometry(0.6, 0);
    shrubGeo.scale(1.15, 0.65, 1.15);
    shrubGeo.translate(0, 0.28, 0);

    // Giacimenti
    const stoneGeo = buildRockGeometry(1.05, 0, 1.7);
    const coalGeo = buildRockGeometry(0.95, 1, 4.3);
    const oreBaseGeo = buildRockGeometry(1.0, 1, 7.9);
    const oreVeinGeo = buildOreVeinGeometry();
    const crystalGeo = buildCrystalClusterGeometry();

    // Hook predisposto per override `.glb` tramite AssetRegistry
    if (hasExternalAsset('node_stone')) {
      void loadGeometryOrFallback('node_stone', () => stoneGeo);
    }

    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#6b4f3a',
      map: dirtPbr.map,
      normalMap: dirtPbr.normalMap,
      roughnessMap: dirtPbr.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
    });

    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: foliagePbr.map,
      normalMap: foliagePbr.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: foliagePbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });
    applyWindShader(canopyMat, windTimeRef.current, 0.18, 'foundry-canopy-wind-v2');

    const shrubMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: foliagePbr.map,
      normalMap: foliagePbr.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: foliagePbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });
    applyWindShader(shrubMat, windTimeRef.current, 0.12, 'foundry-shrub-wind-v2');

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#cfd5dc',
      map: rockPbr.map,
      normalMap: rockPbr.normalMap,
      roughnessMap: rockPbr.roughnessMap,
      roughness: 0.86,
      metalness: 0.04,
    });

    const coalMat = new THREE.MeshStandardMaterial({
      color: '#23272f',
      map: rockPbr.map,
      normalMap: rockPbr.normalMap,
      roughnessMap: rockPbr.roughnessMap,
      roughness: 0.44,
      metalness: 0.24,
    });

    const ironRockMat = new THREE.MeshStandardMaterial({
      color: '#4e5259',
      map: rockPbr.map,
      normalMap: rockPbr.normalMap,
      roughnessMap: rockPbr.roughnessMap,
      roughness: 0.82,
      metalness: 0.12,
    });

    const ironVeinMat = new THREE.MeshStandardMaterial({
      color: '#a9826a',
      normalMap: rockPbr.normalMap,
      roughnessMap: rockPbr.roughnessMap,
      roughness: 0.34,
      metalness: 0.78,
    });

    const copperRockMat = new THREE.MeshStandardMaterial({
      color: '#5a5650',
      map: rockPbr.map,
      normalMap: rockPbr.normalMap,
      roughnessMap: rockPbr.roughnessMap,
      roughness: 0.84,
      metalness: 0.1,
    });

    const copperVeinMat = new THREE.MeshStandardMaterial({
      color: '#de7c3b',
      normalMap: rockPbr.normalMap,
      roughnessMap: rockPbr.roughnessMap,
      roughness: 0.28,
      metalness: 0.85,
    });

    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: '#8ee6ff',
      emissive: new THREE.Color('#2ec4ff'),
      emissiveIntensity: 1.8,
      normalMap: rockPbr.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      toneMapped: false,
    });

    return {
      trunkGeo,
      stumpGeo,
      canopyLowGeo,
      canopyHighGeo,
      shrubGeo,
      stoneGeo,
      coalGeo,
      oreBaseGeo,
      oreVeinGeo,
      crystalGeo,
      trunkMat,
      canopyMat,
      shrubMat,
      stoneMat,
      coalMat,
      ironRockMat,
      ironVeinMat,
      copperRockMat,
      copperVeinMat,
      crystalMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.trunkGeo.dispose();
      assets.stumpGeo.dispose();
      assets.canopyLowGeo.dispose();
      assets.canopyHighGeo.dispose();
      assets.shrubGeo.dispose();
      assets.stoneGeo.dispose();
      assets.coalGeo.dispose();
      assets.oreBaseGeo.dispose();
      assets.oreVeinGeo.dispose();
      assets.crystalGeo.dispose();
      assets.trunkMat.dispose();
      assets.canopyMat.dispose();
      assets.shrubMat.dispose();
      assets.stoneMat.dispose();
      assets.coalMat.dispose();
      assets.ironRockMat.dispose();
      assets.ironVeinMat.dispose();
      assets.copperRockMat.dispose();
      assets.copperVeinMat.dispose();
      assets.crystalMat.dispose();
    };
  }, [assets]);

  // Popola matrici e colori delle istanze (si aggiorna se un nodo viene distrutto in Sprint 2)
  useEffect(() => {
    const color = new THREE.Color();

    // 1. Alberi (Legno) + Ceppi dedicati in InstancedMesh
    if (trunkRef.current && stumpRef.current && canopyLowRef.current && canopyHighRef.current) {
      trunkRef.current.userData.nodeType = 'wood';
      canopyLowRef.current.userData.nodeType = 'wood';
      canopyHighRef.current.userData.nodeType = 'wood';

      nodesByType.wood.forEach((node, i) => {
        const yFactor = 0.95 + (i % 5) * 0.06;

        // Ceppo visibile negli stati 'stump' e 'regrowing'
        if (node.state === 'stump' || node.state === 'regrowing') {
          dummy.position.set(node.position[0], node.position[1], node.position[2]);
          dummy.rotation.set(0, node.rotationY, 0);
          dummy.scale.set(node.scale, node.scale, node.scale);
          dummy.updateMatrix();
        } else {
          dummy.scale.copy(zeroScale);
          dummy.updateMatrix();
        }
        stumpRef.current!.setMatrixAt(i, dummy.matrix);

        // Albero visibile in 'alive' o scalato gradualmente (0.15..1.0) in 'regrowing'
        if (node.state === 'alive' || node.state === 'regrowing') {
          const g = node.state === 'alive' ? 1 : node.growthProgress;
          dummy.position.set(node.position[0], node.position[1], node.position[2]);
          dummy.rotation.set(0, node.rotationY, 0);
          dummy.scale.set(node.scale * g, node.scale * yFactor * g, node.scale * g);
          dummy.updateMatrix();
        } else {
          dummy.scale.copy(zeroScale);
          dummy.updateMatrix();
        }
        trunkRef.current!.setMatrixAt(i, dummy.matrix);
        canopyLowRef.current!.setMatrixAt(i, dummy.matrix);
        canopyHighRef.current!.setMatrixAt(i, dummy.matrix);

        const shade = 0.84 + ((i * 37) % 100) / 320;
        color.setRGB(0.22 * shade, 0.4 * shade, 0.21 * shade);
        canopyLowRef.current!.setColorAt(i, color);
        canopyHighRef.current!.setColorAt(i, color);
      });

      stumpRef.current.instanceMatrix.needsUpdate = true;
      trunkRef.current.instanceMatrix.needsUpdate = true;
      canopyLowRef.current.instanceMatrix.needsUpdate = true;
      canopyHighRef.current.instanceMatrix.needsUpdate = true;
      if (canopyLowRef.current.instanceColor) canopyLowRef.current.instanceColor.needsUpdate = true;
      if (canopyHighRef.current.instanceColor) canopyHighRef.current.instanceColor.needsUpdate = true;
    }

    const applyDepositMatrices = (
      mesh: THREE.InstancedMesh | null,
      list: WorldNode[],
      nodeType: ResourceNodeType,
      yStretch = 0.78,
      hideWhenDepleted = false
    ) => {
      if (!mesh) return;
      mesh.userData.nodeType = nodeType;
      list.forEach((node, i) => {
        if (node.state === 'depleted') {
          if (hideWhenDepleted) {
            dummy.scale.copy(zeroScale);
          } else {
            // Piccola base/vena esaurita visibile a terra mentre si rigenera
            dummy.position.set(node.position[0], node.position[1], node.position[2]);
            dummy.rotation.set(0, node.rotationY, 0);
            dummy.scale.set(node.scale * 0.44, node.scale * yStretch * 0.24, node.scale * 0.44);
          }
          dummy.updateMatrix();
        } else {
          dummy.position.set(node.position[0], node.position[1], node.position[2]);
          dummy.rotation.set(0, node.rotationY, 0);
          dummy.scale.set(node.scale, node.scale * yStretch, node.scale);
          dummy.updateMatrix();
        }
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };

    applyDepositMatrices(stoneRef.current, nodesByType.stone, 'stone', 0.72);
    applyDepositMatrices(coalRef.current, nodesByType.coal, 'coal', 0.78);
    applyDepositMatrices(ironRockRef.current, nodesByType.iron, 'iron', 0.82);
    applyDepositMatrices(ironVeinRef.current, nodesByType.iron, 'iron', 0.82, true);
    applyDepositMatrices(copperRockRef.current, nodesByType.copper, 'copper', 0.82);
    applyDepositMatrices(copperVeinRef.current, nodesByType.copper, 'copper', 0.82, true);
    applyDepositMatrices(crystalRef.current, nodesByType.crystal, 'crystal', 1.0, false);
  }, [nodesByType, nodesVersion]);

  // Popola cespugli decorativi
  useEffect(() => {
    if (!shrubRef.current) return;
    shrubs.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.ry, 0);
      dummy.scale.set(s.s, s.s, s.s);
      dummy.updateMatrix();
      shrubRef.current!.setMatrixAt(i, dummy.matrix);
      shrubRef.current!.setColorAt(i, s.tint);
    });
    shrubRef.current.instanceMatrix.needsUpdate = true;
    if (shrubRef.current.instanceColor) shrubRef.current.instanceColor.needsUpdate = true;
  }, [shrubs]);

  // Input mouse sinistro per mining/taglio (click o tieni premuto)
  useEffect(() => {
    const dom = gl.domElement;

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const g = useGameStore.getState();
      if (g.screen !== 'playing' || g.isAnyModalOpen()) return;
      const buildState = useBuildStore.getState();
      if (buildState.selectedBuilding !== null || buildState.demolishMode) return;
      mouseHeldRef.current = true;
      toolAnimState.isMiningHeld = true;
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button !== 0) return;
      mouseHeldRef.current = false;
      toolAnimState.isMiningHeld = false;
    };

    const onBlur = () => {
      mouseHeldRef.current = false;
      toolAnimState.isMiningHeld = false;
    };

    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onBlur);
    return () => {
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [gl]);

  // Loop 3D: vento, tremolio nodo colpito, mining hold/click, respawn alberi e raycast mirato (zero useState)
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    windTimeRef.current.value += dt;

    if (hitCooldownRef.current > 0) {
      hitCooldownRef.current = Math.max(0, hitCooldownRef.current - dt);
    }

    // Ricrescita graduale alberi da ceppo (0.15 -> 1.0) e rigenerazione vene esaurite
    const game = useGameStore.getState();
    if (game.screen === 'playing' && !game.pauseMenuOpen && game.timeSpeed > 0) {
      game.tickNodeRegrowth(dt * game.timeSpeed);

      // Aggiorna fluida la scala degli alberi in stato 'regrowing' senza toccare gli altri
      if (trunkRef.current && canopyLowRef.current && canopyHighRef.current) {
        let regrowDirty = false;
        const woodList = nodesByType.wood;
        for (let i = 0; i < woodList.length; i++) {
          const n = woodList[i];
          if (n.state !== 'regrowing') continue;
          const yFactor = 0.95 + (i % 5) * 0.06;
          const g = n.growthProgress;
          dummy.position.set(n.position[0], n.position[1], n.position[2]);
          dummy.rotation.set(0, n.rotationY, 0);
          dummy.scale.set(n.scale * g, n.scale * yFactor * g, n.scale * g);
          dummy.updateMatrix();
          trunkRef.current.setMatrixAt(i, dummy.matrix);
          canopyLowRef.current.setMatrixAt(i, dummy.matrix);
          canopyHighRef.current.setMatrixAt(i, dummy.matrix);
          regrowDirty = true;
        }
        if (regrowDirty) {
          trunkRef.current.instanceMatrix.needsUpdate = true;
          canopyLowRef.current.instanceMatrix.needsUpdate = true;
          canopyHighRef.current.instanceMatrix.needsUpdate = true;
        }
      }
    }

    // Tremolio fisico temporaneo sul nodo appena colpito
    if (toolAnimState.shakeTimer > 0 && toolAnimState.shakingNodeId) {
      toolAnimState.shakeTimer = Math.max(0, toolAnimState.shakeTimer - dt);
      const allNodes = useGameStore.getState().worldNodes;
      const shaken =
        lastShakenNodeRef.current?.id === toolAnimState.shakingNodeId
          ? lastShakenNodeRef.current
          : allNodes.find((n) => n.id === toolAnimState.shakingNodeId) ?? null;
      lastShakenNodeRef.current = shaken;

      if (shaken && shaken.alive) {
        const amp = (toolAnimState.shakeTimer / 0.16) * 0.09;
        const jx = Math.sin(windTimeRef.current.value * 72) * amp;
        const jz = Math.cos(windTimeRef.current.value * 64) * amp;

        const updateSingle = (mesh: THREE.InstancedMesh | null, yStretch: number) => {
          if (!mesh) return;
          dummy.position.set(shaken.position[0] + jx, shaken.position[1], shaken.position[2] + jz);
          dummy.rotation.set(0, shaken.rotationY, 0);
          dummy.scale.set(shaken.scale, shaken.scale * yStretch, shaken.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(shaken.instanceIndex, dummy.matrix);
          mesh.instanceMatrix.needsUpdate = true;
        };

        if (shaken.type === 'wood') {
          const ySt = 0.95 + (shaken.instanceIndex % 5) * 0.06;
          updateSingle(trunkRef.current, ySt);
          updateSingle(canopyLowRef.current, ySt);
          updateSingle(canopyHighRef.current, ySt);
        } else if (shaken.type === 'stone') {
          updateSingle(stoneRef.current, 0.72);
        } else if (shaken.type === 'coal') {
          updateSingle(coalRef.current, 0.78);
        } else if (shaken.type === 'iron') {
          updateSingle(ironRockRef.current, 0.82);
          updateSingle(ironVeinRef.current, 0.82);
        } else if (shaken.type === 'copper') {
          updateSingle(copperRockRef.current, 0.82);
          updateSingle(copperVeinRef.current, 0.82);
        } else if (shaken.type === 'crystal') {
          updateSingle(crystalRef.current, 1.0);
        }
      }
    }

    // Raycast mirato (20 Hz)
    raycastAccumRef.current += dt;
    if (raycastAccumRef.current >= 0.05) {
      raycastAccumRef.current = 0;

      const state = useGameStore.getState();
      const tool = getToolConfig(state.toolLevel);
      if (state.cameraMode === 'first_person') {
        raycaster.setFromCamera(centerNdc, camera);
        raycaster.far = tool.range;
      } else {
        raycaster.setFromCamera(pointer, camera);
        raycaster.far = 220;
      }

      const targets: THREE.Object3D[] = [];
      if (trunkRef.current) targets.push(trunkRef.current);
      if (canopyLowRef.current) targets.push(canopyLowRef.current);
      if (stoneRef.current) targets.push(stoneRef.current);
      if (coalRef.current) targets.push(coalRef.current);
      if (ironRockRef.current) targets.push(ironRockRef.current);
      if (copperRockRef.current) targets.push(copperRockRef.current);
      if (crystalRef.current) targets.push(crystalRef.current);

      const hits = raycaster.intersectObjects(targets, false);
      let matchedNode: WorldNode | null = null;

      for (let i = 0; i < hits.length; i++) {
        const hit = hits[i];
        if (hit.instanceId === undefined) continue;
        const type = hit.object.userData.nodeType as ResourceNodeType | undefined;
        if (!type) continue;
        const candidate = nodesByType[type]?.[hit.instanceId];
        if (candidate && candidate.alive) {
          matchedNode = candidate;
          break;
        }
      }

      setHoveredNode(matchedNode);

      if (highlightRingRef.current) {
        if (matchedNode) {
          const ringRadius = matchedNode.type === 'wood' ? 1.55 : 1.35;
          highlightRingRef.current.visible = true;
          highlightRingRef.current.position.set(
            matchedNode.position[0],
            matchedNode.position[1] + 0.32,
            matchedNode.position[2]
          );
          highlightRingRef.current.scale.setScalar(ringRadius * matchedNode.scale);
        } else {
          highlightRingRef.current.visible = false;
        }
      }
    }

    // Esecuzione mining / taglio quando il tasto sinistro è premuto
    if (mouseHeldRef.current && hitCooldownRef.current <= 0) {
      const state = useGameStore.getState();
      if (state.screen !== 'playing' || state.isAnyModalOpen()) return;

      const tool = getToolConfig(state.toolLevel);
      const target = getHoveredNode();

      if (state.cameraMode === 'first_person') {
        if (state.pointerLocked) {
          hitCooldownRef.current = tool.cooldownSec;
          triggerToolSwing(tool.cooldownSec * 0.82);
          if (target && target.alive) {
            state.hitNode(target.id);
          }
        }
      } else if (target && target.alive) {
        // In modalità strategica: scavo comodo dall'alto con cooldown leggermente più lento
        hitCooldownRef.current = tool.cooldownSec * 1.35;
        state.hitNode(target.id);
      }
    }
  });

  return (
    <group name="resource-nodes">
      {/* Alberi (Legno) & Ceppi dedicati */}
      <instancedMesh
        ref={trunkRef}
        args={[assets.trunkGeo, assets.trunkMat, nodesByType.wood.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={stumpRef}
        args={[assets.stumpGeo, assets.trunkMat, nodesByType.wood.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={canopyLowRef}
        args={[assets.canopyLowGeo, assets.canopyMat, nodesByType.wood.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={canopyHighRef}
        args={[assets.canopyHighGeo, assets.canopyMat, nodesByType.wood.length]}
        castShadow
        receiveShadow
      />

      {/* Pietra */}
      <instancedMesh
        ref={stoneRef}
        args={[assets.stoneGeo, assets.stoneMat, nodesByType.stone.length]}
        castShadow
        receiveShadow
      />

      {/* Carbone */}
      <instancedMesh
        ref={coalRef}
        args={[assets.coalGeo, assets.coalMat, nodesByType.coal.length]}
        castShadow
        receiveShadow
      />

      {/* Ferro (roccia + venature metalliche) */}
      <instancedMesh
        ref={ironRockRef}
        args={[assets.oreBaseGeo, assets.ironRockMat, nodesByType.iron.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={ironVeinRef}
        args={[assets.oreVeinGeo, assets.ironVeinMat, nodesByType.iron.length]}
        castShadow
        receiveShadow
      />

      {/* Rame (roccia + venature arancio-rame) */}
      <instancedMesh
        ref={copperRockRef}
        args={[assets.oreBaseGeo, assets.copperRockMat, nodesByType.copper.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={copperVeinRef}
        args={[assets.oreVeinGeo, assets.copperVeinMat, nodesByType.copper.length]}
        castShadow
        receiveShadow
      />

      {/* Quarzo / Cristalli emissivi (attivano Bloom) */}
      <instancedMesh
        ref={crystalRef}
        args={[assets.crystalGeo, assets.crystalMat, nodesByType.crystal.length]}
        castShadow
        receiveShadow
      />

      {/* Cespugli decorativi scalati con foliageDensity */}
      <instancedMesh
        key={`shrubs-${shrubs.length}`}
        ref={shrubRef}
        args={[assets.shrubGeo, assets.shrubMat, shrubs.length]}
        castShadow
        receiveShadow
      />

      {/* Anello di evidenziazione del nodo mirato */}
      <mesh ref={highlightRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.82, 1.0, 32]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#38bdf8"
          emissiveIntensity={1.6}
          roughness={0.3}
          metalness={0.1}
          transparent
          opacity={0.78}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
