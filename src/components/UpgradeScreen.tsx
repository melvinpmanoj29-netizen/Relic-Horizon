import { useEffect } from 'react';
import { UpgradeCardDef } from '../game/types';

interface UpgradeScreenProps {
  regionCompleted: number;
  cards: UpgradeCardDef[];
  onPick: (cardId: string) => void;
}

const CAT_COLOR: Record<UpgradeCardDef['category'], string> = {
  SURVIVAL: '#38bdf8',
  COMBAT: '#f97316',
  SQUAD: '#4ade80',
  UTILITY: '#fbbf24',
};

export function UpgradeScreen({ regionCompleted, cards, onPick }: UpgradeScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Digit1' && cards[0]) onPick(cards[0].id);
      if (e.code === 'Digit2' && cards[1]) onPick(cards[1].id);
      if (e.code === 'Digit3' && cards[2]) onPick(cards[2].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cards, onPick]);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0e0c0a]/82 p-6 backdrop-blur-sm">
      <div className="w-full max-w-4xl">
        <div className="mb-8 text-center">
          <p className="text-xs font-semibold text-[#f59e0b]">
            Region {regionCompleted} Extracted · Choose One Upgrade
          </p>
          <h2 className="mt-1 font-display text-5xl font-extrabold text-[#f7f3eb]">
            Field Upgrade Draft
          </h2>
          <p className="mt-2 text-sm text-[#a8a092]">
            Select a card below or press 1, 2, or 3 before deploying to the next region.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {cards.map((card, i) => (
            <button
              key={card.id}
              onClick={() => onPick(card.id)}
              className="group flex flex-col justify-between border border-white/15 bg-[#16130f]/95 p-6 text-left transition-all hover:border-[#f59e0b] hover:bg-[#1e1a14]"
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold" style={{ color: CAT_COLOR[card.category] }}>
                    {card.category}
                  </span>
                  <span className="font-mono-num text-[#a8a092]">[{i + 1}]</span>
                </div>
                <h3 className="mt-3 font-display text-3xl font-bold text-[#f7f3eb] group-hover:text-[#fde68a]">
                  {card.name}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#d6cfc2]">{card.effectText}</p>
              </div>
              <div className="mt-6 border-t border-white/10 pt-4 font-mono-num text-xs font-bold text-[#f59e0b]">
                {card.statDelta}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
