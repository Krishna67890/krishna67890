import React, { useState } from 'react';
import { X, ExternalLink, CheckCircle2, Swords, Terminal, MessageSquare, Wrench, Fuel, Car, Sparkles } from 'lucide-react';
import { audioEngine } from '../game/audioEngine';
import { VEHICLE_SPECS } from '../game/vehicleCatalog';
import {
  BossEncounterDef,
  NpcDialogueChoice,
  NpcDialogueNode,
  ProjectItem,
  PuzzleQuestion,
  VehicleCategory,
} from '../types/game';

interface DialogueModalProps {
  nodes: NpcDialogueNode[];
  onCompleteMission?: (missionId: string) => void;
  onAction?: (actionId: NonNullable<NpcDialogueChoice['actionId']>) => void;
  onClose: () => void;
}

export const NpcDialogueModal: React.FC<DialogueModalProps> = ({
  nodes,
  onCompleteMission,
  onAction,
  onClose,
}) => {
  const [nodeId, setNodeId] = useState(nodes[0]?.id ?? 'start');
  const [closingMessage, setClosingMessage] = useState<string | null>(null);
  const current = nodes.find((n) => n.id === nodeId) ?? nodes[0];

  if (!current) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 p-4 md:p-8">
      <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#0d1420] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
              <MessageSquare className="w-4 h-4" />
              <span>{current.roleTag}</span>
            </div>
            <h3 className="mt-1 font-display text-xl font-bold text-white">{current.speaker}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
            aria-label="Close dialogue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-4 text-sm md:text-base leading-relaxed text-slate-200">
          {closingMessage ?? current.text}
        </p>

        <div className="mt-5 flex flex-col gap-2">
          {closingMessage ? (
            <button
              onClick={onClose}
              className="self-end px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm"
            >
              Continue Exploring
            </button>
          ) : (
            current.choices.map((ch, idx) => (
              <button
                key={idx}
                onClick={() => {
                  audioEngine.playUiClick();
                  if (ch.completeMissionId && onCompleteMission) {
                    onCompleteMission(ch.completeMissionId);
                  }
                  if (ch.actionId && onAction) {
                    onAction(ch.actionId);
                  }
                  if (ch.nextNodeId) {
                    setNodeId(ch.nextNodeId);
                  } else if (ch.responseLine) {
                    setClosingMessage(ch.responseLine);
                  } else {
                    onClose();
                  }
                }}
                className="text-left px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-emerald-400 hover:bg-slate-800 text-sm text-slate-100 transition-colors"
              >
                {ch.label}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

interface PuzzleModalProps {
  puzzle: PuzzleQuestion;
  onSolved: () => void;
  onClose: () => void;
}

export const CodingPuzzleModal: React.FC<PuzzleModalProps> = ({ puzzle, onSolved, onClose }) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitAnswer = (idx: number) => {
    setSelected(idx);
    if (idx === puzzle.correctIndex) {
      audioEngine.playMissionComplete();
      setSolved(true);
      setErrorMsg(null);
      onSolved();
    } else {
      audioEngine.playError();
      setErrorMsg('Not quite right — inspect the code logic and try another option.');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl rounded-xl border border-slate-700 bg-[#0d1420] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sky-400 text-sm font-semibold">
            <Terminal className="w-4 h-4" />
            <span>Interactive Technical Challenge</span>
          </div>
          <button onClick={onClose} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-4 text-sm md:text-base text-slate-100 leading-relaxed">{puzzle.prompt}</p>

        {puzzle.codeSnippet && (
          <pre className="mt-3 p-3.5 rounded-lg bg-[#070b10] border border-slate-800 text-xs font-mono-tabular text-emerald-300 overflow-x-auto">
            {puzzle.codeSnippet}
          </pre>
        )}

        <div className="mt-4 space-y-2">
          {puzzle.options.map((opt, idx) => (
            <button
              key={idx}
              disabled={solved}
              onClick={() => submitAnswer(idx)}
              className={`w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-colors ${
                solved && idx === puzzle.correctIndex
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                  : selected === idx && idx !== puzzle.correctIndex
                    ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                    : 'border-slate-700 bg-slate-900 hover:border-sky-400 text-slate-100'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        {errorMsg && <p className="mt-3 text-xs text-rose-400">{errorMsg}</p>}
        {solved && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-xs text-emerald-200 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{puzzle.explanation}</span>
            </div>
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-emerald-500 text-slate-950 font-semibold shrink-0"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface BossModalProps {
  boss: BossEncounterDef;
  alreadyDefeated: boolean;
  onVictory: () => void;
  onClose: () => void;
}

export const BossEncounterModal: React.FC<BossModalProps> = ({
  boss,
  alreadyDefeated,
  onVictory,
  onClose,
}) => {
  const [step, setStep] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [won, setWon] = useState(alreadyDefeated);

  const currentQ = boss.questions[step];
  const progressPct = won ? 100 : Math.round((step / boss.questions.length) * 100);

  const choose = (idx: number) => {
    if (!currentQ || won) return;
    if (idx === currentQ.correctIndex) {
      audioEngine.playCollectible();
      setFeedback(currentQ.explanation);
      if (step + 1 >= boss.questions.length) {
        setWon(true);
        audioEngine.playMissionComplete();
        onVictory();
      } else {
        window.setTimeout(() => {
          setFeedback(null);
          setStep((s) => s + 1);
        }, 1100);
      }
    } else {
      audioEngine.playError();
      setFeedback('Attack deflected! Analyze the question carefully and strike again.');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#0b111c] p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: boss.themeColor }}>
              <Swords className="w-4 h-4" />
              <span>Boss Encounter · {boss.subtitle}</span>
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">{boss.title}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-slate-300">{boss.introLine}</p>

        {/* Boss Resolution Meter */}
        <div className="mt-4">
          <div className="flex justify-between text-xs font-mono-tabular text-slate-400 mb-1">
            <span>Challenge Progress</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: boss.themeColor }}
            />
          </div>
        </div>

        {won ? (
          <div className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-5 text-center space-y-3">
            <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" />
            <h3 className="font-display text-xl font-bold text-emerald-300">Encounter Conquered!</h3>
            <p className="text-sm text-slate-200">
              You overcame {boss.title}. Next chapter progression and rewards have been recorded.
            </p>
            <button
              onClick={onClose}
              className="px-6 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm"
            >
              Return to World
            </button>
          </div>
        ) : (
          currentQ && (
            <div className="mt-5 space-y-3">
              <div className="text-xs font-mono-tabular text-slate-400">
                Phase {step + 1} of {boss.questions.length}
              </div>
              <p className="text-base font-medium text-white">{currentQ.prompt}</p>
              {currentQ.codeSnippet && (
                <pre className="p-3 rounded-lg bg-[#070b10] border border-slate-800 text-xs font-mono-tabular text-emerald-300 overflow-x-auto">
                  {currentQ.codeSnippet}
                </pre>
              )}
              <div className="space-y-2 pt-1">
                {currentQ.options.map((opt, idx) => (
                  <button
                    key={idx}
                    onClick={() => choose(idx)}
                    className="w-full text-left px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-emerald-400 text-sm text-slate-100 transition-colors"
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {feedback && (
                <p className="text-xs text-amber-300 pt-1">{feedback}</p>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
};

interface ProjectInspectorProps {
  project: ProjectItem;
  onClose: () => void;
}

export const ProjectTerminalModal: React.FC<ProjectInspectorProps> = ({ project, onClose }) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#0d1420] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between border-b border-slate-800 pb-3">
          <div>
            <div className="text-xs text-cyan-400 font-medium">
              {project.category.toUpperCase()} Exhibit · {project.status}
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">{project.name}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-200 leading-relaxed">{project.description}</p>

        <div>
          <div className="text-xs font-semibold text-slate-400 mb-1.5">
            Technology Stack {project.techStackVerified ? '(Verified)' : '(Editable Configuration)'}
          </div>
          <div className="text-xs text-slate-300 font-mono-tabular">
            {project.techStack.join(' · ')}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
          {project.url ? (
            <a
              href={project.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm"
            >
              <span>Open Live / Reference Link</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          ) : (
            <span className="text-xs text-slate-400">Stored in KRISHNACODERS local exhibit</span>
          )}
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-slate-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

const GARAGE_VEHICLE_OPTIONS: VehicleCategory[] = [
  'personal_sedan',
  'hatchback',
  'suv',
  'sports',
  'scooter',
  'motorcycle',
  'auto',
];

const GARAGE_PAINT_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: 'Royal Cobalt', hex: '#1d4ed8' },
  { name: 'Crimson GT', hex: '#dc2626' },
  { name: 'Sahyadri Emerald', hex: '#059669' },
  { name: 'Saffron Gold', hex: '#d97706' },
  { name: 'Electric Cyan', hex: '#0284c7' },
  { name: 'Pearl Silver', hex: '#cbd5e1' },
  { name: 'Stealth Slate', hex: '#1e293b' },
  { name: 'Violet Chrome', hex: '#6d28d9' },
];

interface GarageModalProps {
  garageName: string;
  garageSubtitle: string;
  activeCategory: VehicleCategory;
  paintColor: string;
  carFuel: number;
  vehicleHp: number;
  onRepairAndRefuel: () => void;
  onSelectVehicleCategory: (category: VehicleCategory) => void;
  onSelectPaintColor: (hex: string) => void;
  onClose: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  garageName,
  garageSubtitle,
  activeCategory,
  paintColor,
  carFuel,
  vehicleHp,
  onRepairAndRefuel,
  onSelectVehicleCategory,
  onSelectPaintColor,
  onClose,
}) => {
  const activeSpec = VEHICLE_SPECS[activeCategory] ?? VEHICLE_SPECS.personal_sedan;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-xl border border-orange-500/40 bg-[#0c131f] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-orange-400">
              <Wrench className="w-4 h-4" />
              <span>Nashik Vehicle Service &amp; Customs Bay</span>
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">{garageName}</h2>
            <p className="mt-0.5 text-xs text-slate-400">{garageSubtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
            aria-label="Close garage"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Vehicle Diagnostics & Free Full Service */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-800 bg-[#070b12] p-3">
            <div className="text-[11px] text-slate-400">Active Ride</div>
            <div className="mt-0.5 text-sm font-semibold text-white truncate">{activeSpec.label}</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#070b12] p-3">
            <div className="text-[11px] text-slate-400">Body &amp; Fuel</div>
            <div className="mt-0.5 text-sm font-mono-tabular font-semibold text-emerald-300">
              {Math.round(vehicleHp)}% HP · {Math.round(carFuel)}% Fuel
            </div>
          </div>
          <button
            onClick={onRepairAndRefuel}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-950 transition-colors"
          >
            <Fuel className="w-4 h-4" />
            <span>Free 100% Repair &amp; Refuel</span>
          </button>
        </div>

        {/* Switch Vehicle Category */}
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2.5">
            <Car className="w-4 h-4 text-sky-400" />
            <span>Select Personal Vehicle from Garage Fleet</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {GARAGE_VEHICLE_OPTIONS.map((cat) => {
              const spec = VEHICLE_SPECS[cat];
              const isSelected = activeCategory === cat;
              const topKmh = Math.round(spec.topSpeed * 3.0);
              return (
                <button
                  key={cat}
                  onClick={() => onSelectVehicleCategory(cat)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-slate-700 bg-slate-900/90 hover:border-slate-500 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold truncate">{spec.label}</div>
                    <div className="text-[11px] font-mono-tabular text-slate-400">
                      Top {topKmh} km/h · {spec.twoWheeler ? '2-Wheeler' : spec.openCabin ? '3-Wheeler' : '4-Wheeler'}
                    </div>
                  </div>
                  {isSelected && (
                    <span className="shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-sky-500/25 text-sky-300">
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Metallic Respray Booth */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Sparkles className="w-4 h-4 text-orange-400" />
              <span>Metallic Paint &amp; Respray Booth</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-slate-400 uppercase">{paintColor}</span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {GARAGE_PAINT_SWATCHES.map((swatch) => {
              const active = paintColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  onClick={() => onSelectPaintColor(swatch.hex)}
                  title={swatch.name}
                  className={`group flex flex-col items-center gap-1 rounded-lg border p-2 transition-colors ${
                    active ? 'border-white bg-slate-800' : 'border-slate-700 bg-slate-900 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-full border border-white/30 shadow-inner"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <span className="text-[10px] text-slate-300 truncate w-full text-center">
                    {swatch.name.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-800">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-slate-100"
          >
            Drive Out of Garage
          </button>
        </div>
      </div>
    </div>
  );
};
