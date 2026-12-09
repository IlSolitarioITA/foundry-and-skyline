import { useEffect, useRef } from 'react';
import { Environment, Lightformer, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig';
import { SHADOW_MAP_SIZES, useSettingsStore } from '../store/useSettingsStore';

/**
 * Cielo fisico, Environment PBR procedurale per riflessi, luce solare calibrata
 * (zero shadow acne) e foschia atmosferica lontana molto tenue.
 */
export function LightingAndSky() {
  const shadowQuality = useSettingsStore((s) => s.shadowQuality);
  const shadowSize = SHADOW_MAP_SIZES[shadowQuality];
  const dirLightRef = useRef<THREE.DirectionalLight>(null);

  useEffect(() => {
    const light = dirLightRef.current;
    if (!light) return;
    light.shadow.mapSize.set(shadowSize, shadowSize);
    if (light.shadow.map) {
      light.shadow.map.dispose();
      light.shadow.map = null;
    }
    light.shadow.needsUpdate = true;
  }, [shadowSize]);

  const [sx, sy, sz] = GAME_CONFIG.atmosphere.sunPosition;

  return (
    <>
      <color attach="background" args={['#5ea4e5']} />
      <fogExp2
        attach="fog"
        args={[GAME_CONFIG.atmosphere.fogColor, GAME_CONFIG.atmosphere.fogDensity]}
      />

      <Sky
        distance={450000}
        sunPosition={[sx, sy, sz]}
        turbidity={0.65}
        rayleigh={0.85}
        mieCoefficient={0.0012}
        mieDirectionalG={0.72}
      />

      <Environment resolution={256} frames={1}>
        {/* Volta celeste azzurra nitida per riflessi PBR su acqua e metalli */}
        <Lightformer
          form="ring"
          intensity={1.35}
          color="#7cb8f7"
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={24}
        />
        {/* Disco solare direzionale nei riflessi speculari */}
        <Lightformer
          form="circle"
          intensity={3.8}
          color="#fff1d6"
          position={[sx * 0.25, sy * 0.25, sz * 0.25]}
          scale={6}
        />
        {/* Rimbalzo caldo dal terreno */}
        <Lightformer
          form="rect"
          intensity={0.42}
          color="#6c7a59"
          position={[0, -8, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[30, 30, 1]}
        />
      </Environment>

      <hemisphereLight args={['#a9d2ff', '#48543a', 0.38]} />

      <directionalLight
        ref={dirLightRef}
        position={[sx, sy, sz]}
        intensity={3.05}
        color="#fff4e0"
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-115}
        shadow-camera-right={115}
        shadow-camera-top={115}
        shadow-camera-bottom={-115}
        shadow-camera-near={15}
        shadow-camera-far={270}
        shadow-bias={-0.00025}
        shadow-normalBias={0.04}
      />
    </>
  );
}
