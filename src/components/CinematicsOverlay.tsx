import React, { useEffect, useState } from 'react';
import { IDENTITY, WORLDS, getWorldConfig } from '../data/krishnaData';
import { audioEngine } from '../game/audioEngine';
import { CharacterCustomization, ScreenMode, WorldId } from '../types/game';

export interface ChapterCompleteInfo {
  chapterNumber: number;
  title: string;
  summary: string;
  nextHint: string;
}

interface CinematicsProps {
  mode: ScreenMode;
  targetWorldId: WorldId;
  customization: CharacterCustomization;
  completedChapter: ChapterCompleteInfo | null;
  onFinishIntro: () => void;
  onStartFromCharIntro: () => void;
  onFinishTransition: () => void;
  onContinueAfterChapter: () => void;
  onReturnToMenuFromFinal: () => void;
}

const INTRO_BEATS = [
  {
    era: 'Jail Road & Wadala Shivar, Nashik',
    line: 'A student walks the roads of Nashik—from Holy Flower English Medium School (Praful Rawale) to K.K. Wagh (Malhar Gund & Tejas Gholap · 61% Class 10) and his first HTML & CSS.',
  },
  {
    era: 'Spectrum Classes · HAL Ozar · BCS Crossroads',
    line: 'Through Spectrum Classes (75% in 11th), HAL Ozar College (Aniket Kardile & Keshav · 57% in 12th · React & Next.js), and 4 honest months in BCS with Vivaan Rautela before pivoting to Engineering.',
  },
  {
    era: 'Matoshri Education Campus · Eklahareshivar',
    line: 'From Nursing & Pharmacy courtyards to MCOERC Engineering with Aniket & Tanmay Patil—Full-Stack React, 10+ Android apps, 20+ games, AI agents, and hackathon victories.',
  },
  {
    era: 'KRISHNA: THE JOURNEY',
    line: 'From a school student to a full-stack, Android, game and AI developer.\nThis is KRISHNA: THE JOURNEY.',
  },
];

