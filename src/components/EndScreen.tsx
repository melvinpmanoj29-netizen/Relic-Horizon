import { RotateCcw } from 'lucide-react';
import { ENGINE_TUNING, REGIONS } from '../game/config';
import { formatTime } from '../game/storage';
import { RunSummary } from '../game/types';

interface EndScreenProps {
  summary: RunSummary;
  onRetryRegion: () => void;
  onNewCampaign: () => void;
  onTitle: () => void;
}

export function EndScreen({ summary, onRetryRegion, onNewCampaign, onTitle }: EndScreenProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e0c0a]/84 p-6 backdrop-blur-sm">
      <div className="grid w-full max-w-3xl grid-cols-1 border border-white/15 bg-[#15120e] md:grid-cols-12">
        <div className="relative min-h-[200px] overflow-hidden md:col-span-4">
          <img
            src={ENGINE_TUNING.heroPortraitUrl}
            alt="Operative portrait"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top"
            style={{ filter: summary.victory ? undefined : 'grayscale(0.75) brightness(0.7)' }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#15120e] via-transparent to-transparent" />
        </div>

        <div className="flex flex-col justify-between p-7 md:col-span-8">
          <div>
            <p className={`text-xs font-semibold ${summary.victory ? 'text-[#f59e0b]' : 'text-[#f87171]'}`}>
              {summary.victory ? 'Aether Crown Extracted · Campaign Complete' : `Operative Down · Region ${summary.regionReached}`}
            </p>
            <h2 className="mt-1 font-display text-5xl font-extrabold text-[#f7f3eb]">
              {summary.victory ? 'Extraction Complete' : 'Mission Failed'}
            </h2>

            <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-white/10 py-5 font-mono-num">
              <div>
                <div className="text-[11px] text-[#a8a092]">Total Score</div>
                <div className="text-2xl font-bold text-[#f7f3eb]">
                  {summary.score.toLocaleString()}
                  {summary.isNewBestScore && (
                    <span className="ml-2 text-[10px] font-semibold text-[#fbbf24]">New Best</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#a8a092]">Run Time</div>
                <div className="text-2xl font-bold text-[#f7f3eb]">
                  {formatTime(summary.totalTimeSec)}
                  {summary.isNewBestTime && (
                    <span className="ml-2 text-[10px] font-semibold text-[#fbbf24]">Fastest</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#a8a092]">Relics Claimed</div>
                <div className="text-xl font-bold text-[#fde68a]">
                  {summary.relicsClaimed} / {REGIONS.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#a8a092]">Hostiles Eliminated</div>
                <div className="text-xl font-bold text-[#f7f3eb]">{summary.kills}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#a8a092]">Credits Secured</div>
                <div className="text-lg font-bold text-[#f7f3eb]">{summary.credits.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#a8a092]">Lore Shards</div>
                <div className="text-lg font-bold text-[#f7f3eb]">{summary.loreFound}</div>
              </div>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {!summary.victory && (
              <button
                onClick={onRetryRegion}
                className="inline-flex items-center gap-2 whitespace-nowrap bg-[#dc2626] px-6 py-3 font-display text-xl font-bold tracking-wide text-[#fff7ed] transition-colors hover:bg-[#ef4444]"
              >
                <RotateCcw className="h-4 w-4" />
                Retry Region
              </button>
            )}
            <button
              onClick={onNewCampaign}
              className={`whitespace-nowrap px-6 py-3 font-display text-xl font-bold tracking-wide transition-colors ${
                summary.victory
                  ? 'bg-[#f59e0b] text-[#0e0c0a] hover:bg-[#fbbf24]'
                  : 'border border-white/15 text-[#f7f3eb] hover:bg-white/10'
              }`}
            >
              Play Again
            </button>
            <button
              onClick={onTitle}
              className="whitespace-nowrap px-4 py-2 text-xs font-medium text-[#a8a092] transition-colors hover:text-[#f7f3eb]"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
