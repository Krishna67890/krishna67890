export type WorldId = 1 | 2 | 3 | 4 | 5 | 6;

export type ScreenMode =
  | 'intro_cinematic'
  | 'main_menu'
  | 'character_intro'
  | 'playing'
  | 'world_transition'
  | 'chapter_complete'
  | 'final_cinematic';

export type MenuModalTab =
  | null
  | 'select_world'
  | 'profile'
  | 'achievements'
  | 'skills'
  | 'projects'
  | 'gallery'
  | 'about'
  | 'settings'
  | 'save_load';

export type SkillCategory = 'web' | 'android' | 'game' | 'ai' | 'cyber' | 'core';
export type SkillProficiency = 'learning' | 'exploring' | 'building' | 'experienced';

export type SpectrumBranchId = 'pending' | 'nashik_road' | 'gangapur_road' | 'canada_corner';
export type GraphicsQualityTier = 'low' | 'medium' | 'high' | 'ultra';
export type DrivingCameraMode = 'chase' | 'cockpit';
export type WeatherMode = 'auto' | 'clear' | 'cloudy' | 'rain';
export type WantedLevel = 0 | 1 | 2 | 3;

export type VehicleCategory =
  | 'personal_sedan'
  | 'hatchback'
  | 'suv'
  | 'sports'
  | 'scooter'
  | 'motorcycle'
  | 'auto'
  | 'bus'
  | 'police_car'
  | 'ambulance'
  | 'van';

export interface SpectrumBranchOption {
  id: SpectrumBranchId;
  name: string;
  address: string;
  lat: number;
  lon: number;
  verifiedNote: string;
}

export interface GeoLocationRef {
  lat: number;
  lon: number;
  address: string;
  verificationStatus: 'verified_osm' | 'branch_confirmation_needed' | 'layout_confirmation_needed';
  verificationNote: string;
}

export type RoadClass =
  | 'highway'
  | 'arterial'
  | 'secondary'
  | 'residential'
  | 'campus_access'
  | 'campus_internal'
  | 'service'
  | 'bridge';

export type TrafficSignalPhase = 'green_ns' | 'amber_ns' | 'green_ew' | 'amber_ew';

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  elevationY?: number;
  kind:
    | 'intersection'
    | 'roundabout'
    | 'bridge_end'
    | 'campus_frontage'
    | 'campus_gate'
    | 'campus_hub'
    | 'parking'
    | 'service'
    | 'residential'
    | 'waypoint';
  label?: string;
  worldId?: WorldId;
  signalControlled?: boolean;
}

export interface RoadEdge {
  id: string;
  name: string;
  from: string;
  to: string;
  width: number;
  lanes: number;
  speedLimit: number;
  roadClass: RoadClass;
  bidirectional: boolean;
  hasMedian?: boolean;
  hasSidewalk?: boolean;
  hasCrosswalkAtStart?: boolean;
  hasCrosswalkAtEnd?: boolean;
  hasSpeedBreaker?: boolean;
  isBridge?: boolean;
  isRoundaboutArc?: boolean;
}

export interface RoadNetworkGraph {
  nodes: Record<string, RoadNode>;
  edges: RoadEdge[];
  adjacency: Record<string, Array<{ edgeId: string; to: string; cost: number }>>;
}

export interface CombatTargetTelemetry {
  id: string;
  name: string;
  role: string;
  hp: number;
  maxHp: number;
  state: 'calm' | 'sparring' | 'guarding' | 'staggered' | 'recovering' | 'alert';
  isFriendly: boolean;
  distance: number;
}

export interface SkillNode {
  id: string;
  name: string;
  category: SkillCategory;
  proficiency: SkillProficiency;
  cost: number;
  prerequisiteIds: string[];
  description: string;
  projects?: string[];
  chapterUnlock?: number;
  unlockedByDefault?: boolean;
}

export type MissionType =
  | 'exploration'
  | 'education'
  | 'coding_puzzle'
  | 'project_discovery'
  | 'achievement_collection'
  | 'npc_conversation'
  | 'interactive_building'
  | 'boss_challenge'
  | 'story_decision';

export interface MissionDef {
  id: string;
  worldId: WorldId;
  chapterNumber: number;
  chapterTitle: string;
  chronologyOrder: number;
  title: string;
  type: MissionType;
  storyDescription: string;
  objective: string;
  xpReward: number;
  skillPointsReward: number;
  unlocksText: string;
  unlockSkillIds?: string[];
  targetCount?: number;
  achievementId?: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  category: 'ai' | 'game' | 'mobile' | 'web';
  description: string;
  techStack: string[];
  techStackVerified: boolean;
  status: string;
  url?: string;
  playableGameId?: '2048' | 'tictactoe' | 'pong' | 'sudoku' | 'blockbuilder';
  worldId: WorldId;
}

export interface AchievementDef {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  kind: 'verified_real' | 'gameplay';
  worldId: WorldId;
  xpBonus: number;
  medalColor: string;
}

export interface FutureGoalDef {
  id: string;
  title: string;
  description: string;
  horizon: string;
}

