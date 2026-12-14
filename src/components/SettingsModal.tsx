import React from 'react';
import { X } from 'lucide-react';
import type { ControlLayout, GameSettings, GraphicsQuality } from '../types/game';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onChange,
  onClose,
}) => {
  if (!open) return null;

  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090f]/86 p-4 pointer-events-auto"
      role="dialog"
      aria-label="Game Settings"
    >
      <div className="w-full max-w-lg bg-[#0f172a] border border-slate-700 rounded-2xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">SETTINGS</h2>
            <p className="text-xs text-slate-400">
              Saved automatically for mobile and Smart TV browsers
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Graphics Quality */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-200 block">
            Graphics Quality
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['ultra_light', 'Ultra-Light (TV/Mobile)'],
                ['balanced', 'Balanced'],
                ['high', 'High + Shadows'],
              ] as Array<[GraphicsQuality, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => update('graphicsQuality', val)}
                className={`px-2.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                  settings.graphicsQuality === val
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-[#162033] text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* FPS Performance Mode */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-200 block">
            Performance / FPS Mode
          </label>
          <div className="grid grid-cols-2 gap-2">
            {([30, 60] as const).map((fps) => (
              <button
                key={fps}
                type="button"
                onClick={() => update('fpsCap', fps)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                  settings.fpsCap === fps
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-[#162033] text-slate-300 border-slate-700'
                }`}
              >
                {fps === 30 ? '30 FPS (Battery & TV)' : '60 FPS (Smooth)'}
              </button>
            ))}
          </div>
        </div>

        {/* Control Layout */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-200 block">
            Touch Control Layout
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['auto', 'Auto Detect'],
                ['always', 'Always Show'],
                ['compact', 'Compact Buttons'],
              ] as Array<[ControlLayout, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => update('controlLayout', val)}
                className={`px-2.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                  settings.controlLayout === val
                    ? 'bg-sky-400 text-slate-950 border-sky-300'
                    : 'bg-[#162033] text-slate-300 border-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Sliders */}
        <div className="space-y-3 pt-1">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-200 font-medium">Camera Sensitivity</span>
              <span className="font-mono-tabular text-emerald-400">
                {settings.cameraSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min="0.3"
              max="2.5"
              step="0.1"
              value={settings.cameraSensitivity}
              onChange={(e) => update('cameraSensitivity', Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-200 font-medium">Joystick Sensitivity</span>
              <span className="font-mono-tabular text-emerald-400">
                {settings.joystickSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={settings.joystickSensitivity}
              onChange={(e) => update('joystickSensitivity', Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-200 font-medium">Sound Effects Volume</span>
              <span className="font-mono-tabular text-emerald-400">
                {Math.round(settings.soundVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.soundVolume}
              onChange={(e) => update('soundVolume', Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-200 font-medium">Ambient Music Volume</span>
              <span className="font-mono-tabular text-emerald-400">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.musicVolume}
              onChange={(e) => update('musicVolume', Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};
