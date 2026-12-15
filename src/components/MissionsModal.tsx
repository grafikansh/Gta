import React from 'react';
import { CheckCircle2, Crosshair, Play, X } from 'lucide-react';
import { MISSIONS } from '../game/worldData';
import type { MissionState } from '../types/game';

interface MissionsModalProps {
  open: boolean;
  missionState: MissionState;
  onStartMission: (missionId: string) => void;
  onClose: () => void;
}

export const MissionsModal: React.FC<MissionsModalProps> = ({
  open,
  missionState,
  onStartMission,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090f]/86 p-2 sm:p-4 safe-inset-hud pointer-events-auto"
      role="dialog"
      aria-label="Missions"
    >
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-2xl p-3.5 sm:p-5 flex flex-col gap-3 sm:gap-4 max-h-[95dvh]">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">DISTRICT MISSIONS</h2>
            <p className="text-xs text-slate-400">
              Completed {missionState.completedMissionIds.length} of {MISSIONS.length} operations
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close missions"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto pr-1">
          {MISSIONS.map((m) => {
            const isActive = missionState.activeMissionId === m.id;
            const isDone = missionState.completedMissionIds.includes(m.id);

            return (
              <div
                key={m.id}
                className={`p-4 rounded-xl border transition-colors ${
                  isActive
                    ? 'bg-[#132036] border-amber-400/70'
                    : 'bg-[#131b2b] border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-semibold text-amber-400">{m.district}</span>
                      <span aria-hidden="true">·</span>
                      <span>{m.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">+{m.rewardScore} pts</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                      <span>{m.title}</span>
                      {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                    </h3>
                    <p className="text-xs text-slate-300">{m.description}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onStartMission(m.id);
                      onClose();
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isActive ? 'Active' : isDone ? 'Replay' : 'Start'}</span>
                  </button>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {m.objectives.map((obj) => {
                    const prog = isActive
                      ? missionState.objectiveProgress[obj.id] ?? 0
                      : isDone
                        ? obj.targetCount
                        : 0;
                    return (
                      <div
                        key={obj.id}
                        className="flex items-center justify-between text-xs text-slate-300 bg-[#0b111d] px-2.5 py-1.5 rounded-lg"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Crosshair className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{obj.label}</span>
                        </span>
                        <span className="font-mono-tabular text-emerald-400 ml-2">
                          {prog}/{obj.targetCount}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
