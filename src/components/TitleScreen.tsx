import React, { useRef } from 'react';
import { Compass, Crosshair, Play, Settings, SlidersHorizontal, Users } from 'lucide-react';

interface TitleScreenProps {
  onStart: () => void;
  onOpenCharacters: () => void;
  onOpenMissions: () => void;
  onOpenMap: () => void;
  onOpenSettings: () => void;
  onOpenAdmin: () => void;
  publishedCount: number;
  isOwnerDetected: boolean;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  onOpenCharacters,
  onOpenMissions,
  onOpenMap,
  onOpenSettings,
  onOpenAdmin,
  publishedCount,
  isOwnerDetected,
}) => {
  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);

  const handleEmblemTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current > 1200) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;
    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      onOpenAdmin();
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-6 lg:p-10 safe-inset-hud bg-gradient-to-r from-[#0b0f17]/92 via-[#0b0f17]/60 to-transparent pointer-events-auto overflow-y-auto">
      {/* Top Bar: Minimalist brand crest & subtle studio icon */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={handleEmblemTap}
          className="flex items-center gap-2.5 text-left cursor-default select-none"
          aria-label="Nexus District"
        >
          <svg
            viewBox="0 0 40 40"
            className="w-8 h-8 sm:w-10 sm:h-10 shrink-0"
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
          <span className="font-display text-sm sm:text-lg font-bold tracking-wider text-slate-100 whitespace-nowrap">
            NEXUS DISTRICT
          </span>
        </button>

        {/* Subtle icon-only studio shortcut (appears discreetly when owner account is detected) */}
        {isOwnerDetected && (
          <button
            type="button"
            onClick={onOpenAdmin}
            aria-label="Character Studio"
            title="Character Studio"
            className="w-8 h-8 rounded-lg bg-[#131b2b]/80 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Main Focal Lockup on left 42% over calm dark gradient */}
      <div className="max-w-md my-auto py-2 space-y-2.5 sm:space-y-5">
        <div>
          <svg
            viewBox="0 0 460 96"
            className="w-full max-w-[270px] sm:max-w-[390px] h-auto"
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
              MOBILE OPEN-WORLD ACTION · {publishedCount} OPERATIVES
            </text>
          </svg>
        </div>

        {/* Clean Action Menu */}
        <div className="flex flex-col gap-2 sm:gap-3 max-w-[300px] sm:max-w-xs">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="flex items-center justify-center gap-2.5 px-5 py-2.5 sm:px-6 sm:py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-display text-base sm:text-lg font-bold tracking-wide transition-all shadow-lg shadow-emerald-950/50 cursor-pointer"
          >
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
            <span>Play Game</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenCharacters}
              className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-[#131b2b] hover:bg-[#1a2438] border border-slate-700/80 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 shrink-0" />
              <span>Characters</span>
            </button>
            <button
              type="button"
              onClick={onOpenMissions}
              className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-[#131b2b] hover:bg-[#1a2438] border border-slate-700/80 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
              <span>Missions</span>
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-[#131b2b] hover:bg-[#1a2438] border border-slate-700/80 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
              <span>World Map</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-[#131b2b] hover:bg-[#1a2438] border border-slate-700/80 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-300 shrink-0" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile control hint + ultra-discreet corner studio trigger */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="text-[11px] sm:text-xs text-slate-400 tracking-wide truncate">
          Left Thumb Move · Swipe Screen Look · Tap Fire Shoot · Switch Character · Map Navigate
        </div>
        <button
          type="button"
          onClick={onOpenAdmin}
          aria-label="Open Studio"
          className="text-[10px] text-slate-600 hover:text-slate-400 shrink-0 cursor-pointer px-1"
        >
          v1.0
        </button>
      </div>
    </div>
  );
};
