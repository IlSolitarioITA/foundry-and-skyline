import {
  Activity,
  Backpack,
  Clock,
  Coins,
  Compass,
  Eye,
  FastForward,
  FlaskConical,
  Map as MapIcon,
  Menu,
  Moon,
  Pause,
  Play,
  Repeat,
  Settings,
  Smile,
  Sun,
  Sunrise,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  RESOURCE_DEFS,
  RESOURCE_ORDER,
  getBackpackConfig,
  getTotalInventoryCount,
} from '../config/resources';
import { ALL_TECH_IDS, GAME_MODE_DEFS } from '../config/techTree';
import { useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';
import { formatKeyCode, useSettingsStore } from '../store/useSettingsStore';
import { BackpackModal } from './BackpackModal';
import { BuildBar } from './BuildBar';
import { GraphicsSettingsModal } from './GraphicsSettingsModal';
import { HarvestFeedbackOverlay } from './HarvestFeedbackOverlay';
import { NodeTargetTooltip } from './NodeTargetTooltip';
import { PauseMenu } from './PauseMenu';
import { ResourceIcon } from './ResourceIcon';
import { StatsOverlay } from './StatsOverlay';
import { TechModal } from './TechModal';
import { UpgradeModal } from './UpgradeModal';

/**
 * HUD Desktop stile Cities: Skylines:
 * tutti i pulsanti rilasciano il focus al click (`blur()`) per non bloccare mai WASD / V,
 * e mostrano i keybindings dinamici salvati in useSettingsStore.
 */
export function GameHUD() {
  const showStats = useSettingsStore((s) => s.showStats);
  const setShowStats = useSettingsStore((s) => s.setShowStats);
  const preset = useSettingsStore((s) => s.preset);
  const audioMuted = useSettingsStore((s) => s.audioMuted);
  const toggleAudioMuted = useSettingsStore((s) => s.toggleAudioMuted);
  const kb = useSettingsStore((s) => s.keybindings);

  const gameMode = useGameStore((s) => s.gameMode);
  const settlementName = useGameStore((s) => s.settlementName);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const pointerLocked = useGameStore((s) => s.pointerLocked);
  const nearBaseHub = useGameStore((s) => s.nearBaseHub);
  const autoSellEnabled = useGameStore((s) => s.autoSellEnabled);
  const money = useGameStore((s) => s.money);
  const inventory = useGameStore((s) => s.inventory);
  const storage = useGameStore((s) => s.storage);
  const backpackLevel = useGameStore((s) => s.backpackLevel);
  const unlockedTechs = useGameStore((s) => s.unlockedTechs);
  const timeSpeed = useGameStore((s) => s.timeSpeed);
  const displayDay = useGameStore((s) => s.displayDay);
  const displayClock = useGameStore((s) => s.displayClock);
  const settingsModalOpen = useGameStore((s) => s.settingsModalOpen);

  const toggleCameraMode = useGameStore((s) => s.toggleCameraMode);
  const sellAllInventory = useGameStore((s) => s.sellAllInventory);
  const toggleUpgradeModal = useGameStore((s) => s.toggleUpgradeModal);
  const toggleTechModal = useGameStore((s) => s.toggleTechModal);
  const toggleBackpackModal = useGameStore((s) => s.toggleBackpackModal);
  const setSettingsModalOpen = useGameStore((s) => s.setSettingsModalOpen);
  const togglePauseMenu = useGameStore((s) => s.togglePauseMenu);
  const toggleAutoSell = useGameStore((s) => s.toggleAutoSell);
  const setTimeSpeed = useGameStore((s) => s.setTimeSpeed);
  const setTimeOfDay = useGameStore((s) => s.setTimeOfDay);

  const powerDemandKw = useBuildStore((s) => s.powerDemandKw);
  const powerSupplyKw = useBuildStore((s) => s.powerSupplyKw);
  const powerEfficiency = useBuildStore((s) => s.powerEfficiency);
  const city = useBuildStore((s) => s.cityStats);

  const backpackCap = getBackpackConfig(backpackLevel).capacity;
  const backpackUsed = getTotalInventoryCount(inventory);
  const backpackRatio = backpackUsed / backpackCap;

  const powerDeficit = powerDemandKw > powerSupplyKw;
  const sellMultiplier = 1 + city.marketSellBonus;
  const isCreative = gameMode === 'creative';

  const happinessColor =
    city.happiness >= 75
      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
      : city.happiness >= 50
        ? 'border-amber-500/45 bg-amber-500/15 text-amber-200'
        : 'border-rose-500/60 bg-rose-500/15 text-rose-200';

  const happinessTooltip = [
    `Felicità cittadina: ${city.happiness}%`,
    `Inquinamento medio: ${city.avgPollution}`,
    city.industryBonusActive
      ? 'Bonus Industria ATTIVO: +20% velocità macchinari!'
      : 'Mantieni Felicità >75% e operai coperti per +20% velocità industriale.',
    city.disconnectedHouses > 0
      ? `Attenzione: ${city.disconnectedHouses} abitazioni scollegate da una strada (-50% tasse).`
      : 'Tutte le abitazioni sono collegate alla rete stradale.',
  ].join('\n');

  const presetLabel =
    preset === 'ultra'
      ? 'Ultra'
      : preset === 'high'
        ? 'Alto'
        : preset === 'medium'
          ? 'Medio'
          : 'Custom';

  const isFirstPerson = cameraMode === 'first_person';
  const camKeyLabel = formatKeyCode(kb.toggleCamera);
  const bpKeyLabel = formatKeyCode(kb.openBackpack);

  return (
    <>
      {/* Barra superiore compatta */}
      <header className="pointer-events-auto fixed top-0 right-0 left-0 z-30 flex h-11 items-center justify-between gap-2 border-b border-slate-700/60 bg-slate-950/84 px-3 text-slate-100 backdrop-blur-md">
        {/* Sinistra: Menu + Economia, Città, Energia & Zaino cliccabile */}
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              togglePauseMenu();
            }}
            title={`${settlementName} · Menu Pausa e Salvataggio (ESC)`}
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/85 px-2 py-1 text-xs font-semibold text-slate-100 transition hover:border-sky-500/60 hover:bg-slate-800"
          >
            <Menu className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden max-w-[110px] truncate 2xl:inline">{settlementName}</span>
          </button>

          {gameMode !== 'classic' && (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                isCreative
                  ? 'border border-purple-400/50 bg-purple-500/20 text-purple-200'
                  : 'border border-rose-400/50 bg-rose-500/20 text-rose-200'
              }`}
            >
              {GAME_MODE_DEFS[gameMode].badge}
            </span>
          )}

          {/* Soldi ($ / ∞) + Flusso Tasse */}
          <div
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-mono text-xs font-semibold text-emerald-300"
            title={
              isCreative
                ? 'Modalità Creativa: fondi infiniti'
                : city.marketSellBonus > 0
                  ? 'Denaro disponibile (Mercato attivo: +15% valore vendita)'
                  : 'Denaro disponibile'
            }
          >
            <ResourceIcon type="money" size={16} />
            <span>{isCreative ? '∞' : `$${money}`}</span>
            {city.taxPer10s > 0 && !isCreative && (
              <span className="flex items-center gap-0.5 text-[10px] font-medium text-emerald-200/90">
                <TrendingUp className="h-3 w-3" />+${city.taxPer10s}/10s
              </span>
            )}
          </div>

          {/* Popolazione / Operai */}
          <div
            className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs font-medium ${
              city.workersRequired > city.population && city.workersRequired > 0
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-200'
            }`}
            title={`Popolazione: ${city.population} abitanti · Operai: ${city.workersUsed}/${city.workersRequired}`}
          >
            <Users className="h-3.5 w-3.5 text-sky-400" />
            <span>{city.population}</span>
            <span className="text-[10px] text-slate-400">
              ({city.workersUsed}/{city.workersRequired})
            </span>
          </div>

          {/* Felicità */}
          <div
            className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs font-semibold ${happinessColor}`}
            title={happinessTooltip}
          >
            <Smile className="h-3.5 w-3.5" />
            <span>{city.happiness}%</span>
            {city.industryBonusActive && (
              <span className="rounded bg-emerald-500/25 px-1 text-[9px] text-emerald-200">
                +20%
              </span>
            )}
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
                ? `Deficit energetico! Efficienza: ${Math.round(powerEfficiency * 100)}%`
                : 'Rete Elettrica (Domanda / Produzione kW)'
            }
          >
            <Zap className={`h-3.5 w-3.5 ${powerDeficit ? 'text-rose-400' : 'text-emerald-400'}`} />
            <span>
              {powerDemandKw}/{powerSupplyKw}kW
            </span>
          </div>

          {/* Zaino apribile (click o tasto I / Tab) */}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleBackpackModal();
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-xs font-medium transition hover:border-sky-400/70 ${
              !isCreative && backpackRatio >= 1
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                : 'border-slate-700/80 bg-slate-900/85 text-slate-200 hover:bg-slate-800'
            }`}
            title={`Apri Zaino / Inventario (${bpKeyLabel} o TAB)`}
          >
            <Backpack className="h-3.5 w-3.5 text-sky-400" />
            <span>{isCreative ? '∞' : `${backpackUsed}/${backpackCap}`}</span>
            <kbd className="hidden rounded bg-slate-800 px-1 text-[9px] text-slate-400 sm:inline">
              {bpKeyLabel}
            </kbd>
          </button>

          {/* Risorse compatte con icone SVG vere */}
          <div className="hidden items-center gap-2 rounded-md border border-slate-800/90 bg-slate-900/65 px-2 py-1 font-mono text-[11px] xl:flex">
            {RESOURCE_ORDER.map((res) => {
              const def = RESOURCE_DEFS[res];
              const qty = inventory[res] + storage[res];
              return (
                <div
                  key={res}
                  className="flex items-center gap-1"
                  title={`${def.name} · Zaino: ${inventory[res]} · Magazzino: ${storage[res]}`}
                >
                  <ResourceIcon type={res} size={15} />
                  <span className={qty > 0 ? 'font-semibold text-slate-100' : 'text-slate-500'}>
                    {isCreative ? '∞' : qty}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Destra: Orologio Giorno/Notte + Azioni */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Ciclo Giorno/Notte + Velocità */}
          <div className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/85 px-2 py-0.5 font-mono text-[11px]">
            <Clock className="h-3 w-3 text-amber-300" />
            <span className="text-slate-200">
              G{displayDay} {displayClock}
            </span>
            <div className="ml-1 flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTimeSpeed(0);
                }}
                title="Pausa tempo"
                className={`rounded p-0.5 ${timeSpeed === 0 ? 'bg-amber-500/30 text-amber-200' : 'text-slate-400 hover:text-white'}`}
              >
                <Pause className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTimeSpeed(1);
                }}
                title="Velocità 1x"
                className={`rounded p-0.5 ${timeSpeed === 1 ? 'bg-sky-500/30 text-sky-200' : 'text-slate-400 hover:text-white'}`}
              >
                <Play className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTimeSpeed(2);
                }}
                title="Velocità 2x"
                className={`rounded p-0.5 ${timeSpeed === 2 ? 'bg-sky-500/30 text-sky-200' : 'text-slate-400 hover:text-white'}`}
              >
                <FastForward className="h-3 w-3" />
              </button>
            </div>

            {isCreative && (
              <div className="ml-1 flex items-center gap-0.5 border-l border-slate-700 pl-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setTimeOfDay(11.5);
                  }}
                  title="Imposta Giorno (11:30)"
                  className="rounded p-0.5 text-amber-300 hover:bg-slate-800"
                >
                  <Sun className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setTimeOfDay(18.6);
                  }}
                  title="Imposta Tramonto (18:36)"
                  className="rounded p-0.5 text-orange-400 hover:bg-slate-800"
                >
                  <Sunrise className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setTimeOfDay(22.5);
                  }}
                  title="Imposta Notte (22:30)"
                  className="rounded p-0.5 text-indigo-300 hover:bg-slate-800"
                >
                  <Moon className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleAutoSell();
            }}
            className={`hidden items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition xl:flex ${
              autoSellEnabled
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700/80 bg-slate-900/75 text-slate-400 hover:text-slate-200'
            }`}
            title="Auto-Vendi consegne nastri"
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              sellAllInventory(sellMultiplier);
            }}
            className="flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
            title="Vendi risorse nello zaino"
          >
            <Coins className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Vendi</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleTechModal();
            }}
            className="flex items-center gap-1 rounded-md border border-cyan-500/45 bg-cyan-500/15 px-2 py-1 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
            title={`Albero Ricerca Tecnologica (${formatKeyCode(kb.openTech)})`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Ricerca</span>
            <span className="font-mono text-[10px] text-cyan-300">
              {unlockedTechs.length}/{ALL_TECH_IDS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleUpgradeModal();
            }}
            className="flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
            title={`Officina Upgrade (${formatKeyCode(kb.openWorkshop)})`}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Officina</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleCameraMode();
            }}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
              isFirstPerson
                ? 'border-sky-400/70 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-200 hover:border-sky-500/60 hover:bg-slate-800'
            }`}
            title={`Cambia telecamera (${camKeyLabel})`}
          >
            {isFirstPerson ? (
              <Eye className="h-3.5 w-3.5 text-sky-300" />
            ) : (
              <MapIcon className="h-3.5 w-3.5 text-sky-400" />
            )}
            <kbd className="rounded bg-slate-800 px-1 font-mono text-[10px] text-slate-300">
              {camKeyLabel}
            </kbd>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleAudioMuted();
            }}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
              audioMuted
                ? 'border-rose-500/45 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                : 'border-slate-700/80 bg-slate-900/75 text-slate-200 hover:border-sky-500/50'
            }`}
            title={
              audioMuted
                ? `Riattiva Audio (${formatKeyCode(kb.toggleMute)})`
                : `Silenzia Audio (${formatKeyCode(kb.toggleMute)})`
            }
          >
            {audioMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-sky-400" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setShowStats(!showStats);
            }}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
              showStats
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
            title="Telemetria FPS"
          >
            <Activity className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setSettingsModalOpen(true);
            }}
            className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-1 text-xs font-medium text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800"
            title="Impostazioni (Grafica, Audio, Comandi)"
          >
            <Settings className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden rounded bg-slate-800 px-1 text-[10px] text-sky-300 sm:inline">
              {presetLabel}
            </span>
          </button>
        </div>
      </header>

      <StatsOverlay />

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
            Premi <strong className="font-semibold text-sky-300">{camKeyLabel}</strong> per tornare
            in visuale Strategica · <strong className="font-semibold text-slate-100">ESC</strong>{' '}
            per sbloccare il cursore
            {!pointerLocked && (
              <span className="ml-2 text-amber-300">· Clicca sulla scena per guardare attorno</span>
            )}
          </div>
        </>
      )}

      {isFirstPerson && nearBaseHub && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-amber-400/50 bg-slate-950/85 px-4 py-2 text-xs text-slate-100 shadow-xl backdrop-blur-md">
          <span className="font-semibold text-amber-300">Deposito Base</span> ·{' '}
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">E</kbd> Deposita
          · <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">F</kbd> Vendi
          ·{' '}
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">
            {formatKeyCode(kb.openWorkshop)}
          </kbd>{' '}
          Officina
        </div>
      )}

      <NodeTargetTooltip />
      <HarvestFeedbackOverlay />
      <BuildBar />

      <footer className="pointer-events-none fixed bottom-3 left-4 z-20 hidden items-center gap-2 rounded-lg border border-slate-700/60 bg-slate-950/65 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md 2xl:flex">
        <Compass className="h-3.5 w-3.5 text-sky-400" />
        <span>
          <strong className="font-medium text-slate-100">{bpKeyLabel}:</strong> Zaino ·{' '}
          <strong className="font-medium text-slate-100">{formatKeyCode(kb.toggleBuild)}:</strong>{' '}
          Costruisci ·{' '}
          <strong className="font-medium text-slate-100">{formatKeyCode(kb.openTech)}:</strong>{' '}
          Ricerca ·{' '}
          <strong className="font-medium text-slate-100">{camKeyLabel}:</strong> Camera ·{' '}
          <strong className="font-medium text-slate-100">ESC:</strong> Pausa
        </span>
      </footer>

      <BackpackModal />
      <UpgradeModal />
      <TechModal />
      <PauseMenu onOpenGraphics={() => setSettingsModalOpen(true)} />
      <GraphicsSettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
      />
    </>
  );
}
