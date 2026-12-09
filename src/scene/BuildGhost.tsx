import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BUILDING_DEFS,
  deltaToRotation,
  type GridRotation,
} from '../config/buildings';
import { cellKey, validatePlacement } from '../engine/factoryEngine';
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
  const arrowGroupRef = useRef<THREE.Group>(null);

  const hoveredCellRef = useRef<{ gx: number; gz: number; valid: boolean } | null>(null);
  const draggingConveyorRef = useRef(false);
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
      if (game.upgradeModalOpen) return;

      if (e.button === 2 && (build.selectedBuilding !== null || build.demolishMode)) {
        build.cancelBuildMode();
        draggingConveyorRef.current = false;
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
        if (build.selectedBuilding === 'conveyor') {
          draggingConveyorRef.current = true;
          lastDragCellRef.current = { gx: cell.gx, gz: cell.gz };
          build.placeBuilding('conveyor', cell.gx, cell.gz, build.rotation, false);
        } else {
          build.placeBuilding(build.selectedBuilding, cell.gx, cell.gz, build.rotation, false);
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        draggingConveyorRef.current = false;
        lastDragCellRef.current = null;
      }
    };

    const onBlur = () => {
      draggingConveyorRef.current = false;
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

    if (!active || game.upgradeModalOpen) {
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
    const { x, z } = gridToWorld(gx, gz);
    const y = getTerrainHeight(x, z);

    group.visible = true;
    group.position.set(x, y, z);

    if (build.demolishMode) {
      const hasBuilding = factorySim.buildings.has(cellKey(gx, gz));
      const c = hasBuilding ? demolishColor : idleDemolishColor;
      holoMat.color.copy(c);
      holoMat.emissive.copy(c);
      frameMat.color.copy(c);
      frameMat.emissive.copy(c);

      if (bodyMeshRef.current) {
        bodyMeshRef.current.scale.set(1.9, 1.4, 1.9);
        bodyMeshRef.current.position.y = 0.72;
      }
      if (arrowGroupRef.current) arrowGroupRef.current.visible = false;
      hoveredCellRef.current = { gx, gz, valid: hasBuilding };
      return;
    }

    const bType = build.selectedBuilding!;
    const def = BUILDING_DEFS[bType];

    // Trascinamento continuo per i Nastri Trasportatori
    if (draggingConveyorRef.current && bType === 'conveyor' && lastDragCellRef.current) {
      const prev = lastDragCellRef.current;
      if (prev.gx !== gx || prev.gz !== gz) {
        const dgx = gx - prev.gx;
        const dgz = gz - prev.gz;
        const autoRot = deltaToRotation(dgx, dgz);

        // Orienta il nastro precedente verso la nuova cella per curve automatiche fluide
        const prevBld = factorySim.buildings.get(cellKey(prev.gx, prev.gz));
        if (prevBld && prevBld.type === 'conveyor') {
          prevBld.rotation = autoRot;
        }

        build.setRotation(autoRot);
        build.placeBuilding('conveyor', gx, gz, autoRot, true);
        lastDragCellRef.current = { gx, gz };
      }
    }

    const validation = validatePlacement(bType, gx, gz, factorySim.buildings, game.worldNodes);
    const canAfford = game.canAffordCost(def.cost);
    const isValid = validation.valid && canAfford;

    const c = isValid ? validColor : invalidColor;
    holoMat.color.copy(c);
    holoMat.emissive.copy(c);
    frameMat.color.copy(c);
    frameMat.emissive.copy(c);

    // Altezza sagoma olografica per tipo di edificio
    const h = bType === 'conveyor' ? 0.36 : bType === 'solar_panel' ? 1.15 : 1.75;
    if (bodyMeshRef.current) {
      bodyMeshRef.current.scale.set(1.75, h, 1.75);
      bodyMeshRef.current.position.y = h * 0.5 + 0.04;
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
      {/* Cornice base cella 2x2m */}
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} material={frameMat}>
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
