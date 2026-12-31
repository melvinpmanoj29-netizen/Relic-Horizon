import { Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTY_CONFIG } from '../game/config';
import { BestRunStats, DifficultyPreset, QualityMode } from '../game/types';

interface PauseOverlayProps {
  stats: BestRunStats;
  difficulty: DifficultyPreset;
  qualityMode: QualityMode;
  onResume: () => void;
  onOpenArmory: () => void;
  onRestartRegion: () => void;
  onTitle: () => void;
  onDifficulty: (d: DifficultyPreset) => void;
  onQuality: (q: QualityMode) => void;
  onSensitivity: (s: number) => void;
  onToggleSound: () => void;
}

const DIFF_KEYS: DifficultyPreset[] = ['EXPLORER', 'STANDARD', 'VETERAN', 'APEX'];

const CONTROLS = [
  ['WASD / Arrows', 'Move & strafe'],
  ['Mouse / Drag / J,L', 'Aim camera'],
  ['Left Click / K', 'Fire primary'],
  ['Right Click / Q / F', 'EMP / Alt-fire'],
  ['Alt / T / Mid-Click', 'ADS precision zoom'],
  ['Shift', 'Stamina sprint'],
  ['Space', 'Dash / Mantle crate'],
  ['Ctrl', 'Crouch / Cover lean'],
  ['R', 'Reload weapon'],
  ['1–4 / Wheel', 'Switch weapon'],
  ['E', 'Claim relic / Revive bot'],
  ['B / Tab', 'Field Armory shop'],
  ['Z / X / C / V', 'Squad stances'],
];

export function PauseOverlay({
  stats,
  difficulty,
  qualityMode,
  onResume,
  onOpenArmory,
  onRestartRegion,
  onTitle,
  onDifficulty,
  onQuality,
  onSensitivity,
  onToggleSound,
}: PauseOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e0c0a]/82 p-6 backdrop-blur-sm">
      <div className="grid w-full max-w-3xl grid-cols-1 border border-white/15 bg-[#15120e] md:grid-cols-2">
        <div className="border-b border-white/10 p-6 md:border-b-0 md:border-r">
          <h2 className="font-display text-4xl font-extrabold text-[#f7f3eb]">Paused</h2>
          <p className="mt-1 text-xs text-[#a8a092]">Controls Reference</p>

          <div className="mt-4 space-y-1.5 text-xs">
            {CONTROLS.map(([k, desc]) => (
              <div key={k} className="flex items-center justify-between gap-3 border-b border-white/6 pb-1">
                <span className="font-mono-num font-semibold text-[#fbbf24]">{k}</span>
                <span className="text-[#d6cfc2]">{desc}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between p-6">
          <div className="space-y-4">
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#a8a092]">Live Difficulty</div>
              <div className="grid grid-cols-2 gap-1.5">
                {DIFF_KEYS.map((key) => {
                  const active = key === difficulty;
                  return (
                    <button
                      key={key}
                      onClick={() => onDifficulty(key)}
                      className={`whitespace-nowrap px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#f59e0b] text-[#0e0c0a]'
                          : 'bg-white/6 text-[#d6cfc2] hover:bg-white/12'
                      }`}
                    >
                      {DIFFICULTY_CONFIG[key].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#a8a092]">Render Quality</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['BALANCED', 'ULTRA'] as QualityMode[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => onQuality(mode)}
                    className={`whitespace-nowrap px-3 py-1.5 text-xs font-semibold transition-colors ${
                      qualityMode === mode
                        ? 'bg-[#38bdf8] text-[#0e0c0a]'
                        : 'bg-white/6 text-[#d6cfc2] hover:bg-white/12'
                    }`}
                  >
                    {mode === 'ULTRA' ? 'Ultra Post-FX' : 'Balanced 2.5D'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#a8a092]">Mouse Sensitivity</span>
                <span className="font-mono-num text-[#f7f3eb]">{stats.mouseSensitivity.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={2.2}
                step={0.05}
                value={stats.mouseSensitivity}
                onChange={(e) => onSensitivity(parseFloat(e.target.value))}
                className="w-full accent-[#f59e0b]"
              />
            </div>

            <button
              onClick={onToggleSound}
              className="flex w-full items-center justify-between border border-white/12 bg-white/4 px-3.5 py-2 text-xs font-medium text-[#f7f3eb] transition-colors hover:bg-white/8"
            >
              <span>Sound Effects & Canyon Echo</span>
              <span className="flex items-center gap-1.5 text-[#f59e0b]">
                {stats.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                {stats.soundEnabled ? 'On' : 'Off'}
              </span>
            </button>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <button
              onClick={onResume}
              className="w-full bg-[#dc2626] py-2.5 font-display text-xl font-bold tracking-wide text-[#fff7ed] transition-colors hover:bg-[#ef4444]"
            >
              Resume
            </button>
            <button
              onClick={onOpenArmory}
              className="w-full border border-[#f59e0b]/45 bg-[#f59e0b]/12 py-2 text-xs font-semibold text-[#fde68a] transition-colors hover:bg-[#f59e0b]/25"
            >
              Open Field Armory
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onRestartRegion}
                className="border border-white/15 py-2 text-xs font-medium text-[#f7f3eb] transition-colors hover:bg-white/8"
              >
                Restart Region
              </button>
              <button
                onClick={onTitle}
                className="border border-white/15 py-2 text-xs font-medium text-[#d6cfc2] transition-colors hover:bg-white/8"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
