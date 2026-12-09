import { useRef, useState } from 'react';
import {
  Building2,
  Clock,
  Coins,
  Download,
  Play,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { GAME_CONFIG } from '../config/gameConfig';
import { GAME_MODE_DEFS, type GameMode } from '../config/techTree';
import { formatClock } from '../store/timeState';
import type { SaveSlotId } from '../store/useGameStore';
import { SLOT_IDS, useSaveStore } from '../store/useSaveStore';
import { GraphicsSettingsModal } from './GraphicsSettingsModal';

const MODES: GameMode[] = ['classic', 'hard', 'creative'];

function formatSavedDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

/**
 * Home Page PC su sfondo 3D live in rotazione lenta, con 3 Slot di Salvataggio locali,
 * creazione Nuova Partita (Classico / Difficile / Creativa), Import/Export JSON e Impostazioni Grafiche.
 */
export function MainMenu() {
  const slots = useSaveStore((s) => s.slots);
  const startNewGame = useSaveStore((s) => s.startNewGame);
  const loadSlot = useSaveStore((s) => s.loadSlot);
  const deleteSlot = useSaveStore((s) => s.deleteSlot);
  const exportSlotJson = useSaveStore((s) => s.exportSlotJson);
  const importSlotJson = useSaveStore((s) => s.importSlotJson);

  const [creatingSlot, setCreatingSlot] = useState<SaveSlotId | null>(null);
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<GameMode>('classic');
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<SaveSlotId | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importTargetSlotRef = useRef<SaveSlotId>(1);

  const triggerImport = (slotId: SaveSlotId) => {
    importTargetSlotRef.current = slotId;
    setImportError(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const ok = importSlotJson(importTargetSlotRef.current, text);
      if (!ok) {
        setImportError('File JSON non valido o formato salvataggio incompatibile.');
      } else {
        setImportError(null);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-6 backdrop-blur-[2px]">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-700/75 bg-slate-950/82 text-slate-100 shadow-2xl backdrop-blur-xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 px-7 py-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 shadow-inner">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {GAME_CONFIG.title}
              </h1>
              <p className="text-xs text-slate-400">
                {GAME_CONFIG.tagline} · {GAME_CONFIG.version} · Salvataggio Locale PC (3 Slot)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800"
          >
            <Settings className="h-4 w-4 text-sky-400" />
            <span>Impostazioni Grafiche PC</span>
          </button>
        </div>

        {importError && (
          <div className="border-b border-rose-500/40 bg-rose-950/60 px-7 py-2.5 text-xs text-rose-200">
            {importError}
          </div>
        )}

        {/* 3 Slot di Salvataggio */}
        <div className="grid grid-cols-1 gap-4 p-7 md:grid-cols-3">
          {SLOT_IDS.map((slotId) => {
            const save = slots[slotId];
            const isCreating = creatingSlot === slotId;

            if (isCreating) {
              return (
                <div
                  key={slotId}
                  className="flex flex-col justify-between rounded-xl border border-sky-500/60 bg-slate-900/90 p-5 shadow-lg"
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-sky-300">
                        SLOT {slotId} · NUOVA PARTITA
                      </span>
                      <button
                        type="button"
                        onClick={() => setCreatingSlot(null)}
                        className="text-xs text-slate-400 hover:text-slate-200"
                      >
                        Annulla
                      </button>
                    </div>

                    <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Nome Insediamento
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={`Valle Industriale ${slotId}`}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-400"
                    />

                    <label className="mt-4 block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Modalità di Gioco
                    </label>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {MODES.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setNewMode(m)}
                          className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                            newMode === m
                              ? m === 'creative'
                                ? 'border-purple-400 bg-purple-500/25 text-purple-200'
                                : m === 'hard'
                                  ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                                  : 'border-sky-400 bg-sky-500/20 text-sky-200'
                              : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {GAME_MODE_DEFS[m].label}
                        </button>
                      ))}
                    </div>

                    <p className="mt-2.5 min-h-[42px] text-[11px] leading-relaxed text-slate-300">
                      {GAME_MODE_DEFS[newMode].description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      startNewGame(slotId, newName, newMode);
                      setCreatingSlot(null);
                    }}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Avvia Insediamento
                  </button>
                </div>
              );
            }

            if (!save) {
              return (
                <div
                  key={slotId}
                  className="flex min-h-[280px] flex-col justify-between rounded-xl border border-dashed border-slate-700/90 bg-slate-900/50 p-5 transition hover:border-slate-500"
                >
                  <div>
                    <span className="font-mono text-xs font-semibold text-slate-400">
                      SLOT {slotId}
                    </span>
                    <div className="mt-6 text-center">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-800/90 text-slate-400">
                        <Plus className="h-5 w-5" />
                      </div>
                      <div className="mt-3 text-sm font-semibold text-slate-200">Slot Vuoto</div>
                      <p className="mt-1 text-xs text-slate-400">
                        Crea un nuovo insediamento o importa un salvataggio JSON locale.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingSlot(slotId);
                        setNewName(`Valle ${slotId}`);
                        setNewMode('classic');
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Nuova Partita
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerImport(slotId)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Importa JSON
                    </button>
                  </div>
                </div>
              );
            }

            const modeDef = GAME_MODE_DEFS[save.gameMode];
            const isConfirmingDelete = confirmDeleteSlot === slotId;

            return (
              <div
                key={slotId}
                className="flex min-h-[280px] flex-col justify-between rounded-xl border border-slate-700/80 bg-slate-900/80 p-5 shadow-lg"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      SLOT {slotId}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        save.gameMode === 'creative'
                          ? 'bg-purple-500/20 text-purple-300'
                          : save.gameMode === 'hard'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {modeDef.badge}
                    </span>
                  </div>

                  <h2 className="mt-2 truncate text-base font-bold text-white">
                    {save.settlementName}
                  </h2>

                  <div className="mt-3 space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-3 font-mono text-xs">
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <Users className="h-3.5 w-3.5 text-sky-400" />
                        Abitanti
                      </span>
                      <span className="font-semibold text-slate-100">{save.population}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <Coins className="h-3.5 w-3.5 text-emerald-400" />
                        Fondi
                      </span>
                      <span className="font-semibold text-emerald-300">
                        {save.gameMode === 'creative' ? '$∞' : `$${save.money}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <Clock className="h-3.5 w-3.5 text-amber-400" />
                        Giorno/Ora
                      </span>
                      <span className="text-slate-100">
                        G{save.dayNumber} · {formatClock(save.timeOfDay)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 text-[11px] text-slate-500">
                    Salvato: {formatSavedDate(save.savedAt)}
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => loadSlot(slotId)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Continua
                  </button>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => exportSlotJson(slotId)}
                      title="Esporta salvataggio in JSON"
                      className="flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-[11px] text-slate-300 transition hover:bg-slate-800"
                    >
                      <Download className="h-3 w-3" />
                      Esporta
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerImport(slotId)}
                      title="Sovrascrivi slot importando un JSON"
                      className="flex items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-[11px] text-slate-300 transition hover:bg-slate-800"
                    >
                      <Upload className="h-3 w-3" />
                      Importa
                    </button>
                    {isConfirmingDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          deleteSlot(slotId);
                          setConfirmDeleteSlot(null);
                        }}
                        className="rounded-md bg-rose-600 px-2 py-1.5 text-[11px] font-bold text-white transition hover:bg-rose-500"
                      >
                        Conferma?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlot(slotId)}
                        title="Elimina Slot"
                        className="flex items-center justify-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[11px] text-rose-300 transition hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" />
                        Elimina
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <GraphicsSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
