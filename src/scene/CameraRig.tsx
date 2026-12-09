import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CITY_BUILDING_ORDER, INDUSTRY_BUILDING_ORDER } from '../config/buildings';
import { GAME_CONFIG } from '../config/gameConfig';
import { getSpeedConfig } from '../config/resources';
import { getTerrainHeight } from '../engine/terrain';
import { useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';
import { cameraSyncState } from '../store/targetingState';

const HALF_WORLD = GAME_CONFIG.world.size * 0.5;
const STRATEGIC_BOUND = HALF_WORLD - 8;
const FP_BOUND = HALF_WORLD - 3.5;
const EYE_HEIGHT = 1.75;
const MIN_ZOOM = 12;
const MAX_ZOOM = 130;
// Tilt rispetto all'orizzontale bloccato tra 20° e 80°
const MIN_TILT = THREE.MathUtils.degToRad(20);
const MAX_TILT = THREE.MathUtils.degToRad(80);
const FP_MAX_PITCH = THREE.MathUtils.degToRad(82);

const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();
const fpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Doppia Telecamera:
 * 1) Strategica stile Cities: Skylines (WASD/Frecce pan, Q/E o tasto Dx orbita/tilt 20°-80°, rotella zoom 12-130m)
 * 2) Prima Persona (tasto V, Pointer Lock al click, WASD + Shift corsa + Spazio salto, collisione bordi e acqua profonda)
 *
 * Zero useState nel loop useFrame: muta solo ref e cameraSyncState (Regola 1).
 */
