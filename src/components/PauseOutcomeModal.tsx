import React from 'react';
import { Home, Play, RotateCcw, Settings } from 'lucide-react';
import type { GameStateMode, HudSnapshot } from '../types/game';

interface PauseOutcomeModalProps {
  mode: GameStateMode;
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export const PauseOutcomeModal: React.FC<PauseOutcomeModalProps> = ({
  mode,
  hud,
  onResume,
  onRestart,
  onOpenSettings,
  onMainMenu,
}) => {
  if (mode !== 'paused' && mode !== 'gameover') return null;

  const isPaused = mode === 'paused';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090f]/82 p-3 sm:p-4 safe-inset-hud pointer-events-auto"
      role="dialog"
      aria-label={isPaused ? 'Game Paused' : 'Defeated'}
    >
      <div className="w-full max-w-md bg-[#0f172a] border border-slate-700 rounded-2xl p-4 sm:p-6 space-y-3 sm:space-y-4 text-center shadow-2xl max-h-[95dvh] overflow-y-auto">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-wider">
            {isPaused ? 'PAUSED' : 'OPERATIVE DOWN'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {isPaused
              ? 'Simulation halted'
              : 'Health depleted — redeploy to continue'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-left">
          <div className="bg-[#162033] border border-slate-800 rounded-xl p-2.5 sm:p-3">
            <div className="text-[11px] text-slate-400">Score</div>
            <div className="font-mono-tabular text-base sm:text-lg font-bold text-emerald-400">
              {hud.score}
            </div>
          </div>
          <div className="bg-[#162033] border border-slate-800 rounded-xl p-2.5 sm:p-3">
            <div className="text-[11px] text-slate-400">Eliminations</div>
            <div className="font-mono-tabular text-base sm:text-lg font-bold text-white">
              {hud.kills}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="sm:col-span-2 w-full py-2.5 sm:py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="sm:col-span-2 w-full py-2.5 sm:py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Try Again</span>
            </button>
          )}

          {isPaused && (
            <>
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full py-2.5 rounded-xl bg-[#162033] hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-2.5 rounded-xl bg-[#162033] hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onMainMenu}
            className="sm:col-span-2 w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
