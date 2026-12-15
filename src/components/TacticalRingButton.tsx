import React, { useRef, useState } from 'react';

export type TacticalIconKind =
  | 'fire'
  | 'aim'
  | 'reload'
  | 'medkit'
  | 'bag'
  | 'jump'
  | 'crouch'
  | 'sprint'
  | 'switch'
  | 'pickup';

interface TacticalRingButtonProps {
  icon: TacticalIconKind;
  ariaLabel: string;
  sizeClass?: string;
  active?: boolean;
  accent?: 'slate' | 'red' | 'amber' | 'emerald' | 'sky';
  badge?: string | number | null;
  subLabel?: string;
  progress?: number; // 0..1 circular progress arc (e.g., reload)
  disabled?: boolean;
  onPressStart?: () => void;
  onPressEnd?: () => void;
  onDragMove?: (dx: number, dy: number) => void;
}

const ACCENT_ACTIVE_STYLE: Record<NonNullable<TacticalRingButtonProps['accent']>, string> = {
  slate: 'ring-sky-300/90',
  red: 'ring-red-400/95',
  amber: 'ring-amber-400/95',
  emerald: 'ring-emerald-400/95',
  sky: 'ring-sky-400/95',
};

const TacticalGlyph: React.FC<{ icon: TacticalIconKind; active?: boolean }> = ({ icon, active }) => {
  const fill = active ? '#ffffff' : '#dce8f6';
  const stroke = active ? '#ffffff' : '#dce8f6';

  switch (icon) {
    case 'fire':
      // Diagonal rifle cartridge with muzzle blast rays (matches reference Row 1 Col 1)
      return (
        <svg viewBox="0 0 64 64" className="w-[62%] h-[62%] pointer-events-none" aria-hidden="true">
          <g transform="rotate(-40 32 32)">
            {/* Bullet casing & tip */}
            <path
              d="M27 12 C27 6 32 3 32 3 C32 3 37 6 37 12 L37 25 L39 27 L39 46 L25 46 L25 27 L27 25 Z"
              fill={fill}
            />
            <rect x="26" y="48" width="12" height="3.2" rx="1" fill={fill} />
            {/* Muzzle blast shards */}
            <path d="M18 22 L10 34 L19 31 Z" fill={fill} opacity="0.92" />
            <path d="M14 38 L8 50 L21 44 Z" fill={fill} opacity="0.92" />
            <path d="M46 22 L54 34 L45 31 Z" fill={fill} opacity="0.92" />
            <path d="M50 38 L56 50 L43 44 Z" fill={fill} opacity="0.92" />
          </g>
        </svg>
      );

    case 'aim':
      // Precision scope crosshair reticle (matches reference Row 1 Col 2)
      return (
        <svg viewBox="0 0 64 64" className="w-[60%] h-[60%] pointer-events-none" aria-hidden="true">
          <circle cx="32" cy="32" r="17" fill="none" stroke={stroke} strokeWidth="3.2" />
          <circle cx="32" cy="32" r="3" fill={fill} />
          <line x1="32" y1="7" x2="32" y2="23" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="32" y1="41" x2="32" y2="57" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="7" y1="32" x2="23" y2="32" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="41" y1="32" x2="57" y2="32" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );

    case 'reload':
      // Horizontal cartridge with dual curved arrows (matches reference Row 1 Col 3)
      return (
        <svg viewBox="0 0 64 64" className="w-[62%] h-[62%] pointer-events-none" aria-hidden="true">
          {/* Top curved arrow */}
          <path
            d="M19 20 C24 12 40 12 45 19"
            fill="none"
            stroke={stroke}
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <polygon points="48,22 47,12 39,19" fill={fill} />
          {/* Bottom curved arrow */}
          <path
            d="M45 44 C40 52 24 52 19 45"
            fill="none"
            stroke={stroke}
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <polygon points="16,42 17,52 25,45" fill={fill} />
          {/* Horizontal bullet */}
          <path
            d="M10 32 C10 29 15 28 21 28 L31 28 L34 27 L51 27 L51 37 L34 37 L31 36 L21 36 C15 36 10 35 10 32 Z"
            fill={fill}
          />
          <rect x="53" y="27.5" width="3" height="9" rx="1" fill={fill} />
        </svg>
      );

    case 'medkit':
      // Medical kit with cross cutout (matches reference Row 2 Col 2)
      return (
        <svg viewBox="0 0 64 64" className="w-[58%] h-[58%] pointer-events-none" aria-hidden="true">
          <path
            d="M24 18 L24 14 C24 12 25.5 11 27.5 11 L36.5 11 C38.5 11 40 12 40 14 L40 18"
            fill="none"
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 22 C12 19.5 14 18 16.5 18 L47.5 18 C50 18 52 19.5 52 22 L52 46 C52 48.5 50 50 47.5 50 L16.5 50 C14 50 12 48.5 12 46 Z M29 26 L35 26 L35 31 L40 31 L40 37 L35 37 L35 42 L29 42 L29 37 L24 37 L24 31 L29 31 Z"
            fill={fill}
          />
        </svg>
      );

    case 'bag':
      // Tactical weapon/loadout pouch (matches reference Row 2 Col 3)
      return (
        <svg viewBox="0 0 64 64" className="w-[58%] h-[58%] pointer-events-none" aria-hidden="true">
          <path
            d="M18 14 C18 11.5 20 10 22.5 10 L41.5 10 C44 10 46 11.5 46 14 L46 24 L32 33 L18 24 Z"
            fill={fill}
          />
          <path
            d="M18 27.5 L32 36.5 L46 27.5 L46 49 C46 52 43.5 54 40.5 54 L23.5 54 C20.5 54 18 52 18 49 Z"
            fill={fill}
            opacity="0.9"
          />
          <circle cx="32" cy="24" r="3" fill="#0e1a2b" />
        </svg>
      );

    case 'jump':
      // Leaping character + upward arrow (matches reference Row 3 Col 1)
      return (
        <svg viewBox="0 0 64 64" className="w-[62%] h-[62%] pointer-events-none" aria-hidden="true">
          {/* Character leaping */}
          <circle cx="25" cy="16" r="4.5" fill={fill} />
          <path
            d="M22 22 L28 22 L30 34 L25 41 L28 50 L23 51 L19 41 L21 35 L16 42 L13 39 L19 29 L16 26 L21 22 Z"
            fill={fill}
          />
          {/* Rifle held forward */}
          <path d="M12 27 L31 32 L30 34.5 L11 29.5 Z" fill={fill} />
          {/* Upward jump arrow */}
          <path d="M44 45 L44 25" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <polygon points="44,16 37,26 51,26" fill={fill} />
        </svg>
      );

    case 'crouch':
      // Kneeling character aiming weapon (matches reference Row 3 Col 2)
      return (
        <svg viewBox="0 0 64 64" className="w-[62%] h-[62%] pointer-events-none" aria-hidden="true">
          <circle cx="34" cy="20" r="4.5" fill={fill} />
          {/* Rifle */}
          <path d="M10 27 L34 27 L34 30 L24 30 L22 33 L19 33 L20 30 L10 29 Z" fill={fill} />
          {/* Kneeling body */}
          <path
            d="M31 26 L38 27 L39 38 L47 46 L43 50 L34 42 L26 42 L26 50 L21 50 L21 38 L29 37 L27 31 Z"
            fill={fill}
          />
        </svg>
      );

    case 'sprint':
      // Fast sprint bolt
      return (
        <svg viewBox="0 0 64 64" className="w-[56%] h-[56%] pointer-events-none" aria-hidden="true">
          <polygon points="36,8 16,35 30,35 26,56 48,28 34,28" fill={fill} />
        </svg>
      );

    case 'switch':
      // Character morph / switch icon
      return (
        <svg viewBox="0 0 64 64" className="w-[58%] h-[58%] pointer-events-none" aria-hidden="true">
          <circle cx="24" cy="21" r="6" fill={fill} />
          <path d="M13 43 C13 34 18 30 24 30 C30 30 35 34 35 43 Z" fill={fill} />
          <path d="M41 16 L51 24 L41 32 L41 26 L34 26 L34 22 L41 22 Z" fill={fill} />
          <path d="M43 48 L33 40 L43 32 L43 38 L50 38 L50 42 L43 42 Z" fill={fill} opacity="0.88" />
        </svg>
      );

    case 'pickup':
      return (
        <svg viewBox="0 0 64 64" className="w-[56%] h-[56%] pointer-events-none" aria-hidden="true">
          <path d="M32 12 L32 40" stroke={stroke} strokeWidth="4.5" strokeLinecap="round" />
          <polygon points="32,48 21,35 43,35" fill={fill} />
          <rect x="16" y="49" width="32" height="4.5" rx="2" fill={fill} />
        </svg>
      );
  }
};

