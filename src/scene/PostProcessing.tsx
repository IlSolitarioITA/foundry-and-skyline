import type { ReactElement } from 'react';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useSettingsStore } from '../store/useSettingsStore';

/**
 * Pipeline di post-processing desktop PBR:
 * - MSAA + SMAA (controllati da `antialias`)
 * - N8AO calibrato morbido (controllato da `ambientOcclusion`)
 * - Bloom selettivo con soglia alta 1.05 (controllato da `bloom`)
 * - ACES Filmic Tone Mapping sempre attivo (Regola 2)
 */
export function PostProcessing() {
  const antialias = useSettingsStore((s) => s.antialias);
  const ambientOcclusion = useSettingsStore((s) => s.ambientOcclusion);
  const bloom = useSettingsStore((s) => s.bloom);

  const effects: ReactElement[] = [];

  if (ambientOcclusion) {
    effects.push(
      <N8AO
        key="n8ao"
        aoRadius={1.85}
        intensity={1.35}
        distanceFalloff={0.85}
        quality="medium"
      />
    );
  }

  if (bloom) {
    effects.push(
      <Bloom
        key="bloom"
        mipmapBlur
        luminanceThreshold={1.05}
        intensity={0.42}
        radius={0.58}
      />
    );
  }

  if (antialias) {
    effects.push(<SMAA key="smaa" />);
  }

  effects.push(<ToneMapping key="tonemapping" mode={ToneMappingMode.ACES_FILMIC} />);

  return (
    <EffectComposer
      multisampling={antialias ? 4 : 0}
      enableNormalPass={ambientOcclusion}
    >
      {effects}
    </EffectComposer>
  );
}
