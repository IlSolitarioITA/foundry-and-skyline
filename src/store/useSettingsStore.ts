import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type GraphicsPreset = 'medium' | 'high' | 'ultra' | 'custom';
export type RenderScale = 0.75 | 1 | 1.25 | 1.5;
export type ShadowQuality = 'low' | 'medium' | 'high' | 'ultra';
export type FoliageDensity = 'low' | 'medium' | 'high';

export const SHADOW_MAP_SIZES: Record<ShadowQuality, number> = {
  low: 1024,
  medium: 2048,
  high: 3072,
  ultra: 4096,
};

export interface GraphicsSettings {
  preset: GraphicsPreset;
  renderScale: RenderScale;
  shadowQuality: ShadowQuality;
  antialias: boolean;
  ambientOcclusion: boolean;
  bloom: boolean;
  foliageDensity: FoliageDensity;
  showStats: boolean;
}

export const GRAPHICS_PRESETS: Record<
  Exclude<GraphicsPreset, 'custom'>,
  Omit<GraphicsSettings, 'preset' | 'showStats'>
> = {
  medium: {
    renderScale: 1,
    shadowQuality: 'medium',
    antialias: true,
    ambientOcclusion: false,
    bloom: true,
    foliageDensity: 'low',
  },
  high: {
    renderScale: 1,
    shadowQuality: 'high',
    antialias: true,
    ambientOcclusion: true,
    bloom: true,
    foliageDensity: 'medium',
  },
  ultra: {
    renderScale: 1.25,
    shadowQuality: 'ultra',
    antialias: true,
    ambientOcclusion: true,
    bloom: true,
    foliageDensity: 'high',
  },
};

interface SettingsState extends GraphicsSettings {
  applyPreset: (preset: Exclude<GraphicsPreset, 'custom'>) => void;
  setRenderScale: (renderScale: RenderScale) => void;
  setShadowQuality: (shadowQuality: ShadowQuality) => void;
  setAntialias: (antialias: boolean) => void;
  setAmbientOcclusion: (ambientOcclusion: boolean) => void;
  setBloom: (bloom: boolean) => void;
  setFoliageDensity: (foliageDensity: FoliageDensity) => void;
  setShowStats: (showStats: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      preset: 'high',
      ...GRAPHICS_PRESETS.high,
      showStats: true,

      applyPreset: (preset) =>
        set({
          preset,
          ...GRAPHICS_PRESETS[preset],
        }),

      setRenderScale: (renderScale) => set({ renderScale, preset: 'custom' }),
      setShadowQuality: (shadowQuality) => set({ shadowQuality, preset: 'custom' }),
      setAntialias: (antialias) => set({ antialias, preset: 'custom' }),
      setAmbientOcclusion: (ambientOcclusion) => set({ ambientOcclusion, preset: 'custom' }),
      setBloom: (bloom) => set({ bloom, preset: 'custom' }),
      setFoliageDensity: (foliageDensity) => set({ foliageDensity, preset: 'custom' }),
      setShowStats: (showStats) => set({ showStats }),
    }),
    {
      name: 'foundry-skyline-graphics-settings-v1',
    }
  )
);