export interface PuzzleQuestion {
  id: string;
  prompt: string;
  codeSnippet?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface BossEncounterDef {
  id: string;
  worldId: WorldId;
  missionId: string;
  title: string;
  subtitle: string;
  introLine: string;
  themeColor: string;
  questions: PuzzleQuestion[];
}

export interface NpcDialogueChoice {
  label: string;
  nextNodeId?: string;
  completeMissionId?: string;
  actionId?:
    | 'heal_full'
    | 'pay_fine'
    | 'buy_snack'
    | 'refuel_car'
    | 'ride_bus_w1'
    | 'ride_bus_w2'
    | 'ride_bus_w4'
    | 'ride_bus_w6'
    | 'sparring_start';
  responseLine: string;
}

export interface NpcDialogueNode {
  id: string;
  speaker: string;
  roleTag: string;
  text: string;
  choices: NpcDialogueChoice[];
}

export interface NpcAppearanceConfig {
  shirtColor: string;
  pantsColor: string;
  hairStyle: 'classic' | 'textured' | 'parted';
  glasses?: boolean;
  hasBackpack?: boolean;
  patrolRadius?: number;
  role?: 'student' | 'citizen' | 'police' | 'doctor' | 'shopkeeper' | 'worker';
}

export interface WorldInteractable {
  id: string;
  worldId: WorldId;
  kind:
    | 'npc'
    | 'memory'
    | 'terminal'
    | 'puzzle'
    | 'boss'
    | 'portal'
    | 'builder_zone'
    | 'medal'
    | 'arcade'
    | 'signage'
    | 'fuel_station'
    | 'friend_house'
    | 'hospital'
    | 'police_station'
    | 'bus_stop'
    | 'shop'
    | 'garage'
    | 'combat_pad';
  label: string;
  subtitle: string;
  /** Local offset relative to institution world anchor (or city coords if absoluteCityPos=true) */
  position: [number, number, number];
  absoluteCityPos?: boolean;
  radius: number;
  color: string;
  missionId?: string;
  npcDialogue?: NpcDialogueNode[];
  npcAppearance?: NpcAppearanceConfig;
  projectId?: string;
  puzzleId?: string;
  bossId?: string;
  achievementId?: string;
  targetWorldId?: WorldId;
  playableGameId?: '2048' | 'tictactoe' | 'pong' | 'sudoku' | 'blockbuilder';
  memoryTitle?: string;
  memoryText?: string;
  friendHouseId?: string;
}

export interface FriendHouseDef {
  id: string;
  friendName: string;
  eraLabel: string;
  nearestWorldId: WorldId;
  cityX: number;
  cityZ: number;
  facingYaw: number;
  wallColor: number;
  roofColor: number;
  accentHex: string;
  neighborhoodLabel: string;
  interiorNote: string;
}

export interface WorldConfig {
  id: WorldId;
  slug: string;
  name: string;
  subtitle: string;
  chapterLabel: string;
  eraTag: string;
  description: string;
  geo: GeoLocationRef;
  /** Local spawn offset relative to the institution anchor */
  spawnPosition: [number, number, number];
  timeOfDay: 'morning' | 'daylight' | 'golden_hour' | 'evening';
  skyTopColor: string;
  skyHorizonColor: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  accentColor: string;
  ambientMusicMode: 'childhood' | 'college' | 'engineering' | 'coding' | 'ai' | 'gamedev' | 'future';
  boundsWidth: number;
  boundsDepth: number;
}

export interface CharacterCustomization {
  outfitStyle: 'school' | 'casual_shirt' | 'tech_hoodie';
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
  hairStyle: 'classic' | 'textured' | 'parted';
  glasses: boolean;
  customPhotoDataUrl: string | null;
}

export interface GameSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  cameraSensitivity: number;
  shadowsEnabled: boolean;
  showTouchControls: boolean;
  reducedMotion: boolean;
  timeOfDayOverride: 'auto' | 'morning' | 'daylight' | 'golden_hour' | 'evening';
  weatherMode: WeatherMode;
  graphicsQuality: GraphicsQualityTier;
}

export interface EditablePersonalConfig {
  tagline: string;
  bioSummary: string;
  customNotes: string;
  spectrumBranchId: SpectrumBranchId;
  spectrumCustomAddress: string;
  bcsCollegeNameAndAddress: string;
}

export interface PlayerStats {
  memoriesCollected: number;
  terminalsInspected: number;
  puzzlesSolved: number;
  bossesDefeated: number;
  blocksBuilt: number;
  arcadeGamesPlayed: number;
  distanceWalked: number;
  distanceDriven: number;
  playTimeSeconds: number;
}

export interface GameProgressState {
  slotId: number;
  savedAt: string;
  currentWorld: WorldId;
  unlockedWorlds: WorldId[];
  discoveredWorlds: WorldId[];
  activeGpsTargetId: WorldId;
  playerPosition: [number, number, number];
  playerYaw: number;
  carPosition: [number, number, number];
  carYaw: number;
  carFuel: number;
  isDriving: boolean;
  activeVehicleCategory: VehicleCategory;
  personalCarColor: string;
  health: number;
  maxHealth: number;
  stamina: number;
  credits: number;
  wantedLevel: WantedLevel;
  visitedFriendHouses: string[];
  xp: number;
  level: number;
  skillPoints: number;
  unlockedSkills: string[];
  completedMissions: string[];
  missionProgress: Record<string, number>;
  collectedMemories: string[];
  inspectedProjects: string[];
  unlockedAchievements: string[];
  defeatedBosses: string[];
  builtBlockCoords: Array<[number, number, number, string]>;
  customization: CharacterCustomization;
  editableConfig: EditablePersonalConfig;
  stats: PlayerStats;
}

export interface SaveSlotSummary {
  slotId: number;
  savedAt: string;
  currentWorld: WorldId;
  level: number;
  xp: number;
  completedMissionsCount: number;
}
