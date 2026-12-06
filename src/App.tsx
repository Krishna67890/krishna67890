import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ACHIEVEMENTS,
  BOSS_ENCOUNTERS,
  MISSIONS,
  PROJECTS,
  PUZZLES,
  SKILL_TREE,
  WORLDS,
  calculateLevelFromXp,
  getCityInteractables,
  getWorldConfig,
} from './data/krishnaData';
import { audioEngine } from './game/audioEngine';
import {
  CITY_SERVICES,
  CITY_ZONE_REGIONS,
  FRIEND_HOUSES,
  getAllInstitutionAnchors,
  getCityZoneAt,
  getFuelStationLocations,
  getInstitutionAnchor,
  GODAVARI_RIVER_WIDTH,
  GODAVARI_RIVER_Z,
  VILLAGE_LANDMARKS,
} from './game/nashikCityCoords';
import { computeCityGpsRoute, getNashikRoadNetwork } from './game/roadNetwork';
import {
  createInitialProgress,
  ensureWorldUnlocked,
  getLatestSave,
  loadGameFromSlot,
  loadSettings,
  resetAllProgress,
  saveGameToSlot,
  saveSettings,
} from './game/saveManager';
import { ArcadeMiniGameModal } from './components/ArcadeMiniGames';
import { ChapterCompleteInfo, CinematicsOverlay } from './components/CinematicsOverlay';
import { GameCanvas3D, TouchInputState } from './components/GameCanvas3D';
import { GameHud, VehicleHudTelemetry } from './components/GameHud';
import {
  BossEncounterModal,
  CodingPuzzleModal,
  GarageModal,
  NpcDialogueModal,
  ProjectTerminalModal,
} from './components/GameplayEncounters';
import { VEHICLE_SPECS } from './game/vehicleCatalog';
import { MainMenuAndModals } from './components/MainMenuAndModals';
import { WorldMap3D } from './components/WorldMap3D';
import {
  BossEncounterDef,
  CombatTargetTelemetry,
  DrivingCameraMode,
  GameProgressState,
  GameSettings,
  MenuModalTab,
  NpcDialogueChoice,
  NpcDialogueNode,
  ProjectItem,
  PuzzleQuestion,
  ScreenMode,
  SpectrumBranchId,
  VehicleCategory,
  WantedLevel,
  WorldId,
  WorldInteractable,
} from './types/game';

