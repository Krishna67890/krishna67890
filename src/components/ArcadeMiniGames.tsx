import React, { useEffect, useRef, useState } from 'react';
import { X, RotateCcw, Hammer, Trophy } from 'lucide-react';
import { audioEngine } from '../game/audioEngine';

interface ArcadeModalProps {
  gameId: '2048' | 'tictactoe' | 'pong' | 'sudoku' | 'blockbuilder';
  builtBlocks: Array<[number, number, number, string]>;
  onAddVoxelBlock: (x: number, y: number, z: number, color: string) => void;
  onRecordGamePlayed: () => void;
  onClose: () => void;
}

// ---------- 2048 ----------
function spawnTile(board: number[]): number[] {
  const empty = board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
  if (empty.length === 0) return board;
  const next = [...board];
  next[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.85 ? 2 : 4;
  return next;
}

function slideRowLeft(row: number[]): { row: number[]; gained: number } {
  const filtered = row.filter((v) => v !== 0);
  let gained = 0;
  for (let i = 0; i < filtered.length - 1; i++) {
    if (filtered[i] === filtered[i + 1]) {
      filtered[i] *= 2;
      gained += filtered[i];
      filtered[i + 1] = 0;
      i++;
    }
  }
  const merged = filtered.filter((v) => v !== 0);
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

const Game2048: React.FC<{ onWinOrPlay: () => void }> = ({ onWinOrPlay }) => {
  const [board, setBoard] = useState<number[]>(() => spawnTile(spawnTile(Array(16).fill(0))));
  const [score, setScore] = useState(0);

  const move = (dir: 'left' | 'right' | 'up' | 'down') => {
    let next = [...board];
    let totalGained = 0;
    const get = (r: number, c: number) => next[r * 4 + c];
    const set = (r: number, c: number, v: number) => {
      next[r * 4 + c] = v;
    };

    for (let i = 0; i < 4; i++) {
      let line: number[] = [];
      for (let j = 0; j < 4; j++) {
        if (dir === 'left') line.push(get(i, j));
        if (dir === 'right') line.push(get(i, 3 - j));
        if (dir === 'up') line.push(get(j, i));
        if (dir === 'down') line.push(get(3 - j, i));
      }
      const { row, gained } = slideRowLeft(line);
      totalGained += gained;
      for (let j = 0; j < 4; j++) {
        if (dir === 'left') set(i, j, row[j]);
        if (dir === 'right') set(i, 3 - j, row[j]);
        if (dir === 'up') set(j, i, row[j]);
        if (dir === 'down') set(3 - j, i, row[j]);
      }
    }

    if (next.some((v, idx) => v !== board[idx])) {
      next = spawnTile(next);
      setBoard(next);
      setScore((s) => s + totalGained);
      audioEngine.playUiClick();
      onWinOrPlay();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="font-mono-tabular text-amber-300">Score: {score}</span>
        <button
          onClick={() => {
            setBoard(spawnTile(spawnTile(Array(16).fill(0))));
            setScore(0);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2 bg-slate-900 p-3 rounded-lg border border-slate-700 max-w-xs mx-auto">
        {board.map((val, i) => (
          <div
            key={i}
            className={`h-14 rounded flex items-center justify-center font-mono-tabular font-bold text-lg ${
              val === 0
                ? 'bg-slate-800/70 text-slate-600'
                : val >= 64
                  ? 'bg-amber-500 text-slate-950'
                  : val >= 16
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-sky-500/80 text-slate-950'
            }`}
          >
            {val || ''}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-2">
        {(['left', 'up', 'down', 'right'] as const).map((d) => (
          <button
            key={d}
            onClick={() => move(d)}
            className="px-3 py-2 rounded bg-slate-800 hover:bg-emerald-600 hover:text-slate-950 text-xs font-semibold capitalize transition-colors"
          >
            {d}
          </button>
        ))}
      </div>
    </div>
  );
};

// ---------- Tic Tac Toe ----------
const GameTicTacToe: React.FC<{ onWinOrPlay: () => void }> = ({ onWinOrPlay }) => {
  const [cells, setCells] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  const getWinner = (b: Array<'X' | 'O' | null>) => {
    for (const [a, c, d] of lines) {
      if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
    }
    return b.every(Boolean) ? 'Draw' : null;
  };

  const winner = getWinner(cells);

  const handleClick = (idx: number) => {
    if (cells[idx] || winner) return;
    const next = [...cells];
    next[idx] = 'X';
    if (!getWinner(next)) {
      const empties = next.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
      if (empties.length > 0) {
        const aiPick = empties[Math.floor(Math.random() * empties.length)];
        next[aiPick] = 'O';
      }
    }
    setCells(next);
    audioEngine.playUiClick();
    onWinOrPlay();
  };

  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-300">
        {winner ? (winner === 'Draw' ? 'Match Draw!' : `${winner} Wins!`) : 'Your Turn (X) vs Studio AI (O)'}
      </p>
      <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto">
        {cells.map((v, i) => (
          <button
            key={i}
            onClick={() => handleClick(i)}
            className="h-18 rounded bg-slate-800 border border-slate-700 hover:border-sky-400 text-2xl font-display font-bold text-slate-100"
          >
            <span className={v === 'X' ? 'text-emerald-400' : 'text-rose-400'}>{v ?? ''}</span>
          </button>
        ))}
      </div>
      <button
        onClick={() => setCells(Array(9).fill(null))}
        className="px-4 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
      >
        New Match
      </button>
    </div>
  );
};

// ---------- Cyber Pong ----------
const GamePong: React.FC<{ onWinOrPlay: () => void }> = ({ onWinOrPlay }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scores, setScores] = useState({ player: 0, cpu: 0 });
  const paddleYRef = useRef(110);

  useEffect(() => {
    onWinOrPlay();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    let bx = 200;
    let by = 130;
    let vx = 3.2;
    let vy = 2.4;
    let cpuY = 110;
    let raf = 0;

    const loop = () => {
      bx += vx;
      by += vy;
      if (by < 8 || by > 252) vy *= -1;
      if (cpuY + 30 < by) cpuY += 2.3;
      else cpuY -= 2.3;

      if (bx < 22 && by > paddleYRef.current && by < paddleYRef.current + 60) {
        vx = Math.abs(vx) * 1.03;
        audioEngine.playUiClick();
      }
      if (bx > 378 && by > cpuY && by < cpuY + 60) {
        vx = -Math.abs(vx);
      }

      if (bx < 0) {
        setScores((s) => ({ ...s, cpu: s.cpu + 1 }));
        bx = 200;
        by = 130;
        vx = 3.2;
      } else if (bx > 400) {
        setScores((s) => ({ ...s, player: s.player + 1 }));
        bx = 200;
        by = 130;
        vx = -3.2;
      }

      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, 400, 260);
      ctx.strokeStyle = 'rgba(148,163,184,0.25)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(200, 0);
      ctx.lineTo(200, 260);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#00ff88';
      ctx.fillRect(10, paddleYRef.current, 10, 60);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(380, cpuY, 10, 60);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="space-y-3 text-center">
      <div className="flex justify-center gap-8 text-sm font-mono-tabular">
        <span className="text-emerald-400">You: {scores.player}</span>
        <span className="text-rose-400">CPU: {scores.cpu}</span>
      </div>
      <canvas
        ref={canvasRef}
        width={400}
        height={260}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          paddleYRef.current = Math.max(0, Math.min(200, ((e.clientY - rect.top) / rect.height) * 260 - 30));
        }}
        className="w-full max-w-[400px] mx-auto rounded border border-slate-700 cursor-none"
      />
      <p className="text-xs text-slate-400">Move your mouse vertically over the arena to control the left paddle.</p>
    </div>
  );
};

// ---------- Mini Sudoku (4x4 Quick Logic) ----------
const INITIAL_SUDOKU = [
  1, 0, 0, 4,
  0, 4, 1, 0,
  0, 1, 4, 0,
  4, 0, 0, 1,
];
const SOLUTION_SUDOKU = [
  1, 2, 3, 4,
  3, 4, 1, 2,
  2, 1, 4, 3,
  4, 3, 2, 1,
];

const GameSudoku: React.FC<{ onWinOrPlay: () => void }> = ({ onWinOrPlay }) => {
  const [grid, setGrid] = useState<number[]>([...INITIAL_SUDOKU]);
  const solved = grid.every((v, i) => v === SOLUTION_SUDOKU[i]);

  const cycleCell = (i: number) => {
    if (INITIAL_SUDOKU[i] !== 0 || solved) return;
    const next = [...grid];
    next[i] = (next[i] % 4) + 1;
    setGrid(next);
    audioEngine.playUiClick();
    onWinOrPlay();
  };

  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-300">
        {solved ? 'Sudoku Solved! Logic verified.' : 'Click blank tiles to fill numbers 1–4 without repeating in rows, columns, or 2×2 boxes.'}
      </p>
      <div className="grid grid-cols-4 gap-2 max-w-[240px] mx-auto">
        {grid.map((val, i) => {
          const locked = INITIAL_SUDOKU[i] !== 0;
          return (
            <button
              key={i}
              onClick={() => cycleCell(i)}
              className={`h-12 rounded font-mono-tabular font-bold text-lg border ${
                locked
                  ? 'bg-slate-800 border-slate-700 text-slate-400 cursor-default'
                  : 'bg-slate-900 border-violet-500/50 text-violet-300 hover:border-violet-400'
              }`}
            >
              {val || '·'}
            </button>
          );
        })}
      </div>
      {solved && (
        <div className="inline-flex items-center gap-2 text-emerald-400 text-sm font-medium">
          <Trophy className="w-4 h-4" /> Grid Complete
        </div>
      )}
    </div>
  );
};

// ---------- 3D BlockQuest Sandbox Builder ----------
const BLOCK_PALETTE = ['#00ff88', '#38bdf8', '#f59e0b', '#f43f5e', '#a78bfa'];

const BlockQuestBuilder: React.FC<{
  builtBlocks: Array<[number, number, number, string]>;
  onAddVoxelBlock: (x: number, y: number, z: number, color: string) => void;
}> = ({ builtBlocks, onAddVoxelBlock }) => {
  const [selectedColor, setSelectedColor] = useState(BLOCK_PALETTE[0]);

  const placeAtCell = (gx: number, gz: number) => {
    const worldX = 23 + (gx - 2) * 1.4;
    const worldZ = -14 + (gz - 2) * 1.4;
    const stackCount = builtBlocks.filter(
      ([bx, , bz]) => Math.abs(bx - worldX) < 0.2 && Math.abs(bz - worldZ) < 0.2
    ).length;
    const worldY = 0.7 + stackCount * 1.1;
    audioEngine.playCollectible();
    onAddVoxelBlock(worldX, worldY, worldZ, selectedColor);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>Blocks placed in MCOERC Game Studio: <strong className="font-mono-tabular text-amber-300">{builtBlocks.length} / 5 required</strong></span>
        <div className="flex items-center gap-1.5">
          {BLOCK_PALETTE.map((hex) => (
            <button
              key={hex}
              onClick={() => setSelectedColor(hex)}
              className={`w-6 h-6 rounded border-2 ${selectedColor === hex ? 'border-white scale-110' : 'border-transparent'}`}
              style={{ backgroundColor: hex }}
              aria-label={`Select color ${hex}`}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-5 gap-2 max-w-xs mx-auto bg-slate-900 p-3 rounded-lg border border-slate-700">
        {Array.from({ length: 25 }).map((_, idx) => {
          const gx = idx % 5;
          const gz = Math.floor(idx / 5);
          const worldX = 23 + (gx - 2) * 1.4;
          const worldZ = -14 + (gz - 2) * 1.4;
          const stack = builtBlocks.filter(
            ([bx, , bz]) => Math.abs(bx - worldX) < 0.2 && Math.abs(bz - worldZ) < 0.2
          );
          const topColor = stack[stack.length - 1]?.[3];
          return (
            <button
              key={idx}
              onClick={() => placeAtCell(gx, gz)}
              className="h-12 rounded border border-slate-700 hover:border-amber-400 flex items-center justify-center font-mono-tabular text-xs font-bold transition-colors"
              style={{ backgroundColor: topColor ? `${topColor}33` : '#0f172a', color: topColor || '#94a3b8' }}
            >
              {stack.length > 0 ? `${stack.length}x` : '+'}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-400 text-center">
        Each tile spawns a real 3D voxel block on the World 6 MCOERC Game Studio Sandbox Pad!
      </p>
    </div>
  );
};

export const ArcadeMiniGameModal: React.FC<ArcadeModalProps> = ({
  gameId,
  builtBlocks,
  onAddVoxelBlock,
  onRecordGamePlayed,
  onClose,
}) => {
  const titles: Record<ArcadeModalProps['gameId'], string> = {
    '2048': '2048 Arcade Edition',
    tictactoe: 'Tic Tac Toe AI',
    pong: 'Cyber Pong',
    sudoku: 'Sudoku Logic Grid',
    blockbuilder: '3D BlockQuest Sandbox Builder',
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#0d1420] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-5">
          <div className="flex items-center gap-2">
            {gameId === 'blockbuilder' && <Hammer className="w-5 h-5 text-amber-400" />}
            <h2 className="font-display text-xl font-bold text-white">{titles[gameId]}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
            aria-label="Close arcade game"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {gameId === '2048' && <Game2048 onWinOrPlay={onRecordGamePlayed} />}
        {gameId === 'tictactoe' && <GameTicTacToe onWinOrPlay={onRecordGamePlayed} />}
        {gameId === 'pong' && <GamePong onWinOrPlay={onRecordGamePlayed} />}
        {gameId === 'sudoku' && <GameSudoku onWinOrPlay={onRecordGamePlayed} />}
        {gameId === 'blockbuilder' && (
          <BlockQuestBuilder builtBlocks={builtBlocks} onAddVoxelBlock={onAddVoxelBlock} />
        )}
      </div>
    </div>
  );
};
