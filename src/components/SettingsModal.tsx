import React from 'react';
import type { PrivacySettings, WeatherType } from '../game/types';
import type { GraphicsQuality, ThemeMode } from '../lib/preferences';
import { Shield, Volume2, Sun, Moon, Monitor, Video, LogOut, X } from 'lucide-react';

interface SettingsModalProps {
  email: string;
  privacy: PrivacySettings;
  weather: WeatherType;
  muted: boolean;
  volume: number;
  theme: ThemeMode;
  graphicsQuality: GraphicsQuality;
  cameraMotion: boolean;
  onUpdatePrivacy: (next: PrivacySettings) => void;
  onChangeWeather: (w: WeatherType) => void;
  onChangeTimePreset: (t: number, auto: boolean) => void;
  onToggleMute: () => void;
  onChangeVolume: (v: number) => void;
  onChangeTheme: (t: ThemeMode) => void;
  onChangeGraphicsQuality: (q: GraphicsQuality) => void;
  onChangeCameraMotion: (enabled: boolean) => void;
  onSignOut: () => void;
  onClose: () => void;
}

const WEATHERS: WeatherType[] = [
  'sunny',
  'cloudy',
  'light_rain',
  'heavy_rain',
  'thunderstorm',
  'misty_morning',
  'windy',
  'sunset',
  'night',
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  email,
  privacy,
  weather,
  muted,
  volume,
  theme,
  graphicsQuality,
  cameraMotion,
  onUpdatePrivacy,
  onChangeWeather,
  onChangeTimePreset,
  onToggleMute,
  onChangeVolume,
  onChangeTheme,
  onChangeGraphicsQuality,
  onChangeCameraMotion,
  onSignOut,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-40 bg-stone-900/60 flex items-center justify-center p-4">
      <div className="bg-[#FAF8F2] text-[#1C1917] dark:bg-stone-950 dark:text-stone-100 w-full max-w-lg rounded-xl border border-stone-300 dark:border-white/15 shadow-xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="p-5 border-b border-stone-200 dark:border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Safety, Graphics &amp; Environment</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">Signed in as {email}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scroll space-y-5">
          {/* Display Theme, Graphics & Camera */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
              <Monitor className="w-4 h-4 text-amber-600 dark:text-amber-300" /> Display, Graphics &amp; Camera
            </div>
            <div className="flex items-center justify-between p-3 bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-lg">
              <span className="text-xs font-medium">Theme Mode</span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-stone-100 dark:bg-white/10">
                <button
                  type="button"
                  onClick={() => onChangeTheme('light')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                    theme === 'light'
                      ? 'bg-amber-400 text-stone-950'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" /> Light
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('dark')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                    theme === 'dark'
                      ? 'bg-amber-400 text-stone-950'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" /> Dark
                </button>
              </div>
            </div>

            <div className="p-3 bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-lg space-y-2">
              <div className="text-xs font-medium">Graphics Quality</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['low', 'medium', 'high'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChangeGraphicsQuality(q)}
                    className={`py-1.5 rounded-md text-xs font-bold capitalize border ${
                      graphicsQuality === q
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-stone-50 dark:bg-white/5 border-stone-200 dark:border-white/10'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between p-3 bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-lg">
              <span className="text-xs font-medium flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                Camera Auto-Reset / Cinematic Mode
              </span>
              <button
                type="button"
                onClick={() => onChangeCameraMotion(!cameraMotion)}
                className={`px-3 py-1 rounded-md text-xs font-bold ${
                  cameraMotion
                    ? 'bg-emerald-700 text-white'
                    : 'bg-stone-200 text-stone-800 dark:bg-white/10 dark:text-stone-200'
                }`}
              >
                {cameraMotion ? 'Enabled' : 'Steady'}
              </button>
            </div>
          </div>

          {/* Privacy & Safety */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-emerald-800 dark:text-emerald-400" /> Privacy &amp; Interaction Safety
            </div>
            {[
              { key: 'showNearby' as const, label: 'Show me in Nearby Players list' },
              { key: 'shareLocation' as const, label: 'Share my location with friends on World Map' },
              { key: 'allowInteractions' as const, label: 'Allow consent-based hugs, high-fives & social poses' },
              { key: 'safeChatOnly' as const, label: 'Enable strict chat PII & safety filter' },
              { key: 'friendRequests' as const, label: 'Allow incoming friend requests' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between p-3 bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-lg cursor-pointer"
              >
                <span className="text-xs font-medium">{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.key === 'showNearby' ? privacy.showNearby !== false : Boolean(privacy[item.key])}
                  onChange={(e) => onUpdatePrivacy({ ...privacy, [item.key]: e.target.checked })}
                  className="w-4 h-4 accent-emerald-800"
                />
              </label>
            ))}
          </div>

          {/* Environment & Weather */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
              <Sun className="w-4 h-4 text-amber-600" /> Weather &amp; Time of Day
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WEATHERS.map((w) => (
                <button
                  key={w}
                  onClick={() => onChangeWeather(w)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize border ${
                    weather === w
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-white dark:bg-white/5 border-stone-200 dark:border-white/10'
                  }`}
                >
                  {w.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button onClick={() => onChangeTimePreset(0.45, true)} className="px-3 py-1 text-xs bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded">Auto Day/Night Cycle</button>
              <button onClick={() => onChangeTimePreset(0.28, false)} className="px-3 py-1 text-xs bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded">Morning</button>
              <button onClick={() => onChangeTimePreset(0.5, false)} className="px-3 py-1 text-xs bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded">Afternoon</button>
              <button onClick={() => onChangeTimePreset(0.75, false)} className="px-3 py-1 text-xs bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded">Golden Sunset</button>
              <button onClick={() => onChangeTimePreset(0.95, false)} className="px-3 py-1 text-xs bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded">Starry Night</button>
            </div>
          </div>

          {/* Audio */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-teal-700 dark:text-teal-300" /> Environmental Sound & SFX
            </div>
            <div className="flex items-center gap-3 p-3 bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-lg">
              <button
                onClick={onToggleMute}
                className="px-3 py-1 text-xs font-semibold bg-stone-100 dark:bg-white/10 rounded"
              >
                {muted ? 'Unmute' : 'Mute'}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
                className="flex-1 accent-emerald-800"
              />
            </div>
          </div>

          <button
            onClick={onSignOut}
            className="w-full py-2.5 bg-stone-200 dark:bg-white/10 hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-800 dark:hover:text-red-200 text-stone-800 dark:text-stone-100 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign Out of MY KERALA
          </button>
        </div>
      </div>
    </div>
  );
};
