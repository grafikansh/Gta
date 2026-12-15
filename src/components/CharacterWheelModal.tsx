import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Download, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../engine/audio';
import { isModelCachedInMemory } from '../engine/modelCache';
import type { CharacterRecord } from '../types/game';

interface CharacterWheelModalProps {
  open: boolean;
  characters: CharacterRecord[];
  activeCharacterId: string;
  loadingProgress: { name: string; pct: number } | null;
  onSelect: (char: CharacterRecord) => void;
  onClose: () => void;
}

export const CharacterWheelModal: React.FC<CharacterWheelModalProps> = ({
  open,
  characters,
  activeCharacterId,
  loadingProgress,
  onSelect,
  onClose,
}) => {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const wasOpenRef = useRef(false);

  // Initialize focus ONLY when modal opens (never reset on HUD ticks or character updates)
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      soundEngine.playCharacterSwitch('open');
      const idx = characters.findIndex((c) => c.id === activeCharacterId);
      setFocusedIndex(idx >= 0 ? idx : 0);
    }
    wasOpenRef.current = open;
  }, [open, activeCharacterId, characters]);

  // Clamp index if character count shrinks
  const safeIndex = characters.length > 0 ? focusedIndex % characters.length : 0;

  // Keyboard & TV D-pad support while wheel is open
  useEffect(() => {
    if (!open || characters.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        soundEngine.playCharacterSwitch('dial');
        setFocusedIndex((prev) => (prev - 1 + characters.length) % characters.length);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        soundEngine.playCharacterSwitch('dial');
        setFocusedIndex((prev) => (prev + 1) % characters.length);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        const chosen = characters[safeIndex];
        if (chosen && chosen.id !== activeCharacterId && !loadingProgress) {
          onSelect(chosen);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, characters, safeIndex, activeCharacterId, loadingProgress, onSelect]);

  if (!open || characters.length === 0) return null;

  const focused = characters[safeIndex] || characters[0];
  const dialRotation = -(safeIndex * (360 / Math.max(1, characters.length)));

  const stepFocus = (delta: number) => {
    soundEngine.playCharacterSwitch('dial');
    setFocusedIndex((prev) => (prev + delta + characters.length) % characters.length);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090f]/86 p-2 sm:p-4 safe-inset-hud pointer-events-auto"
      role="dialog"
      aria-label="Character Selection Wheel"
    >
      <div className="relative w-full max-w-3xl bg-[#0b111d]/95 border border-slate-700/90 rounded-2xl p-3 sm:p-5 flex flex-col gap-2.5 sm:gap-4 max-h-[95dvh] overflow-y-auto shadow-2xl">
        {/* Top title & close */}
        <div className="w-full flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold tracking-wider text-emerald-400 truncate">
              CHARACTER MATRIX
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              Tap an operative to focus, then transform · Position & mission preserved
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close character wheel"
            className="p-2 rounded-full bg-[#131b2b] border border-slate-700 text-slate-200 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Landscape Side-by-Side Body (Dial Left, Inspector & Switch Button Right) */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6">
          {/* Ben-10 Style Center Holographic Radial Dial (Fluid viewport height sizing) */}
          <div className="relative w-[min(64vw,54dvh,290px)] h-[min(64vw,54dvh,290px)] sm:w-[min(42vw,68dvh,310px)] sm:h-[min(42vw,68dvh,310px)] shrink-0 flex items-center justify-center">
            {/* Outer Omnitrix-inspired SVG ring */}
            <svg
              viewBox="0 0 300 300"
              className="absolute inset-0 w-full h-full transition-transform duration-300 ease-out"
              style={{ transform: `rotate(${dialRotation}deg)` }}
              aria-hidden="true"
            >
              <circle
                cx="150"
                cy="150"
                r="142"
                fill="#0b111d"
                fillOpacity="0.92"
                stroke="#1e293b"
                strokeWidth="4"
              />
              <circle
                cx="150"
                cy="150"
                r="128"
                fill="none"
                stroke={focused.accentColor || '#10b981'}
                strokeWidth="2.5"
                strokeDasharray="18 8"
              />
              <polygon
                points="150,18 164,34 136,34"
                fill={focused.accentColor || '#10b981'}
              />
              <circle
                cx="150"
                cy="150"
                r="54"
                fill="#0f172a"
                stroke={focused.accentColor || '#10b981'}
                strokeWidth="3"
              />
            </svg>

            {/* Radial Character Nodes positioned with percentage offsets so nothing clips */}
            {characters.map((char, idx) => {
              const angle =
                ((idx - safeIndex) / Math.max(1, characters.length)) * Math.PI * 2 -
                Math.PI / 2;
              const leftPct = 50 + Math.cos(angle) * 37;
              const topPct = 50 + Math.sin(angle) * 37;
              const isFocused = idx === safeIndex;
              const isCurrent = char.id === activeCharacterId;

              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => {
                    if (isFocused) {
                      if (char.id !== activeCharacterId && !loadingProgress) {
                        onSelect(char);
                      }
                    } else {
                      soundEngine.playCharacterSwitch('dial');
                      setFocusedIndex(idx);
                    }
                  }}
                  aria-label={`Select ${char.name}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    transform: `translate(-50%, -50%) scale(${isFocused ? 1.15 : 0.9})`,
                    borderColor: isFocused
                      ? char.accentColor || '#10b981'
                      : isCurrent
                        ? '#38bdf8'
                        : '#334155',
                  }}
                  className="absolute w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-[#131b2b] border-2 flex items-center justify-center overflow-hidden shadow-lg transition-all duration-200 cursor-pointer"
                >
                  {char.thumbnailDataUrl ? (
                    <img
                      src={char.thumbnailDataUrl}
                      alt={char.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span
                      className="font-display text-xs sm:text-sm font-bold"
                      style={{ color: char.accentColor || '#10b981' }}
                    >
                      {char.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  {isCurrent && (
                    <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}

            {/* Center Core Preview & Tap-to-Transform */}
            <button
              type="button"
              onClick={() => {
                if (focused.id !== activeCharacterId && !loadingProgress) {
                  onSelect(focused);
                }
              }}
              disabled={focused.id === activeCharacterId || Boolean(loadingProgress)}
              aria-label={`Transform into ${focused.name}`}
              className="relative z-10 flex flex-col items-center justify-center text-center w-24 h-24 sm:w-28 sm:h-28 rounded-full cursor-pointer disabled:cursor-default"
            >
              {focused.thumbnailDataUrl ? (
                <img
                  src={focused.thumbnailDataUrl}
                  alt={focused.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-emerald-400/80 mb-1"
                />
              ) : (
                <Sparkles
                  className="w-6 h-6 sm:w-8 sm:h-8 mb-1"
                  style={{ color: focused.accentColor || '#10b981' }}
                />
              )}
              <span className="text-[10px] sm:text-[11px] font-bold text-white leading-tight line-clamp-1 px-1">
                {focused.name}
              </span>
            </button>
          </div>

          {/* Right Panel: Smooth Carousel Controls & Active Card Details */}
          <div className="flex-1 w-full bg-[#111827] border border-slate-700/90 rounded-2xl p-3 sm:p-4 space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => stepFocus(-1)}
                aria-label="Previous character"
                className="p-2 sm:p-2.5 rounded-xl bg-[#1e293b] hover:bg-slate-700 text-slate-100 cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex-1 min-w-0 text-center">
                <h3 className="font-display text-sm sm:text-lg font-bold text-white truncate">
                  {focused.name}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 line-clamp-2">
                  {focused.description}
                </p>
                <div className="flex items-center justify-center flex-wrap gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-400 mt-1.5">
                  <span>{focused.format.toUpperCase()}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {focused.animationMode === 'clips'
                      ? `${focused.animationNames.length} Clips`
                      : focused.animationMode === 'retargeted'
                        ? 'Skeleton Retargeted'
                        : 'Procedural Motion'}
                  </span>
                  {!focused.modelUrl.startsWith('builtin://') && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-sky-400">
                        <Download className="w-3 h-3" />
                        {isModelCachedInMemory(focused.modelUrl)
                          ? 'Cached'
                          : `${(focused.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => stepFocus(1)}
                aria-label="Next character"
                className="p-2 sm:p-2.5 rounded-xl bg-[#1e293b] hover:bg-slate-700 text-slate-100 cursor-pointer shrink-0"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Character Roster Strip for 1-Tap Switching */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {characters.map((char, idx) => {
                const isFocused = idx === safeIndex;
                const isCurrent = char.id === activeCharacterId;
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playCharacterSwitch('dial');
                      setFocusedIndex(idx);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isFocused
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : isCurrent
                          ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                          : 'bg-[#162033] border-slate-700/80 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {char.name}
                  </button>
                );
              })}
            </div>

            {loadingProgress && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-emerald-300">
                  <span>Downloading {loadingProgress.name}...</span>
                  <span className="tabular-nums">{loadingProgress.pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-150"
                    style={{ width: `${loadingProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => onSelect(focused)}
              disabled={focused.id === activeCharacterId || Boolean(loadingProgress)}
              className="w-full py-2.5 sm:py-3 rounded-xl font-display font-bold text-xs sm:text-sm tracking-wider bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 transition-colors cursor-pointer"
            >
              {focused.id === activeCharacterId
                ? 'ACTIVE CHARACTER'
                : `SWITCH TO ${focused.name.toUpperCase()}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
