import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BUILDING_DEFS,
  deltaToRotation,
  type GridRotation,
} from '../config/buildings';
import { GAME_CONFIG } from '../config/gameConfig';
import {
  cellKey,
  getBuildingWorldCenter,
  validatePlacement,
  type PlacedBuilding,
} from '../engine/factoryEngine';
import { getTerrainHeight, gridToWorld, worldToGrid } from '../engine/terrain';
import { factorySim, useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';

const raycaster = new THREE.Raycaster();
const centerNdc = new THREE.Vector2(0, 0);
const validColor = new THREE.Color('#22c55e');
const invalidColor = new THREE.Color('#ef4444');
const demolishColor = new THREE.Color('#f43f5e');
const idleDemolishColor = new THREE.Color('#94a3b8');

function rotationToRadY(rot: GridRotation): number {
  switch (rot) {
    case 0:
      return 0;
    case 90:
      return Math.PI / 2;
    case 180:
      return Math.PI;
    case 270:
      return -Math.PI / 2;
  }
}

/**
 * Preview olografica 3D sulla griglia logica 2x2m (Strategica & 1ª Persona entro 12m):
 * - Rotazione 90° con freccia direzionale
 * - Click & Drag continuo per Nastri Trasportatori e Strade
 * - Click & Drag ad Area con rettangolo 3D rosso traslucido e bordo acceso in modalità Demolisci (X)
 * Zero useState in useFrame (Regola 1).
 */
export function BuildGhost() {
  const { camera, pointer, scene, gl } = useThree();
  const selectedBuilding = useBuildStore((s) => s.selectedBuilding);
  const demolishMode = useBuildStore((s) => s.demolishMode);

  const ghostGroupRef = useRef<THREE.Group>(null);
  const bodyMeshRef = useRef<THREE.Mesh>(null);
  const frameMeshRef = useRef<THREE.Mesh>(null);
  const arrowGroupRef = useRef<THREE.Group>(null);

  // Rettangolo 3D rosso traslucido per Demolisci ad Area
  const areaGroupRef = useRef<THREE.Group>(null);
  const areaFillRef = useRef<THREE.Mesh>(null);
  const areaEdgeNRef = useRef<THREE.Mesh>(null);
  const areaEdgeSRef = useRef<THREE.Mesh>(null);
  const areaEdgeERef = useRef<THREE.Mesh>(null);
  const areaEdgeWRef = useRef<THREE.Mesh>(null);

  const hoveredCellRef = useRef<{ gx: number; gz: number; valid: boolean } | null>(null);
  const draggingLineRef = useRef(false);
  const lastDragCellRef = useRef<{ gx: number; gz: number } | null>(null);
  const demolishStartRef = useRef<{ gx: number; gz: number } | null>(null);

  const { holoMat, arrowMat, frameMat, areaFillMat, areaBorderMat } = useMemo(() => {
    const hMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: new THREE.Color('#22c55e'),
      emissiveIntensity: 0.75,
      roughness: 0.35,
      metalness: 0.1,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    const aMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.2,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      toneMapped: false,
    });

    const fMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: new THREE.Color('#22c55e'),
      emissiveIntensity: 1.1,
      roughness: 0.3,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    const afMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: new THREE.Color('#dc2626'),
      emissiveIntensity: 0.85,
      roughness: 0.4,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    const abMat = new THREE.MeshStandardMaterial({
      color: '#ff4d6d',
      emissive: new THREE.Color('#ff2a4b'),
      emissiveIntensity: 2.0,
      roughness: 0.2,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      toneMapped: false,
    });

    return {
      holoMat: hMat,
      arrowMat: aMat,
      frameMat: fMat,
      areaFillMat: afMat,
      areaBorderMat: abMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      holoMat.dispose();
      arrowMat.dispose();
      frameMat.dispose();
      areaFillMat.dispose();
      areaBorderMat.dispose();
    };
  }, [holoMat, arrowMat, frameMat, areaFillMat, areaBorderMat]);

  useEffect(() => {
    const dom = gl.domElement;

    const resetDrags = () => {
      draggingLineRef.current = false;
      lastDragCellRef.current = null;
      demolishStartRef.current = null;
      useBuildStore.getState().setDemolishSelectionCount(0);
    };

    const onMouseDown = (e: MouseEvent) => {
      const build = useBuildStore.getState();
      const game = useGameStore.getState();
      if (game.screen !== 'playing' || game.isAnyModalOpen()) return;

      if (e.button === 2 && (build.selectedBuilding !== null || build.demolishMode)) {
        build.cancelBuildMode();
        resetDrags();
        return;
      }

      if (e.button !== 0) return;
      const cell = hoveredCellRef.current;
      if (!cell) return;

      if (build.demolishMode) {
        demolishStartRef.current = { gx: cell.gx, gz: cell.gz };
        return;
      }

      if (build.selectedBuilding) {
        if (build.selectedBuilding === 'conveyor' || build.selectedBuilding === 'road') {
          draggingLineRef.current = true;
          lastDragCellRef.current = { gx: cell.gx, gz: cell.gz };
          build.placeBuilding(build.selectedBuilding, cell.gx, cell.gz, build.rotation, false);
        } else {
          build.placeBuilding(build.selectedBuilding, cell.gx, cell.gz, build.rotation, false);
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button !== 0) return;

      const build = useBuildStore.getState();
      if (build.demolishMode && demolishStartRef.current && hoveredCellRef.current) {
        const start = demolishStartRef.current;
        const end = hoveredCellRef.current;
        build.demolishArea(start.gx, start.gz, end.gx, end.gz);
      }
      resetDrags();
    };

    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', resetDrags);
    return () => {
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', resetDrags);
    };
  }, [gl]);

  useFrame(() => {
    const group = ghostGroupRef.current;
    const areaGroup = areaGroupRef.current;
    if (!group || !areaGroup) return;

    const build = useBuildStore.getState();
    const game = useGameStore.getState();
    const active = build.selectedBuilding !== null || build.demolishMode;

    if (!active || game.screen !== 'playing' || game.isAnyModalOpen()) {
      group.visible = false;
      areaGroup.visible = false;
      hoveredCellRef.current = null;
      return;
    }

    const terrainMesh = scene.getObjectByName('terrain-surface');
    if (!terrainMesh) {
      group.visible = false;
      areaGroup.visible = false;
      return;
    }

    if (game.cameraMode === 'first_person') {
      raycaster.setFromCamera(centerNdc, camera);
      raycaster.far = 12.0;
    } else {
      raycaster.setFromCamera(pointer, camera);
      raycaster.far = 260;
    }

    const hits = raycaster.intersectObject(terrainMesh, false);
    if (hits.length === 0) {
      group.visible = false;
      areaGroup.visible = false;
      hoveredCellRef.current = null;
      return;
    }

    const pt = hits[0].point;
    const { gx, gz } = worldToGrid(pt.x, pt.z);

    // --- Modalità Demolisci (Singolo + Rettangolo 3D ad Area) ---
    if (build.demolishMode) {
      hoveredCellRef.current = { gx, gz, valid: true };

      if (demolishStartRef.current) {
        // Trascinamento rettangolo rosso ad area
        group.visible = false;
        areaGroup.visible = true;

        const start = demolishStartRef.current;
        const minGx = Math.min(start.gx, gx);
        const maxGx = Math.max(start.gx, gx);
        const minGz = Math.min(start.gz, gz);
        const maxGz = Math.max(start.gz, gz);

        const pMin = gridToWorld(minGx, minGz);
        const pMax = gridToWorld(maxGx, maxGz);
        const cx = (pMin.x + pMax.x) * 0.5;
        const cz = (pMin.z + pMax.z) * 0.5;
        const width = (maxGx - minGx + 1) * GAME_CONFIG.world.cellSize;
        const depth = (maxGz - minGz + 1) * GAME_CONFIG.world.cellSize;
        const cy = getTerrainHeight(cx, cz) + 0.25;

        areaGroup.position.set(cx, cy, cz);

        if (areaFillRef.current) {
          areaFillRef.current.scale.set(width, 0.5, depth);
          areaFillRef.current.position.y = 0.25;
        }
        const edgeThick = 0.14;
        const edgeY = 0.52;
        if (areaEdgeNRef.current) {
          areaEdgeNRef.current.scale.set(width, edgeThick, edgeThick);
          areaEdgeNRef.current.position.set(0, edgeY, -depth * 0.5);
        }
        if (areaEdgeSRef.current) {
          areaEdgeSRef.current.scale.set(width, edgeThick, edgeThick);
          areaEdgeSRef.current.position.set(0, edgeY, depth * 0.5);
        }
        if (areaEdgeERef.current) {
          areaEdgeERef.current.scale.set(edgeThick, edgeThick, depth);
          areaEdgeERef.current.position.set(width * 0.5, edgeY, 0);
        }
        if (areaEdgeWRef.current) {
          areaEdgeWRef.current.scale.set(edgeThick, edgeThick, depth);
          areaEdgeWRef.current.position.set(-width * 0.5, edgeY, 0);
        }

        // Conta edifici univoci selezionati nel rettangolo
        const selectedSet = new Set<PlacedBuilding>();
        for (let ix = minGx; ix <= maxGx; ix++) {
          for (let iz = minGz; iz <= maxGz; iz++) {
            const b = factorySim.buildings.get(cellKey(ix, iz));
            if (b) selectedSet.add(b);
          }
        }
        build.setDemolishSelectionCount(selectedSet.size);
        return;
      }

      // Hover singolo prima del drag
      areaGroup.visible = false;
      group.visible = true;
      const existing = factorySim.buildings.get(cellKey(gx, gz));
      const hasBuilding = existing !== undefined;
      if (existing) {
        group.position.set(existing.x, existing.y, existing.z);
      } else {
        const cellCenter = gridToWorld(gx, gz);
        group.position.set(cellCenter.x, getTerrainHeight(cellCenter.x, cellCenter.z), cellCenter.z);
      }

      const c = hasBuilding ? demolishColor : idleDemolishColor;
      holoMat.color.copy(c);
      holoMat.emissive.copy(c);
      frameMat.color.copy(c);
      frameMat.emissive.copy(c);

      const fp = existing ? existing.footprint : 1;
      const span = fp * GAME_CONFIG.world.cellSize - 0.15;
      if (bodyMeshRef.current) {
        bodyMeshRef.current.scale.set(span, 1.8, span);
        bodyMeshRef.current.position.y = 0.92;
      }
      if (frameMeshRef.current) {
        frameMeshRef.current.scale.set(fp, fp, 1);
      }
      if (arrowGroupRef.current) arrowGroupRef.current.visible = false;
      return;
    }

    // --- Modalità Costruzione ---
    areaGroup.visible = false;
    group.visible = true;

    const bType = build.selectedBuilding!;
    const def = BUILDING_DEFS[bType];
    const { x, z } = getBuildingWorldCenter(gx, gz, def.footprint);
    const y = getTerrainHeight(x, z);
    group.position.set(x, y, z);

    if (draggingLineRef.current && (bType === 'conveyor' || bType === 'road') && lastDragCellRef.current) {
      const prev = lastDragCellRef.current;
      if (prev.gx !== gx || prev.gz !== gz) {
        const dgx = gx - prev.gx;
        const dgz = gz - prev.gz;
        const autoRot = deltaToRotation(dgx, dgz);

        if (bType === 'conveyor' || bType === 'road') {
          const prevBld = factorySim.buildings.get(cellKey(prev.gx, prev.gz));
          if (prevBld && prevBld.type === bType) {
            prevBld.rotation = autoRot;
          }
          build.setRotation(autoRot);
        }

        build.placeBuilding(bType, gx, gz, autoRot, true);
        lastDragCellRef.current = { gx, gz };
      }
    }

    const validation = validatePlacement(
      bType,
      gx,
      gz,
      factorySim.buildings,
      game.worldNodes,
      game.unlockedTechs
    );
    const canAfford = game.canAffordCost(def.cost);
    const isValid = validation.valid && canAfford;

    const c = isValid ? validColor : invalidColor;
    holoMat.color.copy(c);
    holoMat.emissive.copy(c);
    frameMat.color.copy(c);
    frameMat.emissive.copy(c);

    const span = def.footprint * GAME_CONFIG.world.cellSize - 0.25;
    const h =
      bType === 'conveyor' || bType === 'road'
        ? 0.28
        : bType === 'solar_panel' || bType === 'park'
          ? 1.25
          : bType === 'house_small'
            ? 5.4
            : bType === 'apartment'
              ? 15.2
              : 2.1;

    if (bodyMeshRef.current) {
      bodyMeshRef.current.scale.set(span, h, span);
      bodyMeshRef.current.position.y = h * 0.5 + 0.04;
    }
    if (frameMeshRef.current) {
      frameMeshRef.current.scale.set(def.footprint, def.footprint, 1);
    }

    if (arrowGroupRef.current) {
      arrowGroupRef.current.visible = def.hasDirection;
      arrowGroupRef.current.rotation.y = rotationToRadY(build.rotation);
      arrowGroupRef.current.position.y = h + 0.38;
    }

    hoveredCellRef.current = { gx, gz, valid: isValid };
  });

  if (selectedBuilding === null && !demolishMode) return null;

  return (
    <>
      <group ref={ghostGroupRef} visible={false} renderOrder={3}>
        <mesh ref={frameMeshRef} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} material={frameMat}>
          <ringGeometry args={[0.88, 1.0, 4]} />
        </mesh>

        <mesh ref={bodyMeshRef} material={holoMat}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>

        <group ref={arrowGroupRef}>
          <mesh material={arrowMat} position={[0, 0, -0.15]}>
            <boxGeometry args={[0.24, 0.08, 0.72]} />
          </mesh>
          <mesh material={arrowMat} position={[0, 0, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.32, 0.46, 4]} />
          </mesh>
        </group>
      </group>

      {/* Rettangolo 3D rosso traslucido con bordo luminoso per Demolisci ad Area */}
      <group ref={areaGroupRef} visible={false} renderOrder={4}>
        <mesh ref={areaFillRef} material={areaFillMat}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
        <mesh ref={areaEdgeNRef} material={areaBorderMat}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
        <mesh ref={areaEdgeSRef} material={areaBorderMat}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
        <mesh ref={areaEdgeERef} material={areaBorderMat}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
        <mesh ref={areaEdgeWRef} material={areaBorderMat}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
      </group>
    </>
  );
}
