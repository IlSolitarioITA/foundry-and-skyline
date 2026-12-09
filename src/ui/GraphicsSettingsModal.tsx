import { useEffect, useState } from 'react';
import {
  Keyboard,
  Monitor,
  Mouse,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  KEYBINDING_LABELS,
  KEYBINDING_ORDER,
  SHADOW_MAP_SIZES,
  formatKeyCode,
  useSettingsStore,
  type FoliageDensity,
  type KeyAction,
  type RenderScale,
  type ShadowQuality,
} from '../store/useSettingsStore';

interface GraphicsSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

type SettingsTab = 'graphics' | 'audio' | 'controls';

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
    audioMuted,
    masterVolume,
    ambientVolume,
    sfxVolume,
    keybindings,
    applyPreset,
    setRenderScale,
    setShadowQuality,
    setAntialias,
    setAmbientOcclusion,
    setBloom,
    setFoliageDensity,
    setShowStats,
    toggleAudioMuted,
    setMasterVolume,
    setAmbientVolume,
    setSfxVolume,
    setKeybinding,
    resetKeybindings,
  } = useSettingsStore();

  const [activeTab, setActiveTab] = useState<SettingsTab>('graphics');
  const [rebindingAction, setRebindingAction] = useState<KeyAction | null>(null);
  const [conflictNote, setConflictNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setRebindingAction(null);
      setConflictNote(null);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (rebindingAction) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape') {
          setRebindingAction(null);
          return;
        }
        const swapped = setKeybinding(rebindingAction, e.code);
        if (swapped) {
          setConflictNote(
            `Conflitto risolto: scambiato con "${KEYBINDING_LABELS[swapped]}".`
          );
        } else {
          setConflictNote(null);
        }
        setRebindingAction(null);
        return;
      }

      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose, rebindingAction, setKeybinding]);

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
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-2xl"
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
                Impostazioni PC
              </h2>
              <p className="text-xs text-slate-400">
                Grafica PBR · Audio Procedurale · Comandi Personalizzabili
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="Chiudi impostazioni"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs: Grafica | Audio | Comandi */}
        <div className="flex items-center gap-1.5 border-b border-slate-800 bg-slate-950/40 px-6 py-2.5">
          <TabButton
            active={activeTab === 'graphics'}
            icon={<Monitor className="h-3.5 w-3.5" />}
            label="Grafica"
            onClick={() => {
              setActiveTab('graphics');
              setRebindingAction(null);
            }}
          />
          <TabButton
            active={activeTab === 'audio'}
            icon={<Volume2 className="h-3.5 w-3.5" />}
            label="Audio"
            onClick={() => {
              setActiveTab('audio');
              setRebindingAction(null);
            }}
          />
          <TabButton
            active={activeTab === 'controls'}
            icon={<Keyboard className="h-3.5 w-3.5" />}
            label="Comandi"
            onClick={() => setActiveTab('controls')}
          />
        </div>

        {/* Body */}
        <div className="max-h-[68vh] space-y-5 overflow-y-auto px-6 py-5">
          {activeTab === 'graphics' && (
            <>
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

              <section className="space-y-4">
                <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
                  Qualità &amp; Risoluzione
                </span>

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

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-200">Densità Vegetazione</div>
                    <div className="text-xs text-slate-400">Istanze di cespugli e vegetazione perimetrale</div>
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
                  description="Mostra FPS live, Draw Calls, Triangoli e Nodi in alto a destra"
                  checked={showStats}
                  onChange={setShowStats}
                />
              </section>
            </>
          )}

          {activeTab === 'audio' && (
            <section className="space-y-4">
              <ToggleRow
                label={`Audio Attivo (tasto ${formatKeyCode(keybindings.toggleMute)})`}
                description="Attiva o silenzia vento, fiume, fauna giorno/notte e SFX di gioco"
                checked={!audioMuted}
                onChange={() => toggleAudioMuted()}
              />

              <div className="h-px bg-slate-800" />

              <VolumeSlider
                label="Volume Generale"
                value={masterVolume}
                disabled={audioMuted}
                onChange={setMasterVolume}
              />
              <VolumeSlider
                label="Audio Ambientale (Vento, Fiume, Fauna)"
                value={ambientVolume}
                disabled={audioMuted}
                onChange={setAmbientVolume}
              />
              <VolumeSlider
                label="Effetti Sonori (Mining, Alberi, Edifici, Monete)"
                value={sfxVolume}
                disabled={audioMuted}
                onChange={setSfxVolume}
              />
            </section>
          )}

          {activeTab === 'controls' && (
            <div className="space-y-5">
              {/* Legenda Mouse */}
              <section className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-400">
                  <Mouse className="h-3.5 w-3.5" />
                  Controlli Mouse
                </div>
                <div className="grid grid-cols-1 gap-2 text-xs text-slate-300 sm:grid-cols-2">
                  <div>
                    <div className="font-semibold text-slate-100">Visuale Strategica</div>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-slate-400">
                      <li>• Click Sx: Scava nodo / Piazza edificio</li>
                      <li>• Click &amp; Drag Sx: Pose continue Nastri e Strade</li>
                      <li>• Tasto Dx Trascina: Orbita e Inclina (20°–80°)</li>
                      <li>• Tasto Dx Click: Annulla costruzione</li>
                      <li>• Rotella: Zoom fluido (12m–130m)</li>
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-100">Visuale 1ª Persona</div>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-slate-400">
                      <li>• Click Sx su scena: Attiva Mouse Look</li>
                      <li>• Tieni Click Sx: Scava / Taglia Alberi</li>
                      <li>• Click Sx (Costruzione): Piazza entro 12m</li>
                      <li>• ESC: Sblocca cursore / Menu Pausa</li>
                    </ul>
                  </div>
                </div>
              </section>

              {/* Elenco Keybindings personalizzabili */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Keyboard className="h-3.5 w-3.5 text-sky-400" />
                    Tastiera (clicca un tasto per personalizzarlo)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      resetKeybindings();
                      setRebindingAction(null);
                      setConflictNote(null);
                    }}
                    className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Ripristina Predefiniti
                  </button>
                </div>

                {conflictNote && (
                  <div className="mb-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
                    {conflictNote}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {KEYBINDING_ORDER.map((action) => {
                    const isListening = rebindingAction === action;
                    return (
                      <div
                        key={action}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/55 px-3 py-2 text-xs"
                      >
                        <span className="text-slate-300">{KEYBINDING_LABELS[action]}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setConflictNote(null);
                            setRebindingAction(isListening ? null : action);
                          }}
                          className={`min-w-[82px] rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                            isListening
                              ? 'animate-pulse border-sky-400 bg-sky-500/25 text-sky-200'
                              : 'border-slate-700 bg-slate-800/90 text-slate-100 hover:border-sky-500/60'
                          }`}
                        >
                          {isListening ? 'Premi un tasto...' : formatKeyCode(keybindings[action])}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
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

function TabButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
          : 'border-transparent bg-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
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
          checked ? 'border-sky-400/70 bg-sky-500/80' : 'border-slate-700 bg-slate-800'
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

interface VolumeSliderProps {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (v: number) => void;
}

function VolumeSlider({ label, value, disabled, onChange }: VolumeSliderProps) {
  return (
    <div className={`flex items-center justify-between gap-4 ${disabled ? 'opacity-45' : ''}`}>
      <span className="text-xs font-medium text-slate-300">{label}</span>
      <div className="flex items-center gap-2.5">
        <input
          type="range"
          min={0}
          max={100}
          disabled={disabled}
          value={Math.round(value * 100)}
          onChange={(e) => onChange(Number(e.target.value) / 100)}
          className="h-1.5 w-36 cursor-pointer accent-sky-400"
        />
        <span className="w-9 text-right font-mono text-xs text-slate-300">
          {Math.round(value * 100)}%
        </span>
      </div>
    </div>
  );
}