export function CameraRig() {
  const { camera, gl } = useThree();
  const cameraMode = useGameStore((s) => s.cameraMode);

  const pressedKeysRef = useRef<Set<string>>(new Set());
  const rightDraggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });

  // Stato fluido della camera strategica
  const stratRef = useRef({
    targetX: 4,
    targetZ: 0,
    desiredX: 4,
    desiredZ: 0,
    yaw: -0.62,
    desiredYaw: -0.62,
    tilt: THREE.MathUtils.degToRad(38),
    desiredTilt: THREE.MathUtils.degToRad(38),
    distance: 66,
    desiredDistance: 66,
  });

  // Stato fisico della camera in prima persona
  const fpRef = useRef({
    x: -10,
    y: 3,
    z: 0,
    velY: 0,
    grounded: true,
    yaw: -0.62,
    pitch: -0.06,
  });

  // Gestione cambio modalità Strategica <-> Prima Persona
  useEffect(() => {
    const strat = stratRef.current;
    const fp = fpRef.current;

    if (cameraMode === 'first_person') {
      let spawnX = THREE.MathUtils.clamp(cameraSyncState.strategicTargetX, -FP_BOUND, FP_BOUND);
      let spawnZ = THREE.MathUtils.clamp(cameraSyncState.strategicTargetZ, -FP_BOUND, FP_BOUND);
      let groundY = getTerrainHeight(spawnX, spawnZ);

      // Se il punto osservato è in acqua, posiziona al centro della valle
      if (groundY < GAME_CONFIG.world.waterLevel + 0.35) {
        spawnX = -10;
        spawnZ = 0;
        groundY = getTerrainHeight(spawnX, spawnZ);
      }

      fp.x = spawnX;
      fp.z = spawnZ;
      fp.y = groundY + EYE_HEIGHT;
      fp.velY = 0;
      fp.grounded = true;
      fp.yaw = strat.yaw;
      fp.pitch = -0.05;

      camera.position.set(fp.x, fp.y, fp.z);
      fpEuler.set(fp.pitch, fp.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(fpEuler);
    } else {
      if (document.pointerLockElement === gl.domElement) {
        document.exitPointerLock();
      }
      useGameStore.getState().setPointerLocked(false);

      // Torna in strategica centrando la visuale sull'ultima posizione del giocatore
      const clampedX = THREE.MathUtils.clamp(cameraSyncState.playerX, -STRATEGIC_BOUND, STRATEGIC_BOUND);
      const clampedZ = THREE.MathUtils.clamp(cameraSyncState.playerZ, -STRATEGIC_BOUND, STRATEGIC_BOUND);
      strat.desiredX = clampedX;
      strat.desiredZ = clampedZ;
      strat.targetX = clampedX;
      strat.targetZ = clampedZ;
      strat.desiredYaw = fp.yaw;
      strat.yaw = fp.yaw;
      strat.desiredDistance = Math.max(32, Math.min(72, strat.desiredDistance));
    }
  }, [cameraMode, camera, gl]);

  // Eventi tastiera, mouse, rotella e Pointer Lock
  useEffect(() => {
    const dom = gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const store = useGameStore.getState();

      if (e.code === 'KeyU' && !e.repeat) {
        const nextOpen = !store.upgradeModalOpen;
        if (nextOpen && document.pointerLockElement === dom) {
          document.exitPointerLock();
        }
        store.setUpgradeModalOpen(nextOpen);
        return;
      }

      if (store.upgradeModalOpen) return;

      const build = useBuildStore.getState();

      if (e.code === 'KeyB' && !e.repeat) {
        build.toggleBuildBar();
        return;
      }

      if (e.code === 'KeyX' && !e.repeat) {
        build.toggleDemolishMode();
        return;
      }

      if (e.code === 'KeyR' && !e.repeat && build.selectedBuilding !== null) {
        build.rotateClockwise();
        return;
      }

      if (e.code === 'Escape' && (build.selectedBuilding !== null || build.demolishMode)) {
        build.cancelBuildMode();
        return;
      }

      if (build.buildBarOpen && !e.repeat && e.code.startsWith('Digit')) {
        const idx = Number(e.code.slice(5)) - 1;
        const list =
          build.activeCategory === 'city' ? CITY_BUILDING_ORDER : INDUSTRY_BUILDING_ORDER;
        if (idx >= 0 && idx < list.length) {
          build.selectBuilding(list[idx]);
          return;
        }
      }

      if (e.code === 'KeyV' && !e.repeat) {
        store.toggleCameraMode();
        return;
      }

      if (e.code === 'KeyE' && !e.repeat && store.cameraMode === 'first_person' && store.nearBaseHub) {
        store.depositAllToStorage();
        return;
      }

      if (e.code === 'KeyF' && !e.repeat && store.cameraMode === 'first_person' && store.nearBaseHub) {
        const sellMult = 1 + useBuildStore.getState().cityStats.marketSellBonus;
        store.sellAllInventory(sellMult);
        return;
      }

      pressedKeysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeysRef.current.delete(e.code);
    };

    const onBlur = () => {
      pressedKeysRef.current.clear();
      rightDraggingRef.current = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onMouseDown = (e: MouseEvent) => {
      const store = useGameStore.getState();
      if (store.upgradeModalOpen) return;
      const mode = store.cameraMode;
      if (mode === 'first_person') {
        if (e.button === 0 && document.pointerLockElement !== dom) {
          dom.requestPointerLock?.();
        }
        return;
      }

      if (e.button === 2 || e.button === 1) {
        const build = useBuildStore.getState();
        if (e.button === 2 && (build.selectedBuilding !== null || build.demolishMode)) {
          return;
        }
        rightDraggingRef.current = true;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2 || e.button === 1) {
        rightDraggingRef.current = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const mode = useGameStore.getState().cameraMode;

      if (mode === 'first_person') {
        if (document.pointerLockElement === dom) {
          const sensitivity = 0.0021;
          fpRef.current.yaw -= e.movementX * sensitivity;
          fpRef.current.pitch = THREE.MathUtils.clamp(
            fpRef.current.pitch - e.movementY * sensitivity,
            -FP_MAX_PITCH,
            FP_MAX_PITCH
          );
        }
        return;
      }

      if (rightDraggingRef.current) {
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };

        const strat = stratRef.current;
        strat.desiredYaw -= dx * 0.0052;
        strat.desiredTilt = THREE.MathUtils.clamp(
          strat.desiredTilt + dy * 0.0042,
          MIN_TILT,
          MAX_TILT
        );
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (useGameStore.getState().cameraMode !== 'strategic') return;
      e.preventDefault();

      const strat = stratRef.current;
      const zoomFactor = 1 + Math.sign(e.deltaY) * 0.11;
      const nextDist = THREE.MathUtils.clamp(
        strat.desiredDistance * zoomFactor,
        MIN_ZOOM,
        MAX_ZOOM
      );

      // Leggero adattamento naturale dell'inclinazione durante lo zoom
      const deltaNorm = (nextDist - strat.desiredDistance) / (MAX_ZOOM - MIN_ZOOM);
      strat.desiredDistance = nextDist;
      strat.desiredTilt = THREE.MathUtils.clamp(
        strat.desiredTilt + deltaNorm * 0.36,
        MIN_TILT,
        MAX_TILT
      );
    };

    const onPointerLockChange = () => {
      useGameStore.getState().setPointerLocked(document.pointerLockElement === dom);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    dom.addEventListener('mousedown', onMouseDown);
    dom.addEventListener('contextmenu', onContextMenu);
    dom.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('pointerlockchange', onPointerLockChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('mousedown', onMouseDown);
      dom.removeEventListener('contextmenu', onContextMenu);
      dom.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
    };
  }, [gl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const keys = pressedKeysRef.current;
    const mode = useGameStore.getState().cameraMode;

    if (mode === 'strategic') {
      const strat = stratRef.current;

      // Rotazione orbitale con Q / E
      const rotSpeed = 1.45 * dt;
      if (keys.has('KeyQ')) strat.desiredYaw += rotSpeed;
      if (keys.has('KeyE')) strat.desiredYaw -= rotSpeed;

      // Pan orientato rispetto allo yaw corrente della camera
      const panBase = THREE.MathUtils.lerp(24, 72, (strat.distance - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM));
      const panSpeed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? panBase * 2 : panBase) * dt;

      forwardVec.set(-Math.sin(strat.yaw), 0, -Math.cos(strat.yaw));
      rightVec.set(Math.cos(strat.yaw), 0, -Math.sin(strat.yaw));
      moveVec.set(0, 0, 0);

      if (keys.has('KeyW') || keys.has('ArrowUp')) moveVec.add(forwardVec);
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveVec.sub(forwardVec);
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveVec.add(rightVec);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveVec.sub(rightVec);

      if (moveVec.lengthSq() > 0) {
        moveVec.normalize().multiplyScalar(panSpeed);
        strat.desiredX = THREE.MathUtils.clamp(strat.desiredX + moveVec.x, -STRATEGIC_BOUND, STRATEGIC_BOUND);
        strat.desiredZ = THREE.MathUtils.clamp(strat.desiredZ + moveVec.z, -STRATEGIC_BOUND, STRATEGIC_BOUND);
      }

      // Damping esponenziale fluido
      const damp = 1 - Math.exp(-10 * dt);
      strat.targetX = THREE.MathUtils.lerp(strat.targetX, strat.desiredX, damp);
      strat.targetZ = THREE.MathUtils.lerp(strat.targetZ, strat.desiredZ, damp);
      strat.yaw = THREE.MathUtils.lerp(strat.yaw, strat.desiredYaw, damp);
      strat.tilt = THREE.MathUtils.lerp(strat.tilt, strat.desiredTilt, damp);
      strat.distance = THREE.MathUtils.lerp(strat.distance, strat.desiredDistance, damp);

      const targetGroundY = Math.max(
        getTerrainHeight(strat.targetX, strat.targetZ),
        GAME_CONFIG.world.waterLevel
      );

      const horizDist = Math.cos(strat.tilt) * strat.distance;
      const vertDist = Math.sin(strat.tilt) * strat.distance;

      const camX = strat.targetX + Math.sin(strat.yaw) * horizDist;
      const camZ = strat.targetZ + Math.cos(strat.yaw) * horizDist;
      const terrainUnderCam = getTerrainHeight(
        THREE.MathUtils.clamp(camX, -HALF_WORLD, HALF_WORLD),
        THREE.MathUtils.clamp(camZ, -HALF_WORLD, HALF_WORLD)
      );
      const camY = Math.max(targetGroundY + vertDist, terrainUnderCam + 2.5);

      camera.position.set(camX, camY, camZ);
      camera.lookAt(strat.targetX, targetGroundY + 0.5, strat.targetZ);

      cameraSyncState.strategicTargetX = strat.targetX;
      cameraSyncState.strategicTargetZ = strat.targetZ;
      return;
    }

    // --- Modalità Prima Persona ---
    const fp = fpRef.current;
    const speedMult = getSpeedConfig(useGameStore.getState().speedLevel).multiplier;
    const isSprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const walkSpeed = (isSprinting ? 13.5 : 7.2) * speedMult * dt;

    forwardVec.set(-Math.sin(fp.yaw), 0, -Math.cos(fp.yaw));
    rightVec.set(Math.cos(fp.yaw), 0, -Math.sin(fp.yaw));
    moveVec.set(0, 0, 0);

    if (keys.has('KeyW') || keys.has('ArrowUp')) moveVec.add(forwardVec);
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveVec.sub(forwardVec);
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveVec.add(rightVec);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveVec.sub(rightVec);

    if (moveVec.lengthSq() > 0) {
      moveVec.normalize().multiplyScalar(walkSpeed);
      const nextX = THREE.MathUtils.clamp(fp.x + moveVec.x, -FP_BOUND, FP_BOUND);
      const nextZ = THREE.MathUtils.clamp(fp.z + moveVec.z, -FP_BOUND, FP_BOUND);
      const minWalkableY = GAME_CONFIG.world.waterLevel - 0.15;

      // Blocco ingresso in acqua profonda con scivolamento lungo la riva
      if (getTerrainHeight(nextX, nextZ) >= minWalkableY) {
        fp.x = nextX;
        fp.z = nextZ;
      } else if (getTerrainHeight(nextX, fp.z) >= minWalkableY) {
        fp.x = nextX;
      } else if (getTerrainHeight(fp.x, nextZ) >= minWalkableY) {
        fp.z = nextZ;
      }
    }

    // Salto con gravità morbida
    if (keys.has('Space') && fp.grounded) {
      fp.velY = 7.4;
      fp.grounded = false;
    }

    fp.velY -= 19.5 * dt;
    fp.y += fp.velY * dt;

    const floorY = getTerrainHeight(fp.x, fp.z) + EYE_HEIGHT;
    if (fp.y <= floorY) {
      fp.y = floorY;
      fp.velY = 0;
      fp.grounded = true;
    }

    camera.position.set(fp.x, fp.y, fp.z);
    fpEuler.set(fp.pitch, fp.yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(fpEuler);

    cameraSyncState.playerX = fp.x;
    cameraSyncState.playerY = fp.y;
    cameraSyncState.playerZ = fp.z;
    cameraSyncState.playerYaw = fp.yaw;
  });

  return null;
}
