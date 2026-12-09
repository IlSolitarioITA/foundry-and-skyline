import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig';
import { SHADOW_MAP_SIZES, useSettingsStore } from '../store/useSettingsStore';
import { useGameStore } from '../store/useGameStore';
import {
  GAME_HOURS_PER_REAL_SEC,
  timeSyncState,
  updateNightFactor,
} from '../store/timeState';

const daySkyColor = new THREE.Color('#5ea4e5');
const sunsetSkyColor = new THREE.Color('#d8885e');
const nightSkyColor = new THREE.Color('#0c1729');

const dayFogColor = new THREE.Color('#7eb6e6');
const sunsetFogColor = new THREE.Color('#c9896c');
const nightFogColor = new THREE.Color('#101d33');

const daySunColor = new THREE.Color('#fff4e0');
const sunsetSunColor = new THREE.Color('#ff964f');
const moonColor = new THREE.Color('#7aa2de');

const dayHemiSky = new THREE.Color('#a9d2ff');
const nightHemiSky = new THREE.Color('#1f3459');
const dayHemiGround = new THREE.Color('#48543a');
const nightHemiGround = new THREE.Color('#121a24');

const scratchColor = new THREE.Color();
const scratchBg = new THREE.Color();

/**
 * Ciclo Giorno/Notte dinamico (0..24 ore), luce solare calda all'alba/tramonto,
 * luce lunare notturna bluastra, foschia adattiva e zero useState in useFrame.
 */
export function LightingAndSky() {
  const { scene } = useThree();
  const shadowQuality = useSettingsStore((s) => s.shadowQuality);
  const shadowSize = SHADOW_MAP_SIZES[shadowQuality];

  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const fogRef = useRef<THREE.FogExp2>(null);
  const skyGroupRef = useRef<THREE.Group>(null);
  const clockSyncRef = useRef(0);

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

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);
    const game = useGameStore.getState();

    // Avanza l'orologio solo durante il gameplay attivo (non in pausa / menu)
    if (game.screen === 'playing' && !game.pauseMenuOpen && game.timeSpeed > 0) {
      timeSyncState.timeOfDay += dt * GAME_HOURS_PER_REAL_SEC * game.timeSpeed;
      if (timeSyncState.timeOfDay >= 24) {
        timeSyncState.timeOfDay -= 24;
        timeSyncState.dayNumber += 1;
      }
      updateNightFactor();

      clockSyncRef.current += dt;
      if (clockSyncRef.current >= 0.45) {
        clockSyncRef.current = 0;
        game.syncClockDisplay();
      }
    }

    const h = timeSyncState.timeOfDay;
    const nf = timeSyncState.nightFactor;

    // Fattore tramonto/alba caldo (picco a 6:15 e 18:45)
    const dawnGlow = Math.max(0, 1 - Math.abs(h - 6.3) / 1.45);
    const duskGlow = Math.max(0, 1 - Math.abs(h - 18.7) / 1.45);
    const twilight = Math.max(dawnGlow, duskGlow);

    // Angolo orbitale del sole: 6:00 est, 12:30 zenit, 19:00 ovest
    const dayPhase = ((h - 6) / 13) * Math.PI;
    const sunElev = Math.sin(dayPhase);
    const sunAzim = Math.cos(dayPhase);

    const dirLight = dirLightRef.current;
    if (dirLight) {
      if (sunElev > 0.02) {
        // Sole sopra l'orizzonte
        const radius = 145;
        dirLight.position.set(
          sunAzim * radius,
          Math.max(14, sunElev * radius * 0.78),
          68
        );
        scratchColor.copy(daySunColor).lerp(sunsetSunColor, twilight * 0.85);
        dirLight.color.copy(scratchColor);
        dirLight.intensity = THREE.MathUtils.lerp(0.75, 3.05, Math.min(1, sunElev * 1.45));
      } else {
        // Luce lunare bluastra di notte
        dirLight.position.set(-75, 88, -52);
        dirLight.color.copy(moonColor);
        dirLight.intensity = 0.62;
      }
    }

    // Aggiorna Sky shader uniform se presente
    if (skyGroupRef.current) {
      skyGroupRef.current.visible = nf < 0.92;
      const skyMesh = skyGroupRef.current.children[0] as THREE.Mesh | undefined;
      const mat = skyMesh?.material as THREE.ShaderMaterial | undefined;
      if (mat?.uniforms?.sunPosition && dirLight) {
        mat.uniforms.sunPosition.value.copy(dirLight.position);
      }
    }

    // Luce emisferica
    const hemi = hemiLightRef.current;
    if (hemi) {
      hemi.color.copy(dayHemiSky).lerp(nightHemiSky, nf);
      hemi.groundColor.copy(dayHemiGround).lerp(nightHemiGround, nf);
      hemi.intensity = THREE.MathUtils.lerp(0.4, 0.22, nf);
    }

    // Sfondo & Foschia adattivi
    scratchBg.copy(daySkyColor).lerp(sunsetSkyColor, twilight * 0.75).lerp(nightSkyColor, nf);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(scratchBg);
    } else {
      scene.background = scratchBg.clone();
    }

    if (fogRef.current) {
      fogRef.current.color
        .copy(dayFogColor)
        .lerp(sunsetFogColor, twilight * 0.72)
        .lerp(nightFogColor, nf);
      fogRef.current.density = THREE.MathUtils.lerp(0.00115, 0.00185, nf);
    }
  });

  const [sx, sy, sz] = GAME_CONFIG.atmosphere.sunPosition;

  return (
    <>
      <color attach="background" args={['#5ea4e5']} />
      <fogExp2
        ref={fogRef}
        attach="fog"
        args={[GAME_CONFIG.atmosphere.fogColor, GAME_CONFIG.atmosphere.fogDensity]}
      />

      <group ref={skyGroupRef}>
        <Sky
          distance={450000}
          sunPosition={[sx, sy, sz]}
          turbidity={0.65}
          rayleigh={0.85}
          mieCoefficient={0.0012}
          mieDirectionalG={0.72}
        />
      </group>

      <Environment resolution={256} frames={1}>
        <Lightformer
          form="ring"
          intensity={1.35}
          color="#7cb8f7"
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={24}
        />
        <Lightformer
          form="circle"
          intensity={3.6}
          color="#fff1d6"
          position={[sx * 0.25, sy * 0.25, sz * 0.25]}
          scale={6}
        />
        <Lightformer
          form="rect"
          intensity={0.4}
          color="#6c7a59"
          position={[0, -8, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[30, 30, 1]}
        />
      </Environment>

      <hemisphereLight ref={hemiLightRef} args={['#a9d2ff', '#48543a', 0.4]} />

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
        shadow-camera-far={290}
        shadow-bias={-0.00025}
        shadow-normalBias={0.04}
      />
    </>
  );
}
