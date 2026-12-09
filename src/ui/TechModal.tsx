import { useEffect } from 'react';
import { CheckCircle2, FlaskConical, X } from 'lucide-react';
import { RESOURCE_DEFS, RESOURCE_ORDER } from '../config/resources';
import { ALL_TECH_IDS, TECH_DEFS, scaleCostForMode } from '../config/techTree';
import { useGameStore } from '../store/useGameStore';

/**
 * Pannello Albero Ricerca Tecnologica (tasto T) con 6 tecnologie sbloccabili.
 */
export function TechModal() {
  const open = useGameStore((s) => s.techModalOpen);
  const setOpen = useGameStore((s) => s.setTechModalOpen);
  const gameMode = useGameStore((s) => s.gameMode);
  const money = useGameStore((s) => s.money);
  const inventory = useGameStore((s) => s.inventory);
  const storage = useGameStore((s) => s.storage);
  const unlockedTechs = useGameStore((s) => s.unlockedTechs);
  const unlockTech = useGameStore((s) => s.unlockTech);
  const canAffordCost = useGameStore((s) => s.canAffordCost);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tech-modal-title"
    >
      <div
        className="w-full max-w-4xl overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
              <FlaskConical className="h-4 w-4" />
            </div>
            <div>
              <h2 id="tech-modal-title" className="text-sm font-semibold tracking-wide">
                Albero Ricerca Tecnologica ({unlockedTechs.length}/{ALL_TECH_IDS.length})
              </h2>
              <p className="text-xs text-slate-400">
                Potenzia industria, logistica, energia pulita e urbanistica usando Soldi, Lingotti e Quarzo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="Chiudi ricerca"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 p-6 md:grid-cols-2 lg:grid-cols-3">
          {ALL_TECH_IDS.map((id) => {
            const def = TECH_DEFS[id];
            const unlocked = unlockedTechs.includes(id);
            const scaled = scaleCostForMode(def.cost, gameMode);
            const affordable = !unlocked && canAffordCost(def.cost);

            return (
              <div
                key={id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                  unlocked
                    ? 'border-emerald-500/50 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: def.accentColor }}
                    />
                    {unlocked ? (
                      <span className="flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Sbloccata
                      </span>
                    ) : (
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
                        {def.shortEffect}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2.5 text-sm font-bold text-slate-100">{def.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{def.description}</p>

                  {!unlocked && (
                    <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[11px]">
                      {gameMode === 'creative' ? (
                        <span className="rounded bg-purple-500/20 px-2 py-0.5 text-purple-200">
                          Gratis (Creativa)
                        </span>
                      ) : (
                        <>
                          <span
                            className={`rounded px-1.5 py-0.5 ${
                              money >= scaled.money
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            ${scaled.money}
                          </span>
                          {RESOURCE_ORDER.map((res) => {
                            const req = scaled.resources[res] ?? 0;
                            if (req <= 0) return null;
                            const ok = inventory[res] + storage[res] >= req;
                            return (
                              <span
                                key={res}
                                className={`rounded px-1.5 py-0.5 ${
                                  ok
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {req} {RESOURCE_DEFS[res].name}
                              </span>
                            );
                          })}
                        </>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={unlocked || !affordable}
                  onClick={() => unlockTech(id)}
                  className={`mt-4 w-full rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    unlocked
                      ? 'cursor-default bg-emerald-500/15 text-emerald-300'
                      : affordable
                        ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                        : 'cursor-not-allowed bg-slate-800 text-slate-400'
                  }`}
                >
                  {unlocked
                    ? 'Ricerca Attiva'
                    : affordable
                      ? 'Ricerca Tecnologia'
                      : 'Risorse Insufficienti'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
