import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useSettingsStore } from '../store/useSettingsStore';
import { LightingAndSky } from './LightingAndSky';
import { Terrain } from './Terrain';
import { RiverWater } from './RiverWater';
import { ResourceNodes } from './ResourceNodes';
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
        camera={{ position: [-42, 32, 54], fov: 46, near: 0.25, far: 650 }}
        gl={{
          antialias,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.92,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
      >
        <Suspense fallback={null}>
          <LightingAndSky />
          <Terrain />
          <RiverWater />
          <ResourceNodes />
          <CameraRig />
          <PostProcessing />
          <StatsTracker />
        </Suspense>
      </Canvas>
    </div>
  );
}
