import React, { useEffect, useRef } from 'react';
import { ROAD_COORDS, WORLD_BUILDINGS } from '../game/worldData';
import type { HudSnapshot } from '../types/game';

interface MinimapCanvasProps {
  hud: HudSnapshot;
  onExpand: () => void;
}

export const MinimapCanvas: React.FC<MinimapCanvasProps> = ({ hud, onExpand }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 128;
    const range = 52; // meters visible around player
    const scale = size / (range * 2);

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(hud.playerPos.yaw);

    const toLocalX = (wx: number) => (wx - hud.playerPos.x) * scale;
    const toLocalY = (wz: number) => (wz - hud.playerPos.z) * scale;

    // Roads
    ctx.fillStyle = '#1e293b';
    const rw = 12 * scale;
    for (const r of ROAD_COORDS) {
      const rx = toLocalX(r);
      const rz = toLocalY(r);
      ctx.fillRect(rx - rw / 2, -size, rw, size * 2);
      ctx.fillRect(-size, rz - rw / 2, size * 2, rw);
    }

    // Buildings
    for (const b of WORLD_BUILDINGS) {
      const bx = toLocalX(b.x - b.w / 2);
      const bz = toLocalY(b.z - b.d / 2);
      ctx.fillStyle = b.kind === 'landmark' ? '#10b981' : '#475569';
      ctx.fillRect(bx, bz, Math.max(3, b.w * scale), Math.max(3, b.d * scale));
    }

    // Pickups
    for (const p of hud.activePickups) {
      ctx.fillStyle = p.kind === 'medkit' ? '#22c55e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(toLocalX(p.x), toLocalY(p.z), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const e of hud.enemiesOnMap) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(toLocalX(e.x), toLocalY(e.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Waypoint edge indicator
    if (hud.waypoint) {
      const dx = (hud.waypoint.x - hud.playerPos.x) * scale;
      const dz = (hud.waypoint.z - hud.playerPos.z) * scale;
      const dist = Math.hypot(dx, dz) || 1;
      const clamped = Math.min(dist, size * 0.43);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc((dx / dist) * clamped, (dz / dist) * clamped, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Center Player Pointer (always pointing forward-up)
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2 - 6);
    ctx.lineTo(size / 2 + 4.5, size / 2 + 5);
    ctx.lineTo(size / 2, size / 2 + 2.5);
    ctx.lineTo(size / 2 - 4.5, size / 2 + 5);
    ctx.closePath();
    ctx.fill();
  }, [hud]);

  return (
    <button
      type="button"
      onClick={onExpand}
      aria-label="Open full map"
      className="relative w-22 h-22 sm:w-28 sm:h-28 [@media(max-height:460px)]:w-20 [@media(max-height:460px)]:h-20 rounded-xl overflow-hidden border-2 border-slate-700/90 bg-[#0f172a] shadow-lg cursor-pointer pointer-events-auto"
    >
      <canvas ref={canvasRef} width={128} height={128} className="w-full h-full block" />
      <span className="absolute bottom-1 right-1.5 text-[10px] font-semibold text-slate-300 bg-[#0b0f17]/80 px-1 rounded">
        MAP
      </span>
    </button>
  );
};
