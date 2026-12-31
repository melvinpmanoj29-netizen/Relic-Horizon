import { Play, Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTY_PRESETS, ENGINE_TUNING, REGIONS } from '../game/config';
import { formatTime } from '../game/storage';
import { BestRunStats, DifficultyPreset } from '../game/types';

interface TitleScreenProps {
  stats: BestRunStats;
  selectedDifficulty: DifficultyPreset;
  selectedRegion: number;
  onSelectDifficulty: (d: DifficultyPreset) => void;
  onSelectRegion: (r: number) => void;
  onStart: () => void;
  onToggleSound: () => void;
}

const DIFF_KEYS: DifficultyPreset[] = ['EXPLORER', 'STANDARD', 'VETERAN', 'APEX'];

export function TitleScreen({
  stats,
  selectedDifficulty,
  selectedRegion,
  onSelectDifficulty,
  onSelectRegion,
  onStart,
  onToggleSound,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-hidden bg-[#0e0c0a]/65">
      {/* Dramatic hero image anchored right with measured scrim for 4.5:1+ text contrast */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src={ENGINE_TUNING.heroPortraitUrl}
          alt="Relic Horizon operative"
          referrerPolicy="no-referrer"
          className="absolute right-0 top-0 h-full w-auto max-w-[68%] object-cover object-center opacity-90 sm:max-w-[58%] lg:max-w-[54%]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0e0c0a] via-[#0e0c0a]/88 to-[#0e0c0a]/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0e0c0a] via-transparent to-[#0e0c0a]/50" />
      </div>

      {/* Clean minimal top bar */}
      <header className="relative z-10 flex items-center justify-between px-8 py-6 lg:px-14">
        <span className="font-display text-2xl font-extrabold tracking-wide text-[#f7f3eb]">
          RELIC HORIZON
        </span>
        <button
          onClick={onToggleSound}
          className="flex items-center gap-2 whitespace-nowrap px-3 py-2 text-xs font-medium text-[#d6cfc2] transition-colors hover:text-[#f7f3eb]"
          aria-label={stats.soundEnabled ? 'Mute sound' : 'Enable sound'}
        >
          {stats.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          <span>{stats.soundEnabled ? 'Audio On' : 'Audio Off'}</span>
        </button>
      </header>

      {/* Main focal anchor */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-8 lg:px-14">
        <div className="max-w-xl">
          <p className="mb-3 text-sm font-medium text-[#f59e0b]">
            5-Region Campaign · Autonomous Squad · Aether Crown Hunt
          </p>
          <h1 className="font-display text-6xl font-extrabold leading-[0.92] tracking-tight text-[#f7f3eb] sm:text-7xl lg:text-8xl" style={{ textWrap: 'balance' }}>
            RELIC HORIZON
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#d6cfc2]">
            Breach five escalating frontiers with an autonomous combat squad, shatter cover, seize elemental relics, and extract the Aether Crown before pursuers close the gate.
          </p>

          {/* Interactive difficulty selector */}
          <div className="mt-8">
            <div className="mb-2 text-xs font-medium text-[#a8a092]">Difficulty Curve</div>
            <div className="inline-flex flex-wrap gap-1 bg-[#1c1915]/90 p-1">
              {DIFF_KEYS.map((key) => {
                const active = key === selectedDifficulty;
                return (
                  <button
                    key={key}
                    onClick={() => onSelectDifficulty(key)}
                    className={`whitespace-nowrap px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#f59e0b] text-[#0e0c0a]'
                        : 'text-[#d6cfc2] hover:bg-white/5 hover:text-[#f7f3eb]'
                    }`}
                  >
                    {DIFFICULTY_PRESETS[key].label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[#a8a092]">
              {DIFFICULTY_PRESETS[selectedDifficulty].description}
            </p>
          </div>

          {/* Interactive starting region selector */}
          <div className="mt-6">
            <div className="mb-2 text-xs font-medium text-[#a8a092]">Start Region</div>
            <div className="flex flex-wrap gap-1.5">
              {REGIONS.map((reg) => {
                const active = reg.index === selectedRegion;
                return (
                  <button
                    key={reg.id}
                    onClick={() => onSelectRegion(reg.index)}
                    className={`whitespace-nowrap border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#f59e0b] bg-[#f59e0b]/15 text-[#fde68a]'
                        : 'border-white/12 bg-[#1c1915]/70 text-[#d6cfc2] hover:border-white/30'
                    }`}
                  >
                    {reg.index + 1}. {reg.name.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary action */}
          <div className="mt-8 flex items-center gap-5">
            <button
              onClick={onStart}
              className="inline-flex items-center gap-2.5 whitespace-nowrap bg-[#dc2626] px-8 py-3.5 font-display text-2xl font-bold tracking-wide text-[#fff7ed] transition-colors hover:bg-[#ef4444]"
            >
              <Play className="h-5 w-5 fill-current" />
              Start Campaign
            </button>
          </div>
        </div>
      </main>

      {/* Quiet bottom record strip (zero pills, tabular numerals) */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 px-8 py-4 text-xs text-[#a8a092] lg:px-14">
        <div className="flex flex-wrap items-center gap-3 font-mono-num">
          <span>Best Score: <strong className="text-[#f7f3eb]">{stats.bestScore.toLocaleString()}</strong></span>
          <span aria-hidden="true">·</span>
          <span>Highest Region: <strong className="text-[#f7f3eb]">{stats.highestRegionCleared}/{REGIONS.length}</strong></span>
          <span aria-hidden="true">·</span>
          <span>
            Fastest Extraction:{' '}
            <strong className="text-[#f7f3eb]">
              {stats.fastestExtractionSec !== null ? formatTime(stats.fastestExtractionSec) : '--:--'}
            </strong>
          </span>
        </div>
        <div className="text-[#a8a092]">
          WASD Move · Mouse Aim · Alt ADS · Ctrl Crouch · Space Dash/Mantle · B Armory · Z/X/C/V Squad · Esc Pause
        </div>
      </footer>
    </div>
  );
}
