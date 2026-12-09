import { useState } from 'react';
import { Activity, Building2, Compass, Settings } from 'lucide-react';
import { GAME_CONFIG } from '../config/gameConfig';
import { useSettingsStore } from '../store/useSettingsStore';
import { GraphicsSettingsModal } from './GraphicsSettingsModal';
import { StatsOverlay } from './StatsOverlay';

/**
 * HUD Desktop pulito stile Cities: Skylines:
 * barra superiore sottile, monitor FPS/Draw Calls e accesso rapido alle Impostazioni Grafiche.
 */
export function GameHUD() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const showStats = useSettingsStore((s) => s.showStats);
  const setShowStats = useSettingsStore((s) => s.setShowStats);
  const preset = useSettingsStore((s) => s.preset);

  const presetLabel =
    preset === 'ultra'
      ? 'Ultra'
      : preset === 'high'
        ? 'Alto'
        : preset === 'medium'
          ? 'Medio'
          : 'Custom';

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

      {/* Suggerimento controlli camera provvisori in basso a sinistra */}
      <footer className="pointer-events-none fixed bottom-3 left-4 z-20 flex items-center gap-2 rounded-lg border border-slate-700/60 bg-slate-950/65 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md">
        <Compass className="h-3.5 w-3.5 text-sky-400" />
        <span>
          <strong className="font-medium text-slate-100">Trascina Sx:</strong> Orbita ·{' '}
          <strong className="font-medium text-slate-100">Dx / WASD:</strong> Muovi ·{' '}
          <strong className="font-medium text-slate-100">Rotella:</strong> Zoom ·{' '}
          <strong className="font-medium text-slate-100">Shift:</strong> Veloce
        </span>
      </footer>

      {/* Modale Impostazioni Grafiche */}
      <GraphicsSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
