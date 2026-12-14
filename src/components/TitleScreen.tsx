import React from 'react';
import { Compass, Crosshair, Play, Settings, Shield, Users } from 'lucide-react';

interface TitleScreenProps {
  onStart: () => void;
  onOpenCharacters: () => void;
  onOpenMissions: () => void;
  onOpenMap: () => void;
  onOpenSettings: () => void;
  onOpenAdmin: () => void;
  publishedCount: number;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  onOpenCharacters,
  onOpenMissions,
  onOpenMap,
  onOpenSettings,
  onOpenAdmin,
  publishedCount,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-10 bg-gradient-to-r from-[#0b0f17]/92 via-[#0b0f17]/60 to-transparent pointer-events-auto">
      {/* Top Bar: Minimalist brand crest & Owner Admin access */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <svg
            viewBox="0 0 40 40"
            className="w-10 h-10 shrink-0"
            aria-hidden="true"
          >
            <polygon
              points="20,2 37,11 37,29 20,38 3,29 3,11"
              fill="#0f172a"
              stroke="#10b981"
              strokeWidth="2.4"
            />
            <polygon
              points="20,9 29,20 20,31 11,20"
              fill="#10b981"
            />
            <circle cx="20" cy="20" r="3.5" fill="#0b0f17" />
          </svg>
          <span className="font-display text-lg font-bold tracking-wider text-slate-100 whitespace-nowrap">
            NEXUS DISTRICT
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenAdmin}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#131b2b] border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:border-emerald-500/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Shield className="w-3.5 h-3.5 text-emerald-400" />
          <span>Owner Admin</span>
        </button>
      </div>

      {/* Main Focal Lockup on left 40% over calm dark gradient */}
      <div className="max-w-md my-auto space-y-6">
        <div className="space-y-3">
          <svg
            viewBox="0 0 460 96"
            className="w-full max-w-[400px] h-auto"
            role="img"
            aria-label="Nexus District"
          >
            <path
              d="M6 16 L24 6 H452 L434 86 H6 Z"
              fill="#0f172a"
              fillOpacity="0.88"
              stroke="#10b981"
              strokeWidth="2"
            />
            <rect x="14" y="18" width="6" height="58" fill="#10b981" />
            <text
              x="34"
              y="52"
              fill="#f8fafc"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontSize="36"
              letterSpacing="3"
            >
              NEXUS DISTRICT
            </text>
            <text
              x="36"
              y="74"
              fill="#94a3b8"
              fontFamily="'Plus Jakarta Sans', sans-serif"
              fontWeight="500"
              fontSize="12.5"
              letterSpacing="1.2"
            >
              OPEN-WORLD TACTICAL ACTION · {publishedCount} OPERATIVES
            </text>
          </svg>
        </div>

        {/* Clean Action Menu */}
        <div className="flex flex-col gap-3 max-w-xs">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="flex items-center justify-center gap-3 px-6 py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-display text-lg font-bold tracking-wide transition-all shadow-lg shadow-emerald-950/50 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Play Game</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenCharacters}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#131b2b] hover:bg-[#1a2438] border border-slate-700/80 text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-emerald-400" />
              <span>Characters</span>
            </button>
            <button
              type="button"
              onClick={onOpenMissions}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#131b2b] hover:bg-[#1a2438] border border-slate-700/80 text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-4 h-4 text-amber-400" />
              <span>Missions</span>
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#131b2b] hover:bg-[#1a2438] border border-slate-700/80 text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-sky-400" />
              <span>World Map</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#131b2b] hover:bg-[#1a2438] border border-slate-700/80 text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-4 h-4 text-slate-300" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="text-xs sm:text-sm text-slate-400 tracking-wide">
        WASD / Touch Joystick Move · Drag Look · Click / Fire Shoot · C Character Wheel · M Map · Esc Pause
      </div>
    </div>
  );
};
