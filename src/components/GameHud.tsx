import React, { useEffect, useRef, useState } from 'react';
import { Hand, Maximize2, Pause, Volume2, VolumeX } from 'lucide-react';
import { WEAPONS } from '../game/worldData';
import type { GameSettings, HudSnapshot } from '../types/game';
import { MinimapCanvas } from './MinimapCanvas';
import { TacticalRingButton } from './TacticalRingButton';

interface GameHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onJoystickMove: (x: number, y: number) => void;
  onCameraSwipe: (dx: number, dy: number) => void;
  onRecenterCamera: () => void;
  onShootStart: () => void;
  onShootEnd: () => void;
  onToggleAim: (active: boolean) => void;
  onToggleCrouch: (active: boolean) => void;
  onJump: () => void;
  onToggleSprint: (active: boolean) => void;
  onReload: () => void;
  onUseMedkit: () => void;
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
  onRecenterCamera,
  onShootStart,
  onShootEnd,
  onToggleAim,
  onToggleCrouch,
  onJump,
  onToggleSprint,
  onReload,
  onUseMedkit,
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
  const [joyActive, setJoyActive] = useState(false);

  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const joyRadiusRef = useRef(40);
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const lookDownAt = useRef(0);
  const lookMoved = useRef(false);
  const lastLookTapAt = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setGhostHp(hud.hp), 280);
    return () => clearTimeout(t);
  }, [hud.hp]);

  // Clear active pointer locks cleanly on blur/hide so nothing sticks
  useEffect(() => {
    const clearStuck = () => {
      joyPointerId.current = null;
      lookPointerId.current = null;
      setJoyActive(false);
      setJoyKnob({ x: 0, y: 0 });
      onJoystickMove(0, 0);
      onShootEnd();
    };
    window.addEventListener('blur', clearStuck);
    return () => window.removeEventListener('blur', clearStuck);
  }, [onJoystickMove, onShootEnd]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHp / hud.maxHp) * 100));
  const weaponDef = WEAPONS[hud.activeWeaponId];
  const unlockedWeaponsCount = hud.weapons.filter((w) => w.unlocked).length;
  const showHitmarker = performance.now() - hud.hitmarkerAt < 180;
  const showDamageVignette = performance.now() - hud.damageFlashAt < 260 || hpPct <= 25;

  const wpDist = hud.waypoint
    ? Math.round(Math.hypot(hud.waypoint.x - hud.playerPos.x, hud.waypoint.z - hud.playerPos.z))
    : null;

  // Virtual Joystick (independent pointerId)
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

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    joyPointerId.current = e.pointerId;
    setJoyActive(true);
    const rect = e.currentTarget.getBoundingClientRect();
    joyRadiusRef.current = Math.max(30, rect.width * 0.34);
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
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
    setJoyActive(false);
    setJoyKnob({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  // Full-Viewport Camera Look Touch Surface (independent pointerId + double-tap recenter)
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) {
      onToggleAim(!hud.isAiming);
      return;
    }
    if (lookPointerId.current !== null) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    lookDownAt.current = performance.now();
    lookMoved.current = false;
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) {
      const dx = e.clientX - lookLast.current.x;
      const dy = e.clientY - lookLast.current.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        lookMoved.current = true;
      }
      lookLast.current = { x: e.clientX, y: e.clientY };
      onCameraSwipe(dx, dy);
    } else if (e.pointerType === 'mouse' && e.buttons === 0) {
      onCameraSwipe(e.movementX * 0.7, e.movementY * 0.7);
    }
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
    const now = performance.now();
    // Double-tap on open viewport smoothly recenters camera behind player
    if (!lookMoved.current && now - lookDownAt.current < 240) {
      if (now - lastLookTapAt.current < 320) {
        onRecenterCamera();
        lastLookTapAt.current = 0;
      } else {
        lastLookTapAt.current = now;
      }
    }
  };

  const isCompact = settings.controlLayout === 'compact';
  const smRing = isCompact
    ? 'w-11 h-11 sm:w-12 sm:h-12 [@media(max-height:460px)]:w-10 [@media(max-height:460px)]:h-10'
    : 'w-12 h-12 sm:w-14 sm:h-14 [@media(max-height:460px)]:w-11 [@media(max-height:460px)]:h-11';
  const fireRing = isCompact
    ? 'w-16 h-16 sm:w-18 sm:h-18 [@media(max-height:460px)]:w-15 [@media(max-height:460px)]:h-15'
    : 'w-18 h-18 sm:w-20 sm:h-20 [@media(max-height:460px)]:w-16 [@media(max-height:460px)]:h-16';

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden safe-inset-hud"
      data-aiming={hud.isAiming ? 'true' : 'false'}
      data-crouching={hud.isCrouching ? 'true' : 'false'}
      data-sprinting={hud.isSprinting ? 'true' : 'false'}
    >
      {/* Low-HP / Damage Red Vignette */}
      {showDamageVignette && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            boxShadow: 'inset 0 0 90px rgba(239, 68, 68, 0.55)',
          }}
        />
      )}

      {/* Full-playfield Camera Swipe Surface */}
      <div
        className="fixed inset-0 pointer-events-auto touch-none"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        onLostPointerCapture={handleLookUp}
        aria-label="Camera look area"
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
              hud.isAiming ? 'translate-y-1.5' : hud.isCrouching ? 'translate-y-0.5' : ''
            }`}
          />
          <span
            className={`absolute bottom-0 w-0.5 h-2 bg-white/85 transition-transform ${
              hud.isAiming ? '-translate-y-1.5' : hud.isCrouching ? '-translate-y-0.5' : ''
            }`}
          />
          <span
            className={`absolute left-0 h-0.5 w-2 bg-white/85 transition-transform ${
              hud.isAiming ? 'translate-x-1.5' : hud.isCrouching ? 'translate-x-0.5' : ''
            }`}
          />
          <span
            className={`absolute right-0 h-0.5 w-2 bg-white/85 transition-transform ${
              hud.isAiming ? '-translate-x-1.5' : hud.isCrouching ? '-translate-x-0.5' : ''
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
      <div className="fixed top-2 left-2.5 sm:top-3.5 sm:left-4 flex flex-col gap-1.5 pointer-events-none max-w-[164px] sm:max-w-[228px]">
        <div className="bg-[#0b0f17]/86 border border-slate-700/80 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-lg">
          <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-semibold text-slate-300 mb-1">
            <span className="truncate">{hud.activeCharacterName}</span>
            <span className="font-mono-tabular text-emerald-400 shrink-0">{hud.hp} HP</span>
          </div>
          <div className="relative w-32 sm:w-44 h-2 rounded-full bg-slate-800 overflow-hidden">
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
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 mt-1 font-mono-tabular">
            <span>SCORE {hud.score}</span>
            <span>KO {hud.kills}</span>
          </div>
        </div>

        <div className="bg-[#0b0f17]/86 border border-slate-700/80 rounded-xl px-2.5 py-1 sm:px-3 sm:py-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] font-semibold text-sky-300 truncate">
              {weaponDef.name}
            </div>
            <div className="text-[9px] sm:text-[10px] text-slate-400 truncate">
              {hud.isReloading ? 'Reloading...' : hud.isCrouching ? 'Crouched' : weaponDef.role}
            </div>
          </div>
          <div className="font-mono-tabular text-sm sm:text-base font-bold text-white shrink-0">
            {hud.ammoInMag}
            <span className="text-[11px] sm:text-xs text-slate-400">/{hud.reserveAmmo}</span>
          </div>
        </div>
      </div>

      {/* TOP CENTER: Mission Objective Banner & Notifications */}
      <div className="fixed top-[112px] left-2.5 sm:top-3 sm:left-1/2 sm:-translate-x-1/2 flex flex-col items-start sm:items-center gap-1.5 pointer-events-none max-w-[232px] sm:max-w-xs">
        {hud.activeObjectiveText && (
          <div className="bg-[#0b0f17]/86 border border-amber-500/40 rounded-xl px-2.5 py-1 sm:px-3 sm:py-1.5 text-left sm:text-center shadow-lg max-w-full">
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
      <div className="fixed top-2 right-2.5 sm:top-3.5 sm:right-4 flex flex-col items-end gap-1.5 pointer-events-none">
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
            {settings.muted ? (
              <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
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

      {/* NEARBY PICKUP PROMPT (single contextual trigger) */}
      {hud.nearbyPickupLabel && (
        <div className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInteract();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-emerald-500 text-slate-950 font-bold text-xs shadow-lg cursor-pointer whitespace-nowrap border-2 border-emerald-200/80 touch-none"
          >
            <Hand className="w-4 h-4" />
            <span>Take {hud.nearbyPickupLabel}</span>
          </button>
        </div>
      )}

      {/* BOTTOM LEFT: Translucent Ring Joystick + Sprint + Character Switch */}
      <div className="fixed bottom-2.5 left-2.5 sm:bottom-4 sm:left-4 flex items-end gap-2.5 pointer-events-none">
        <div className="flex flex-col items-center gap-2 pointer-events-none">
          <div className="pointer-events-auto">
            <TacticalRingButton
              icon="sprint"
              ariaLabel="Toggle sprint"
              sizeClass="w-10 h-10 sm:w-11 sm:h-11 [@media(max-height:460px)]:w-10 [@media(max-height:460px)]:h-10"
              active={hud.isSprinting}
              accent="emerald"
              onPressStart={() => onToggleSprint(!hud.isSprinting)}
            />
          </div>

          <div
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            onLostPointerCapture={handleJoyUp}
            aria-label="Movement joystick"
            className="relative w-24 h-24 md:w-30 md:h-30 [@media(max-height:460px)]:w-23 [@media(max-height:460px)]:h-23 rounded-full flex items-center justify-center touch-none cursor-grab pointer-events-auto"
            style={{
              background: 'rgba(98, 128, 164, 0.22)',
              border: `2px solid ${joyActive ? 'rgba(210, 232, 255, 0.8)' : 'rgba(164, 192, 224, 0.5)'}`,
              boxShadow: '0 4px 14px rgba(3, 8, 18, 0.45)',
            }}
          >
            <div
              className="w-[82%] h-[82%] rounded-full flex items-center justify-center pointer-events-none"
              style={{
                border: '1.5px solid rgba(192, 214, 240, 0.35)',
                background: 'rgba(10, 18, 30, 0.45)',
              }}
            >
              <div
                className="w-10 h-10 md:w-11 md:h-11 [@media(max-height:460px)]:w-9 [@media(max-height:460px)]:h-9 rounded-full pointer-events-none shadow-md"
                style={{
                  transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                  background: joyActive ? 'rgba(220, 236, 255, 0.85)' : 'rgba(164, 192, 224, 0.68)',
                  border: '2px solid rgba(255, 255, 255, 0.9)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Dedicated GTA / Ben-10 Character Switch Ring */}
        <div className="pointer-events-auto mb-1">
          <TacticalRingButton
            icon="switch"
            ariaLabel="Open character switch wheel"
            sizeClass={smRing}
            accent="emerald"
            onPressStart={onOpenCharWheel}
          />
        </div>
      </div>

      {/* BOTTOM RIGHT: Multi-Touch Tactical FPS Circular Ring Buttons (Only Needed Actions) */}
      <div className="fixed bottom-2.5 right-2.5 sm:bottom-4 sm:right-4 flex items-end gap-2 sm:gap-2.5 pointer-events-none">
        {/* Left column of combat arc: Medkit, Weapon Bag, Crouch */}
        <div className="flex flex-col items-end gap-2 pointer-events-none mb-0.5">
          <div className="flex items-center gap-2 pointer-events-auto">
            <TacticalRingButton
              icon="medkit"
              ariaLabel="Use medkit"
              sizeClass={smRing}
              accent="emerald"
              badge={hud.medkits}
              active={hud.hp <= 40 && hud.medkits > 0}
              onPressStart={onUseMedkit}
            />
            <TacticalRingButton
              icon="bag"
              ariaLabel="Switch weapon"
              sizeClass={smRing}
              accent="sky"
              badge={unlockedWeaponsCount > 1 ? unlockedWeaponsCount : null}
              onPressStart={onCycleWeapon}
            />
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <TacticalRingButton
              icon="crouch"
              ariaLabel="Toggle crouch"
              sizeClass={smRing}
              accent="sky"
              active={hud.isCrouching}
              onPressStart={() => onToggleCrouch(!hud.isCrouching)}
            />
            <TacticalRingButton
              icon="reload"
              ariaLabel="Reload weapon"
              sizeClass={smRing}
              accent="amber"
              active={hud.isReloading}
              progress={hud.reloadProgress}
              onPressStart={onReload}
            />
          </div>
        </div>

        {/* Right primary thumb column: Aim, Jump, and Large Drag-Aim Fire Button */}
        <div className="flex flex-col items-end gap-2 pointer-events-none">
          <div className="flex items-center gap-2 pointer-events-auto">
            <TacticalRingButton
              icon="aim"
              ariaLabel="Toggle aim"
              sizeClass={smRing}
              accent="amber"
              active={hud.isAiming}
              onPressStart={() => onToggleAim(!hud.isAiming)}
            />
            <TacticalRingButton
              icon="jump"
              ariaLabel="Jump"
              sizeClass={smRing}
              accent="slate"
              onPressStart={onJump}
            />
          </div>

          <div className="pointer-events-auto pr-0.5">
            <TacticalRingButton
              icon="fire"
              ariaLabel="Fire weapon"
              sizeClass={fireRing}
              accent="red"
              onPressStart={onShootStart}
              onPressEnd={onShootEnd}
              onDragMove={onCameraSwipe}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
