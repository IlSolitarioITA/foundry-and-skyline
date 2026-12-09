import { useState } from 'react';
import {
  Activity,
  Backpack,
  Building2,
  Coins,
  Compass,
  Eye,
  Map as MapIcon,
  Pickaxe,
  Repeat,
  Settings,
  Wrench,
  Zap,
} from 'lucide-react';
import { GAME_CONFIG } from '../config/gameConfig';
import {
  RESOURCE_DEFS,
  RESOURCE_ORDER,
  getBackpackConfig,
  getToolConfig,
  getTotalInventoryCount,
} from '../config/resources';
import { useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { BuildBar } from './BuildBar';
import { GraphicsSettingsModal } from './GraphicsSettingsModal';
import { HarvestFeedbackOverlay } from './HarvestFeedbackOverlay';
import { NodeTargetTooltip } from './NodeTargetTooltip';
import { StatsOverlay } from './StatsOverlay';
import { UpgradeModal } from './UpgradeModal';

/**
 * HUD Desktop stile Cities: Skylines:
 * barra superiore compatta con Soldi ($), Rete Elettrica (kW), Zaino, risorse raw+raffinate,
 * Auto-Vendi, Officina [U], Telecamera [V], Grafica, Barra Costruzione [B] e feedback raccolta.
 */
export function GameHUD() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const showStats = useSettingsStore((s) => s.showStats);
  const setShowStats = useSettingsStore((s) => s.setShowStats);
  const preset = useSettingsStore((s) => s.preset);

  const cameraMode = useGameStore((s) => s.cameraMode);
  const pointerLocked = useGameStore((s) => s.pointerLocked);
  const nearBaseHub = useGameStore((s) => s.nearBaseHub);
  const autoSellEnabled = useGameStore((s) => s.autoSellEnabled);
  const money = useGameStore((s) => s.money);
  const inventory = useGameStore((s) => s.inventory);
  const storage = useGameStore((s) => s.storage);
  const toolLevel = useGameStore((s) => s.toolLevel);
  const backpackLevel = useGameStore((s) => s.backpackLevel);

  const toggleCameraMode = useGameStore((s) => s.toggleCameraMode);
  const sellAllInventory = useGameStore((s) => s.sellAllInventory);
  const toggleUpgradeModal = useGameStore((s) => s.toggleUpgradeModal);
  const toggleAutoSell = useGameStore((s) => s.toggleAutoSell);

  const powerDemandKw = useBuildStore((s) => s.powerDemandKw);
  const powerSupplyKw = useBuildStore((s) => s.powerSupplyKw);
  const powerEfficiency = useBuildStore((s) => s.powerEfficiency);

  const tool = getToolConfig(toolLevel);
  const backpackCap = getBackpackConfig(backpackLevel).capacity;
  const backpackUsed = getTotalInventoryCount(inventory);
  const backpackRatio = backpackUsed / backpackCap;

  const powerDeficit = powerDemandKw > powerSupplyKw;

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
      {/* Barra superiore compatta */}
      <header className="pointer-events-auto fixed top-0 right-0 left-0 z-30 flex h-11 items-center justify-between gap-2 border-b border-slate-700/60 bg-slate-950/80 px-3 text-slate-100 backdrop-blur-md">
        {/* Sinistra: Titolo + Economia, Rete Elettrica & Risorse */}
        <div className="flex items-center gap-2.5 overflow-x-auto">
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="flex h-6 w-6 items-center justify-center rounded bg-sky-500/20 text-sky-400">
              <Building2 className="h-3.5 w-3.5" />
            </div>
            <span className="hidden text-sm font-semibold tracking-wide text-slate-100 2xl:inline">
              {GAME_CONFIG.title}
            </span>
          </div>

          {/* Soldi ($) */}
          <div
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-xs font-semibold text-emerald-300"
            title="Denaro disponibile"
          >
            <Coins className="h-3.5 w-3.5 text-emerald-400" />
            <span>${money}</span>
          </div>

          {/* Rete Elettrica (kW) */}
          <div
            className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs font-semibold ${
              powerDeficit
                ? 'animate-pulse border-rose-500/70 bg-rose-500/20 text-rose-200'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
            }`}
            title={
              powerDeficit
                ? `Deficit energetico! Efficienza macchinari: ${Math.round(powerEfficiency * 100)}%`
                : 'Bilancio Rete Elettrica (Domanda / Produzione kW)'
            }
          >
            <Zap className={`h-3.5 w-3.5 ${powerDeficit ? 'text-rose-400' : 'text-emerald-400'}`} />
            <span>
              {powerDemandKw} / {powerSupplyKw} kW
            </span>
          </div>

          {/* Zaino (usato/max) */}
          <div
            className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs font-medium ${
              backpackRatio >= 1
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                : backpackRatio >= 0.8
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-slate-700/80 bg-slate-900/80 text-slate-200'
            }`}
            title="Capienza Zaino"
          >
            <Backpack className="h-3.5 w-3.5 text-sky-400" />
            <span>
              {backpackUsed}/{backpackCap}
            </span>
          </div>

          {/* Attrezzo Tier */}
          <div
            className="hidden shrink-0 items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-1 text-xs text-slate-200 xl:flex"
            title={tool.description}
          >
            <Pickaxe className="h-3.5 w-3.5 text-amber-400" />
            <span className="font-mono text-[11px] text-amber-300">T{tool.level}</span>
          </div>

          {/* Risorse raw & raffinate */}
          <div className="hidden items-center gap-2 rounded-md border border-slate-800/90 bg-slate-900/65 px-2.5 py-1 font-mono text-[11px] lg:flex">
            {RESOURCE_ORDER.map((res) => {
              const def = RESOURCE_DEFS[res];
              const qty = inventory[res] + storage[res];
              return (
                <div
                  key={res}
                  className="flex items-center gap-1"
                  title={`${def.name} ($${def.sellValue})`}
                >
                  <span
                    className={`h-2 w-2 ${def.isRefined ? 'rotate-45 rounded-[2px]' : 'rounded-full'}`}
                    style={{ backgroundColor: def.uiColor }}
                  />
                  <span className={qty > 0 ? 'font-semibold text-slate-100' : 'text-slate-500'}>
                    {qty}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Destra: Azioni rapide & Controlli */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={toggleAutoSell}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
              autoSellEnabled
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700/80 bg-slate-900/75 text-slate-400 hover:text-slate-200'
            }`}
            title="Auto-Vendi: converte automaticamente in $ le risorse consegnate dai nastri al Deposito Base"
          >
            <Repeat className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Auto-Vendi</span>
          </button>

          <button
            type="button"
            onClick={sellAllInventory}
            className="flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
            title="Vendi tutte le risorse nello zaino"
          >
            <Coins className="h-3.5 w-3.5" />
            <span>Vendi</span>
          </button>

          <button
            type="button"
            onClick={toggleUpgradeModal}
            className="flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
            title="Apri Officina Upgrade (tasto U)"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Officina</span>
            <kbd className="rounded bg-slate-900/80 px-1 font-mono text-[10px] text-amber-300">
              U
            </kbd>
          </button>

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
            <span className="hidden sm:inline">{isFirstPerson ? '1ª Persona' : 'Strategica'}</span>
            <kbd className="rounded bg-slate-800 px-1 font-mono text-[10px] text-slate-300">V</kbd>
          </button>

          <button
            type="button"
            onClick={() => setShowStats(!showStats)}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
              showStats
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
            title="Attiva/Disattiva Telemetria"
          >
            <Activity className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800"
          >
            <Settings className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden sm:inline">Grafica</span>
            <span className="rounded bg-slate-800 px-1.5 text-[10px] text-sky-300">
              {presetLabel}
            </span>
          </button>
        </div>
      </header>

      {/* Monitor FPS / Draw Calls / Triangoli / Nodi */}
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

      {/* Prompt contestuale quando sei vicino al Deposito Base in 1ª Persona */}
      {isFirstPerson && nearBaseHub && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-amber-400/50 bg-slate-950/85 px-4 py-2 text-xs text-slate-100 shadow-xl backdrop-blur-md">
          <span className="font-semibold text-amber-300">Deposito Base</span> ·{' '}
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">E</kbd> Deposita
          · <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">F</kbd> Vendi
          · <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">U</kbd> Officina
        </div>
      )}

      {/* Tooltip nodo risorsa mirato */}
      <NodeTargetTooltip />

      {/* Popup fluttuanti raccolta & avvisi */}
      <HarvestFeedbackOverlay />

      {/* Barra Costruzione in basso al centro */}
      <BuildBar />

      {/* Suggerimento controlli camera in basso a sinistra */}
      <footer className="pointer-events-none fixed bottom-3 left-4 z-20 hidden items-center gap-2 rounded-lg border border-slate-700/60 bg-slate-950/65 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md xl:flex">
        <Compass className="h-3.5 w-3.5 text-sky-400" />
        {isFirstPerson ? (
          <span>
            <strong className="font-medium text-slate-100">WASD:</strong> Muovi ·{' '}
            <strong className="font-medium text-slate-100">B / 1-6:</strong> Costruisci ·{' '}
            <strong className="font-medium text-slate-100">R:</strong> Ruota ·{' '}
            <strong className="font-medium text-slate-100">V:</strong> Strategica
          </span>
        ) : (
          <span>
            <strong className="font-medium text-slate-100">WASD:</strong> Pan ·{' '}
            <strong className="font-medium text-slate-100">Q/E o Dx:</strong> Orbita ·{' '}
            <strong className="font-medium text-slate-100">B / 1-6:</strong> Costruisci ·{' '}
            <strong className="font-medium text-slate-100">V:</strong> 1ª Persona
          </span>
        )}
      </footer>

      {/* Modale Officina Upgrade */}
      <UpgradeModal />

      {/* Modale Impostazioni Grafiche */}
      <GraphicsSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
