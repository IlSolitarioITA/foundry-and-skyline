import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig';

const PAN_BOUND = GAME_CONFIG.world.size * 0.44;
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();

/**
 * Camera orbitale provvisoria fluida con pan WASD / frecce.
 * Zero useState nel loop useFrame: muta direttamente i ref.
 */
export function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const { camera } = useThree();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      pressedKeysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeysRef.current.delete(e.code);
    };
    const onBlur = () => pressedKeysRef.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    const keys = pressedKeysRef.current;
    if (!controls || keys.size === 0) return;

    const dt = Math.min(delta, 0.05);
    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 64 : 34) * dt;

    camera.getWorldDirection(forwardVec);
    forwardVec.y = 0;
    if (forwardVec.lengthSq() > 0.0001) forwardVec.normalize();

    rightVec.crossVectors(forwardVec, camera.up).normalize();
    moveVec.set(0, 0, 0);

    if (keys.has('KeyW') || keys.has('ArrowUp')) moveVec.add(forwardVec);
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveVec.sub(forwardVec);
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveVec.add(rightVec);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveVec.sub(rightVec);

    if (moveVec.lengthSq() > 0) {
      moveVec.normalize().multiplyScalar(speed);

      const nextX = THREE.MathUtils.clamp(controls.target.x + moveVec.x, -PAN_BOUND, PAN_BOUND);
      const nextZ = THREE.MathUtils.clamp(controls.target.z + moveVec.z, -PAN_BOUND, PAN_BOUND);
      const dx = nextX - controls.target.x;
      const dz = nextZ - controls.target.z;

      controls.target.x = nextX;
      controls.target.z = nextZ;
      camera.position.x += dx;
      camera.position.z += dz;
      controls.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[4, 0.6, 0]}
      enableDamping
      dampingFactor={0.065}
      rotateSpeed={0.65}
      zoomSpeed={0.9}
      panSpeed={0.85}
      minDistance={12}
      maxDistance={155}
      minPolarAngle={0.14}
      maxPolarAngle={Math.PI / 2 - 0.07}
    />
  );
}