export function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [progress, setProgress] = useState<GameProgressState>(() => {
    const latest = getLatestSave();
    return latest ?? createInitialProgress(1);
  });
  const [hasSave, setHasSave] = useState<boolean>(() => Boolean(getLatestSave()));
  const [screenMode, setScreenMode] = useState<ScreenMode>('intro_cinematic');
  const [transitionTargetWorld, setTransitionTargetWorld] = useState<WorldId>(1);
  const [menuModal, setMenuModal] = useState<MenuModalTab>(null);

  const [showWorldMap, setShowWorldMap] = useState(false);
  const [showMissionLog, setShowMissionLog] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [nearestInteractable, setNearestInteractable] = useState<WorldInteractable | null>(null);
  const [nearDoor, setNearDoor] = useState<{ id: string; label: string; isOpen: boolean } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [drivingCameraMode, setDrivingCameraMode] = useState<DrivingCameraMode>('chase');
  const [currentCampusId, setCurrentCampusId] = useState<WorldId | null>(progress.currentWorld);
  const [gpsDistanceUnits, setGpsDistanceUnits] = useState<number>(0);
  const [teleportNonce, setTeleportNonce] = useState(0);
  const [refuelNonce, setRefuelNonce] = useState(0);
  const [garageSpawnNonce, setGarageSpawnNonce] = useState(0);
  const [vehicleTelemetry, setVehicleTelemetry] = useState<VehicleHudTelemetry>({
    speedKmh: 0,
    gear: 'N',
    fuel: progress.carFuel,
    headlightsOn: false,
    nearCar: true,
    vehicleHp: 100,
    indicator: 0,
  });
  const [combatTarget, setCombatTarget] = useState<CombatTargetTelemetry | null>(null);

  const [activeDialogue, setActiveDialogue] = useState<{
    nodes: NpcDialogueNode[];
    missionId?: string;
  } | null>(null);
  const [activePuzzle, setActivePuzzle] = useState<{
    puzzle: PuzzleQuestion;
    missionId?: string;
  } | null>(null);
  const [activeBoss, setActiveBoss] = useState<BossEncounterDef | null>(null);
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);
  const [activeGarage, setActiveGarage] = useState<{ name: string; subtitle: string } | null>(null);
  const [activeArcadeGame, setActiveArcadeGame] = useState<
    '2048' | 'tictactoe' | 'pong' | 'sudoku' | 'blockbuilder' | null
  >(null);
  const [completedChapter, setCompletedChapter] = useState<ChapterCompleteInfo | null>(null);
  const [pendingChapter, setPendingChapter] = useState<ChapterCompleteInfo | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(document.fullscreenElement));

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const lastCampusToastRef = useRef<WorldId | null>(progress.currentWorld);

  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const touchInputRef = useRef<TouchInputState>({
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    sprint: false,
    handbrake: false,
    jumpRequested: false,
    interactRequested: false,
    vehicleToggleRequested: false,
    hornRequested: false,
    headlightToggleRequested: false,
    cameraToggleRequested: false,
    punchRequested: false,
    kickRequested: false,
    blockHeld: false,
    dodgeRequested: false,
    lockTargetRequested: false,
    doorToggleRequested: false,
  });

  useEffect(() => {
    audioEngine.updateSettings(settings);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (screenMode === 'playing') {
      const cfg = getWorldConfig(currentCampusId ?? progress.currentWorld);
      audioEngine.startAmbient(cfg.ambientMusicMode);
    } else if (screenMode === 'main_menu') {
      audioEngine.stopAmbient();
    }
  }, [screenMode, currentCampusId, progress.currentWorld]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && screenMode === 'playing') {
        setIsPaused(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [screenMode]);

  useEffect(() => {
    if (
      pendingChapter &&
      screenMode === 'playing' &&
      !activeDialogue &&
      !activePuzzle &&
      !activeBoss &&
      !activeProject &&
      !activeGarage &&
      !activeArcadeGame
    ) {
      setCompletedChapter(pendingChapter);
      setPendingChapter(null);
      setScreenMode('chapter_complete');
    }
  }, [
    pendingChapter,
    screenMode,
    activeDialogue,
    activePuzzle,
    activeBoss,
    activeProject,
    activeGarage,
    activeArcadeGame,
  ]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const persistProgress = useCallback((updater: (prev: GameProgressState) => GameProgressState) => {
    setProgress((prev) => {
      const next = updater(prev);
      const saved = saveGameToSlot(next);
      progressRef.current = saved;
      setHasSave(true);
      return saved;
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    } else {
      document.documentElement.requestFullscreen().catch(() => {
        showToast('Fullscreen is blocked by the browser or preview frame.');
      });
    }
  }, [showToast]);

  const awardMissionCompletion = useCallback(
    (missionId: string) => {
      const m = MISSIONS.find((x) => x.id === missionId);
      if (!m) return;
      if (progressRef.current.completedMissions.includes(missionId)) return;

      const updatedCompletedSet = new Set([...progressRef.current.completedMissions, missionId]);

      persistProgress((prev) => {
        if (prev.completedMissions.includes(missionId)) return prev;
        const nextXp = prev.xp + m.xpReward;
        const nextAchievements =
          m.achievementId && !prev.unlockedAchievements.includes(m.achievementId)
            ? [...prev.unlockedAchievements, m.achievementId]
            : prev.unlockedAchievements;

        const skillGrants = m.unlockSkillIds ?? [];
        const mergedSkills = Array.from(new Set([...prev.unlockedSkills, ...skillGrants]));

        let nextState: GameProgressState = {
          ...prev,
          xp: nextXp,
          level: calculateLevelFromXp(nextXp),
          skillPoints: prev.skillPoints + m.skillPointsReward,
          completedMissions: [...prev.completedMissions, missionId],
          unlockedAchievements: nextAchievements,
          unlockedSkills: mergedSkills,
        };

        if (missionId === 'w1_holy_flower_memories') {
          nextState = ensureWorldUnlocked(nextState, 2);
          nextState.activeGpsTargetId = 2;
        }
        if (missionId === 'w2_math_boss') {
          nextState = ensureWorldUnlocked(nextState, 3);
          nextState.activeGpsTargetId = 3;
        }
        if (missionId === 'w3_spectrum_study') {
          nextState = ensureWorldUnlocked(nextState, 4);
          nextState.activeGpsTargetId = 4;
        }
        if (missionId === 'w4_cet_boss') {
          nextState = ensureWorldUnlocked(nextState, 5);
          nextState.activeGpsTargetId = 5;
        }
        if (missionId === 'w5_vivaan_pivot') {
          nextState = ensureWorldUnlocked(nextState, 6);
          nextState.activeGpsTargetId = 6;
        }

        return nextState;
      });

      audioEngine.playMissionComplete();
      const skillBonusMsg = m.unlockSkillIds?.length ? ` · +${m.unlockSkillIds.length} Skills` : '';
      showToast(`Mission Complete: ${m.title} (+${m.xpReward} XP, +${m.skillPointsReward} SP${skillBonusMsg})`);

      if (m.chapterNumber < 10) {
        const chapterMissions = MISSIONS.filter((cm) => cm.chapterNumber === m.chapterNumber);
        const allDone = chapterMissions.every((cm) => updatedCompletedSet.has(cm.id));
        if (allDone) {
          setPendingChapter({
            chapterNumber: m.chapterNumber,
            title: m.chapterTitle,
            summary: m.storyDescription,
            nextHint: m.unlocksText,
          });
        }
      }
    },
    [persistProgress, showToast]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screenMode !== 'playing') return;
      const modalOpen = Boolean(
        activeDialogue || activePuzzle || activeBoss || activeProject || activeGarage || activeArcadeGame || menuModal
      );
      if (modalOpen) {
        if (e.code === 'Escape') {
          setActiveDialogue(null);
          setActivePuzzle(null);
          setActiveBoss(null);
          setActiveProject(null);
          setActiveGarage(null);
          setActiveArcadeGame(null);
          setMenuModal(null);
        }
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        setShowWorldMap((v) => !v);
        setShowMissionLog(false);
      } else if (e.code === 'Tab') {
        e.preventDefault();
        setShowMissionLog((v) => !v);
        setShowWorldMap(false);
      } else if (e.code === 'Escape' && !e.repeat) {
        if (showWorldMap) setShowWorldMap(false);
        else if (showMissionLog) setShowMissionLog(false);
        else setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screenMode,
    activeDialogue,
    activePuzzle,
    activeBoss,
    activeProject,
    activeGarage,
    activeArcadeGame,
    menuModal,
    showWorldMap,
    showMissionLog,
  ]);

  const travelToWorld = useCallback(
    (worldId: WorldId) => {
      const anchor = getInstitutionAnchor(worldId, progressRef.current.editableConfig.spectrumBranchId);
      setShowWorldMap(false);
      setShowMissionLog(false);
      setIsPaused(false);
      setMenuModal(null);
      setNearestInteractable(null);
      setTransitionTargetWorld(worldId);
      setCurrentCampusId(worldId);
      lastCampusToastRef.current = worldId;
      persistProgress((prev) => ({
        ...ensureWorldUnlocked(prev, worldId),
        currentWorld: worldId,
        activeGpsTargetId: worldId,
        discoveredWorlds: prev.discoveredWorlds.includes(worldId)
          ? prev.discoveredWorlds
          : [...prev.discoveredWorlds, worldId],
        isDriving: false,
        playerPosition: [...anchor.spawnOnFoot],
        playerYaw: Math.PI,
        carPosition: [...anchor.parkingSpot],
        carYaw: -Math.PI / 2,
      }));
      setTeleportNonce((n) => n + 1);
      setScreenMode('world_transition');
    },
    [persistProgress]
  );

  const handleSetGpsTarget = useCallback(
    (worldId: WorldId) => {
      const cfg = getWorldConfig(worldId);
      persistProgress((prev) => ({
        ...prev,
        activeGpsTargetId: worldId,
      }));
      showToast(`GPS Route Set: ${cfg.name}. Follow the cyan highway line!`);
    },
    [persistProgress, showToast]
  );

  const handleUpdateSpectrumBranch = useCallback(
    (branchId: SpectrumBranchId, customAddress: string) => {
      persistProgress((prev) => ({
        ...prev,
        editableConfig: {
          ...prev.editableConfig,
          spectrumBranchId: branchId,
          spectrumCustomAddress: customAddress,
        },
      }));
    },
    [persistProgress]
  );

  const handleUpdateBcsAddress = useCallback(
    (address: string) => {
      persistProgress((prev) => ({
        ...prev,
        editableConfig: {
          ...prev.editableConfig,
          bcsCollegeNameAndAddress: address,
        },
      }));
    },
    [persistProgress]
  );

  const handleCityLocationUpdate = useCallback(
    (campusId: WorldId | null, distUnits: number) => {
      setCurrentCampusId(campusId);
      setGpsDistanceUnits(distUnits);
      if (campusId !== null && campusId !== lastCampusToastRef.current) {
        lastCampusToastRef.current = campusId;
        const cfg = getWorldConfig(campusId);
        showToast(`Arrived at ${cfg.name}`);
        persistProgress((prev) => {
          const nextDiscovered = prev.discoveredWorlds.includes(campusId)
            ? prev.discoveredWorlds
            : [...prev.discoveredWorlds, campusId];
          const nextUnlocked = prev.unlockedWorlds.includes(campusId)
            ? prev.unlockedWorlds
            : [...prev.unlockedWorlds, campusId];
          return {
            ...prev,
            currentWorld: campusId,
            discoveredWorlds: nextDiscovered,
            unlockedWorlds: nextUnlocked,
          };
        });
      } else if (campusId === null) {
        lastCampusToastRef.current = null;
      }
    },
    [persistProgress, showToast]
  );

  const handleToggleDrive = useCallback(
    (
      entering: boolean,
      px: number,
      py: number,
      pz: number,
      pyaw: number,
      cx: number,
      cy: number,
      cz: number,
      cyaw: number
    ) => {
      persistProgress((prev) => ({
        ...prev,
        isDriving: entering,
        playerPosition: [px, py, pz],
        playerYaw: pyaw,
        carPosition: [cx, cy, cz],
        carYaw: cyaw,
      }));
      if (entering) {
        showToast('Entered Car (MH 15 KR 2026) · [C] Switch Camera · [M] City GPS');
      } else {
        setDrivingCameraMode('chase');
        showToast('Car Parked · Exploring on Foot');
      }
    },
    [persistProgress, showToast]
  );

  const handleDialogueAction = useCallback(
    (actionId: NonNullable<NpcDialogueChoice['actionId']>) => {
      if (actionId === 'heal_full') {
        audioEngine.playCollectible();
        persistProgress((prev) => ({
          ...prev,
          health: prev.maxHealth,
          stamina: 100,
        }));
        showToast('Health & Stamina restored to 100%!');
      } else if (actionId === 'pay_fine') {
        if (progressRef.current.wantedLevel === 0) {
          showToast('No active citations on your record.');
          return;
        }
        if (progressRef.current.credits < 200) {
          showToast('Need ₹200 Credits to settle traffic citation (earn XP/explore or evade patrol).');
          return;
        }
        audioEngine.playCollectible();
        persistProgress((prev) => ({
          ...prev,
          credits: Math.max(0, prev.credits - 200),
          wantedLevel: 0,
        }));
        showToast('₹200 Fine Settled — Wanted Level Cleared!');
      } else if (actionId === 'buy_snack') {
        if (progressRef.current.credits < 80) {
          showToast('Need ₹80 Credits for Misal & Cold Coffee.');
          return;
        }
        audioEngine.playCollectible();
        persistProgress((prev) => ({
          ...prev,
          credits: Math.max(0, prev.credits - 80),
          health: Math.min(prev.maxHealth, prev.health + 45),
          stamina: 100,
        }));
        showToast('Enjoyed Misal & Coffee (-₹80 · +45 HP, 100% Stamina)');
      } else if (actionId === 'refuel_car') {
        audioEngine.playCollectible();
        persistProgress((prev) => ({ ...prev, carFuel: 100 }));
        setRefuelNonce((n) => n + 1);
        showToast('Tank & EV Battery Charged to 100%!');
      } else if (actionId === 'sparring_start') {
        showToast('Sparring Pad Active! Use J (Punch), K (Kick), B (Block), Q (Dodge).');
      } else if (
        actionId === 'ride_bus_w1' ||
        actionId === 'ride_bus_w2' ||
        actionId === 'ride_bus_w4' ||
        actionId === 'ride_bus_w6'
      ) {
        const targetMap: Record<string, WorldId> = {
          ride_bus_w1: 1,
          ride_bus_w2: 2,
          ride_bus_w4: 4,
          ride_bus_w6: 6,
        };
        const wid = targetMap[actionId];
        if (progressRef.current.credits < 25) {
          showToast('Need ₹25 Credits for Citilinc Express Bus fare.');
          return;
        }
        persistProgress((prev) => ({ ...prev, credits: Math.max(0, prev.credits - 25) }));
        setActiveDialogue(null);
        travelToWorld(wid);
        showToast(`Citilinc Express Bus arrived (-₹25 Credits)`);
      }
    },
    [persistProgress, showToast, travelToWorld]
  );

  const handleInteract = useCallback(
    (item: WorldInteractable) => {
      if (item.kind === 'fuel_station') {
        audioEngine.playCollectible();
        persistProgress((prev) => ({ ...prev, carFuel: 100 }));
        setRefuelNonce((n) => n + 1);
        showToast('Fuel Tank & EV Battery Charged to 100%!');
        return;
      }

      if (item.kind === 'garage') {
        setActiveGarage({ name: item.label, subtitle: item.subtitle });
        return;
      }

      if (item.kind === 'friend_house' && item.friendHouseId) {
        const alreadyVisited = progressRef.current.visitedFriendHouses.includes(item.friendHouseId);
        if (!alreadyVisited) {
          audioEngine.playCollectible();
          persistProgress((prev) => ({
            ...prev,
            visitedFriendHouses: prev.visitedFriendHouses.includes(item.friendHouseId!)
              ? prev.visitedFriendHouses
              : [...prev.visitedFriendHouses, item.friendHouseId!],
            xp: prev.xp + 50,
            level: calculateLevelFromXp(prev.xp + 50),
            credits: prev.credits + 100,
          }));
          showToast(`Visited ${item.label} (+50 XP, +₹100 Credits)`);
        }
        if (item.npcDialogue) {
          setActiveDialogue({ nodes: item.npcDialogue, missionId: item.missionId });
        }
        return;
      }

      if (
        (item.kind === 'npc' ||
          item.kind === 'signage' ||
          item.kind === 'hospital' ||
          item.kind === 'police_station' ||
          item.kind === 'bus_stop' ||
          item.kind === 'shop' ||
          item.kind === 'combat_pad') &&
        item.npcDialogue
      ) {
        setActiveDialogue({ nodes: item.npcDialogue, missionId: item.missionId });
        return;
      }

      if (item.kind === 'memory') {
        audioEngine.playCollectible();
        const prevCount = progressRef.current.missionProgress[item.missionId ?? ''] ?? 0;
        const alreadyCollected = progressRef.current.collectedMemories.includes(item.id);
        if (!alreadyCollected) {
          persistProgress((prev) => {
            if (prev.collectedMemories.includes(item.id)) return prev;
            const nextMemories = [...prev.collectedMemories, item.id];
            const nextProg = { ...prev.missionProgress };
            if (item.missionId) {
              nextProg[item.missionId] = (nextProg[item.missionId] ?? 0) + 1;
            }
            return {
              ...prev,
              xp: prev.xp + 40,
              level: calculateLevelFromXp(prev.xp + 40),
              collectedMemories: nextMemories,
              missionProgress: nextProg,
              stats: { ...prev.stats, memoriesCollected: prev.stats.memoriesCollected + 1 },
            };
          });
          showToast(`Collected: ${item.memoryTitle ?? item.label} (+40 XP)`);

          if (item.missionId) {
            const m = MISSIONS.find((x) => x.id === item.missionId);
            if (m?.targetCount && prevCount + 1 >= m.targetCount) {
              awardMissionCompletion(m.id);
            }
          }
        }
        return;
      }

      if (item.kind === 'medal' && item.achievementId) {
        audioEngine.playAchievement();
        const ach = ACHIEVEMENTS.find((a) => a.id === item.achievementId);
        const alreadyEarned = progressRef.current.unlockedAchievements.includes(item.achievementId);
        const prevCount = progressRef.current.missionProgress[item.missionId ?? ''] ?? 0;
        if (!alreadyEarned) {
          persistProgress((prev) => {
            if (prev.unlockedAchievements.includes(item.achievementId!)) return prev;
            const bonus = ach?.xpBonus ?? 150;
            const nextProg = { ...prev.missionProgress };
            if (item.missionId) {
              nextProg[item.missionId] = (nextProg[item.missionId] ?? 0) + 1;
            }
            return {
              ...prev,
              xp: prev.xp + bonus,
              level: calculateLevelFromXp(prev.xp + bonus),
              unlockedAchievements: [...prev.unlockedAchievements, item.achievementId!],
              missionProgress: nextProg,
            };
          });
          showToast(`Medal Collected: ${ach?.title ?? item.label}`);
          if (item.missionId) {
            const m = MISSIONS.find((x) => x.id === item.missionId);
            if (m?.targetCount && prevCount + 1 >= m.targetCount) {
              awardMissionCompletion(m.id);
            }
          }
        }
        return;
      }

      if (item.kind === 'puzzle' && item.puzzleId) {
        const puzzle = PUZZLES[item.puzzleId];
        if (puzzle) setActivePuzzle({ puzzle, missionId: item.missionId });
        return;
      }

      if (item.kind === 'boss' && item.bossId) {
        const boss = BOSS_ENCOUNTERS[item.bossId];
        if (boss) setActiveBoss(boss);
        return;
      }

      if (item.kind === 'arcade' && item.playableGameId) {
        setActiveArcadeGame(item.playableGameId);
        return;
      }

      if (item.kind === 'builder_zone') {
        setActiveArcadeGame('blockbuilder');
        return;
      }

      if (item.kind === 'terminal') {
        if (item.projectId) {
          const proj = PROJECTS.find((p) => p.id === item.projectId);
          if (proj) {
            setActiveProject(proj);
            const alreadyInspected = progressRef.current.inspectedProjects.includes(proj.id);
            const prevCount = progressRef.current.missionProgress[item.missionId ?? ''] ?? 0;
            if (!alreadyInspected) {
              persistProgress((prev) => {
                const nextInspected = [...prev.inspectedProjects, proj.id];
                const nextProg = { ...prev.missionProgress };
                if (item.missionId) {
                  nextProg[item.missionId] = (nextProg[item.missionId] ?? 0) + 1;
                }
                return {
                  ...prev,
                  xp: prev.xp + 30,
                  level: calculateLevelFromXp(prev.xp + 30),
                  inspectedProjects: nextInspected,
                  missionProgress: nextProg,
                  stats: { ...prev.stats, terminalsInspected: prev.stats.terminalsInspected + 1 },
                };
              });
              if (item.missionId) {
                const m = MISSIONS.find((x) => x.id === item.missionId);
                if (m?.targetCount && prevCount + 1 >= m.targetCount) {
                  awardMissionCompletion(m.id);
                } else if (m && !m.targetCount) {
                  awardMissionCompletion(m.id);
                }
              }
            } else if (item.missionId) {
              const m = MISSIONS.find((x) => x.id === item.missionId);
              if (m && !m.targetCount && !progressRef.current.completedMissions.includes(m.id)) {
                awardMissionCompletion(m.id);
              }
            }
          }
        }
      }
    },
    [persistProgress, awardMissionCompletion, showToast]
  );

  // Live Nashik City & Village GPS Radar Minimap (player-centered with text place tags)
  const drawMinimap = useCallback(
    (px: number, pz: number, pyaw: number, cx: number, cz: number, cyaw: number) => {
      const canvas = minimapCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      const focusX = progressRef.current.isDriving ? cx : px;
      const focusZ = progressRef.current.isDriving ? cz : pz;
      const scale = progressRef.current.isDriving ? 0.16 : 0.42;

      ctx.fillStyle = '#070b10';
      ctx.fillRect(0, 0, w, h);

      const toScreen = (wx: number, wz: number): [number, number] => [
        w / 2 + (wx - focusX) * scale,
        h / 2 + (wz - focusZ) * scale,
      ];

      // Urban vs Rural Village soft zone tinting on radar
      for (const zr of CITY_ZONE_REGIONS) {
        const [zx, zy] = toScreen(zr.x, zr.z);
        const rxPx = zr.rx * scale;
        const rzPx = zr.rz * scale;
        if (zx + rxPx < 0 || zx - rxPx > w || zy + rzPx < 0 || zy - rzPx > h) continue;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(zx, zy, rxPx, rzPx, 0, 0, Math.PI * 2);
        ctx.fillStyle = zr.kind === 'village' ? 'rgba(34, 197, 94, 0.12)' : 'rgba(56, 189, 248, 0.08)';
        ctx.fill();
        ctx.restore();
      }

      // Godavari river band
      const [, rz1] = toScreen(0, GODAVARI_RIVER_Z - GODAVARI_RIVER_WIDTH / 2);
      const [, rz2] = toScreen(0, GODAVARI_RIVER_Z + GODAVARI_RIVER_WIDTH / 2);
      ctx.fillStyle = 'rgba(14, 116, 144, 0.45)';
      ctx.fillRect(0, Math.min(rz1, rz2), w, Math.max(4, Math.abs(rz2 - rz1)));

      // Nashik highways
      const roads = getNashikRoadNetwork(progressRef.current.editableConfig.spectrumBranchId);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 2;
      for (const r of roads) {
        ctx.beginPath();
        r.points.forEach(([rx, rz], i) => {
          const [sx, sy] = toScreen(rx, rz);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
      }

      // Active GPS Route Line
      const gpsPts = computeCityGpsRoute(
        focusX,
        focusZ,
        progressRef.current.activeGpsTargetId,
        progressRef.current.editableConfig.spectrumBranchId
      );
      if (gpsPts.length >= 2) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        gpsPts.forEach(([gx, gz], i) => {
          const [sx, sy] = toScreen(gx, gz);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
      }

      const drawTag = (tx: number, ty: number, text: string, color: string) => {
        if (tx < 8 || tx > w - 18 || ty < 10 || ty > h - 10) return;
        ctx.font = '700 8px Inter, system-ui, sans-serif';
        ctx.fillStyle = 'rgba(7, 11, 16, 0.85)';
        const tw = ctx.measureText(text).width + 4;
        ctx.fillRect(tx + 4, ty - 6, tw, 9);
        ctx.fillStyle = color;
        ctx.fillText(text, tx + 6, ty + 1.5);
      };

      // Campus nodes
      const anchors = getAllInstitutionAnchors(progressRef.current.editableConfig.spectrumBranchId);
      WORLDS.forEach((wd) => {
        const a = anchors[wd.id];
        const [sx, sy] = toScreen(a.x, a.z);
        if (sx >= -8 && sx <= w + 8 && sy >= -8 && sy <= h + 8) {
          ctx.fillStyle = wd.accentColor;
          ctx.beginPath();
          ctx.arc(sx, sy, 4, 0, Math.PI * 2);
          ctx.fill();
          drawTag(sx, sy, `W${wd.id}`, wd.accentColor);
        }
      });

      // Friend Houses, Hospitals, Police Stations, Garages, Petrol Pumps & Villages on radar
      for (const fh of FRIEND_HOUSES) {
        const [fx, fy] = toScreen(fh.cityX, fh.cityZ);
        if (fx >= 0 && fx <= w && fy >= 0 && fy <= h) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(fx - 2, fy - 2, 4, 4);
        }
      }
      for (const hp of CITY_SERVICES.hospitals) {
        const [hx, hy] = toScreen(hp.x, hp.z);
        if (hx >= 0 && hx <= w && hy >= 0 && hy <= h) {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(hx - 2.5, hy - 2.5, 5, 5);
          drawTag(hx, hy, 'Hosp', '#fca5a5');
        }
      }
      for (const pl of CITY_SERVICES.policeStations) {
        const [px2, py2] = toScreen(pl.x, pl.z);
        if (px2 >= 0 && px2 <= w && py2 >= 0 && py2 <= h) {
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(px2 - 2.5, py2 - 2.5, 5, 5);
          drawTag(px2, py2, 'Police', '#93c5fd');
        }
      }
      for (const gr of CITY_SERVICES.garages) {
        const [gx2, gy2] = toScreen(gr.x, gr.z);
        if (gx2 >= 0 && gx2 <= w && gy2 >= 0 && gy2 <= h) {
          ctx.fillStyle = '#f97316';
          ctx.fillRect(gx2 - 2.5, gy2 - 2.5, 5, 5);
          drawTag(gx2, gy2, 'Gar', '#fdba74');
        }
      }
      for (const [fx, fz] of getFuelStationLocations(progressRef.current.editableConfig.spectrumBranchId)) {
        const [fx2, fy2] = toScreen(fx, fz);
        if (fx2 >= 0 && fx2 <= w && fy2 >= 0 && fy2 <= h) {
          ctx.fillStyle = '#06b6d4';
          ctx.fillRect(fx2 - 2.5, fy2 - 2.5, 5, 5);
          drawTag(fx2, fy2, 'Fuel', '#67e8f9');
        }
      }
      for (const vl of VILLAGE_LANDMARKS) {
        const [vx, vy] = toScreen(vl.x, vl.z);
        if (vx >= 0 && vx <= w && vy >= 0 && vy <= h) {
          ctx.fillStyle = '#84cc16';
          ctx.beginPath();
          ctx.arc(vx, vy, 3.2, 0, Math.PI * 2);
          ctx.fill();
          drawTag(vx, vy, 'Vil', '#bef264');
        }
      }

      // Nearby Interactables
      const items = getCityInteractables(progressRef.current.editableConfig.spectrumBranchId);
      for (const it of items) {
        if (it.kind === 'memory' && progressRef.current.collectedMemories.includes(it.id)) continue;
        if (it.kind === 'medal' && it.achievementId && progressRef.current.unlockedAchievements.includes(it.achievementId)) continue;
        const [ix, iy] = toScreen(it.position[0], it.position[2]);
        if (ix >= 0 && ix <= w && iy >= 0 && iy <= h) {
          ctx.fillStyle = it.color;
          ctx.beginPath();
          ctx.arc(ix, iy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Car marker
      const [carSX, carSY] = toScreen(cx, cz);
      if (carSX >= 0 && carSX <= w && carSY >= 0 && carSY <= h) {
        ctx.save();
        ctx.translate(carSX, carSY);
        ctx.rotate(-cyaw);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-3.5, -5.5, 7, 11);
        ctx.restore();
      }

      // Player marker
      if (!progressRef.current.isDriving) {
        const [pSX, pSY] = toScreen(px, pz);
        ctx.save();
        ctx.translate(pSX, pSY);
        ctx.rotate(-pyaw);
        ctx.fillStyle = '#00ff88';
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(4, 4);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Current City/Village zone badge strip at bottom of radar
      const curZone = getCityZoneAt(focusX, focusZ);
      if (curZone) {
        ctx.fillStyle = 'rgba(7, 11, 16, 0.88)';
        ctx.fillRect(0, h - 12, w, 12);
        ctx.font = '700 8px Inter, system-ui, sans-serif';
        ctx.fillStyle = curZone.kind === 'village' ? '#a3e635' : '#7dd3fc';
        ctx.textAlign = 'center';
        ctx.fillText(curZone.name.slice(0, 22), w / 2, h - 3);
      }
    },
    []
  );

  const handlePlayerMoveTick = useCallback(
    (
      px: number,
      py: number,
      pz: number,
      pyaw: number,
      cx: number,
      cy: number,
      cz: number,
      cyaw: number,
      distFootDelta: number,
      distCarDelta: number,
      fuel: number
    ) => {
      setProgress((prev) => {
        const updated: GameProgressState = {
          ...prev,
          playerPosition: [px, py, pz],
          playerYaw: pyaw,
          carPosition: [cx, cy, cz],
          carYaw: cyaw,
          carFuel: fuel,
          stats: {
            ...prev.stats,
            distanceWalked: prev.stats.distanceWalked + distFootDelta,
            distanceDriven: prev.stats.distanceDriven + distCarDelta,
            playTimeSeconds: prev.stats.playTimeSeconds + 2.2,
          },
        };
        saveGameToSlot(updated);
        return updated;
      });
    },
    []
  );

  const anyModalOpen =
    isPaused ||
    showWorldMap ||
    showMissionLog ||
    Boolean(menuModal) ||
    Boolean(activeDialogue) ||
    Boolean(activePuzzle) ||
    Boolean(activeBoss) ||
    Boolean(activeProject) ||
    Boolean(activeGarage) ||
    Boolean(activeArcadeGame);

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#070b10]">
      <GameCanvas3D
        worldId={progress.currentWorld}
        spectrumBranchId={progress.editableConfig.spectrumBranchId}
        activeGpsTargetId={progress.activeGpsTargetId}
        screenMode={screenMode}
        isPaused={anyModalOpen}
        initialPosition={progress.playerPosition}
        initialYaw={progress.playerYaw}
        carPosition={progress.carPosition}
        carYaw={progress.carYaw}
        carFuel={progress.carFuel}
        isDriving={progress.isDriving}
        activeVehicleCategory={progress.activeVehicleCategory}
        personalCarColor={progress.personalCarColor}
        health={progress.health}
        stamina={progress.stamina}
        wantedLevel={progress.wantedLevel}
        drivingCameraMode={drivingCameraMode}
        teleportNonce={teleportNonce}
        refuelNonce={refuelNonce}
        garageSpawnNonce={garageSpawnNonce}
        customization={progress.customization}
        settings={settings}
        collectedMemories={progress.collectedMemories}
        unlockedAchievements={progress.unlockedAchievements}
        builtBlocks={progress.builtBlockCoords}
        touchInputRef={touchInputRef}
        onNearestInteractableChange={setNearestInteractable}
        onNearestDoorChange={setNearDoor}
        onInteract={handleInteract}
        onToggleDrive={handleToggleDrive}
        onVehicleSwitched={(category: VehicleCategory, isStolen: boolean, vehicleLabel: string) => {
          persistProgress((prev) => ({
            ...prev,
            activeVehicleCategory: category,
          }));
          if (isStolen) {
            showToast(`Borrowed ${vehicleLabel} — Police Patrol alerted!`);
          } else {
            showToast(`Driving ${vehicleLabel}`);
          }
        }}
        onWantedChange={(lvl: WantedLevel) => {
          persistProgress((prev) => ({ ...prev, wantedLevel: lvl }));
        }}
        onHealthStaminaChange={(hp: number, stam: number) => {
          setProgress((prev) => ({ ...prev, health: hp, stamina: stam }));
        }}
        onFaintAtHospital={(hx: number, hz: number, hospName: string) => {
          setCombatTarget(null);
          persistProgress((prev) => ({
            ...prev,
            isDriving: false,
            activeVehicleCategory: 'personal_sedan',
            health: prev.maxHealth,
            stamina: 100,
            wantedLevel: 0,
            playerPosition: [hx, 0.05, hz],
          }));
          setTeleportNonce((n) => n + 1);
          showToast(`Safe Medical Recovery at ${hospName} (HP & Wanted Reset)`);
        }}
        onCombatTargetChange={setCombatTarget}
        onActionToast={showToast}
        onToggleDrivingCamera={() =>
          setDrivingCameraMode((m) => (m === 'chase' ? 'cockpit' : 'chase'))
        }
        onVehicleTelemetry={(speedKmh, gear, fuel, headlightsOn, nearCar, vehicleLabel, nearVehicleLabel, vehicleHp, indicator) =>
          setVehicleTelemetry({
            speedKmh,
            gear,
            fuel,
            headlightsOn,
            nearCar,
            vehicleLabel,
            nearVehicleLabel,
            vehicleHp,
            indicator,
          })
        }
        onCityLocationUpdate={handleCityLocationUpdate}
        onPlayerMoveTick={handlePlayerMoveTick}
        onMinimapUpdate={drawMinimap}
      />

      <CinematicsOverlay
        mode={screenMode}
        targetWorldId={transitionTargetWorld}
        customization={progress.customization}
        completedChapter={completedChapter}
        onFinishIntro={() => setScreenMode('main_menu')}
        onStartFromCharIntro={() => setScreenMode('playing')}
        onFinishTransition={() => setScreenMode('playing')}
        onContinueAfterChapter={() => {
          setCompletedChapter(null);
          setScreenMode('playing');
        }}
        onReturnToMenuFromFinal={() => setScreenMode('main_menu')}
      />

      {(screenMode === 'main_menu' || menuModal !== null) && (
        <MainMenuAndModals
          hasSave={hasSave}
          progress={progress}
          settings={settings}
          activeModal={menuModal}
          isInGameOverlay={screenMode !== 'main_menu'}
          isFullscreen={isFullscreen}
          onOpenModal={setMenuModal}
          onNewGame={() => {
            const fresh = saveGameToSlot(createInitialProgress(1));
            setProgress(fresh);
            setHasSave(true);
            setTeleportNonce((n) => n + 1);
            setPendingChapter(null);
            setCompletedChapter(null);
            setMenuModal(null);
            setScreenMode('character_intro');
          }}
          onContinue={() => {
            const latest = getLatestSave();
            if (latest) {
              setProgress(latest);
              setTeleportNonce((n) => n + 1);
            }
            setMenuModal(null);
            setScreenMode('playing');
          }}
          onSelectWorld={(wid) => {
            travelToWorld(wid);
          }}
          onUnlockSkill={(skillId) => {
            const node = SKILL_TREE.find((s) => s.id === skillId);
            if (!node) return;
            persistProgress((prev) => {
              if (prev.unlockedSkills.includes(skillId) || prev.skillPoints < node.cost) return prev;
              return {
                ...prev,
                skillPoints: prev.skillPoints - node.cost,
                unlockedSkills: [...prev.unlockedSkills, skillId],
                xp: prev.xp + 35,
                level: calculateLevelFromXp(prev.xp + 35),
              };
            });
            showToast(`Unlocked Skill: ${node.name}`);
          }}
          onUpdateProgress={(next) => {
            const saved = saveGameToSlot(next);
            setProgress(saved);
            setHasSave(true);
          }}
          onUpdateSettings={setSettings}
          onLoadSlot={(slotId) => {
            const loaded = loadGameFromSlot(slotId);
            if (loaded) {
              setProgress(loaded);
              setHasSave(true);
              setTeleportNonce((n) => n + 1);
              setIsPaused(false);
              setScreenMode('playing');
              showToast(`Loaded Save Slot ${slotId}`);
            }
          }}
          onResetAll={() => {
            resetAllProgress();
            const fresh = createInitialProgress(1);
            setProgress(fresh);
            setHasSave(false);
            setTeleportNonce((n) => n + 1);
            setIsPaused(false);
            setPendingChapter(null);
            setCompletedChapter(null);
            setScreenMode('main_menu');
            showToast('All saved progress reset.');
          }}
          onExitGame={() => {
            saveGameToSlot(progress);
            setIsPaused(false);
            setMenuModal(null);
            setScreenMode('main_menu');
          }}
          onPlayIntroCinematic={() => setScreenMode('intro_cinematic')}
          onToggleFullscreen={toggleFullscreen}
          onOpenWorldMap={() => {
            setMenuModal(null);
            setIsPaused(false);
            setShowWorldMap(true);
          }}
        />
      )}

      {screenMode !== 'playing' && showWorldMap && (
        <WorldMap3D
          progress={progress}
          onSetGpsTarget={handleSetGpsTarget}
          onTravelToWorld={travelToWorld}
          onUpdateSpectrumBranch={handleUpdateSpectrumBranch}
          onUpdateBcsAddress={handleUpdateBcsAddress}
          onClose={() => setShowWorldMap(false)}
        />
      )}

      {screenMode === 'playing' && (
        <GameHud
          progress={progress}
          currentCampusId={currentCampusId}
          gpsDistanceUnits={gpsDistanceUnits}
          vehicleTelemetry={vehicleTelemetry}
          combatTarget={combatTarget}
          drivingCameraMode={drivingCameraMode}
          nearestInteractable={nearestInteractable}
          nearDoor={nearDoor}
          toastMessage={toastMessage}
          showWorldMap={showWorldMap}
          showMissionLog={showMissionLog}
          isPaused={isPaused}
          showTouchControls={settings.showTouchControls}
          isFullscreen={isFullscreen}
          minimapCanvasRef={minimapCanvasRef}
          touchInputRef={touchInputRef}
          onInteractClick={handleInteract}
          onDoorToggle={() => {
            touchInputRef.current.doorToggleRequested = true;
          }}
          onToggleDriveButton={() => {
            touchInputRef.current.vehicleToggleRequested = true;
          }}
          onToggleDrivingCamera={() =>
            setDrivingCameraMode((m) => (m === 'chase' ? 'cockpit' : 'chase'))
          }
          onToggleMap={() => {
            setShowWorldMap((v) => !v);
            setShowMissionLog(false);
          }}
          onToggleMissions={() => {
            setShowMissionLog((v) => !v);
            setShowWorldMap(false);
          }}
          onTogglePause={() => setIsPaused((p) => !p)}
          onToggleFullscreen={toggleFullscreen}
          onOpenMenuModal={(tab) => {
            setIsPaused(false);
            setMenuModal(tab);
          }}
          onSetGpsTarget={handleSetGpsTarget}
          onTravelToWorld={travelToWorld}
          onUpdateSpectrumBranch={handleUpdateSpectrumBranch}
          onUpdateBcsAddress={handleUpdateBcsAddress}
          onReturnToMainMenu={() => {
            saveGameToSlot(progress);
            setIsPaused(false);
            setScreenMode('main_menu');
          }}
        />
      )}

      {activeDialogue && (
        <NpcDialogueModal
          nodes={activeDialogue.nodes}
          onCompleteMission={(mid) => awardMissionCompletion(mid)}
          onAction={handleDialogueAction}
          onClose={() => setActiveDialogue(null)}
        />
      )}

      {activePuzzle && (
        <CodingPuzzleModal
          puzzle={activePuzzle.puzzle}
          onSolved={() => {
            persistProgress((prev) => ({
              ...prev,
              stats: { ...prev.stats, puzzlesSolved: prev.stats.puzzlesSolved + 1 },
            }));
            if (activePuzzle.missionId) {
              awardMissionCompletion(activePuzzle.missionId);
            }
          }}
          onClose={() => setActivePuzzle(null)}
        />
      )}

      {activeBoss && (
        <BossEncounterModal
          boss={activeBoss}
          alreadyDefeated={progress.defeatedBosses.includes(activeBoss.id)}
          onVictory={() => {
            persistProgress((prev) => ({
              ...prev,
              defeatedBosses: prev.defeatedBosses.includes(activeBoss.id)
                ? prev.defeatedBosses
                : [...prev.defeatedBosses, activeBoss.id],
              stats: { ...prev.stats, bossesDefeated: prev.stats.bossesDefeated + 1 },
            }));
            awardMissionCompletion(activeBoss.missionId);
            if (activeBoss.id === 'boss_w6_final') {
              window.setTimeout(() => {
                setActiveBoss(null);
                setScreenMode('final_cinematic');
              }, 900);
            }
          }}
          onClose={() => setActiveBoss(null)}
        />
      )}

      {activeProject && (
        <ProjectTerminalModal project={activeProject} onClose={() => setActiveProject(null)} />
      )}

      {activeGarage && (
        <GarageModal
          garageName={activeGarage.name}
          garageSubtitle={activeGarage.subtitle}
          activeCategory={progress.activeVehicleCategory}
          paintColor={progress.personalCarColor}
          carFuel={vehicleTelemetry.fuel}
          vehicleHp={vehicleTelemetry.vehicleHp ?? 100}
          onRepairAndRefuel={() => {
            audioEngine.playCollectible();
            persistProgress((prev) => ({ ...prev, carFuel: 100 }));
            setRefuelNonce((n) => n + 1);
            showToast('Vehicle Repaired & Tank Refueled to 100%!');
          }}
          onSelectVehicleCategory={(cat) => {
            audioEngine.playInteract();
            persistProgress((prev) => ({
              ...prev,
              activeVehicleCategory: cat,
              carFuel: 100,
            }));
            setGarageSpawnNonce((n) => n + 1);
            showToast(`Garage Bay Prepared: ${VEHICLE_SPECS[cat].label}`);
          }}
          onSelectPaintColor={(hex) => {
            audioEngine.playUiClick();
            persistProgress((prev) => ({
              ...prev,
              personalCarColor: hex,
            }));
            showToast('Metallic Respray Applied!');
          }}
          onClose={() => setActiveGarage(null)}
        />
      )}

      {activeArcadeGame && (
        <ArcadeMiniGameModal
          gameId={activeArcadeGame}
          builtBlocks={progress.builtBlockCoords}
          onAddVoxelBlock={(x, y, z, color) => {
            const nextLen = progressRef.current.builtBlockCoords.length + 1;
            persistProgress((prev) => ({
              ...prev,
              builtBlockCoords: [...prev.builtBlockCoords, [x, y, z, color]],
              stats: { ...prev.stats, blocksBuilt: prev.stats.blocksBuilt + 1 },
            }));
            if (nextLen >= 5 && !progressRef.current.completedMissions.includes('w6_game_dev')) {
              awardMissionCompletion('w6_game_dev');
            }
          }}
          onRecordGamePlayed={() => {
            const prevPlayed = progressRef.current.stats.arcadeGamesPlayed;
            persistProgress((prev) => ({
              ...prev,
              stats: { ...prev.stats, arcadeGamesPlayed: prev.stats.arcadeGamesPlayed + 1 },
            }));
            if (prevPlayed + 1 >= 2 && !progressRef.current.completedMissions.includes('w6_game_dev')) {
              awardMissionCompletion('w6_game_dev');
            }
          }}
          onClose={() => setActiveArcadeGame(null)}
        />
      )}
    </div>
  );
}

export default App;