export const CinematicsOverlay: React.FC<CinematicsProps> = ({
  mode,
  targetWorldId,
  customization,
  completedChapter,
  onFinishIntro,
  onStartFromCharIntro,
  onFinishTransition,
  onContinueAfterChapter,
  onReturnToMenuFromFinal,
}) => {
  const [beatIdx, setBeatIdx] = useState(0);

  useEffect(() => {
    if (mode !== 'intro_cinematic') {
      setBeatIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setBeatIdx((prev) => {
        if (prev + 1 >= INTRO_BEATS.length) {
          clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, 3400);
    return () => clearInterval(timer);
  }, [mode]);

  useEffect(() => {
    if (mode !== 'world_transition') return;
    const t = window.setTimeout(() => {
      onFinishTransition();
    }, 1500);
    return () => clearTimeout(t);
  }, [mode, onFinishTransition]);

  if (mode === 'intro_cinematic') {
    const beat = INTRO_BEATS[beatIdx];
    const isFinalBeat = beatIdx === INTRO_BEATS.length - 1;
    return (
      <div className="fixed inset-0 z-40 flex flex-col justify-between p-6 md:p-12 bg-gradient-to-t from-black/85 via-black/25 to-black/75 pointer-events-auto">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono-tabular text-emerald-400 tracking-wider">
            {IDENTITY.brand} · OPENING SEQUENCE
          </span>
          <button
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playUiClick();
              onFinishIntro();
            }}
            className="px-4 py-1.5 rounded bg-slate-900/90 border border-slate-700 hover:border-emerald-400 text-xs font-semibold text-slate-200"
          >
            Skip Cinematic
          </button>
        </div>

        <div className="max-w-3xl mx-auto text-center space-y-4">
          <div className="text-xs font-mono-tabular text-sky-400 uppercase tracking-widest">
            {beat.era}
          </div>
          <p className="font-display text-2xl md:text-4xl font-bold text-white whitespace-pre-line leading-snug">
            {beat.line}
          </p>
          <div className="pt-2 flex items-center justify-center gap-2">
            {INTRO_BEATS.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === beatIdx ? 'w-8 bg-emerald-400' : 'w-3 bg-slate-700'
                }`}
              />
            ))}
          </div>
          {isFinalBeat && (
            <div className="pt-3">
              <button
                onClick={() => {
                  audioEngine.unlock();
                  audioEngine.playUiClick();
                  onFinishIntro();
                }}
                className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm"
              >
                Enter Main Menu
              </button>
            </div>
          )}
        </div>

        <div className="text-center text-xs text-slate-400">
          Created by {IDENTITY.displayName} ({IDENTITY.formalName})
        </div>
      </div>
    );
  }

  if (mode === 'character_intro') {
    return (
      <div className="fixed inset-0 z-40 flex items-end md:items-center justify-end p-6 md:p-12 bg-gradient-to-l from-[#070b10]/90 via-[#070b10]/40 to-transparent">
        <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0b111c] p-6 space-y-4 shadow-2xl">
          <div className="text-xs font-mono-tabular text-emerald-400">CHARACTER INTRODUCTION</div>
          <h2 className="font-display text-3xl font-bold text-white">{IDENTITY.displayName}</h2>
          <p className="text-xs text-slate-400">
            Formal Name: {IDENTITY.formalName} · Brand: {IDENTITY.brand} · {IDENTITY.location}
          </p>
          <p className="text-sm text-slate-200 leading-relaxed">
            Your 10-chapter story begins on Jail Road in Nashik Road at Holy Flower English Medium School, with your personal car parked outside the gate. Meet Praful Rawale, explore classrooms, and drive across one continuous Nashik city toward Matoshri College of Engineering.
          </p>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span>Outfit:</span>
            <span className="text-slate-200 capitalize">{customization.outfitStyle.replace('_', ' ')}</span>
            <span className="inline-block w-4 h-4 rounded" style={{ backgroundColor: customization.accentColor }} />
            <span>Hair: {customization.hairStyle}</span>
          </div>
          <button
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playMissionComplete();
              onStartFromCharIntro();
            }}
            className="w-full py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm"
          >
            Begin Chapter 1 on Jail Road, Nashik
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'world_transition') {
    const cfg = getWorldConfig(targetWorldId);
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070b10] p-6 text-center space-y-3">
        <div className="text-xs font-mono-tabular text-emerald-400 tracking-widest uppercase">
          Relocating Across Nashik City · {cfg.chapterLabel}
        </div>
        <h2 className="font-display text-3xl md:text-4xl font-bold text-white">{cfg.name}</h2>
        <p className="text-sm text-slate-300 max-w-lg">{cfg.subtitle} · Personal Car Parked Outside</p>
      </div>
    );
  }

  if (mode === 'chapter_complete' && completedChapter) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-black/75">
        <div className="w-full max-w-lg rounded-xl border border-emerald-500/45 bg-[#0b111c] p-7 text-center space-y-4 shadow-2xl">
          <div className="text-xs font-mono-tabular text-emerald-400 uppercase tracking-widest">
            Chapter {completedChapter.chapterNumber} of 10 Complete
          </div>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-white">
            {completedChapter.title}
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">{completedChapter.summary}</p>
          <p className="text-xs font-mono-tabular text-sky-400">{completedChapter.nextHint}</p>
          <button
            onClick={() => {
              audioEngine.playUiClick();
              onContinueAfterChapter();
            }}
            className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm"
          >
            Continue Journey
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'final_cinematic') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-black/80">
        <div className="w-full max-w-2xl rounded-xl border border-emerald-500/40 bg-[#0b111c] p-8 text-center space-y-5 shadow-2xl">
          <div className="text-xs font-mono-tabular text-emerald-400 uppercase tracking-widest">
            All 10 Chapters Complete
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-bold text-white">
            {IDENTITY.gameTitle}
          </h2>
          <p className="text-xs font-mono-tabular text-sky-400">{IDENTITY.subtitle}</p>
          <p className="text-sm md:text-base text-slate-200 leading-relaxed">
            From Holy Flower on Jail Road and K.K. Wagh in Wadala Shivar, through Spectrum Classes, HAL Ozar College, and the four-month BCS pivot into Matoshri College of Engineering &amp; Research Centre—every chapter forged a developer shipping Full-Stack Web Apps, 10+ Android Projects, 20+ Games, and AI Agent Systems under {IDENTITY.brand}.
          </p>
          <p className="text-xs text-slate-400">
            All {WORLDS.length} Nashik worlds remain unlocked for free roam, 3D sandbox building, and skill tree mastery.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={onReturnToMenuFromFinal}
              className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm"
            >
              Continue Free Roam / Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
