import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useSettingsStore } from '../store/useSettingsStore';
import { LightingAndSky } from './LightingAndSky';
import { Terrain } from './Terrain';
import { RiverWater } from './RiverWater';
import { WorldFoliage } from './WorldFoliage';
import { CameraRig } from './CameraRig';
import { PostProcessing } from './PostProcessing';
import { StatsTracker } from './StatsTracker';

export function GameCanvas() {
  const renderScale = useSettingsStore((s) => s.renderScale);
  const antialias = useSettingsStore((s) => s.antialias);

  return (
    <div className="relative w-full h-full">
      <Canvas
        shadows="percentage"
        dpr={renderScale}
        camera={{ position: [-42, 32, 54], fov: 46, near: 0.5, far: 650 }}
        gl={{
          antialias,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
      >
        <Suspense fallback={null}>
          <LightingAndSky />
          <Terrain />
          <RiverWater />
          <WorldFoliage />
          <CameraRig />
          <PostProcessing />
          <StatsTracker />
        </Suspense>
      </Canvas>
    </div>
  );
}