export const TacticalRingButton: React.FC<TacticalRingButtonProps> = ({
  icon,
  ariaLabel,
  sizeClass = 'w-12 h-12 sm:w-14 sm:h-14 [@media(max-height:460px)]:w-11 [@media(max-height:460px)]:h-11',
  active = false,
  accent = 'slate',
  badge = null,
  subLabel,
  progress = 0,
  disabled = false,
  onPressStart,
  onPressEnd,
  onDragMove,
}) => {
  const [pressed, setPressed] = useState(false);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPointerDownAtRef = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.stopPropagation();
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    lastPointerDownAtRef.current = performance.now();
    const wasEmpty = pointersRef.current.size === 0;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setPressed(true);
    if (wasEmpty) {
      onPressStart?.();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    e.stopPropagation();
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (onDragMove && (dx !== 0 || dy !== 0)) {
      onDragMove(dx, dy);
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.stopPropagation();
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      setPressed(false);
      onPressEnd?.();
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.blur();
    if (disabled) return;
    // Allow keyboard / accessibility clicks when pointerdown did not already trigger
    if (performance.now() - lastPointerDownAtRef.current > 450) {
      onPressStart?.();
      onPressEnd?.();
    }
  };

  const isLit = pressed || active;
  const ringRadius = 28;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(1, progress)));

  const outerRingBg =
    accent === 'red' && isLit
      ? 'rgba(239, 68, 68, 0.42)'
      : accent === 'amber' && isLit
        ? 'rgba(245, 158, 11, 0.38)'
        : accent === 'emerald' && isLit
          ? 'rgba(16, 185, 129, 0.38)'
          : accent === 'sky' && isLit
            ? 'rgba(56, 189, 248, 0.38)'
            : 'rgba(128, 158, 194, 0.28)';

  const innerDiscBg =
    accent === 'red' && isLit
      ? 'rgba(220, 38, 38, 0.65)'
      : accent === 'amber' && isLit
        ? 'rgba(217, 119, 6, 0.62)'
        : accent === 'emerald' && isLit
          ? 'rgba(16, 185, 129, 0.56)'
          : accent === 'sky' && isLit
            ? 'rgba(14, 165, 233, 0.56)'
            : isLit
              ? 'rgba(148, 180, 218, 0.56)'
              : 'rgba(98, 128, 164, 0.38)';

  return (
    <button
      type="button"
      tabIndex={-1}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={active}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onLostPointerCapture={finishPointer}
      onContextMenu={(e) => e.preventDefault()}
      onClick={handleClick}
      className={`relative ${sizeClass} rounded-full flex items-center justify-center touch-none select-none cursor-pointer transition-transform duration-75 ${
        pressed ? 'scale-92' : 'scale-100'
      } ${disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
      style={{
        background: outerRingBg,
        border: `2px solid ${isLit ? 'rgba(226, 240, 255, 0.85)' : 'rgba(164, 192, 224, 0.55)'}`,
        boxShadow: '0 4px 14px rgba(3, 8, 18, 0.45)',
      }}
    >
      {/* Dark inner moat ring matching reference FPS button */}
      <span
        className={`w-[82%] h-[82%] rounded-full flex items-center justify-center pointer-events-none ${
          active ? `ring-2 ${ACCENT_ACTIVE_STYLE[accent]}` : ''
        }`}
        style={{
          background: 'rgba(9, 17, 30, 0.78)',
          padding: '3px',
        }}
      >
        {/* Translucent frosted inner disc */}
        <span
          className="w-full h-full rounded-full flex items-center justify-center relative"
          style={{
            background: innerDiscBg,
            border: `1.5px solid ${isLit ? 'rgba(241, 248, 255, 0.9)' : 'rgba(192, 214, 240, 0.65)'}`,
          }}
        >
          <TacticalGlyph icon={icon} active={isLit} />
        </span>
      </span>

      {/* Optional circular progress ring (e.g., reloading) */}
      {progress > 0 && (
        <svg
          viewBox="0 0 64 64"
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx="32"
            cy="32"
            r={ringRadius}
            fill="none"
            stroke="#fbbf24"
            strokeWidth="3.5"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        </svg>
      )}

      {/* Optional compact count badge (medkit count / ammo swap) */}
      {badge !== null && badge !== undefined && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#0b1322] border border-slate-400/70 text-[10px] font-mono-tabular font-bold text-white flex items-center justify-center pointer-events-none shadow">
          {badge}
        </span>
      )}

      {/* Optional tiny sub-label below icon inside edge */}
      {subLabel && (
        <span className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 text-[9px] font-bold tracking-wider text-slate-200/90 whitespace-nowrap pointer-events-none drop-shadow">
          {subLabel}
        </span>
      )}
    </button>
  );
};
