import { useEffect } from 'react';
import {
  Building2,
  CheckCircle2,
  Cog,
  FlaskConical,
  Lock,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { RESOURCE_DEFS, RESOURCE_ORDER } from '../config/resources';
import {
  ALL_TECH_IDS,
  TECH_DEFS,
  isTechPrerequisiteMet,
  scaleCostForMode,
  type TechBranch,
  type TechId,
} from '../config/techTree';
import { useGameStore } from '../store/useGameStore';
import { ResourceIcon } from './ResourceIcon';

// Layout geometrico dell'albero orizzontale (px)
const NODE_W = 205;
const NODE_H = 128;
const COL_X = [24, 266, 508, 750];
const ROW_Y = [24, 182, 340];
const ROOT_X = COL_X[0];
const ROOT_Y = ROW_Y[1];
const CANVAS_W = 980;
const CANVAS_H = 492;

function getNodePos(id: TechId | 'root'): { x: number; y: number } {
  if (id === 'root') return { x: ROOT_X, y: ROOT_Y };
  const def = TECH_DEFS[id];
  return { x: COL_X[def.col], y: ROW_Y[def.row] };
}

function BranchIcon({ branch }: { branch: TechBranch }) {
  switch (branch) {
    case 'industry':
      return <Cog className="h-3.5 w-3.5 text-amber-400" />;
    case 'energy':
      return <Zap className="h-3.5 w-3.5 text-emerald-400" />;
    case 'city':
      return <Building2 className="h-3.5 w-3.5 text-indigo-400" />;
  }
}

/**
 * Vero Albero Ricerca Tecnologica a rami con connettori SVG animati:
 * Radice (Fondamenta Industriali) -> 3 rami (Industria & Logistica, Energia & Risorse, Città).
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tech-modal-title"
    >
      <div
        className="w-full max-w-[1040px] overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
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
                Sblocca i nodi lungo i 3 rami (Industria, Energia, Città) cliccando sui nodi disponibili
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

        {/* Canvas Albero con Connettori SVG */}
        <div className="overflow-x-auto bg-slate-950/60 p-4">
          <div
            className="relative mx-auto"
            style={{ width: `${CANVAS_W}px`, height: `${CANVAS_H}px` }}
          >
            {/* Etichette rami */}
            <div className="pointer-events-none absolute top-0 left-[266px] text-[10px] font-bold uppercase tracking-wider text-amber-400/80">
              Ramo Industria &amp; Logistica
            </div>
            <div className="pointer-events-none absolute top-[158px] left-[266px] text-[10px] font-bold uppercase tracking-wider text-emerald-400/80">
              Ramo Energia &amp; Risorse
            </div>
            <div className="pointer-events-none absolute top-[316px] left-[266px] text-[10px] font-bold uppercase tracking-wider text-indigo-400/80">
              Ramo Città
            </div>

            {/* Layer SVG Connettori Padre -> Figlio */}
            <svg
              width={CANVAS_W}
              height={CANVAS_H}
              className="pointer-events-none absolute inset-0"
            >
              {ALL_TECH_IDS.map((id) => {
                const def = TECH_DEFS[id];
                const from = getNodePos(def.parentId);
                const to = getNodePos(id);
                const x1 = from.x + NODE_W;
                const y1 = from.y + NODE_H * 0.5;
                const x2 = to.x;
                const y2 = to.y + NODE_H * 0.5;
                const midX = (x1 + x2) * 0.5;

                const childUnlocked = unlockedTechs.includes(id);
                const prereqMet = isTechPrerequisiteMet(id, unlockedTechs);

                const stroke = childUnlocked
                  ? '#34d399'
                  : prereqMet
                    ? '#38bdf8'
                    : '#334155';

                return (
                  <path
                    key={`edge-${id}`}
                    d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={childUnlocked ? 3 : 2}
                    strokeDasharray={prereqMet && !childUnlocked ? '6 4' : undefined}
                    opacity={childUnlocked ? 0.95 : prereqMet ? 0.75 : 0.45}
                  />
                );
              })}
            </svg>

            {/* Nodo Radice: Fondamenta Industriali */}
            <div
              style={{ left: ROOT_X, top: ROOT_Y, width: NODE_W, height: NODE_H }}
              className="absolute flex flex-col justify-between rounded-xl border-2 border-emerald-500/70 bg-emerald-950/35 p-3.5 shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between">
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Base Attiva
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-white">Fondamenta Industriali</h3>
                <p className="mt-1 text-[11px] leading-snug text-slate-300">
                  Deposito Base, mining, nastri e infrastruttura stradale iniziale.
                </p>
              </div>
              <div className="text-[10px] font-mono text-emerald-300">Radice · Sbloccata</div>
            </div>

            {/* Nodi Tecnologici dei 3 Rami */}
            {ALL_TECH_IDS.map((id) => {
              const def = TECH_DEFS[id];
              const pos = getNodePos(id);
              const unlocked = unlockedTechs.includes(id);
              const prereqMet = gameMode === 'creative' || isTechPrerequisiteMet(id, unlockedTechs);
              const scaled = scaleCostForMode(def.cost, gameMode);
              const affordable = !unlocked && prereqMet && canAffordCost(def.cost);

              return (
                <button
                  key={id}
                  type="button"
                  disabled={unlocked || !affordable}
                  onClick={() => unlockTech(id)}
                  title={def.description}
                  style={{ left: pos.x, top: pos.y, width: NODE_W, height: NODE_H }}
                  className={`absolute flex flex-col justify-between rounded-xl border-2 p-3 text-left transition ${
                    unlocked
                      ? 'cursor-default border-emerald-500/70 bg-emerald-950/30 shadow-[0_0_16px_rgba(16,185,129,0.18)]'
                      : affordable
                        ? 'cursor-pointer border-sky-400 bg-slate-900/95 shadow-[0_0_16px_rgba(56,189,248,0.22)] hover:scale-[1.02] hover:bg-slate-800/95'
                        : prereqMet
                          ? 'cursor-not-allowed border-slate-700 bg-slate-900/80 opacity-85'
                          : 'cursor-not-allowed border-slate-800 bg-slate-950/80 opacity-55'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <BranchIcon branch={def.branch} />
                      {unlocked ? (
                        <span className="flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Sbloccata
                        </span>
                      ) : !prereqMet ? (
                        <span className="flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                          <Lock className="h-3 w-3" />
                          Bloccata
                        </span>
                      ) : (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                          {affordable ? 'Sblocca' : 'Disponibile'}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 truncate text-xs font-bold text-slate-100">
                      {def.name}
                    </div>
                    <div className="mt-0.5 text-[10px] font-medium text-cyan-300">
                      {def.shortEffect}
                    </div>
                  </div>

                  {/* Costi con ResourceIcon */}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                    {unlocked ? (
                      <span className="text-emerald-400">Bonus attivo</span>
                    ) : gameMode === 'creative' ? (
                      <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-purple-200">
                        Gratis (Creativa)
                      </span>
                    ) : (
                      <>
                        <span
                          className={`flex items-center gap-0.5 rounded px-1 py-0.5 ${
                            money >= scaled.money
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          <ResourceIcon type="money" size={12} />${scaled.money}
                        </span>
                        {RESOURCE_ORDER.map((res) => {
                          const req = scaled.resources[res] ?? 0;
                          if (req <= 0) return null;
                          const ok = inventory[res] + storage[res] >= req;
                          return (
                            <span
                              key={res}
                              title={RESOURCE_DEFS[res].name}
                              className={`flex items-center gap-0.5 rounded px-1 py-0.5 ${
                                ok
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              <ResourceIcon type={res} size={12} />
                              {req}
                            </span>
                          );
                        })}
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
