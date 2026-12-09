import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { setTextureMaxAnisotropy } from '../assets/proceduralTextures';
import { useSettingsStore } from '../store/useSettingsStore';
import { LightingAndSky } from './LightingAndSky';
import { Terrain } from './Terrain';
import { RiverWater } from './RiverWater';
import { AudioDriver } from './AudioDriver';
import { BaseHub } from './BaseHub';
import { BuildGhost } from './BuildGhost';
import { CityRenderer } from './CityRenderer';
import { FactoryRenderer } from './FactoryRenderer';
import { FallingTrees } from './FallingTrees';
import { FractureDebris } from './FractureDebris';
import { RoadRenderer } from './RoadRenderer';
import { TrafficRenderer } from './TrafficRenderer';
import { ResourceNodes } from './ResourceNodes';
import { HarvestParticles } from './HarvestParticles';
import { FirstPersonTool } from './FirstPersonTool';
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
        camera={{ position: [-42, 32, 54], fov: 46, near: 0.2, far: 650 }}
        onCreated={({ gl }) => {
          setTextureMaxAnisotropy(Math.min(16, gl.capabilities.getMaxAnisotropy()));
        }}
        gl={{
          antialias,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.92,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
      >
        <Suspense fallback={null}>
          <AudioDriver />
          <LightingAndSky />
          <Terrain />
          <RiverWater />
          <BaseHub />
          <RoadRenderer />
          <CityRenderer />
          <TrafficRenderer />
          <FactoryRenderer />
          <BuildGhost />
          <ResourceNodes />
          <FallingTrees />
          <FractureDebris />
          <HarvestParticles />
          <FirstPersonTool />
          <CameraRig />
          <PostProcessing />
          <StatsTracker />
        </Suspense>
      </Canvas>
    </div>
  );
}
