import { ArrowRight } from 'lucide-react';
import { DIFFICULTY_PRESETS, ENGINE_TUNING, REGIONS } from '../game/config';
import { DifficultyPreset } from '../game/types';

interface BriefingScreenProps {
  regionIndex: number;
  difficulty: DifficultyPreset;
  onEnter: () => void;
  onBack: () => void;
}

export function BriefingScreen({ regionIndex, difficulty, onEnter, onBack }: BriefingScreenProps) {
  const region = REGIONS[regionIndex];
  const diff = DIFFICULTY_PRESETS[difficulty];

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0e0c0a]/78 p-6 backdrop-blur-sm">
      <div className="grid w-full max-w-4xl grid-cols-1 border border-white/15 bg-[#15120e]/95 md:grid-cols-12">
        {/* Left: Operator visual */}
        <div className="relative min-h-[220px] overflow-hidden md:col-span-4">
          <img
            src={ENGINE_TUNING.heroPortraitUrl}
            alt="Lead Operative"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#15120e] via-transparent to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-xs text-[#e7dfd1]">
            <div className="font-semibold text-[#f59e0b]">Target Relic</div>
            <div className="font-display text-2xl font-bold text-[#f7f3eb]">{region.relicName}</div>
          </div>
        </div>

        {/* Right: Briefing dossier */}
        <div className="flex flex-col justify-between p-7 md:col-span-8 lg:p-9">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#a8a092]">
              <span className="text-[#f59e0b]">Region {region.index + 1} of {REGIONS.length}</span>
              <span aria-hidden="true">·</span>
              <span>{region.difficultyLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{diff.label} Mode</span>
            </div>

            <h2 className="mt-2 font-display text-4xl font-extrabold leading-none text-[#f7f3eb] sm:text-5xl">
              {region.name}
            </h2>

            <p className="mt-4 text-sm leading-relaxed text-[#d6cfc2]">{region.briefing}</p>

            <div className="mt-6 border-t border-white/10 pt-5">
              <div className="mb-2.5 text-xs font-semibold text-[#a8a092]">Hostile Roster</div>
              <div className="space-y-2">
                {region.enemyRoster.map((en) => (
                  <div key={en.species} className="flex items-baseline justify-between gap-4 border-b border-white/6 pb-2 text-sm">
                    <span className="font-semibold text-[#f7f3eb]">{en.label}</span>
                    <span className="text-xs text-[#a8a092]">{en.trait}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 text-xs text-[#fbbf24]">
              Environment Note: <span className="text-[#e7dfd1]">{region.hazardNote}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
            <button
              onClick={onBack}
              className="whitespace-nowrap px-4 py-2 text-xs font-medium text-[#a8a092] transition-colors hover:text-[#f7f3eb]"
            >
              Back to Title
            </button>
            <button
              onClick={onEnter}
              className="inline-flex items-center gap-2 whitespace-nowrap bg-[#dc2626] px-7 py-3 font-display text-xl font-bold tracking-wide text-[#fff7ed] transition-colors hover:bg-[#ef4444]"
            >
              Enter Region
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
