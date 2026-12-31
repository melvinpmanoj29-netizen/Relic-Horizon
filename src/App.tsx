import { useEffect, useMemo, useRef, useState } from 'react';
import { ArmoryOverlay } from './components/ArmoryOverlay';
import { BriefingScreen } from './components/BriefingScreen';
import { EndScreen } from './components/EndScreen';
import { GameHUD } from './components/GameHUD';
import { PauseOverlay } from './components/PauseOverlay';
import { TitleScreen } from './components/TitleScreen';
import { UpgradeScreen } from './components/UpgradeScreen';
import { RelicHorizonEngine } from './game/engine';
import { getACESLut } from './game/materials';
import { loadBestStats } from './game/storage';
import {
  BestRunStats,
  DifficultyPreset,
  GamePhase,
  HUDState,
  QualityMode,
  RunSummary,
  UpgradeCardDef,
} from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RelicHorizonEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [hud, setHud] = useState<HUDState | null>(null);
  const [stats, setStats] = useState<BestRunStats>(() => loadBestStats());
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyPreset>(
    () => loadBestStats().preferredDifficulty,
  );
  const [qualityMode, setQualityMode] = useState<QualityMode>(() => loadBestStats().qualityMode);
  const [selectedRegion, setSelectedRegion] = useState(0);
  const [upgradeCards, setUpgradeCards] = useState<UpgradeCardDef[]>([]);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const acesTable = useMemo(() => {
    const lut = getACESLut();
    const samples: string[] = [];
    for (let i = 0; i <= 16; i++) {
      const idx = Math.min(255, i * 16);
      samples.push((lut[idx] / 255).toFixed(3));
    }
    return samples.join(' ');
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new RelicHorizonEngine(canvas, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onPhaseChange: (nextPhase) => setPhase(nextPhase),
      onUpgradeChoices: (cards) => setUpgradeCards(cards),
      onRunEnd: (summary) => setRunSummary(summary),
      onStatsChange: (nextStats) => setStats(nextStats),
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleToggleSound = () => {
    engineRef.current?.setSoundEnabled(!stats.soundEnabled);
  };

  const handleDifficultyChange = (d: DifficultyPreset) => {
    setSelectedDifficulty(d);
    engineRef.current?.setDifficulty(d);
  };

  const handleQualityChange = (q: QualityMode) => {
    setQualityMode(q);
    engineRef.current?.setQualityMode(q);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0e0c0a]">
      <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
        <defs>
          <filter id="aces-filmic" colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues={acesTable} />
              <feFuncG type="table" tableValues={acesTable} />
              <feFuncB type="table" tableValues={acesTable} />
            </feComponentTransfer>
          </filter>
        </defs>
      </svg>

      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        style={{
          touchAction: 'none',
          filter: qualityMode === 'ULTRA' ? 'url(#aces-filmic)' : undefined,
        }}
      />

      {phase === 'TITLE' && (
        <TitleScreen
          stats={stats}
          selectedDifficulty={selectedDifficulty}
          selectedRegion={selectedRegion}
          onSelectDifficulty={handleDifficultyChange}
          onSelectRegion={setSelectedRegion}
          onStart={() => engineRef.current?.startNewCampaign(selectedRegion, selectedDifficulty)}
          onToggleSound={handleToggleSound}
        />
      )}

      {phase === 'BRIEFING' && (
        <BriefingScreen
          regionIndex={hud?.regionIndex ?? selectedRegion}
          difficulty={selectedDifficulty}
          onEnter={() => engineRef.current?.enterActiveRegion()}
          onBack={() => engineRef.current?.returnToTitle()}
        />
      )}

      {(phase === 'PLAYING' || phase === 'PAUSED' || phase === 'ARMORY') && hud && (
        <GameHUD
          hud={hud}
          onPause={() => engineRef.current?.togglePause()}
          onOpenArmory={() => engineRef.current?.openArmory()}
          onStance={(s) => engineRef.current?.setStance(s)}
          onSwitchWeapon={(w) => engineRef.current?.switchWeapon(w)}
        />
      )}

      {phase === 'ARMORY' && hud && (
        <ArmoryOverlay
          credits={hud.credits}
          onBuy={(id) => engineRef.current?.purchaseArmoryItem(id)}
          onClose={() => engineRef.current?.closeArmory()}
        />
      )}

      {phase === 'PAUSED' && (
        <PauseOverlay
          stats={stats}
          difficulty={selectedDifficulty}
          qualityMode={qualityMode}
          onResume={() => engineRef.current?.togglePause()}
          onOpenArmory={() => engineRef.current?.openArmory()}
          onRestartRegion={() => engineRef.current?.retryCurrentRegion()}
          onTitle={() => engineRef.current?.returnToTitle()}
          onDifficulty={handleDifficultyChange}
          onQuality={handleQualityChange}
          onSensitivity={(s) => engineRef.current?.setSensitivity(s)}
          onToggleSound={handleToggleSound}
        />
      )}

      {phase === 'UPGRADE' && (
        <UpgradeScreen
          regionCompleted={(hud?.regionIndex ?? 0) + 1}
          cards={upgradeCards}
          onPick={(cardId) => engineRef.current?.applyUpgradeChoice(cardId)}
        />
      )}

      {(phase === 'VICTORY' || phase === 'DEFEAT') && runSummary && (
        <EndScreen
          summary={runSummary}
          onRetryRegion={() => engineRef.current?.retryCurrentRegion()}
          onNewCampaign={() => engineRef.current?.startNewCampaign(0, selectedDifficulty)}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </div>
  );
}
