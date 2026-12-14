import React, { useEffect, useState } from 'react';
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

  useEffect(() => {
    if (!open) return;
    soundEngine.playCharacterSwitch('open');
    const idx = characters.findIndex((c) => c.id === activeCharacterId);
    setFocusedIndex(idx >= 0 ? idx : 0);
  }, [open, activeCharacterId, characters]);

  if (!open || characters.length === 0) return null;

  const focused = characters[focusedIndex % characters.length] || characters[0];
  const dialRotation = -(focusedIndex * (360 / Math.max(1, characters.length)));

  const stepFocus = (delta: number) => {
    soundEngine.playCharacterSwitch('dial');
    setFocusedIndex((prev) => (prev + delta + characters.length) % characters.length);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090f]/82 p-4 pointer-events-auto"
      role="dialog"
      aria-label="Character Selection Wheel"
    >
      <div className="relative w-full max-w-xl flex flex-col items-center gap-4">
        {/* Top title & close */}
        <div className="w-full flex items-center justify-between px-2">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-wider text-emerald-400">
              CHARACTER MATRIX
            </h2>
            <p className="text-xs text-slate-400">
              Instant mid-world switch · Position & mission preserved
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close character wheel"
            className="p-2.5 rounded-full bg-[#131b2b] border border-slate-700 text-slate-200 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Ben-10 Style Center Holographic Radial Dial */}
        <div className="relative w-[300px] h-[300px] sm:w-[360px] sm:h-[360px] flex items-center justify-center">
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
              r="56"
              fill="#0f172a"
              stroke={focused.accentColor || '#10b981'}
              strokeWidth="3"
            />
          </svg>

          {/* Radial Character Nodes */}
          {characters.map((char, idx) => {
            const angle =
              ((idx - focusedIndex) / Math.max(1, characters.length)) * Math.PI * 2 -
              Math.PI / 2;
            const radius = 112;
            const cx = Math.cos(angle) * radius;
            const cy = Math.sin(angle) * radius;
            const isFocused = idx === focusedIndex;
            const isCurrent = char.id === activeCharacterId;

            return (
              <button
                key={char.id}
                type="button"
                onClick={() => {
                  if (isFocused) {
                    onSelect(char);
                  } else {
                    soundEngine.playCharacterSwitch('dial');
                    setFocusedIndex(idx);
                  }
                }}
                aria-label={`Select ${char.name}`}
                style={{
                  transform: `translate(${cx}px, ${cy}px) scale(${isFocused ? 1.18 : 0.92})`,
                  borderColor: isFocused
                    ? char.accentColor || '#10b981'
                    : isCurrent
                      ? '#38bdf8'
                      : '#334155',
                }}
                className="absolute w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#131b2b] border-2 flex items-center justify-center overflow-hidden shadow-lg transition-transform duration-200 cursor-pointer"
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
                    className="font-display text-sm font-bold"
                    style={{ color: char.accentColor || '#10b981' }}
                  >
                    {char.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                {isCurrent && (
                  <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}

          {/* Center Core Preview & Transform Button */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center w-28 h-28 rounded-full">
            {focused.thumbnailDataUrl ? (
              <img
                src={focused.thumbnailDataUrl}
                alt={focused.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border-2 border-emerald-400/80 mb-1"
              />
            ) : (
              <Sparkles
                className="w-8 h-8 mb-1"
                style={{ color: focused.accentColor || '#10b981' }}
              />
            )}
            <span className="text-[11px] font-bold text-white leading-tight line-clamp-1 px-1">
              {focused.name}
            </span>
          </div>
        </div>

        {/* Smooth Horizontal Carousel Controls & Active Card Details */}
        <div className="w-full bg-[#111827] border border-slate-700/90 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => stepFocus(-1)}
              aria-label="Previous character"
              className="p-2.5 rounded-xl bg-[#1e293b] hover:bg-slate-700 text-slate-100 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex-1 min-w-0 text-center">
              <div className="flex items-center justify-center gap-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                  {focused.name}
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                {focused.description}
              </p>
              <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400 mt-1.5">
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
              className="p-2.5 rounded-xl bg-[#1e293b] hover:bg-slate-700 text-slate-100 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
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
            className="w-full py-3 rounded-xl font-display font-bold text-sm tracking-wider bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 transition-colors cursor-pointer"
          >
            {focused.id === activeCharacterId
              ? 'ACTIVE CHARACTER'
              : `SWITCH TO ${focused.name.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
};
