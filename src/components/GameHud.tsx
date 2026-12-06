import React, { useEffect, useRef, useState } from 'react';
import {
  Map as MapIcon,
  ListChecks,
  Pause,
  ChevronDown,
  ChevronUp,
  Cpu,
  User,
  CheckCircle2,
  Circle,
  Sparkles,
  Maximize2,
  Minimize2,
  Car,
  Fuel,
  Lightbulb,
  Camera,
  Volume2,
  Navigation,
  Heart,
  Zap,
  ShieldAlert,
  Crosshair,
  Wrench,
  DoorOpen,
  DoorClosed,
  RotateCcw,
} from 'lucide-react';
import {
  MISSIONS,
  getWorldConfig,
  xpForNextLevel,
} from '../data/krishnaData';
import { audioEngine } from '../game/audioEngine';
import { cityUnitsToRealKm, getCityZoneAt } from '../game/nashikCityCoords';
import {
  CombatTargetTelemetry,
  DrivingCameraMode,
  GameProgressState,
  MenuModalTab,
  SpectrumBranchId,
  WorldId,
  WorldInteractable,
} from '../types/game';
import { TouchInputState } from './GameCanvas3D';
import { WorldMap3D } from './WorldMap3D';

export interface VehicleHudTelemetry {
  speedKmh: number;
  gear: 'R' | 'N' | 'D';
  fuel: number;
  headlightsOn: boolean;
  nearCar: boolean;
  vehicleLabel?: string;
  nearVehicleLabel?: string | null;
  vehicleHp?: number;
  indicator?: -1 | 0 | 1;
}

