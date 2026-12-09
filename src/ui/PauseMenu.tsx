import { useEffect } from 'react';
import { Download, Home, Play, Save, Settings } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { useSaveStore } from '../store/useSaveStore';

interface PauseMenuProps {
  onOpenGraphics: () => void;
}

/**
 * Menu Pausa (ESC) + Autosave automatico ogni 60s sullo slot attivo.
 */
export function PauseMenu({ onOpenGraphics }: PauseMenuProps) {
  const screen = useGameStore((s) => s.screen);
  const pauseMenuOpen = useGameStore((s) => s.pauseMenuOpen);
  const setPauseMenuOpen = useGameStore((s) => s.setPauseMenuOpen);
  const activeSlotId = useGameStore((s) => s.activeSlotId);
  const settlementName = useGameStore((s) => s.settlementName);

  const saveCurrentSlot = useSaveStore((s) => s.saveCurrentSlot);
  const exportSlotJson = useSaveStore((s) => s.exportSlotJson);
  const returnToMainMenu = useSaveStore((s) => s.returnToMainMenu);

  // Autosave automatico ogni 60s durante il gameplay
  useEffect(() => {
    if (screen !== 'playing' || !activeSlotId) return;
    const id = window.setInterval(() => {
      useSaveStore.getState().saveCurrentSlot(true);
    }, 60_000);
    return () => window.clearInterval(id);
  }, [screen, activeSlotId]);

  if (!pauseMenuOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={() => setPauseMenuOpen(false)}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 p-6 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-center">
          <span className="font-mono text-[11px] uppercase tracking-wider text-sky-400">
            Slot {activeSlotId} · In Pausa
          </span>
          <h2 className="mt-1 text-lg font-bold text-white">{settlementName}</h2>
          <p className="mt-0.5 text-xs text-slate-400">Autosave attivo ogni 60 secondi</p>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setPauseMenuOpen(false)}
            className="flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400"
          >
            <Play className="h-4 w-4" />
            Riprendi Partita
          </button>

          <button
            type="button"
            onClick={() => saveCurrentSlot(false)}
            className="flex items-center justify-center gap-2 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            <Save className="h-4 w-4" />
            Salva Ora
          </button>

          {activeSlotId && (
            <button
              type="button"
              onClick={() => {
                saveCurrentSlot(true);
                exportSlotJson(activeSlotId);
              }}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
            >
              <Download className="h-4 w-4 text-sky-400" />
              Esporta Salvataggio JSON
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setPauseMenuOpen(false);
              onOpenGraphics();
            }}
            className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            <Settings className="h-4 w-4 text-sky-400" />
            Impostazioni Grafiche
          </button>

          <div className="my-1 h-px bg-slate-800" />

          <button
            type="button"
            onClick={() => returnToMainMenu(true)}
            className="flex items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
          >
            <Home className="h-4 w-4" />
            Salva e Torna alla Home
          </button>
        </div>
      </div>
    </div>
  );
}
