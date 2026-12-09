import { useState } from 'react';
import { Activity, Building2, Compass, Eye, Map as MapIcon, Settings } from 'lucide-react';
import { GAME_CONFIG } from '../config/gameConfig';
import { useGameStore } from '../store/useGameStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { GraphicsSettingsModal } from './GraphicsSettingsModal';
import { NodeTargetTooltip } from './NodeTargetTooltip';
import { StatsOverlay } from './StatsOverlay';

/**
 * HUD Desktop pulito stile Cities: Skylines:
 * barra superiore sottile, toggle Doppia Telecamera (V), mirino 1ª persona,
 * tooltip nodi risorse, monitor FPS/Draw Calls e Impostazioni Grafiche.
 */
export function GameHUD() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const showStats = useSettingsStore((s) => s.showStats);
  const setShowStats = useSettingsStore((s) => s.setShowStats);
  const preset = useSettingsStore((s) => s.preset);

  const cameraMode = useGameStore((s) => s.cameraMode);
  const pointerLocked = useGameStore((s) => s.pointerLocked);
  const toggleCameraMode = useGameStore((s) => s.toggleCameraMode);

  const presetLabel =
    preset === 'ultra'
      ? 'Ultra'
      : preset === 'high'
        ? 'Alto'
        : preset === 'medium'
          ? 'Medio'
          : 'Custom';

  const isFirstPerson = cameraMode === 'first_person';

  return (
    <>
      {/* Barra superiore sottile */}
      <header className="pointer-events-auto fixed top-0 right-0 left-0 z-30 flex h-11 items-center justify-between border-b border-slate-700/60 bg-slate-950/75 px-4 text-slate-100 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded bg-sky-500/20 text-sky-400">
              <Building2 className="h-3.5 w-3.5" />
            </div>
            <span className="text-sm font-semibold tracking-wide text-slate-100">
              {GAME_CONFIG.title}
            </span>
          </div>

          <span className="rounded border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            {GAME_CONFIG.version}
          </span>

          <div className="hidden h-4 w-px bg-slate-700/70 md:block" />

          <span className="hidden text-xs text-slate-400 md:inline">
            Mappa {GAME_CONFIG.world.size}×{GAME_CONFIG.world.size}m · Griglia{' '}
            {GAME_CONFIG.world.gridResolution}×{GAME_CONFIG.world.gridResolution} ({GAME_CONFIG.world.cellSize}m)
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Toggle Doppia Telecamera */}
          <button
            type="button"
            onClick={toggleCameraMode}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              isFirstPerson
                ? 'border-sky-400/70 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-200 hover:border-sky-500/60 hover:bg-slate-800'
            }`}
            title="Cambia telecamera (tasto V)"
          >
            {isFirstPerson ? (
              <Eye className="h-3.5 w-3.5 text-sky-300" />
            ) : (
              <MapIcon className="h-3.5 w-3.5 text-sky-400" />
            )}
            <span>{isFirstPerson ? '1ª Persona' : 'Strategica'}</span>
            <kbd className="rounded bg-slate-800 px-1.5 py-0.2 font-mono text-[10px] text-slate-300">
              V
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setShowStats(!showStats)}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              showStats
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
            title="Attiva/Disattiva HUD FPS e Draw Calls"
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Telemetria</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/80 px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800"
          >
            <Settings className="h-3.5 w-3.5 text-sky-400" />
            <span>Grafica</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.2 text-[10px] text-sky-300">
              {presetLabel}
            </span>
          </button>
        </div>
      </header>

      {/* Monitor FPS / Draw Calls / Triangoli */}
      <StatsOverlay />

      {/* Mirino minimalista e badge discreto in 1ª Persona */}
      {isFirstPerson && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
          >
            <div className="relative flex h-5 w-5 items-center justify-center">
              <div className="h-1 w-1 rounded-full bg-white shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
              <div className="absolute h-4 w-4 rounded-full border border-white/55 shadow-[0_0_6px_rgba(0,0,0,0.65)]" />
            </div>
          </div>

          <div className="pointer-events-none fixed top-14 left-1/2 z-20 -translate-x-1/2 rounded-full border border-slate-700/70 bg-slate-950/70 px-4 py-1 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
            Premi <strong className="font-semibold text-sky-300">V</strong> per tornare in visuale
            Strategica · <strong className="font-semibold text-slate-100">ESC</strong> per sbloccare
            il cursore
            {!pointerLocked && (
              <span className="ml-2 text-amber-300">· Clicca sulla scena per guardare attorno</span>
            )}
          </div>
        </>
      )}

      {/* Tooltip nodo risorsa mirato */}
      <NodeTargetTooltip />

      {/* Suggerimento controlli camera in basso a sinistra */}
      <footer className="pointer-events-none fixed bottom-3 left-4 z-20 flex items-center gap-2 rounded-lg border border-slate-700/60 bg-slate-950/65 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md">
        <Compass className="h-3.5 w-3.5 text-sky-400" />
        {isFirstPerson ? (
          <span>
            <strong className="font-medium text-slate-100">WASD:</strong> Cammina ·{' '}
            <strong className="font-medium text-slate-100">Shift:</strong> Corri ·{' '}
            <strong className="font-medium text-slate-100">Spazio:</strong> Salta ·{' '}
            <strong className="font-medium text-slate-100">Click:</strong> Mouse Look ·{' '}
            <strong className="font-medium text-slate-100">V:</strong> Strategica
          </span>
        ) : (
          <span>
            <strong className="font-medium text-slate-100">WASD / Frecce:</strong> Pan (Shift ×2) ·{' '}
            <strong className="font-medium text-slate-100">Q / E o Dx:</strong> Orbita &amp; Tilt ·{' '}
            <strong className="font-medium text-slate-100">Rotella:</strong> Zoom ·{' '}
            <strong className="font-medium text-slate-100">V:</strong> 1ª Persona
          </span>
        )}
      </footer>

      {/* Modale Impostazioni Grafiche */}
      <GraphicsSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