interface GameHudProps {
  progress: GameProgressState;
  currentCampusId: WorldId | null;
  gpsDistanceUnits: number;
  vehicleTelemetry: VehicleHudTelemetry;
  combatTarget?: CombatTargetTelemetry | null;
  drivingCameraMode: DrivingCameraMode;
  nearestInteractable: WorldInteractable | null;
  nearDoor?: { id: string; label: string; isOpen: boolean } | null;
  toastMessage: string | null;
  showWorldMap: boolean;
  showMissionLog: boolean;
  isPaused: boolean;
  showTouchControls: boolean;
  isFullscreen: boolean;
  minimapCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  onInteractClick: (item: WorldInteractable) => void;
  onDoorToggle?: () => void;
  onToggleDriveButton: () => void;
  onToggleDrivingCamera: () => void;
  onToggleMap: () => void;
  onToggleMissions: () => void;
  onTogglePause: () => void;
  onToggleFullscreen: () => void;
  onOpenMenuModal: (tab: MenuModalTab) => void;
  onSetGpsTarget: (worldId: WorldId) => void;
  onTravelToWorld: (worldId: WorldId) => void;
  onUpdateSpectrumBranch: (branchId: SpectrumBranchId, customAddress: string) => void;
  onUpdateBcsAddress: (address: string) => void;
  onReturnToMainMenu: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  progress,
  currentCampusId,
  gpsDistanceUnits,
  vehicleTelemetry,
  combatTarget,
  drivingCameraMode,
  nearestInteractable,
  nearDoor = null,
  toastMessage,
  showWorldMap,
  showMissionLog,
  isPaused,
  showTouchControls,
  isFullscreen,
  minimapCanvasRef,
  touchInputRef,
  onInteractClick,
  onDoorToggle,
  onToggleDriveButton,
  onToggleDrivingCamera,
  onToggleMap,
  onToggleMissions,
  onTogglePause,
  onToggleFullscreen,
  onOpenMenuModal,
  onSetGpsTarget,
  onTravelToWorld,
  onUpdateSpectrumBranch,
  onUpdateBcsAddress,
  onReturnToMainMenu,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [sprintToggle, setSprintToggle] = useState(false);
  const [drivePadMode, setDrivePadMode] = useState<'buttons' | 'stick'>('buttons');
  const [activeSteerDir, setActiveSteerDir] = useState<-1 | 0 | 1>(0);
  const [activePedalDir, setActivePedalDir] = useState<-1 | 0 | 1>(0);
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const lookPointerRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const steerPointersRef = useRef<Map<number, -1 | 1>>(new Map());
  const pedalPointersRef = useRef<Map<number, -1 | 1>>(new Map());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat) {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    steerPointersRef.current.clear();
    pedalPointersRef.current.clear();
    stickPointerIdRef.current = null;
    lookPointerRef.current = null;
    setActiveSteerDir(0);
    setActivePedalDir(0);
    setStickOffset({ x: 0, y: 0 });
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    touchInputRef.current.handbrake = false;
    touchInputRef.current.blockHeld = false;
  }, [progress.isDriving, showTouchControls, touchInputRef]);

  const worldCfg = getWorldConfig(currentCampusId ?? progress.currentWorld);
  const gpsTargetCfg = getWorldConfig(progress.activeGpsTargetId);
  const gpsKm = cityUnitsToRealKm(gpsDistanceUnits);
  const gpsDistText = gpsKm >= 1 ? `${gpsKm.toFixed(2)} km` : `${Math.round(gpsKm * 1000)} m`;

  const worldMissions = MISSIONS.filter((m) => m.worldId === progress.currentWorld);
  const activeMission =
    worldMissions.find((m) => !progress.completedMissions.includes(m.id)) ??
    MISSIONS.find((m) => !progress.completedMissions.includes(m.id));
  const nextXp = xpForNextLevel(progress.level);
  const prevLevelXp = (progress.level - 1) * 250;
  const xpPct = Math.min(100, Math.max(0, ((progress.xp - prevLevelXp) / (nextXp - prevLevelXp)) * 100));
  const activeChapterNum = activeMission?.chapterNumber ?? 10;

  const updateStickFromClient = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.4;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setStickOffset({ x: dx, y: dy });
    const rawNorm = Math.min(1, dist / maxRadius);
    const deadzone = 0.13;
    if (rawNorm <= deadzone || dist < 0.001) {
      touchInputRef.current.moveX = 0;
      touchInputRef.current.moveY = 0;
      return;
    }
    const scaled = (rawNorm - deadzone) / (1 - deadzone);
    const curved = scaled * (0.55 + 0.45 * scaled);
    touchInputRef.current.moveX = (dx / dist) * curved;
    touchInputRef.current.moveY = (dy / dist) * curved;
  };

  const resetStick = () => {
    stickPointerIdRef.current = null;
    setStickOffset({ x: 0, y: 0 });
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
  };

  const syncSteerFromMap = () => {
    const values = Array.from(steerPointersRef.current.values());
    const last = values.length > 0 ? values[values.length - 1] : 0;
    setActiveSteerDir(last);
    touchInputRef.current.moveX = last;
  };

  const syncPedalFromMap = () => {
    const values = Array.from(pedalPointersRef.current.values());
    const last = values.length > 0 ? values[values.length - 1] : 0;
    setActivePedalDir(last);
    touchInputRef.current.moveY = last;
  };

  const focusPos = progress.isDriving ? progress.carPosition : progress.playerPosition;
  const activeZone = getCityZoneAt(focusPos[0], focusPos[2]);
  const zoneTag = currentCampusId
    ? `AT W${currentCampusId}`
    : activeZone
      ? `${activeZone.name} · ${activeZone.kind === 'village' ? 'RURAL VILLAGE' : activeZone.kind === 'river' ? 'RIVER GHAT' : 'URBAN CITY'}`
      : 'NASHIK CITY ROADS';

  const fuelLow = vehicleTelemetry.fuel < 20;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-3">
        <div className="pointer-events-auto max-w-xs sm:max-w-sm rounded-lg border border-slate-700/80 bg-[#090f1a]/94 px-3.5 py-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-mono-tabular font-semibold truncate" style={{ color: worldCfg.accentColor }}>
              CH {activeChapterNum}/10 · {zoneTag}
            </span>
            <span className="font-mono-tabular text-slate-300 shrink-0">
              LVL {progress.level} · {progress.xp} XP
            </span>
          </div>
          <div className="mt-0.5 font-display text-sm font-bold text-white truncate">
            {currentCampusId ? worldCfg.name : `En Route → ${gpsTargetCfg.name}`}
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-400 transition-all" style={{ width: `${xpPct}%` }} />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-sky-300">
            <span className="inline-flex items-center gap-1 truncate">
              <Navigation className="w-3 h-3 shrink-0" />
              GPS: {gpsTargetCfg.name}
            </span>
            <span className="shrink-0 font-semibold">{gpsDistText}</span>
          </div>
          {activeMission && (
            <p className="mt-1 text-[11px] text-slate-300 leading-snug">
              <strong className="text-emerald-300">Objective:</strong> {activeMission.objective}
            </p>
          )}
          {/* HEALTH, STAMINA, CREDITS & WANTED */}
          <div className="mt-2 pt-1.5 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[10px] font-mono-tabular">
            <div>
              <div className="flex items-center justify-between text-rose-300 mb-0.5">
                <span className="inline-flex items-center gap-1">
                  <Heart className="w-3 h-3" /> HP
                </span>
                <span>{Math.round(progress.health)}/{progress.maxHealth}</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, (progress.health / progress.maxHealth) * 100))}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-amber-300 mb-0.5">
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3 h-3" /> STAM
                </span>
                <span>{Math.round(progress.stamina)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, progress.stamina))}%` }}
                />
              </div>
            </div>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-tabular">
            <span className="text-emerald-300 font-semibold">₹{progress.credits} Credits</span>
            {progress.wantedLevel > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/50 text-rose-300 font-bold">
                <ShieldAlert className="w-3 h-3" />
                WANTED {'★'.repeat(progress.wantedLevel)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-start gap-2">
          <button
            onClick={() => {
              audioEngine.playUiClick();
              onToggleMap();
            }}
            className="pointer-events-auto sm:hidden p-2.5 rounded-lg border border-slate-700/80 bg-[#090f1a]/94 text-sky-300 shadow-lg"
            title="Open City GPS Map"
            aria-label="Open City GPS Map"
          >
            <MapIcon className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              audioEngine.playUiClick();
              onToggleFullscreen();
            }}
            className="pointer-events-auto p-2.5 rounded-lg border border-slate-700/80 bg-[#090f1a]/94 hover:border-emerald-400 text-slate-200 shadow-lg"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 text-emerald-400" /> : <Maximize2 className="w-4 h-4 text-sky-400" />}
          </button>

          <div className="pointer-events-auto rounded-lg border border-slate-700/80 bg-[#090f1a]/94 p-2 shadow-lg hidden sm:block">
            <canvas ref={minimapCanvasRef} width={136} height={136} className="rounded block" />
            <div className="mt-1 flex items-center justify-between text-[10px] font-mono-tabular text-slate-400 px-0.5">
              <span>NASHIK GPS</span>
              <button onClick={onToggleMap} className="hover:text-emerald-400">
                [M] City Map
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* TOAST */}
      {toastMessage && (
        <div className="self-center rounded-lg border border-emerald-500/50 bg-[#09121c]/95 px-5 py-2.5 text-sm font-medium text-emerald-300 shadow-xl flex items-center gap-2 text-center max-w-md">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* BOTTOM VEHICLE DASHBOARD + TARGET LOCK + COLLAPSIBLE DOCK + CONTEXTUAL INTERACT */}
      <div className="flex flex-col items-center gap-2">
        {combatTarget && !progress.isDriving && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-amber-500/45 bg-[#090f1a]/95 px-3.5 py-2 shadow-xl">
            <Crosshair className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-[170px]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-display font-bold text-white truncate">{combatTarget.name}</span>
                <span className="font-mono-tabular text-[10px] text-amber-300 uppercase">
                  {combatTarget.isFriendly ? 'ALLY' : combatTarget.state}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    combatTarget.isFriendly
                      ? 'bg-emerald-400'
                      : combatTarget.hp < 35
                        ? 'bg-rose-500'
                        : 'bg-amber-400'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, (combatTarget.hp / combatTarget.maxHp) * 100))}%` }}
                />
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono-tabular text-slate-400">
                <span>{combatTarget.role}</span>
                <span>
                  {combatTarget.hp}/{combatTarget.maxHp} HP · [T] Switch
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {nearDoor && !progress.isDriving && (
            <button
              onClick={() => {
                audioEngine.playInteract();
                if (onDoorToggle) onDoorToggle();
                else touchInputRef.current.doorToggleRequested = true;
              }}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-cyan-400 bg-[#09131e]/95 px-4 py-2 text-xs sm:text-sm font-semibold text-cyan-100 shadow-xl hover:bg-cyan-400 hover:text-slate-950 transition-colors"
            >
              {nearDoor.isOpen ? <DoorClosed className="w-4 h-4" /> : <DoorOpen className="w-4 h-4" />}
              <span>
                {nearDoor.isOpen ? '[O] Close' : '[E / O] Open'} {nearDoor.label}
              </span>
            </button>
          )}

          {nearestInteractable && !progress.isDriving && (
            <button
              onClick={() => {
                audioEngine.playInteract();
                onInteractClick(nearestInteractable);
              }}
              className="pointer-events-auto rounded-lg border border-emerald-400 bg-[#09131e]/95 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xl hover:bg-emerald-500 hover:text-slate-950 transition-colors"
            >
              [E] Interact — {nearestInteractable.label}
            </button>
          )}

          {!progress.isDriving && vehicleTelemetry.nearCar && (
            <button
              onClick={onToggleDriveButton}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-sky-400 bg-[#09131e]/95 px-4 py-2 text-xs sm:text-sm font-semibold text-sky-200 shadow-xl hover:bg-sky-400 hover:text-slate-950 transition-colors"
            >
              <Car className="w-4 h-4" />
              <span>[V] Enter {vehicleTelemetry.nearVehicleLabel || 'Personal Car (MH 15 KR 2026)'}</span>
            </button>
          )}
        </div>

        {/* VEHICLE SPEEDOMETER & CONTROLS BAR WHEN DRIVING */}
        {progress.isDriving && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-xl border border-sky-500/40 bg-[#070d18]/95 px-4 py-2 shadow-2xl">
            <span className="text-[11px] font-mono-tabular text-cyan-300 font-semibold max-w-[160px] truncate">
              {vehicleTelemetry.vehicleLabel || 'Vehicle'}
            </span>
            <div className="flex items-center gap-1 text-xs font-mono-tabular">
              <span
                className={vehicleTelemetry.indicator === -1 ? 'text-amber-400 font-bold' : 'text-slate-600'}
                title="Left Indicator ([)"
              >
                ◀
              </span>
              <span className="font-display text-2xl font-bold font-mono-tabular text-white">
                {vehicleTelemetry.speedKmh}
              </span>
              <span className="text-[11px] font-mono-tabular text-sky-400">KM/H</span>
              <span
                className={vehicleTelemetry.indicator === 1 ? 'text-amber-400 font-bold' : 'text-slate-600'}
                title="Right Indicator (])"
              >
                ▶
              </span>
            </div>

            <div
              className={`px-2 py-0.5 rounded font-mono-tabular text-xs font-bold border ${
                vehicleTelemetry.gear === 'R'
                  ? 'border-amber-400 text-amber-300 bg-amber-500/15'
                  : vehicleTelemetry.gear === 'D'
                    ? 'border-emerald-400 text-emerald-300 bg-emerald-500/15'
                    : 'border-slate-600 text-slate-300 bg-slate-800'
              }`}
            >
              {vehicleTelemetry.gear}
            </div>

            <div className="flex items-center gap-1.5">
              <Fuel className={`w-3.5 h-3.5 ${fuelLow ? 'text-amber-400' : 'text-emerald-400'}`} />
              <div className="w-16 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${fuelLow ? 'bg-amber-400' : 'bg-emerald-400'}`}
                  style={{ width: `${Math.round(vehicleTelemetry.fuel)}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-tabular text-slate-300">
                {Math.round(vehicleTelemetry.fuel)}%
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Wrench
                className={`w-3.5 h-3.5 ${(vehicleTelemetry.vehicleHp ?? 100) < 40 ? 'text-rose-400' : 'text-sky-400'}`}
              />
              <div className="w-14 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    (vehicleTelemetry.vehicleHp ?? 100) < 40 ? 'bg-rose-500' : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.round(vehicleTelemetry.vehicleHp ?? 100)}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-tabular text-slate-300">
                {Math.round(vehicleTelemetry.vehicleHp ?? 100)}%
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={onToggleDrivingCamera}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-sky-400" />
                <span>{drivingCameraMode === 'cockpit' ? 'Cockpit (C)' : 'Chase (C)'}</span>
              </button>
              <button
                onClick={() => {
                  touchInputRef.current.headlightToggleRequested = true;
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap ${
                  vehicleTelemetry.headlightsOn
                    ? 'bg-amber-400/20 border border-amber-400/50 text-amber-300'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Lights (L)</span>
              </button>
              <button
                onClick={() => {
                  touchInputRef.current.hornRequested = true;
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                <span>Horn (F)</span>
              </button>
              <button
                onClick={onToggleDriveButton}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-[11px] font-semibold text-rose-200 whitespace-nowrap"
              >
                <span>Exit Car (E/V)</span>
              </button>
            </div>
          </div>
        )}

        <div className="pointer-events-auto flex flex-col items-center">
          <button
            onClick={() => setDockCollapsed((c) => !c)}
            className="mb-1 inline-flex items-center gap-1 rounded-t-md border border-b-0 border-slate-700 bg-[#090f1a]/94 px-3 py-1 text-[11px] text-slate-300 hover:text-white"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
          </button>

          {!dockCollapsed && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-700/90 bg-[#090f1a]/95 px-3 py-2 shadow-2xl">
              <span className="hidden xl:inline text-[11px] font-mono-tabular text-slate-400 px-2">
                {progress.isDriving
                  ? 'W/S Gas · A/D Steer · Space Brake · C Cam · P FreeLook · U Road · E Exit'
                  : 'WASD Walk · Shift Sprint · P FreeLook · U Road · E Interact · O Door · V Car'}
              </span>
              <button
                onClick={onToggleMap}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap"
              >
                <MapIcon className="w-3.5 h-3.5 text-sky-400" />
                <span>City GPS (M)</span>
              </button>
              <button
                onClick={onToggleMissions}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap"
              >
                <ListChecks className="w-3.5 h-3.5 text-emerald-400" />
                <span>Missions (Tab)</span>
              </button>
              <button
                onClick={() => onOpenMenuModal('skills')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap"
              >
                <Cpu className="w-3.5 h-3.5 text-amber-400" />
                <span>Skill Tree ({progress.skillPoints} SP)</span>
              </button>
              <button
                onClick={() => onOpenMenuModal('profile')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5 text-cyan-400" />
                <span>Profile</span>
              </button>
              <button
                onClick={(e) => {
                  e.currentTarget.blur();
                  touchInputRef.current.unstuckRequested = true;
                }}
                title="Snap cleanly onto the nearest road if stuck (U)"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-amber-300 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Road (U)</span>
              </button>
              <button
                onClick={(e) => {
                  e.currentTarget.blur();
                  touchInputRef.current.freeLookToggleRequested = true;
                }}
                title="Toggle Free Mouse Camera Look (P)"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-emerald-400" />
                <span>Look (P)</span>
              </button>
              <button
                onClick={onToggleFullscreen}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-emerald-400" /> : <Maximize2 className="w-3.5 h-3.5 text-sky-400" />}
                <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
              </button>
              <button
                onClick={onTogglePause}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5 text-rose-400" />
                <span>Pause (Esc)</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MULTI-TOUCH ANDROID PHONE & TABLET CONTROLS */}
      {showTouchControls && (
        <>
          <div
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              lookPointerRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
            }}
            onPointerMove={(e) => {
              const lp = lookPointerRef.current;
              if (lp && lp.id === e.pointerId) {
                touchInputRef.current.lookDeltaX += e.clientX - lp.lastX;
                touchInputRef.current.lookDeltaY += e.clientY - lp.lastY;
                lp.lastX = e.clientX;
                lp.lastY = e.clientY;
              }
            }}
            onPointerUp={(e) => {
              if (lookPointerRef.current?.id === e.pointerId) lookPointerRef.current = null;
            }}
            onPointerCancel={() => {
              lookPointerRef.current = null;
            }}
            className="touch-pad pointer-events-auto fixed right-0 top-20 bottom-28 left-1/2 z-20"
            aria-label="Drag to rotate camera"
          />

          <div
            className="pointer-events-none fixed inset-x-3 sm:inset-x-5 z-30 flex items-end justify-between gap-2"
            style={{ bottom: 'max(6.25rem, calc(5.5rem + env(safe-area-inset-bottom)))' }}
          >
            {/* LEFT TOUCH CLUSTER: ANALOG WALK STICK OR DRIVING STEER PAD */}
            <div className="pointer-events-auto flex flex-col items-start gap-2">
              {progress.isDriving ? (
                <>
                  <button
                    onClick={() => setDrivePadMode((m) => (m === 'buttons' ? 'stick' : 'buttons'))}
                    className="touch-pad px-2.5 py-1 rounded-md border border-slate-600 bg-[#090f1a]/90 text-[10px] font-mono-tabular font-semibold text-sky-300"
                  >
                    {drivePadMode === 'buttons' ? 'PAD: STEER KEYS' : 'PAD: ANALOG STICK'}
                  </button>

                  {drivePadMode === 'buttons' ? (
                    <div className="flex items-center gap-2">
                      <button
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          steerPointersRef.current.set(e.pointerId, -1);
                          syncSteerFromMap();
                        }}
                        onPointerUp={(e) => {
                          steerPointersRef.current.delete(e.pointerId);
                          syncSteerFromMap();
                        }}
                        onPointerCancel={(e) => {
                          steerPointersRef.current.delete(e.pointerId);
                          syncSteerFromMap();
                        }}
                        className={`touch-pad min-w-[64px] min-h-[58px] px-4 rounded-xl border-2 font-display font-bold text-base shadow-xl ${
                          activeSteerDir === -1
                            ? 'border-sky-300 bg-sky-500 text-slate-950'
                            : 'border-slate-600/85 bg-[#090f1a]/88 text-sky-200'
                        }`}
                        aria-label="Steer Left"
                      >
                        ◀ L
                      </button>
                      <button
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          steerPointersRef.current.set(e.pointerId, 1);
                          syncSteerFromMap();
                        }}
                        onPointerUp={(e) => {
                          steerPointersRef.current.delete(e.pointerId);
                          syncSteerFromMap();
                        }}
                        onPointerCancel={(e) => {
                          steerPointersRef.current.delete(e.pointerId);
                          syncSteerFromMap();
                        }}
                        className={`touch-pad min-w-[64px] min-h-[58px] px-4 rounded-xl border-2 font-display font-bold text-base shadow-xl ${
                          activeSteerDir === 1
                            ? 'border-sky-300 bg-sky-500 text-slate-950'
                            : 'border-slate-600/85 bg-[#090f1a]/88 text-sky-200'
                        }`}
                        aria-label="Steer Right"
                      >
                        R ▶
                      </button>
                    </div>
                  ) : (
                    <div
                      ref={stickBaseRef}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        stickPointerIdRef.current = e.pointerId;
                        updateStickFromClient(e.clientX, e.clientY);
                      }}
                      onPointerMove={(e) => {
                        if (stickPointerIdRef.current === e.pointerId) {
                          updateStickFromClient(e.clientX, e.clientY);
                        }
                      }}
                      onPointerUp={(e) => {
                        if (stickPointerIdRef.current === e.pointerId) resetStick();
                      }}
                      onPointerCancel={resetStick}
                      className="touch-pad relative w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 border-sky-500/70 bg-[#090f1a]/85 flex items-center justify-center shadow-xl"
                    >
                      <div
                        className="w-11 h-11 rounded-full bg-sky-400/90 border-2 border-white shadow-lg"
                        style={{ transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)` }}
                      />
                    </div>
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      const next = !sprintToggle;
                      setSprintToggle(next);
                      touchInputRef.current.sprint = next;
                    }}
                    className={`touch-pad min-h-[36px] px-3 py-1 rounded-lg border text-[11px] font-bold shadow ${
                      sprintToggle
                        ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                        : 'bg-[#090f1a]/88 border-slate-600 text-slate-200'
                    }`}
                  >
                    {sprintToggle ? 'SPRINT: ON' : 'SPRINT: OFF'}
                  </button>

                  <div
                    ref={stickBaseRef}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      stickPointerIdRef.current = e.pointerId;
                      updateStickFromClient(e.clientX, e.clientY);
                    }}
                    onPointerMove={(e) => {
                      if (stickPointerIdRef.current === e.pointerId) {
                        updateStickFromClient(e.clientX, e.clientY);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (stickPointerIdRef.current === e.pointerId) resetStick();
                    }}
                    onPointerCancel={resetStick}
                    className="touch-pad relative w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 border-slate-600/80 bg-[#090f1a]/82 flex items-center justify-center shadow-xl"
                  >
                    <div
                      className="w-11 h-11 rounded-full bg-emerald-400/85 border-2 border-white shadow-lg"
                      style={{
                        transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
                      }}
                    />
                  </div>
                </>
              )}
            </div>

            {/* RIGHT TOUCH CLUSTER: VEHICLE PEDALS OR ON-FOOT DOOR/COMBAT/INTERACT */}
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              {progress.isDriving ? (
                <div className="flex flex-col items-end gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={onToggleDrivingCamera}
                      className="touch-pad min-h-[40px] px-2.5 rounded-lg bg-[#090f1a]/90 border border-slate-600 text-sky-300 font-bold text-[11px] shadow"
                    >
                      CAM
                    </button>
                    <button
                      onClick={() => {
                        touchInputRef.current.headlightToggleRequested = true;
                      }}
                      className={`touch-pad min-h-[40px] px-2.5 rounded-lg border font-bold text-[11px] shadow ${
                        vehicleTelemetry.headlightsOn
                          ? 'bg-amber-400/25 border-amber-400 text-amber-200'
                          : 'bg-[#090f1a]/90 border-slate-600 text-slate-200'
                      }`}
                    >
                      LIGHTS
                    </button>
                    <button
                      onClick={() => {
                        touchInputRef.current.hornRequested = true;
                      }}
                      className="touch-pad min-h-[40px] px-2.5 rounded-lg bg-[#090f1a]/90 border border-slate-600 text-cyan-300 font-bold text-[11px] shadow"
                    >
                      HORN
                    </button>
                    <button
                      onClick={() => {
                        touchInputRef.current.vehicleToggleRequested = true;
                      }}
                      className="touch-pad min-h-[40px] px-3 rounded-lg bg-rose-500 text-white font-bold text-[11px] shadow-lg"
                    >
                      EXIT
                    </button>
                  </div>

                  <div className="flex items-end gap-2">
                    <button
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        touchInputRef.current.handbrake = true;
                      }}
                      onPointerUp={() => {
                        touchInputRef.current.handbrake = false;
                      }}
                      onPointerCancel={() => {
                        touchInputRef.current.handbrake = false;
                      }}
                      className="touch-pad min-w-[56px] min-h-[52px] px-3 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs shadow-lg"
                    >
                      BRAKE
                    </button>
                    <button
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        pedalPointersRef.current.set(e.pointerId, 1);
                        syncPedalFromMap();
                      }}
                      onPointerUp={(e) => {
                        pedalPointersRef.current.delete(e.pointerId);
                        syncPedalFromMap();
                      }}
                      onPointerCancel={(e) => {
                        pedalPointersRef.current.delete(e.pointerId);
                        syncPedalFromMap();
                      }}
                      className={`touch-pad min-w-[56px] min-h-[56px] px-3 rounded-xl border-2 font-bold text-xs shadow-lg ${
                        activePedalDir === 1
                          ? 'bg-rose-500 border-rose-300 text-white'
                          : 'bg-[#090f1a]/90 border-rose-500/50 text-rose-200'
                      }`}
                    >
                      REV
                    </button>
                    <button
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        pedalPointersRef.current.set(e.pointerId, -1);
                        syncPedalFromMap();
                      }}
                      onPointerUp={(e) => {
                        pedalPointersRef.current.delete(e.pointerId);
                        syncPedalFromMap();
                      }}
                      onPointerCancel={(e) => {
                        pedalPointersRef.current.delete(e.pointerId);
                        syncPedalFromMap();
                      }}
                      className={`touch-pad min-w-[68px] min-h-[68px] px-4 rounded-xl border-2 font-display font-bold text-sm shadow-xl ${
                        activePedalDir === -1
                          ? 'bg-emerald-400 border-white text-slate-950'
                          : 'bg-emerald-500/90 border-emerald-300 text-slate-950'
                      }`}
                    >
                      GAS
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-end gap-2">
                  <div className="flex flex-wrap justify-end items-center gap-1.5 max-w-[240px] sm:max-w-none">
                    <button
                      onClick={() => {
                        touchInputRef.current.lockTargetRequested = true;
                      }}
                      className="touch-pad min-h-[40px] px-2.5 rounded-lg bg-slate-800/92 border border-amber-500/50 text-amber-300 font-bold text-[11px] shadow"
                    >
                      LOCK
                    </button>
                    <button
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        touchInputRef.current.blockHeld = true;
                      }}
                      onPointerUp={() => {
                        touchInputRef.current.blockHeld = false;
                      }}
                      onPointerCancel={() => {
                        touchInputRef.current.blockHeld = false;
                      }}
                      className="touch-pad min-h-[40px] px-2.5 rounded-lg bg-slate-800/92 border border-emerald-500/50 text-emerald-300 font-bold text-[11px] shadow"
                    >
                      BLOCK
                    </button>
                    <button
                      onClick={() => {
                        touchInputRef.current.punchRequested = true;
                      }}
                      className="touch-pad min-h-[40px] px-2.5 rounded-lg bg-slate-800/92 border border-slate-600 text-slate-100 font-bold text-[11px] shadow"
                    >
                      PUNCH
                    </button>
                    <button
                      onClick={() => {
                        touchInputRef.current.kickRequested = true;
                      }}
                      className="touch-pad min-h-[40px] px-2.5 rounded-lg bg-slate-800/92 border border-slate-600 text-slate-100 font-bold text-[11px] shadow"
                    >
                      KICK
                    </button>
                    <button
                      onClick={() => {
                        touchInputRef.current.dodgeRequested = true;
                      }}
                      className="touch-pad min-h-[40px] px-2.5 rounded-lg bg-slate-800/92 border border-slate-600 text-cyan-300 font-bold text-[11px] shadow"
                    >
                      DODGE
                    </button>
                  </div>
                  <div className="flex flex-wrap justify-end items-center gap-2">
                    {nearDoor && (
                      <button
                        onClick={() => {
                          audioEngine.playInteract();
                          touchInputRef.current.doorToggleRequested = true;
                        }}
                        className="touch-pad min-h-[46px] px-3.5 rounded-xl bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg"
                      >
                        {nearDoor.isOpen ? 'CLOSE DOOR' : 'OPEN DOOR'}
                      </button>
                    )}
                    {nearestInteractable && (
                      <button
                        onClick={() => {
                          touchInputRef.current.interactRequested = true;
                        }}
                        className="touch-pad min-h-[46px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs shadow-lg"
                      >
                        INTERACT
                      </button>
                    )}
                    {vehicleTelemetry.nearCar && (
                      <button
                        onClick={() => {
                          touchInputRef.current.vehicleToggleRequested = true;
                        }}
                        className="touch-pad min-h-[46px] px-3.5 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs shadow-lg"
                      >
                        DRIVE
                      </button>
                    )}
                    <button
                      onClick={() => {
                        touchInputRef.current.jumpRequested = true;
                      }}
                      className="touch-pad min-h-[48px] min-w-[60px] px-4 rounded-xl bg-slate-700 border border-slate-500 text-white font-bold text-xs shadow-lg"
                    >
                      JUMP
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* INTERACTIVE 3D NASHIK CITY GPS MAP (M) */}
      {showWorldMap && (
        <WorldMap3D
          progress={progress}
          onSetGpsTarget={onSetGpsTarget}
          onTravelToWorld={onTravelToWorld}
          onUpdateSpectrumBranch={onUpdateSpectrumBranch}
          onUpdateBcsAddress={onUpdateBcsAddress}
          onClose={onToggleMap}
        />
      )}

      {/* MISSION LOG OVERLAY (Tab) */}
      {showMissionLog && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-3xl rounded-xl border border-slate-700 bg-[#0b111c] p-6 space-y-4 shadow-2xl max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  10-Chapter Chronological Mission Tracker
                </h2>
                <p className="text-xs text-slate-400">
                  {progress.completedMissions.length} / {MISSIONS.length} Missions Complete across Nashik Open World
                </p>
              </div>
              <button onClick={onToggleMissions} className="px-3 py-1 rounded bg-slate-800 text-xs text-slate-300">
                Close (Tab)
              </button>
            </div>
            <div className="space-y-3">
              {MISSIONS.map((m) => {
                const done = progress.completedMissions.includes(m.id);
                const count = progress.missionProgress[m.id] ?? 0;
                return (
                  <div
                    key={m.id}
                    className={`rounded-lg border p-3.5 flex items-start justify-between gap-4 ${
                      done ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-slate-800 bg-slate-900/70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="text-xs text-slate-400">
                          Ch {m.chapterNumber} · W{m.worldId} · +{m.xpReward} XP · +{m.skillPointsReward} SP
                        </div>
                        <h4 className="font-display text-sm font-bold text-white">{m.title}</h4>
                        <p className="text-xs text-slate-300 mt-0.5">{m.storyDescription}</p>
                        <p className="text-xs text-emerald-300 mt-1">
                          Objective: {m.objective}
                          {m.targetCount ? ` (${Math.min(count, m.targetCount)}/${m.targetCount})` : ''}
                        </p>
                      </div>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${done ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {done ? 'Completed' : 'Active'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MENU */}
      {isPaused && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#0b111c] p-6 space-y-3 shadow-2xl text-center">
            <h2 className="font-display text-2xl font-bold text-white">Game Paused</h2>
            <p className="text-xs text-slate-400">
              {worldCfg.name} · Level {progress.level} · {Math.round(progress.stats.distanceDriven)}m Driven
            </p>
            <div className="pt-2 space-y-2">
              <button
                onClick={onTogglePause}
                className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm"
              >
                Resume Game
              </button>
              <button
                onClick={onToggleFullscreen}
                className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm"
              >
                {isFullscreen ? 'Exit Fullscreen Mode' : 'Enter Fullscreen Mode'}
              </button>
              <button
                onClick={() => onOpenMenuModal('save_load')}
                className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm"
              >
                Save / Load Slots
              </button>
              <button
                onClick={() => onOpenMenuModal('profile')}
                className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm"
              >
                Player Profile &amp; Customization
              </button>
              <button
                onClick={() => onOpenMenuModal('settings')}
                className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm"
              >
                Settings &amp; Graphics Tier
              </button>
              <button
                onClick={() => {
                  touchInputRef.current.unstuckRequested = true;
                  onTogglePause();
                }}
                className="w-full py-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-sm font-medium"
              >
                Snap Player / Car to Nearest Road (U)
              </button>
              <button
                onClick={onReturnToMainMenu}
                className="w-full py-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-sm font-medium"
              >
                Return to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
