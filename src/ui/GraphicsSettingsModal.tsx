import { useEffect } from 'react';
import { Monitor, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import {
  SHADOW_MAP_SIZES,
  useSettingsStore,
  type FoliageDensity,
  type RenderScale,
  type ShadowQuality,
} from '../store/useSettingsStore';

interface GraphicsSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const RENDER_SCALES: RenderScale[] = [0.75, 1, 1.25, 1.5];

const SHADOW_OPTIONS: { value: ShadowQuality; label: string }[] = [
  { value: 'low', label: `Bassa (${SHADOW_MAP_SIZES.low})` },
  { value: 'medium', label: `Media (${SHADOW_MAP_SIZES.medium})` },
  { value: 'high', label: `Alta (${SHADOW_MAP_SIZES.high})` },
  { value: 'ultra', label: `Ultra (${SHADOW_MAP_SIZES.ultra})` },
];

const FOLIAGE_OPTIONS: { value: FoliageDensity; label: string }[] = [
  { value: 'low', label: 'Bassa' },
  { value: 'medium', label: 'Media' },
  { value: 'high', label: 'Alta' },
];

const PRESET_OPTIONS: { value: 'medium' | 'high' | 'ultra'; label: string }[] = [
  { value: 'medium', label: 'Medio' },
  { value: 'high', label: 'Alto' },
  { value: 'ultra', label: 'Ultra' },
];

export function GraphicsSettingsModal({ open, onClose }: GraphicsSettingsModalProps) {
  const {
    preset,
    renderScale,
    shadowQuality,
    antialias,
    ambientOcclusion,
    bloom,
    foliageDensity,
    showStats,
    applyPreset,
    setRenderScale,
    setShadowQuality,
    setAntialias,
    setAmbientOcclusion,
    setBloom,
    setFoliageDensity,
    setShowStats,
  } = useSettingsStore();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="graphics-modal-title"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Monitor className="h-4 w-4" />
            </div>
            <div>
              <h2 id="graphics-modal-title" className="text-sm font-semibold tracking-wide">
                Impostazioni Grafiche PC
              </h2>
              <p className="text-xs text-slate-400">
                Pipeline PBR Desktop · ACES Filmic · Salvataggio automatico
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="Chiudi impostazioni grafiche"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 px-6 py-5">
          {/* Preset rapidi */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                Preset Grafico
              </span>
              {preset === 'custom' && (
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                  Personalizzato
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PRESET_OPTIONS.map((opt) => {
                const active = preset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => applyPreset(opt.value)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-sky-400/80 bg-sky-500/20 text-sky-200 shadow-inner'
                        : 'border-slate-700/80 bg-slate-800/60 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="h-px bg-slate-800" />

          {/* Controlli granulari */}
          <section className="space-y-4">
            <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
              <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
              Qualità &amp; Risoluzione
            </span>

            {/* Render Scale */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-200">Render Scale (DPR)</div>
                <div className="text-xs text-slate-400">Scala di risoluzione interna del Canvas</div>
              </div>
              <div className="flex gap-1.5">
                {RENDER_SCALES.map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => setRenderScale(scale)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-mono transition ${
                      renderScale === scale
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {scale}×
                  </button>
                ))}
              </div>
            </div>

            {/* Shadow Quality */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-200">Qualità Ombre</div>
                <div className="text-xs text-slate-400">Risoluzione shadow map direzionale</div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:flex">
                {SHADOW_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setShadowQuality(opt.value)}
                    className={`rounded-md border px-2 py-1.5 text-xs transition ${
                      shadowQuality === opt.value
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Foliage Density */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-200">Densità Vegetazione</div>
                <div className="text-xs text-slate-400">Istanze di alberi e rocce perimetrali</div>
              </div>
              <div className="flex gap-1.5">
                {FOLIAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFoliageDensity(opt.value)}
                    className={`rounded-md border px-3 py-1.5 text-xs transition ${
                      foliageDensity === opt.value
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <div className="h-px bg-slate-800" />

          {/* Post-processing & Telemetry toggles */}
          <section className="space-y-3">
            <ToggleRow
              label="Antialiasing (MSAA + SMAA)"
              description="Bordi nitidi senza scalettature su geometrie e orizzonte"
              checked={antialias}
              onChange={setAntialias}
            />
            <ToggleRow
              label="Ambient Occlusion (N8AO)"
              description="Ombre di contatto morbide tra terreno, rocce e strutture"
              checked={ambientOcclusion}
              onChange={setAmbientOcclusion}
            />
            <ToggleRow
              label="Bloom Selettivo"
              description="Alone luminoso calibrato (soglia 1.05) solo su fonti emissive"
              checked={bloom}
              onChange={setBloom}
            />
            <ToggleRow
              label="HUD Telemetria Performance"
              description="Mostra FPS live, Draw Calls e Triangoli in alto a destra"
              checked={showStats}
              onChange={setShowStats}
            />
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-800 bg-slate-950/50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            Applica e Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-medium text-slate-200">{label}</div>
        <div className="text-xs text-slate-400">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
          checked
            ? 'border-sky-400/70 bg-sky-500/80'
            : 'border-slate-700 bg-slate-800'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
            checked ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}
