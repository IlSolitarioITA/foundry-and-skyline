import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BUILDING_DEFS,
  deltaToRotation,
  type GridRotation,
} from '../config/buildings';
import {
  cellKey,
  getBuildingWorldCenter,
  validatePlacement,
} from '../engine/factoryEngine';
import { getTerrainHeight, worldToGrid } from '../engine/terrain';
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
      return 0; // +Z
    case 90:
      return Math.PI / 2; // +X
    case 180:
      return Math.PI; // -Z
    case 270:
      return -Math.PI / 2; // -X
  }
}

/**
 * Preview olografica 3D sulla griglia logica 2x2m (funziona in Strategica e 1ª Persona entro 12m).
 * Supporta rotazione 90° con freccia direzionale, trascinamento continuo per i nastri e modalità Demolisci.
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

  const hoveredCellRef = useRef<{ gx: number; gz: number; valid: boolean } | null>(null);
  const draggingLineRef = useRef(false);
  const lastDragCellRef = useRef<{ gx: number; gz: number } | null>(null);

  const { holoMat, arrowMat, frameMat } = useMemo(() => {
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

    return { holoMat: hMat, arrowMat: aMat, frameMat: fMat };
  }, []);

  useEffect(() => {
    return () => {
      holoMat.dispose();
      arrowMat.dispose();
      frameMat.dispose();
    };
  }, [holoMat, arrowMat, frameMat]);

  // Eventi mouse per piazzamento, drag nastri e annullamento tasto destro
  useEffect(() => {
    const dom = gl.domElement;

    const onMouseDown = (e: MouseEvent) => {
      const build = useBuildStore.getState();
      const game = useGameStore.getState();
      if (game.screen !== 'playing' || game.isAnyModalOpen()) return;

      if (e.button === 2 && (build.selectedBuilding !== null || build.demolishMode)) {
        build.cancelBuildMode();
        draggingLineRef.current = false;
        lastDragCellRef.current = null;
        return;
      }

      if (e.button !== 0) return;
      const cell = hoveredCellRef.current;
      if (!cell) return;

      if (build.demolishMode) {
        build.demolishAt(cell.gx, cell.gz);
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
      if (e.button === 0) {
        draggingLineRef.current = false;
        lastDragCellRef.current = null;
      }
    };

    const onBlur = () => {
      draggingLineRef.current = false;
      lastDragCellRef.current = null;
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

  useFrame(() => {
    const group = ghostGroupRef.current;
    if (!group) return;

    const build = useBuildStore.getState();
    const game = useGameStore.getState();
    const active = build.selectedBuilding !== null || build.demolishMode;

    if (!active || game.screen !== 'playing' || game.isAnyModalOpen()) {
      group.visible = false;
      hoveredCellRef.current = null;
      return;
    }

    const terrainMesh = scene.getObjectByName('terrain-surface');
    if (!terrainMesh) {
      group.visible = false;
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
      hoveredCellRef.current = null;
      return;
    }

    const pt = hits[0].point;
    const { gx, gz } = worldToGrid(pt.x, pt.z);
    const activeFp = build.selectedBuilding ? BUILDING_DEFS[build.selectedBuilding].footprint : 1;
    const { x, z } = getBuildingWorldCenter(gx, gz, activeFp);
    const y = getTerrainHeight(x, z);

    group.visible = true;
    group.position.set(x, y, z);

    if (build.demolishMode) {
      const existing = factorySim.buildings.get(cellKey(gx, gz));
      const hasBuilding = existing !== undefined;
      if (existing) {
        group.position.set(existing.x, existing.y, existing.z);
      }
      const c = hasBuilding ? demolishColor : idleDemolishColor;
      holoMat.color.copy(c);
      holoMat.emissive.copy(c);
      frameMat.color.copy(c);
      frameMat.emissive.copy(c);

      const fp = existing ? existing.footprint : 1;
      const span = fp === 2 ? 3.8 : 1.9;
      if (bodyMeshRef.current) {
        bodyMeshRef.current.scale.set(span, 1.4, span);
        bodyMeshRef.current.position.y = 0.72;
      }
      if (frameMeshRef.current) {
        frameMeshRef.current.scale.set(fp, fp, 1);
      }
      if (arrowGroupRef.current) arrowGroupRef.current.visible = false;
      hoveredCellRef.current = { gx, gz, valid: hasBuilding };
      return;
    }

    const bType = build.selectedBuilding!;
    const def = BUILDING_DEFS[bType];

    // Trascinamento continuo per Nastri Trasportatori e Strade Asfaltate
    if (draggingLineRef.current && (bType === 'conveyor' || bType === 'road') && lastDragCellRef.current) {
      const prev = lastDragCellRef.current;
      if (prev.gx !== gx || prev.gz !== gz) {
        const dgx = gx - prev.gx;
        const dgz = gz - prev.gz;
        const autoRot = deltaToRotation(dgx, dgz);

        if (bType === 'conveyor') {
          const prevBld = factorySim.buildings.get(cellKey(prev.gx, prev.gz));
          if (prevBld && prevBld.type === 'conveyor') {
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

    // Dimensione olografica per footprint 1x1 o 2x2
    const span = def.footprint === 2 ? 3.7 : 1.75;
    const h =
      bType === 'conveyor' || bType === 'road'
        ? 0.34
        : bType === 'solar_panel' || bType === 'park'
          ? 1.15
          : bType === 'apartment'
            ? 3.8
            : 1.9;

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
    <group ref={ghostGroupRef} visible={false} renderOrder={3}>
      {/* Cornice base cella */}
      <mesh ref={frameMeshRef} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} material={frameMat}>
        <ringGeometry args={[0.88, 1.0, 4]} />
      </mesh>

      {/* Volume olografico */}
      <mesh ref={bodyMeshRef} material={holoMat}>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>

      {/* Freccia direzionale (uscita verso +Z locale, ruotata secondo GridRotation) */}
      <group ref={arrowGroupRef}>
        <mesh material={arrowMat} position={[0, 0, -0.15]}>
          <boxGeometry args={[0.24, 0.08, 0.72]} />
        </mesh>
        <mesh material={arrowMat} position={[0, 0, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.32, 0.46, 4]} />
        </mesh>
      </group>
    </group>
  );
}
