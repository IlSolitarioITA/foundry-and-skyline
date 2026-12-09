import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type GraphicsPreset = 'medium' | 'high' | 'ultra' | 'custom';
export type RenderScale = 0.75 | 1 | 1.25 | 1.5;
export type ShadowQuality = 'low' | 'medium' | 'high' | 'ultra';
export type FoliageDensity = 'low' | 'medium' | 'high';

export type KeyAction =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'sprint'
  | 'jump'
  | 'toggleCamera'
  | 'openBackpack'
  | 'toggleBuild'
  | 'rotateBuilding'
  | 'toggleDemolish'
  | 'openWorkshop'
  | 'openTech'
  | 'toggleMute';

export type Keybindings = Record<KeyAction, string>;

export const DEFAULT_KEYBINDINGS: Keybindings = {
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space',
  toggleCamera: 'KeyV',
  openBackpack: 'KeyI',
  toggleBuild: 'KeyB',
  rotateBuilding: 'KeyR',
  toggleDemolish: 'KeyX',
  openWorkshop: 'KeyU',
  openTech: 'KeyT',
  toggleMute: 'KeyM',
};

export const KEYBINDING_ORDER: KeyAction[] = [
  'moveForward',
  'moveBackward',
  'moveLeft',
  'moveRight',
  'sprint',
  'jump',
  'toggleCamera',
  'openBackpack',
  'toggleBuild',
  'rotateBuilding',
  'toggleDemolish',
  'openWorkshop',
  'openTech',
  'toggleMute',
];

export const KEYBINDING_LABELS: Record<KeyAction, string> = {
  moveForward: 'Avanti',
  moveBackward: 'Indietro',
  moveLeft: 'Sinistra',
  moveRight: 'Destra',
  sprint: 'Corri / Pan Veloce',
  jump: 'Salta',
  toggleCamera: 'Cambia Visuale (Strategica / 1ª)',
  openBackpack: 'Apri Zaino / Inventario',
  toggleBuild: 'Barra Costruzione',
  rotateBuilding: 'Ruota Edificio (90°)',
  toggleDemolish: 'Modalità Demolisci',
  openWorkshop: 'Officina Upgrade',
  openTech: 'Albero Ricerca',
  toggleMute: 'Mute / Unmute Audio',
};

/** Formatta un KeyboardEvent.code in etichetta compatta leggibile (es. KeyV -> V, ShiftLeft -> SHIFT). */
export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  switch (code) {
    case 'Space':
      return 'SPAZIO';
    case 'ShiftLeft':
    case 'ShiftRight':
      return 'SHIFT';
    case 'ControlLeft':
    case 'ControlRight':
      return 'CTRL';
    case 'AltLeft':
    case 'AltRight':
      return 'ALT';
    case 'Tab':
      return 'TAB';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    default:
      return code.toUpperCase();
  }
}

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
  audioMuted: boolean;
  masterVolume: number;
  ambientVolume: number;
  sfxVolume: number;
  keybindings: Keybindings;
}

export const GRAPHICS_PRESETS: Record<
  Exclude<GraphicsPreset, 'custom'>,
  Omit<
    GraphicsSettings,
    'preset' | 'showStats' | 'audioMuted' | 'masterVolume' | 'ambientVolume' | 'sfxVolume' | 'keybindings'
  >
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
  toggleAudioMuted: () => void;
  setMasterVolume: (v: number) => void;
  setAmbientVolume: (v: number) => void;
  setSfxVolume: (v: number) => void;
  setKeybinding: (action: KeyAction, code: string) => KeyAction | null;
  resetKeybindings: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      preset: 'high',
      ...GRAPHICS_PRESETS.high,
      showStats: true,
      audioMuted: false,
      masterVolume: 0.75,
      ambientVolume: 0.65,
      sfxVolume: 0.85,
      keybindings: { ...DEFAULT_KEYBINDINGS },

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
      toggleAudioMuted: () => set((s) => ({ audioMuted: !s.audioMuted })),
      setMasterVolume: (masterVolume) => set({ masterVolume: Math.max(0, Math.min(1, masterVolume)) }),
      setAmbientVolume: (ambientVolume) =>
        set({ ambientVolume: Math.max(0, Math.min(1, ambientVolume)) }),
      setSfxVolume: (sfxVolume) => set({ sfxVolume: Math.max(0, Math.min(1, sfxVolume)) }),

      setKeybinding: (action, code) => {
        const current = get().keybindings;
        let conflictAction: KeyAction | null = null;
        for (const k of KEYBINDING_ORDER) {
          if (k !== action && current[k] === code) {
            conflictAction = k;
            break;
          }
        }
        const next = { ...current, [action]: code };
        // Se c'è conflitto, scambia pulitamente i due tasti
        if (conflictAction) {
          next[conflictAction] = current[action];
        }
        set({ keybindings: next });
        return conflictAction;
      },

      resetKeybindings: () => set({ keybindings: { ...DEFAULT_KEYBINDINGS } }),
    }),
    {
      name: 'foundry-skyline-graphics-settings-v1',
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SettingsState>;
        return {
          ...current,
          ...p,
          keybindings: {
            ...DEFAULT_KEYBINDINGS,
            ...(p.keybindings ?? {}),
          },
        };
      },
    }
  )
);
