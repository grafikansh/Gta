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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090f]/86 p-2 sm:p-4 safe-inset-hud pointer-events-auto"
      role="dialog"
      aria-label="Game Settings"
    >
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-2xl p-3 sm:p-4 flex flex-col gap-2 sm:gap-3 max-h-[95dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">SETTINGS</h2>
            <p className="text-[11px] text-slate-400">Saved automatically on your phone</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Graphics Quality */}
        <div className="space-y-1">
          <label className="text-[11px] sm:text-xs font-semibold text-slate-200 block">
            Mobile Graphics Quality
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['ultra_light', 'Ultra-Light (Fastest)'],
                ['balanced', 'Balanced'],
                ['high', 'High Quality'],
              ] as Array<[GraphicsQuality, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => update('graphicsQuality', val)}
                className={`px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold border cursor-pointer ${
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

        {/* FPS + Control Layout side by side in landscape */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-[11px] sm:text-xs font-semibold text-slate-200 block">
              Frame Rate
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {([30, 60] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => update('fpsCap', fps)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold border cursor-pointer ${
                    settings.fpsCap === fps
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-[#162033] text-slate-300 border-slate-700'
                  }`}
                >
                  {fps === 30 ? '30 FPS (Battery)' : '60 FPS (Smooth)'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] sm:text-xs font-semibold text-slate-200 block">
              Touch Button Size
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['always', 'Standard'],
                  ['compact', 'Compact'],
                ] as Array<[ControlLayout, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => update('controlLayout', val)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold border cursor-pointer ${
                    (settings.controlLayout === 'auto' && val === 'always') ||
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
        </div>

        {/* Sliders in 2-column landscape grid */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          <div>
            <div className="flex justify-between text-[11px] sm:text-xs mb-0.5">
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
            <div className="flex justify-between text-[11px] sm:text-xs mb-0.5">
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
            <div className="flex justify-between text-[11px] sm:text-xs mb-0.5">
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
            <div className="flex justify-between text-[11px] sm:text-xs mb-0.5">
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

        {/* Camera Behavior Toggles + Done */}
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => update('autoFollowCamera', !settings.autoFollowCamera)}
            className={`px-2 py-2 rounded-xl text-[11px] sm:text-xs font-semibold border cursor-pointer ${
              settings.autoFollowCamera
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/70'
                : 'bg-[#162033] text-slate-300 border-slate-700'
            }`}
          >
            Auto-Follow: {settings.autoFollowCamera ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => update('invertLookY', !settings.invertLookY)}
            className={`px-2 py-2 rounded-xl text-[11px] sm:text-xs font-semibold border cursor-pointer ${
              settings.invertLookY
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/70'
                : 'bg-[#162033] text-slate-300 border-slate-700'
            }`}
          >
            Invert Look Y: {settings.invertLookY ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs sm:text-sm cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
