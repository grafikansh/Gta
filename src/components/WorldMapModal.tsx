import React, { useEffect, useRef } from 'react';
import { MapPin, Navigation, X } from 'lucide-react';
import {
  ROAD_COORDS,
  WORLD_BUILDINGS,
  WORLD_LANDMARKS,
  WORLD_RADIUS,
} from '../game/worldData';
import type { HudSnapshot } from '../types/game';

interface WorldMapModalProps {
  open: boolean;
  hud: HudSnapshot;
  discoveredDistricts: string[];
  onSetWaypoint: (wp: { x: number; z: number; label: string } | null) => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  open,
  hud,
  discoveredDistricts,
  onSetWaypoint,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 560;
    canvas.width = size;
    canvas.height = size;

    const toPx = (val: number) => ((val + WORLD_RADIUS) / (WORLD_RADIUS * 2)) * size;
    const scalePx = (len: number) => (len / (WORLD_RADIUS * 2)) * size;

    // Terrain base
    ctx.fillStyle = '#15221c';
    ctx.fillRect(0, 0, size, size);

    // Playable perimeter ring
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, size - 8, size - 8);

    // Roads
    ctx.fillStyle = '#242c3b';
    const roadW = scalePx(12);
    for (const r of ROAD_COORDS) {
      const p = toPx(r);
      ctx.fillRect(p - roadW / 2, 0, roadW, size);
      ctx.fillRect(0, p - roadW / 2, size, roadW);
    }

    // Central Plaza circle
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(toPx(0), toPx(0), scalePx(21), 0, Math.PI * 2);
    ctx.fill();

    // Real Buildings & Cover
    for (const b of WORLD_BUILDINGS) {
      const x = toPx(b.x - b.w / 2);
      const z = toPx(b.z - b.d / 2);
      const w = Math.max(4, scalePx(b.w));
      const d = Math.max(4, scalePx(b.d));
      ctx.fillStyle = b.kind === 'landmark' ? '#10b981' : b.kind === 'cover' ? '#b45309' : '#475569';
      ctx.fillRect(x, z, w, d);
    }

    // Pickups (Weapons cyan, Medkits green)
    for (const p of hud.activePickups) {
      ctx.fillStyle = p.kind === 'medkit' ? '#22c55e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(toPx(p.x), toPx(p.z), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies (Red triangles/dots)
    for (const e of hud.enemiesOnMap) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(toPx(e.x), toPx(e.z), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Landmarks Labels
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const lm of WORLD_LANDMARKS) {
      const lx = toPx(lm.x);
      const lz = toPx(lm.z);
      const discovered = discoveredDistricts.includes(lm.district);
      ctx.fillStyle = discovered ? '#f8fafc' : '#94a3b8';
      ctx.fillText(lm.name, lx, lz - 10);
    }

    // Active Mission / Custom Waypoint
    if (hud.waypoint) {
      const wx = toPx(hud.waypoint.x);
      const wz = toPx(hud.waypoint.z);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wx, wz, 9, 0, Math.PI * 2);
      ctx.stroke();

      // Dashed nav line from player to waypoint
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(toPx(hud.playerPos.x), toPx(hud.playerPos.z));
      ctx.lineTo(wx, wz);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Player Heading Arrow
    const px = toPx(hud.playerPos.x);
    const pz = toPx(hud.playerPos.z);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-hud.playerPos.yaw);
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [open, hud, discoveredDistricts]);

  if (!open) return null;

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const nz = (e.clientY - rect.top) / rect.height;
    const worldX = Math.round((nx * 2 - 1) * WORLD_RADIUS);
    const worldZ = Math.round((nz * 2 - 1) * WORLD_RADIUS);
    onSetWaypoint({ x: worldX, z: worldZ, label: `Marker (${worldX}, ${worldZ})` });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090f]/88 p-2 sm:p-5 safe-inset-hud pointer-events-auto"
      role="dialog"
      aria-label="Open World Map"
    >
      <div className="w-full max-w-3xl bg-[#0f172a] border border-slate-700 rounded-2xl p-3 sm:p-5 flex flex-col gap-2.5 sm:gap-3 max-h-[95dvh]">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-white truncate">
              NEXUS DISTRICT TACTICAL MAP
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              Tap anywhere on the map to set a navigation marker · Discovered {discoveredDistricts.length}/5 districts
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hud.waypoint && (
              <button
                type="button"
                onClick={() => onSetWaypoint(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear Marker
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close world map"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-center sm:items-stretch overflow-y-auto">
          <div className="relative w-[min(76vw,64dvh,440px)] h-[min(76vw,64dvh,440px)] aspect-square shrink-0 rounded-xl overflow-hidden border border-slate-700">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              className="w-full h-full cursor-crosshair block"
            />
          </div>

          <div className="flex-1 w-full flex flex-col justify-between gap-3 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-slate-200">Map Legend</div>
              <div className="grid grid-cols-2 gap-2 text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                  <span>Player / Medkit</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" />
                  <span>Weapon Drop</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                  <span>Hostile Unit</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full border-2 border-amber-400 inline-block" />
                  <span>Nav Waypoint</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-200">Quick Landmarks</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {WORLD_LANDMARKS.map((lm) => (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => onSetWaypoint({ x: lm.x, z: lm.z, label: lm.name })}
                    className="w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#162033] hover:bg-slate-800 border border-slate-800 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 text-slate-200 font-medium truncate">
                      <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{lm.name}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {Math.round(Math.hypot(lm.x - hud.playerPos.x, lm.z - hud.playerPos.z))}m
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {hud.waypoint && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200">
                <Navigation className="w-4 h-4 shrink-0" />
                <span className="truncate">Guiding to: {hud.waypoint.label}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
