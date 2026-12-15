import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Hand,
  Maximize2,
  Pause,
  RefreshCw,
  Repeat,
  Shield,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { WEAPONS } from '../game/worldData';
import type { GameSettings, HudSnapshot } from '../types/game';
import { MinimapCanvas } from './MinimapCanvas';

interface GameHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onJoystickMove: (x: number, y: number) => void;
  onCameraSwipe: (dx: number, dy: number) => void;
  onShootStart: () => void;
  onShootEnd: () => void;
  onToggleAim: (active: boolean) => void;
  onJump: () => void;
  onToggleSprint: (active: boolean) => void;
  onReload: () => void;
  onCycleWeapon: () => void;
  onInteract: () => void;
  onOpenCharWheel: () => void;
  onOpenMap: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  settings,
  onJoystickMove,
  onCameraSwipe,
  onShootStart,
  onShootEnd,
  onToggleAim,
  onJump,
  onToggleSprint,
  onReload,
  onCycleWeapon,
  onInteract,
  onOpenCharWheel,
  onOpenMap,
  onPause,
  onToggleMute,
  onToggleFullscreen,
}) => {
  const [ghostHp, setGhostHp] = useState(hud.hp);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const [sprintHeld, setSprintHeld] = useState(false);

  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const mouseLookDown = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setGhostHp(hud.hp), 280);
    return () => clearTimeout(t);
  }, [hud.hp]);

  const showTouchControls = true;

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHp / hud.maxHp) * 100));
  const weaponDef = WEAPONS[hud.activeWeaponId];
  const showHitmarker = performance.now() - hud.hitmarkerAt < 180;
  const showDamageVignette = performance.now() - hud.damageFlashAt < 260 || hpPct <= 25;

  const wpDist = hud.waypoint
    ? Math.round(Math.hypot(hud.waypoint.x - hud.playerPos.x, hud.waypoint.z - hud.playerPos.z))
    : null;

  const joyRadiusRef = useRef(42);

  // Virtual Joystick Handlers
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyRadiusRef.current = Math.max(30, rect.width * 0.34);
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    const maxR = joyRadiusRef.current;
    const dx = cx - joyOrigin.current.x;
    const dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setJoyKnob({ x: kx, y: ky });
    onJoystickMove(kx / maxR, ky / maxR);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  // Camera Look Swipe / Drag Handlers (Right half & open viewport)
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) {
      onToggleAim(true);
      return;
    }
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    mouseLookDown.current = e.pointerType === 'mouse';
    if (e.pointerType === 'mouse' && e.button === 0) {
      onShootStart();
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) {
      const dx = e.clientX - lookLast.current.x;
      const dy = e.clientY - lookLast.current.y;
      lookLast.current = { x: e.clientX, y: e.clientY };
      onCameraSwipe(dx, dy);
    } else if (e.pointerType === 'mouse' && e.buttons === 0) {
      // Gentle desktop mouse look when moving over canvas
      onCameraSwipe(e.movementX * 0.7, e.movementY * 0.7);
    }
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) {
      onToggleAim(false);
      return;
    }
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
      mouseLookDown.current = false;
      onShootEnd();
    }
  };

  const btnSize =
    settings.controlLayout === 'compact'
      ? 'w-10 h-10 sm:w-11 sm:h-11 [@media(max-height:460px)]:w-9 [@media(max-height:460px)]:h-9'
      : 'w-10 h-10 sm:w-13 sm:h-13 [@media(max-height:460px)]:w-10 [@media(max-height:460px)]:h-10';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden safe-inset-hud">
      {/* Low-HP / Damage Red Vignette */}
      {showDamageVignette && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            boxShadow: 'inset 0 0 90px rgba(239, 68, 68, 0.55)',
          }}
        />
      )}

      {/* Full-playfield Camera Swipe / Mouse Fire Layer */}
      <div
        className="fixed inset-0 pointer-events-auto touch-none"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        aria-label="Camera look and fire area"
      />

      {/* Exact (0,0) Center Crosshair */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      >
        <div className="relative w-8 h-8 flex items-center justify-center">
          <div
            className={`w-1.5 h-1.5 rounded-full transition-colors ${
              showHitmarker ? 'bg-red-500' : 'bg-white'
            }`}
          />
          <span
            className={`absolute top-0 w-0.5 h-2 bg-white/85 transition-transform ${
              hud.isAiming ? 'translate-y-1' : ''
            }`}
          />
          <span
            className={`absolute bottom-0 w-0.5 h-2 bg-white/85 transition-transform ${
              hud.isAiming ? '-translate-y-1' : ''
            }`}
          />
          <span
            className={`absolute left-0 h-0.5 w-2 bg-white/85 transition-transform ${
              hud.isAiming ? 'translate-x-1' : ''
            }`}
          />
          <span
            className={`absolute right-0 h-0.5 w-2 bg-white/85 transition-transform ${
              hud.isAiming ? '-translate-x-1' : ''
            }`}
          />
          {showHitmarker && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-5 h-5 border-2 border-red-500 rotate-45 opacity-90" />
            </div>
          )}
        </div>
      </div>

      {/* TOP LEFT: Health, Character & Weapon Status */}
      <div className="fixed top-2.5 left-2.5 sm:top-4 sm:left-4 flex flex-col gap-1.5 sm:gap-2 pointer-events-none max-w-[164px] sm:max-w-[230px]">
        <div className="bg-[#0b0f17]/88 border border-slate-700/80 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-lg">
          <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-semibold text-slate-300 mb-1">
            <span className="truncate">{hud.activeCharacterName}</span>
            <span className="font-mono-tabular text-emerald-400 shrink-0">{hud.hp} HP</span>
          </div>
          <div className="relative w-32 sm:w-44 h-2 sm:h-2.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-red-400/70 transition-all duration-300"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className={`absolute inset-y-0 left-0 transition-all duration-100 ${
                hpPct > 35 ? 'bg-emerald-400' : 'bg-red-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 mt-1 sm:mt-1.5 font-mono-tabular">
            <span>SCORE {hud.score}</span>
            <span>KO {hud.kills}</span>
          </div>
        </div>

        {/* Weapon & Ammo Cluster */}
        <div className="bg-[#0b0f17]/88 border border-slate-700/80 rounded-xl px-2.5 py-1 sm:px-3 sm:py-1.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] font-semibold text-sky-300 truncate">{weaponDef.name}</div>
            <div className="text-[9px] sm:text-[10px] text-slate-400 truncate">
              {hud.isReloading ? 'Reloading...' : weaponDef.role}
            </div>
          </div>
          <div className="font-mono-tabular text-sm sm:text-base font-bold text-white shrink-0">
            {hud.ammoInMag}
            <span className="text-[11px] sm:text-xs text-slate-400">/{hud.reserveAmmo}</span>
          </div>
        </div>
      </div>

      {/* TOP CENTER (sm+) / BELOW TOP-LEFT (mobile): Mission Objective Banner & Model Download Progress */}
      <div className="fixed top-[116px] left-2.5 sm:top-3 sm:left-1/2 sm:-translate-x-1/2 flex flex-col items-start sm:items-center gap-1.5 pointer-events-none max-w-[238px] sm:max-w-xs">
        {hud.activeObjectiveText && (
          <div className="bg-[#0b0f17]/88 border border-amber-500/40 rounded-xl px-2.5 py-1 sm:px-3 sm:py-1.5 text-left sm:text-center shadow-lg max-w-full">
            <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-amber-400 font-bold truncate">
              {hud.activeMissionTitle}
            </div>
            <div className="text-[11px] sm:text-xs font-semibold text-white truncate">
              {hud.activeObjectiveText}
              {wpDist !== null ? ` · ${wpDist}m` : ''}
            </div>
          </div>
        )}

        {hud.notification && (
          <div
            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold border shadow-md max-w-full ${
              hud.notification.tone === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200'
                : hud.notification.tone === 'warn'
                  ? 'bg-red-950/90 border-red-500/60 text-red-200'
                  : 'bg-[#0f172a]/92 border-sky-500/50 text-sky-200'
            }`}
          >
            {hud.notification.text}
          </div>
        )}

        {hud.modelLoadProgress && (
          <div className="w-44 sm:w-48 bg-[#0b0f17]/95 border border-emerald-500/50 rounded-lg px-2.5 py-1.5 text-xs">
            <div className="flex justify-between text-emerald-300 mb-1">
              <span className="truncate">{hud.modelLoadProgress.name}</span>
              <span className="tabular-nums">{hud.modelLoadProgress.pct}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-400"
                style={{ width: `${hud.modelLoadProgress.pct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* TOP RIGHT: Minimap + Utility Controls */}
      <div className="fixed top-2.5 right-2.5 sm:top-4 sm:right-4 flex flex-col items-end gap-1.5 sm:gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            aria-label="Toggle landscape fullscreen"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b0f17]/88 border border-slate-700/80 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b0f17]/88 border border-slate-700/80 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b0f17]/88 border border-slate-700/80 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>

        <MinimapCanvas hud={hud} onExpand={onOpenMap} />
      </div>

      {/* NEARBY PICKUP PROMPT */}
      {hud.nearbyPickupLabel && (
        <div className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs shadow-lg cursor-pointer whitespace-nowrap"
          >
            <Hand className="w-4 h-4" />
            <span>Pick Up {hud.nearbyPickupLabel} [E]</span>
          </button>
        </div>
      )}

      {/* BOTTOM LEFT: Virtual Joystick + Character Switch Button */}
      <div
        className="fixed bottom-2.5 left-2.5 sm:bottom-5 sm:left-5 flex items-end gap-2 sm:gap-3 pointer-events-auto"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {showTouchControls && (
          <div
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            aria-label="Movement joystick"
            className="relative w-24 h-24 md:w-32 md:h-32 [@media(max-height:460px)]:w-24 [@media(max-height:460px)]:h-24 rounded-full bg-[#0b0f17]/70 border-2 border-slate-600/80 flex items-center justify-center touch-none cursor-grab"
          >
            <div
              className="w-10 h-10 md:w-12 md:h-12 [@media(max-height:460px)]:w-10 [@media(max-height:460px)]:h-10 rounded-full bg-emerald-400/85 border-2 border-white shadow-md pointer-events-none"
              style={{
                transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
              }}
            />
          </div>
        )}

        {/* Dedicated GTA / Ben-10 Character Switch Button */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onOpenCharWheel();
          }}
          aria-label="Open character switch wheel"
          className="flex flex-col items-center justify-center w-12 h-12 sm:w-14 sm:h-14 [@media(max-height:460px)]:w-12 [@media(max-height:460px)]:h-12 rounded-2xl bg-[#0f172a]/92 border-2 border-emerald-400/80 text-emerald-300 hover:bg-emerald-500/20 shadow-lg cursor-pointer"
        >
          <Users className="w-4 h-4 sm:w-5 sm:h-5" />
          <span className="text-[8px] sm:text-[9px] font-bold tracking-wider mt-0.5">SWITCH</span>
        </button>
      </div>

      {/* BOTTOM RIGHT: Mobile Touch Combat & Action Buttons */}
      <div
        className="fixed bottom-2.5 right-2.5 sm:bottom-5 sm:right-5 flex flex-col items-end gap-1.5 sm:gap-2.5 pointer-events-auto"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Top row: Weapon Switch, Reload, Aim, Sprint */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onCycleWeapon();
            }}
            aria-label="Switch weapon"
            className={`${btnSize} rounded-xl bg-[#0b0f17]/88 border border-slate-600 text-sky-300 flex flex-col items-center justify-center cursor-pointer`}
          >
            <Repeat className="w-4 h-4" />
            <span className="text-[9px] font-bold">GUN</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onReload();
            }}
            aria-label="Reload weapon"
            className={`${btnSize} rounded-xl bg-[#0b0f17]/88 border border-slate-600 text-amber-300 flex flex-col items-center justify-center cursor-pointer`}
          >
            <RefreshCw className="w-4 h-4" />
            <span className="text-[9px] font-bold">RELOAD</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleAim(!hud.isAiming);
            }}
            aria-label="Toggle aim"
            className={`${btnSize} rounded-xl border flex flex-col items-center justify-center cursor-pointer ${
              hud.isAiming
                ? 'bg-amber-500 text-slate-950 border-amber-300'
                : 'bg-[#0b0f17]/88 border-slate-600 text-slate-200'
            }`}
          >
            <Crosshair className="w-4 h-4" />
            <span className="text-[9px] font-bold">AIM</span>
          </button>

          {showTouchControls && (
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSprintHeld(true);
                onToggleSprint(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setSprintHeld(false);
                onToggleSprint(false);
              }}
              onPointerCancel={() => {
                setSprintHeld(false);
                onToggleSprint(false);
              }}
              aria-label="Sprint"
              className={`${btnSize} rounded-xl border flex flex-col items-center justify-center cursor-pointer ${
                sprintHeld
                  ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                  : 'bg-[#0b0f17]/88 border-slate-600 text-slate-200'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span className="text-[9px] font-bold">RUN</span>
            </button>
          )}
        </div>

        {/* Bottom row: Interact, Jump, Large Primary Shoot Button */}
        {showTouchControls && (
          <div className="flex items-center gap-2 sm:gap-2.5">
            {hud.nearbyPickupLabel && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.stopPropagation();
                  onInteract();
                }}
                aria-label="Pick up item"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-emerald-500 text-slate-950 font-bold flex flex-col items-center justify-center shadow-lg cursor-pointer"
              >
                <Hand className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="text-[8px] sm:text-[9px]">TAKE</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.stopPropagation();
                onJump();
              }}
              aria-label="Jump"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#0b0f17]/90 border-2 border-slate-500 text-white font-bold flex flex-col items-center justify-center cursor-pointer"
            >
              <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-[8px] sm:text-[9px]">JUMP</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onShootStart();
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onShootEnd();
              }}
              onPointerCancel={() => onShootEnd()}
              aria-label="Fire weapon"
              className="w-16 h-16 md:w-18 md:h-18 [@media(max-height:460px)]:w-15 [@media(max-height:460px)]:h-15 rounded-full bg-red-500 active:bg-red-400 border-4 border-red-200/80 text-white font-display font-bold text-xs shadow-xl flex items-center justify-center touch-none cursor-pointer"
            >
              FIRE
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
