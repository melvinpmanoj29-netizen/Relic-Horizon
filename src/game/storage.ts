import { BestRunStats, DifficultyPreset, QualityMode } from './types';

const STORAGE_KEY = 'relic_horizon_best_stats_v2';

const DEFAULT_STATS: BestRunStats = {
  highestRegionCleared: 0,
  bestScore: 0,
  totalCreditsBanked: 0,
  fastestExtractionSec: null,
  totalRuns: 0,
  totalRelicsRecovered: 0,
  preferredDifficulty: 'STANDARD',
  qualityMode: 'ULTRA',
  mouseSensitivity: 1.0,
  soundEnabled: true,
};

export function loadBestStats(): BestRunStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('relic_horizon_best_stats_v1');
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<BestRunStats>;
    const validDiff: DifficultyPreset[] = ['EXPLORER', 'STANDARD', 'VETERAN', 'APEX'];
    const validQual: QualityMode[] = ['BALANCED', 'ULTRA'];
    return {
      highestRegionCleared: Math.max(0, Number(parsed.highestRegionCleared) || 0),
      bestScore: Math.max(0, Number(parsed.bestScore) || 0),
      totalCreditsBanked: Math.max(0, Number(parsed.totalCreditsBanked) || 0),
      fastestExtractionSec:
        typeof parsed.fastestExtractionSec === 'number' && parsed.fastestExtractionSec > 0
          ? parsed.fastestExtractionSec
          : null,
      totalRuns: Math.max(0, Number(parsed.totalRuns) || 0),
      totalRelicsRecovered: Math.max(0, Number(parsed.totalRelicsRecovered) || 0),
      preferredDifficulty:
        parsed.preferredDifficulty && validDiff.includes(parsed.preferredDifficulty)
          ? parsed.preferredDifficulty
          : 'STANDARD',
      qualityMode:
        parsed.qualityMode && validQual.includes(parsed.qualityMode)
          ? parsed.qualityMode
          : 'ULTRA',
      mouseSensitivity: Math.min(2.2, Math.max(0.35, Number(parsed.mouseSensitivity) || 1.0)),
      soundEnabled: parsed.soundEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveBestStats(stats: BestRunStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
