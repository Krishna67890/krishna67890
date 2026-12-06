import React, { useState } from 'react';
import {
  Play,
  RotateCw,
  Globe,
  User,
  Award,
  Cpu,
  FolderGit2,
  Image as ImageIcon,
  Info,
  Settings as SettingsIcon,
  LogOut,
  X,
  Check,
  ExternalLink,
  Upload,
  Trash2,
  Save,
  Maximize2,
  Minimize2,
  MapPin,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { INSTITUTION_ASSETS } from '../data/institutionAssets';
import {
  ACHIEVEMENTS,
  FUTURE_GOALS,
  IDENTITY,
  MISSIONS,
  PROJECTS,
  SKILL_TREE,
  SPECTRUM_BRANCHES,
  WORLDS,
  xpForNextLevel,
} from '../data/krishnaData';
import { audioEngine } from '../game/audioEngine';
import {
  deleteSaveSlot,
  listSaveSlotSummaries,
  saveGameToSlot,
} from '../game/saveManager';
import {
  GameProgressState,
  GameSettings,
  GraphicsQualityTier,
  MenuModalTab,
  SkillCategory,
  SpectrumBranchId,
  WeatherMode,
  WorldId,
} from '../types/game';

interface MainMenuProps {
  hasSave: boolean;
  progress: GameProgressState;
  settings: GameSettings;
  activeModal: MenuModalTab;
  isInGameOverlay?: boolean;
  isFullscreen?: boolean;
  onOpenModal: (tab: MenuModalTab) => void;
  onNewGame: () => void;
  onContinue: () => void;
  onSelectWorld: (worldId: WorldId) => void;
  onUnlockSkill: (skillId: string) => void;
  onUpdateProgress: (next: GameProgressState) => void;
  onUpdateSettings: (next: GameSettings) => void;
  onLoadSlot: (slotId: number) => void;
  onResetAll: () => void;
  onExitGame: () => void;
  onPlayIntroCinematic: () => void;
  onToggleFullscreen?: () => void;
  onOpenWorldMap?: () => void;
}

const PROFICIENCY_LABEL: Record<string, { text: string; cls: string }> = {
  experienced: { text: 'Experienced', cls: 'text-emerald-400' },
  building: { text: 'Building', cls: 'text-sky-400' },
  exploring: { text: 'Exploring', cls: 'text-amber-400' },
  learning: { text: 'Learning', cls: 'text-violet-400' },
};

export const MainMenuAndModals: React.FC<MainMenuProps> = ({
  hasSave,
  progress,
  settings,
  activeModal,
  isInGameOverlay = false,
  isFullscreen = false,
  onOpenModal,
  onNewGame,
  onContinue,
  onSelectWorld,
  onUnlockSkill,
  onUpdateProgress,
  onUpdateSettings,
  onLoadSlot,
  onResetAll,
  onExitGame,
  onPlayIntroCinematic,
  onToggleFullscreen,
  onOpenWorldMap,
}) => {
  const [skillFilter, setSkillFilter] = useState<'all' | SkillCategory>('all');
  const [projectFilter, setProjectFilter] = useState<'all' | 'ai' | 'game' | 'mobile'>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [exitToast, setExitToast] = useState(false);
  const [slotTick, setSlotTick] = useState(0);
  const [liveBannerOpen, setLiveBannerOpen] = useState(false);
  const [bannerNonce, setBannerNonce] = useState(0);

  const slots = listSaveSlotSummaries();

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (dataUrl) {
        onUpdateProgress({
          ...progress,
          customization: {
            ...progress.customization,
            customPhotoDataUrl: dataUrl,
          },
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const renderModalContent = () => {
    if (!activeModal) return null;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 md:p-6">
        <div className="relative flex flex-col w-full max-w-5xl max-h-[90vh] rounded-xl border border-slate-700 bg-[#0b111c] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4 bg-[#080d16]">
            <h2 className="font-display text-xl md:text-2xl font-bold text-white capitalize">
              {activeModal.replace('_', ' ')}
            </h2>
            <button
              onClick={() => {
                audioEngine.playUiClick();
                onOpenModal(null);
              }}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              aria-label="Close panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-y-auto p-6 space-y-6">
            {/* SELECT WORLD */}
            {activeModal === 'select_world' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {WORLDS.map((w) => {
                  const unlocked = progress.unlockedWorlds.includes(w.id);
                  return (
                    <div
                      key={w.id}
                      className={`rounded-lg border p-4 flex flex-col justify-between gap-3 ${
                        unlocked ? 'border-slate-700 bg-slate-900/80' : 'border-slate-800 bg-slate-950/60 opacity-65'
                      }`}
                    >
                      <div>
                        <div className="text-xs text-slate-400">
                          {w.chapterLabel} · {w.eraTag}
                        </div>
                        <h3 className="mt-1 font-display text-lg font-bold text-white">{w.name}</h3>
                        <p className="mt-1 text-xs text-sky-400 font-mono-tabular">
                          {w.geo.lat.toFixed(4)}° N, {w.geo.lon.toFixed(4)}° E · {w.subtitle}
                        </p>
                        <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">{w.description}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                        <span className="text-xs font-mono-tabular" style={{ color: w.accentColor }}>
                          {unlocked ? 'Unlocked' : 'Complete previous chapter to unlock'}
                        </span>
                        <button
                          disabled={!unlocked}
                          onClick={() => {
                            audioEngine.playUiClick();
                            onSelectWorld(w.id);
                          }}
                          className={`px-4 py-1.5 rounded text-xs font-semibold whitespace-nowrap ${
                            unlocked
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {unlocked ? 'Enter World' : 'Locked'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* PLAYER PROFILE + REALISTIC CHARACTER CUSTOMIZATION + EDITABLE CONFIG */}
            {activeModal === 'profile' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4 rounded-lg border border-slate-800 bg-slate-900/70 p-5">
                  <div className="flex items-center gap-4">
                    <img
                      src={progress.customization.customPhotoDataUrl || '/assets/logo.jpg'}
                      alt="Krishna Patil Rajput"
                      className="w-16 h-16 rounded-lg object-cover border border-emerald-500/40"
                    />
                    <div>
                      <div className="text-xs text-emerald-400 font-mono-tabular">
                        PLAYER: {IDENTITY.displayName.toUpperCase()}
                      </div>
                      <h3 className="font-display text-xl font-bold text-white">CLASS: DEVELOPER</h3>
                      <p className="text-xs text-slate-400">
                        NASHIK · FORMAL: {IDENTITY.formalName}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs font-mono-tabular bg-[#070b10] p-3.5 rounded-lg border border-slate-800">
                    <div>
                      <span className="text-slate-400 block">LEVEL</span>
                      <span className="text-lg font-bold text-emerald-400">{progress.level}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">TOTAL XP</span>
                      <span className="text-lg font-bold text-sky-400">
                        {progress.xp} / {xpForNextLevel(progress.level)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">CURRENT WORLD</span>
                      <span className="text-sm font-semibold text-white">World {progress.currentWorld} / {WORLDS.length}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">MISSIONS COMPLETED</span>
                      <span className="text-sm font-semibold text-white">
                        {progress.completedMissions.length} / {MISSIONS.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">SKILLS UNLOCKED</span>
                      <span className="text-sm font-semibold text-white">{progress.unlockedSkills.length}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">SKILL POINTS</span>
                      <span className="text-sm font-semibold text-amber-400">{progress.skillPoints} SP</span>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-white mb-2">Verified Academic &amp; Developer Records</h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {IDENTITY.verifiedEducation.map((ed, i) => (
                        <li key={i} className="border-b border-slate-800/80 pb-1.5">
                          <strong className="text-slate-100">{ed.institution}</strong> — {ed.record}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 space-y-4">
                    <h4 className="font-display text-lg font-bold text-white">Character Appearance</h4>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-slate-400 mr-1">Outfit:</span>
                      {(
                        [
                          { id: 'school', label: 'School Uniform' },
                          { id: 'casual_shirt', label: 'Casual Shirt' },
                          { id: 'tech_hoodie', label: 'Tech Hoodie' },
                        ] as const
                      ).map((o) => (
                        <button
                          key={o.id}
                          onClick={() =>
                            onUpdateProgress({
                              ...progress,
                              customization: { ...progress.customization, outfitStyle: o.id },
                            })
                          }
                          className={`px-3 py-1.5 rounded ${
                            progress.customization.outfitStyle === o.id
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="text-slate-400 block">Top Color</span>
                        <input
                          type="color"
                          value={progress.customization.shirtColor}
                          onChange={(e) =>
                            onUpdateProgress({
                              ...progress,
                              customization: { ...progress.customization, shirtColor: e.target.value },
                            })
                          }
                          className="w-full h-9 rounded bg-slate-800 border border-slate-700 cursor-pointer"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400 block">Trousers</span>
                        <input
                          type="color"
                          value={progress.customization.pantsColor}
                          onChange={(e) =>
                            onUpdateProgress({
                              ...progress,
                              customization: { ...progress.customization, pantsColor: e.target.value },
                            })
                          }
                          className="w-full h-9 rounded bg-slate-800 border border-slate-700 cursor-pointer"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400 block">Accent</span>
                        <input
                          type="color"
                          value={progress.customization.accentColor}
                          onChange={(e) =>
                            onUpdateProgress({
                              ...progress,
                              customization: { ...progress.customization, accentColor: e.target.value },
                            })
                          }
                          className="w-full h-9 rounded bg-slate-800 border border-slate-700 cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-slate-400 mr-1">Hair:</span>
                      {(['classic', 'textured', 'parted'] as const).map((style) => (
                        <button
                          key={style}
                          onClick={() =>
                            onUpdateProgress({
                              ...progress,
                              customization: { ...progress.customization, hairStyle: style },
                            })
                          }
                          className={`px-3 py-1.5 rounded capitalize ${
                            progress.customization.hairStyle === style
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {style}
                        </button>
                      ))}
                      <button
                        onClick={() =>
                          onUpdateProgress({
                            ...progress,
                            customization: {
                              ...progress.customization,
                              glasses: !progress.customization.glasses,
                            },
                          })
                        }
                        className={`px-3 py-1.5 rounded ${
                          progress.customization.glasses
                            ? 'bg-sky-500 text-slate-950 font-semibold'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        Glasses: {progress.customization.glasses ? 'On' : 'Off'}
                      </button>
                    </div>

                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <span className="text-xs text-slate-400 block">
                        Optional: Upload your real photo for your character backpack ID card (never AI-faked):
                      </span>
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Reference Photo</span>
                        <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                      </label>
                    </div>
                  </div>

                  {/* Editable Data + Spectrum Branch Pin */}
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                    <h4 className="font-display text-lg font-bold text-white">Location &amp; Personal Configuration</h4>
                    <label className="block space-y-1 text-xs">
                      <span className="text-amber-300 font-medium block">Spectrum Coaching Branch (World 3 Pin)</span>
                      <select
                        value={progress.editableConfig.spectrumBranchId}
                        onChange={(e) =>
                          onUpdateProgress({
                            ...progress,
                            editableConfig: {
                              ...progress.editableConfig,
                              spectrumBranchId: e.target.value as SpectrumBranchId,
                            },
                          })
                        }
                        className="w-full rounded bg-[#070b10] border border-slate-700 px-3 py-2 text-xs text-slate-100"
                      >
                        {SPECTRUM_BRANCHES.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <input
                      type="text"
                      placeholder="Optional custom Spectrum branch address..."
                      value={progress.editableConfig.spectrumCustomAddress}
                      onChange={(e) =>
                        onUpdateProgress({
                          ...progress,
                          editableConfig: {
                            ...progress.editableConfig,
                            spectrumCustomAddress: e.target.value,
                          },
                        })
                      }
                      className="w-full rounded bg-[#070b10] border border-slate-700 px-3 py-2 text-xs text-slate-100"
                    />
                    <label className="block space-y-1 text-xs">
                      <span className="text-violet-300 font-medium block">BCS College Name &amp; Address (World 5 Pin)</span>
                      <input
                        type="text"
                        placeholder="Enter exact Nashik BCS college name & address..."
                        value={progress.editableConfig.bcsCollegeNameAndAddress}
                        onChange={(e) =>
                          onUpdateProgress({
                            ...progress,
                            editableConfig: {
                              ...progress.editableConfig,
                              bcsCollegeNameAndAddress: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded bg-[#070b10] border border-slate-700 px-3 py-2 text-xs text-slate-100"
                      />
                    </label>
                    <input
                      type="text"
                      value={progress.editableConfig.tagline}
                      onChange={(e) =>
                        onUpdateProgress({
                          ...progress,
                          editableConfig: { ...progress.editableConfig, tagline: e.target.value },
                        })
                      }
                      className="w-full rounded bg-[#070b10] border border-slate-700 px-3 py-2 text-xs text-slate-100"
                    />
                    <textarea
                      rows={2}
                      value={progress.editableConfig.customNotes}
                      onChange={(e) =>
                        onUpdateProgress({
                          ...progress,
                          editableConfig: { ...progress.editableConfig, customNotes: e.target.value },
                        })
                      }
                      className="w-full rounded bg-[#070b10] border border-slate-700 px-3 py-2 text-xs text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SKILLS TREE (52 REAL SKILLS ACROSS 6 DOMAINS) */}
            {activeModal === 'skills' && (
              <div className="space-y-5">
                <div className="rounded-lg border border-slate-800 bg-[#080e18] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono-tabular text-emerald-400">
                      KRISHNACODERS DEVELOPER SKILL TREE
                    </div>
                    <h3 className="font-display text-lg font-bold text-white">
                      {progress.unlockedSkills.length} / {SKILL_TREE.length} Technical Skills Mastered
                    </h3>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="w-36 h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all"
                        style={{
                          width: `${Math.round((progress.unlockedSkills.length / SKILL_TREE.length) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="text-sm font-mono-tabular text-amber-400 font-semibold">
                      {progress.skillPoints} SP Available
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${SKILL_TREE.length})` },
                      { id: 'web', label: 'Web Full-Stack' },
                      { id: 'android', label: 'Android' },
                      { id: 'game', label: 'Game Dev' },
                      { id: 'ai', label: 'AI & Agents' },
                      { id: 'cyber', label: 'Cyber & Linux' },
                      { id: 'core', label: 'Core Eng' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setSkillFilter(cat.id)}
                      className={`px-3 py-1.5 rounded text-xs font-medium ${
                        skillFilter === cat.id
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {SKILL_TREE.filter((s) => skillFilter === 'all' || s.category === skillFilter).map((skill) => {
                    const unlocked = progress.unlockedSkills.includes(skill.id);
                    const prereqsMet = skill.prerequisiteIds.every((pid) => progress.unlockedSkills.includes(pid));
                    const canBuy = !unlocked && prereqsMet && progress.skillPoints >= skill.cost;
                    const prof = PROFICIENCY_LABEL[skill.proficiency];

                    return (
                      <div
                        key={skill.id}
                        className={`rounded-lg border p-4 flex flex-col justify-between gap-3 ${
                          unlocked
                            ? 'border-emerald-500/40 bg-emerald-500/5'
                            : 'border-slate-800 bg-slate-900/70'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className={`font-semibold ${prof.cls}`}>
                              {prof.text} · {skill.category.toUpperCase()}
                            </span>
                            <span className="text-slate-400 font-mono-tabular">
                              {skill.chapterUnlock ? `Ch ${skill.chapterUnlock} · ` : ''}
                              {skill.cost} SP
                            </span>
                          </div>
                          <h4 className="mt-1 font-display text-base font-bold text-white">{skill.name}</h4>
                          <p className="mt-1 text-xs text-slate-300 leading-relaxed">{skill.description}</p>
                          {skill.projects && skill.projects.length > 0 && (
                            <p className="mt-1.5 text-[11px] font-mono-tabular text-cyan-400">
                              Applied in: {skill.projects.join(', ')}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                          {unlocked ? (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                              <Check className="w-3.5 h-3.5" /> Unlocked
                            </span>
                          ) : (
                            <button
                              disabled={!canBuy}
                              onClick={() => {
                                audioEngine.playAchievement();
                                onUnlockSkill(skill.id);
                              }}
                              className={`w-full py-1.5 rounded text-xs font-semibold ${
                                canBuy
                                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {!prereqsMet
                                ? `Requires: ${skill.prerequisiteIds.join(', ')}`
                                : progress.skillPoints < skill.cost
                                  ? `Need ${skill.cost} SP`
                                  : `Unlock (${skill.cost} SP)`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ACHIEVEMENTS & FUTURE GOALS */}
            {activeModal === 'achievements' && (
              <div className="space-y-6">
                <div>
                  <h3 className="font-display text-lg font-bold text-amber-300 mb-3">
                    Verified Real-Life Hackathon Honors (Collectible at MCOERC · World 6)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ACHIEVEMENTS.filter((a) => a.kind === 'verified_real').map((ach) => {
                      const earned = progress.unlockedAchievements.includes(ach.id);
                      return (
                        <div
                          key={ach.id}
                          className={`rounded-lg border p-4 ${
                            earned ? 'border-amber-400/50 bg-amber-500/10' : 'border-slate-800 bg-slate-900/70'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-amber-300 font-semibold">{ach.subtitle}</span>
                            <span className="font-mono-tabular text-slate-400">
                              {earned ? 'Collected Medal' : 'Find at MCOERC (World 6)'}
                            </span>
                          </div>
                          <h4 className="mt-1 font-display text-base font-bold text-white">{ach.title}</h4>
                          <p className="mt-1 text-xs text-slate-300">{ach.description}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-emerald-300 mb-3">
                    Story &amp; Gameplay Achievements
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ACHIEVEMENTS.filter((a) => a.kind === 'gameplay').map((ach) => {
                      const earned = progress.unlockedAchievements.includes(ach.id);
                      return (
                        <div
                          key={ach.id}
                          className={`rounded-lg border p-3.5 ${
                            earned ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-slate-800 bg-slate-900/50 opacity-75'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-400">World {ach.worldId}</span>
                            <span className={earned ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                              {earned ? 'Unlocked' : 'Locked'}
                            </span>
                          </div>
                          <h4 className="mt-1 font-display text-sm font-bold text-white">{ach.title}</h4>
                          <p className="mt-1 text-xs text-slate-300">{ach.description}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-sky-300 mb-3">
                    Future Mission Tree (Aspirational Goals — Distinct from Completed Achievements)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {FUTURE_GOALS.map((g) => (
                      <div key={g.id} className="rounded-lg border border-sky-500/25 bg-slate-900/60 p-3.5">
                        <div className="text-xs text-sky-400 font-medium">{g.horizon}</div>
                        <h4 className="mt-1 font-display text-sm font-bold text-white">{g.title}</h4>
                        <p className="mt-1 text-xs text-slate-300">{g.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* PROJECTS */}
            {activeModal === 'projects' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'ai', 'game', 'mobile'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setProjectFilter(f)}
                      className={`px-3 py-1.5 rounded text-xs font-medium uppercase ${
                        projectFilter === f
                          ? 'bg-cyan-500 text-slate-950 font-semibold'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {PROJECTS.filter((p) => projectFilter === 'all' || p.category === projectFilter).map((proj) => (
                    <div key={proj.id} className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="text-xs text-cyan-400">
                          {proj.category.toUpperCase()} · World {proj.worldId} · {proj.status}
                        </div>
                        <h4 className="mt-1 font-display text-base font-bold text-white">{proj.name}</h4>
                        <p className="mt-1 text-xs text-slate-300 leading-relaxed">{proj.description}</p>
                        <p className="mt-2 text-xs font-mono-tabular text-slate-400">{proj.techStack.join(' · ')}</p>
                      </div>
                      {proj.url && (
                        <a
                          href={proj.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 font-medium"
                        >
                          <span>Open Link</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* GALLERY */}
            {activeModal === 'gallery' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-slate-300">
                    Visual assets &amp; live interactive HTML banner from{' '}
                    <span className="font-mono tabular-nums text-emerald-400">Krishna67890/krishna67890</span>.
                  </p>
                  {onOpenWorldMap && (
                    <button
                      onClick={() => {
                        audioEngine.playUiClick();
                        onOpenModal(null);
                        onOpenWorldMap();
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold whitespace-nowrap"
                    >
                      <MapPin className="w-4 h-4" />
                      <span>Open Interactive Nashik Map</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-lg border border-emerald-500/40 bg-slate-900/70 p-4 space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        setLiveBannerOpen(true);
                      }}
                      className="block w-full text-left group relative overflow-hidden rounded border border-slate-700 hover:border-emerald-400 transition-colors"
                    >
                      <img
                        src="/assets/krishnabanner.png"
                        alt="KRISHNACODERS Kali Matrix Banner"
                        className="w-full h-44 object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end justify-between p-3">
                        <span className="text-xs font-semibold text-emerald-300">
                          Click to launch live KrishnaBanner.html
                        </span>
                        <Sparkles className="w-4 h-4 text-emerald-400" />
                      </div>
                    </button>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-white">KRISHNACODERS Kali Matrix Banner</div>
                      <button
                        onClick={() => {
                          audioEngine.playUiClick();
                          setLiveBannerOpen(true);
                        }}
                        className="px-3 py-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-300 text-xs font-semibold whitespace-nowrap"
                      >
                        Launch Live HTML
                      </button>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                    <img src="/assets/krishna-banner-light.svg" alt="Krishna Light Banner" className="w-full h-44 object-contain bg-slate-100 rounded p-2" />
                    <div className="text-sm font-semibold text-white">Krishna Patil Rajput Banner (Light SVG)</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                    <img src="/assets/krishna-lanyard.svg" alt="Krishna Lanyard" className="w-full h-56 object-contain bg-slate-950 rounded p-2" />
                    <div className="text-sm font-semibold text-white">KRISHNACODERS Operative Lanyard</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                    <img src="/assets/logo.jpg" alt="KRISHNACODERS Logo" className="w-full h-56 object-contain bg-slate-950 rounded p-2" />
                    <div className="text-sm font-semibold text-white">KRISHNACODERS Brand Avatar</div>
                  </div>
                </div>

                {/* 3D School & College GLB Asset Provenance Registry */}
                <div className="border-t border-slate-800 pt-5 space-y-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-white">
                      3D School &amp; College GLB Architecture Status (All 8 Institutions)
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Every school and college uses a dedicated GLB asset under{' '}
                      <span className="font-mono text-slate-300">/assets/institutions/</span>. Models are newly built from available public references and await user facade/interior photographs for exact photographic fidelity.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {INSTITUTION_ASSETS.map((inst) => (
                      <div key={inst.id} className="rounded-lg border border-slate-800 bg-slate-900/70 p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white truncate">{inst.name}</span>
                          <span className="text-[11px] font-mono tabular-nums text-amber-300 shrink-0">
                            Ref-Informed GLB
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{inst.address}</div>
                        <p className="text-[11px] text-slate-300">{inst.architecturalBasis}</p>
                        <div className="text-[11px] text-amber-200/90 pt-0.5">
                          Photos needed: {inst.missingReferencePhotos.slice(0, 2).join('; ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ABOUT ME */}
            {activeModal === 'about' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 border-b border-slate-800 pb-5">
                  <img src="/assets/logo.jpg" alt="Krishna Patil Rajput" className="w-20 h-20 rounded-xl object-cover border border-emerald-500/40" />
                  <div>
                    <h3 className="font-display text-2xl font-bold text-white">{IDENTITY.displayName}</h3>
                    <p className="text-sm text-emerald-400">
                      Formal Name: {IDENTITY.formalName} · Brand: {IDENTITY.brand} · {IDENTITY.location}
                    </p>
                    <p className="mt-1 text-xs text-slate-300">{IDENTITY.academicStatus} — {IDENTITY.college}</p>
                  </div>
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">{progress.editableConfig.bioSummary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {[
                    { label: 'GitHub Profile', url: IDENTITY.links.githubProfile },
                    { label: 'Portfolio Website', url: IDENTITY.links.portfolio },
                    { label: 'KrishnaStores', url: IDENTITY.links.krishnaStores },
                    { label: 'LinkedIn', url: IDENTITY.links.linkedin },
                    { label: 'KRISHNA BLOGY', url: IDENTITY.links.blog },
                    { label: `Email: ${IDENTITY.links.email}`, url: `mailto:${IDENTITY.links.email}` },
                  ].map((lnk) => (
                    <a
                      key={lnk.label}
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between px-4 py-3 rounded-lg border border-slate-800 bg-slate-900 hover:border-emerald-400 text-slate-200"
                    >
                      <span className="truncate">{lnk.label}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* SAVE / LOAD SLOTS */}
            {activeModal === 'save_load' && (
              <div className="space-y-4">
                {[1, 2, 3].map((slotId) => {
                  const summary = slots[slotId - 1];
                  return (
                    <div key={`${slotId}-${slotTick}`} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900/70 p-4">
                      <div>
                        <div className="font-display text-base font-bold text-white">Save Slot {slotId}</div>
                        {summary ? (
                          <p className="text-xs font-mono-tabular text-slate-300 mt-1">
                            World {summary.currentWorld} · Level {summary.level} · {summary.xp} XP · {summary.completedMissionsCount} Missions · Saved {new Date(summary.savedAt).toLocaleString()}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500 mt-1">Empty Slot</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            audioEngine.playUiClick();
                            const saved = saveGameToSlot({ ...progress, slotId });
                            onUpdateProgress(saved);
                            setSlotTick((t) => t + 1);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold"
                        >
                          <Save className="w-3.5 h-3.5" /> Save Here
                        </button>
                        {summary && (
                          <>
                            <button
                              onClick={() => {
                                audioEngine.playUiClick();
                                onLoadSlot(slotId);
                                onOpenModal(null);
                              }}
                              className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold"
                            >
                              Load
                            </button>
                            <button
                              onClick={() => {
                                deleteSaveSlot(slotId);
                                setSlotTick((t) => t + 1);
                              }}
                              className="p-1.5 rounded bg-slate-800 hover:bg-rose-600 text-slate-300"
                              aria-label="Delete slot"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* SETTINGS */}
            {activeModal === 'settings' && (
              <div className="space-y-5 max-w-xl">
                {[
                  { key: 'masterVolume', label: 'Master Volume' },
                  { key: 'musicVolume', label: 'Ambient Music Volume' },
                  { key: 'sfxVolume', label: 'Sound Effects Volume' },
                ].map(({ key, label }) => (
                  <label key={key} className="block space-y-1.5 text-sm">
                    <div className="flex justify-between text-slate-200">
                      <span>{label}</span>
                      <span className="font-mono-tabular text-emerald-400">
                        {Math.round((settings[key as keyof GameSettings] as number) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings[key as keyof GameSettings] as number}
                      onChange={(e) =>
                        onUpdateSettings({ ...settings, [key]: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-500"
                    />
                  </label>
                ))}

                <label className="block space-y-1.5 text-sm">
                  <div className="flex justify-between text-slate-200">
                    <span>Camera Sensitivity</span>
                    <span className="font-mono-tabular text-sky-400">{settings.cameraSensitivity.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.2}
                    step={0.1}
                    value={settings.cameraSensitivity}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, cameraSensitivity: Number(e.target.value) })
                    }
                    className="w-full accent-sky-500"
                  />
                </label>

                <div className="space-y-2">
                  <span className="text-sm text-slate-200 block">3D Graphics Quality</span>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    {(['low', 'medium', 'high', 'ultra'] as GraphicsQualityTier[]).map((tier) => (
                      <button
                        key={tier}
                        onClick={() => onUpdateSettings({ ...settings, graphicsQuality: tier })}
                        className={`py-2 px-2 rounded border capitalize ${
                          settings.graphicsQuality === tier
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 font-semibold'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-sm text-slate-200 block">Time-of-Day Lighting</span>
                  <div className="grid grid-cols-5 gap-2 text-xs">
                    {(['auto', 'morning', 'daylight', 'golden_hour', 'evening'] as const).map((tod) => (
                      <button
                        key={tod}
                        onClick={() => onUpdateSettings({ ...settings, timeOfDayOverride: tod })}
                        className={`py-2 px-2 rounded border capitalize ${
                          settings.timeOfDayOverride === tod
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 font-semibold'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {tod.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-sm text-slate-200 block">Nashik Weather Condition</span>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    {(['auto', 'clear', 'cloudy', 'rain'] as WeatherMode[]).map((wMode) => (
                      <button
                        key={wMode}
                        onClick={() => onUpdateSettings({ ...settings, weatherMode: wMode })}
                        className={`py-2 px-2 rounded border capitalize ${
                          settings.weatherMode === wMode
                            ? 'border-sky-400 bg-sky-500/20 text-sky-300 font-semibold'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {wMode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 pt-2">
                  {[
                    { key: 'shadowsEnabled', label: 'Dynamic 3D Shadows (GPU)' },
                    { key: 'showTouchControls', label: 'On-Screen Touch Joystick & Buttons' },
                    { key: 'reducedMotion', label: 'Reduced Camera Motion' },
                  ].map(({ key, label }) => (
                    <button
                      key={key}
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          [key]: !(settings[key as keyof GameSettings] as boolean),
                        })
                      }
                      className="flex items-center justify-between px-4 py-2.5 rounded-lg border border-slate-800 bg-slate-900 text-sm text-slate-200"
                    >
                      <span>{label}</span>
                      <span className={settings[key as keyof GameSettings] ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                        {settings[key as keyof GameSettings] ? 'Enabled' : 'Disabled'}
                      </span>
                    </button>
                  ))}
                  {onToggleFullscreen && (
                    <button
                      onClick={onToggleFullscreen}
                      className="flex items-center justify-between px-4 py-2.5 rounded-lg border border-slate-800 bg-slate-900 text-sm text-slate-200"
                    >
                      <span>Display Mode (Fullscreen)</span>
                      <span className={isFullscreen ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                        {isFullscreen ? 'Active' : 'Windowed'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2 text-xs">
                  <div className="font-semibold text-sky-300">Controls Guide (PC Keyboard/Mouse &amp; Android Touch)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                    <div>
                      <span className="font-semibold text-white">On Foot (PC):</span> WASD Move · Shift Sprint · Space Jump · E Open Door / Interact · O Door · V Car · J/K/B/Q/T Combat · M Map
                    </div>
                    <div>
                      <span className="font-semibold text-white">Driving (PC):</span> W/S Gas &amp; Brake · A/D Steer · Space Handbrake · C Camera · L Lights · F Horn · [/] Signals · V Exit
                    </div>
                    <div className="sm:col-span-2 text-slate-400">
                      <span className="font-semibold text-emerald-300">Android Phone &amp; Tablet:</span> Auto-enabled touch HUD with left analog stick / steering buttons, right-side camera drag look, dedicated DOOR, ACT, DRIVE, GAS, REV/BRK, BRAKE, HORN, LIGHTS, and CAM buttons.
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800">
                  {!confirmReset ? (
                    <button
                      onClick={() => setConfirmReset(true)}
                      className="px-4 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-300"
                    >
                      Reset All Saved Progress
                    </button>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-rose-300">Erase all 3 save slots permanently?</span>
                      <button
                        onClick={() => {
                          onResetAll();
                          setConfirmReset(false);
                          onOpenModal(null);
                        }}
                        className="px-3 py-1.5 rounded bg-rose-600 text-white text-xs font-semibold"
                      >
                        Confirm Reset
                      </button>
                      <button
                        onClick={() => setConfirmReset(false)}
                        className="px-3 py-1.5 rounded bg-slate-800 text-slate-300 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {liveBannerOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-3 sm:p-6">
            <div className="flex flex-col w-full max-w-6xl h-[88dvh] rounded-xl border border-emerald-500/40 bg-[#050a0f] shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 bg-[#070d14]">
                <div className="text-sm font-semibold text-emerald-300 truncate">
                  KRISHNACODERS Interactive Kali Matrix Banner (/assets/KrishnaBanner.html)
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setBannerNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reload
                  </button>
                  <button
                    onClick={() => setLiveBannerOpen(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
                  >
                    <X className="w-3.5 h-3.5" /> Close
                  </button>
                </div>
              </div>
              <iframe
                key={bannerNonce}
                src="/assets/KrishnaBanner.html"
                title="KRISHNACODERS Kali Matrix Banner"
                className="flex-1 w-full h-full border-0 bg-black"
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  if (isInGameOverlay) {
    return renderModalContent();
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-between p-6 md:p-12 bg-gradient-to-r from-[#070b10]/90 via-[#070b10]/65 to-transparent">
      <div className="w-full max-w-md space-y-6">
        <div>
          <div className="text-xs font-mono-tabular text-emerald-400 tracking-wider">
            {IDENTITY.brand} · {IDENTITY.location}
          </div>
          <h1 className="mt-1 font-display text-4xl md:text-5xl font-bold text-white tracking-tight">
            {IDENTITY.gameTitle}
          </h1>
          <p className="mt-1.5 text-xs md:text-sm font-medium text-slate-300 leading-snug">
            {IDENTITY.subtitle}
          </p>
        </div>

        <nav className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playUiClick();
              onNewGame();
            }}
            className="col-span-2 flex items-center justify-between px-4 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base transition-colors"
          >
            <span>New Game</span>
            <Play className="w-4 h-4 fill-current" />
          </button>

          <button
            disabled={!hasSave}
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playUiClick();
              onContinue();
            }}
            className={`col-span-2 flex items-center justify-between px-4 py-2.5 rounded-lg border text-sm font-semibold transition-colors ${
              hasSave
                ? 'border-emerald-500/40 bg-[#0d1522] hover:bg-slate-800 text-white'
                : 'border-slate-800 bg-slate-950/60 text-slate-500 cursor-not-allowed'
            }`}
          >
            <span>
              {hasSave
                ? `Continue (World ${progress.currentWorld} · Lvl ${progress.level})`
                : 'Continue (No Saved Game)'}
            </span>
            <RotateCw className="w-4 h-4" />
          </button>

          {[
            { id: 'select_world' as const, label: 'Select World', icon: Globe },
            { id: 'profile' as const, label: 'Player Profile', icon: User },
            { id: 'achievements' as const, label: 'Achievements', icon: Award },
            { id: 'skills' as const, label: 'Skills', icon: Cpu },
            { id: 'projects' as const, label: 'Projects', icon: FolderGit2 },
            { id: 'gallery' as const, label: 'Gallery', icon: ImageIcon },
            { id: 'about' as const, label: 'About Me', icon: Info },
            { id: 'settings' as const, label: 'Settings', icon: SettingsIcon },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playUiClick();
                onOpenModal(id);
              }}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-slate-800 bg-[#0c1320]/95 hover:border-emerald-400/60 hover:bg-slate-800/90 text-xs md:text-sm text-slate-100 font-medium transition-colors"
            >
              <Icon className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}

          <button
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playUiClick();
              onPlayIntroCinematic();
            }}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-800 bg-[#0c1320]/95 hover:border-sky-400/60 text-xs text-sky-300 font-medium"
          >
            Replay Intro
          </button>

          <button
            onClick={() => {
              audioEngine.playUiClick();
              setExitToast(true);
              onExitGame();
            }}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-800 bg-[#0c1320]/95 hover:border-rose-500/60 text-xs text-rose-300 font-medium"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
          {onToggleFullscreen && (
            <button
              onClick={() => {
                audioEngine.playUiClick();
                onToggleFullscreen();
              }}
              className="col-span-2 flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-800 bg-[#0c1320]/95 hover:border-emerald-400/60 text-xs text-slate-200 font-medium"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-emerald-400" /> : <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
            </button>
          )}
        </nav>

        {exitToast && (
          <p className="text-xs text-slate-300 bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2">
            Session saved safely. You can close this browser tab or click New Game / Continue anytime.
          </p>
        )}
      </div>

      <div className="hidden lg:block max-w-sm text-right space-y-2 pointer-events-none">
        <div className="text-xs font-mono-tabular text-sky-400">ONE CONTINUOUS NASHIK CITY · 8 REAL INSTITUTIONS</div>
        <p className="text-sm text-slate-300 leading-relaxed">
          Drive across Nashik Road, Dwarka Circle, Godavari Bridges, Wadala, Ozar, and Eklahareshivar in one connected open world. WASD Move/Drive · V Enter/Exit Car · C Cockpit/Chase Camera · E Interact · M City GPS.
        </p>
      </div>

      {renderModalContent()}
    </div>
  );
};
