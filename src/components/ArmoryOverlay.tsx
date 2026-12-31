import { ShoppingBag, X } from 'lucide-react';
import { ARMORY_ITEMS } from '../game/config';

interface ArmoryOverlayProps {
  credits: number;
  onBuy: (itemId: string) => void;
  onClose: () => void;
}

export function ArmoryOverlay({ credits, onBuy, onClose }: ArmoryOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e0c0a]/82 p-6 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col border border-white/15 bg-[#161310]/96">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <ShoppingBag className="h-5 w-5 text-[#f59e0b]" />
            <div>
              <h2 className="font-display text-3xl font-extrabold leading-none text-[#f7f3eb]">
                Field Armory
              </h2>
              <p className="text-xs text-[#a8a092]">Spend earned credits on weapon mods and tactical upgrades</p>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <div className="text-right font-mono-num">
              <div className="text-[10px] text-[#a8a092]">Available Credits</div>
              <div className="text-xl font-bold text-[#fde68a]">{credits.toLocaleString()}</div>
            </div>
            <button
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center border border-white/15 text-[#d6cfc2] transition-colors hover:bg-white/10 hover:text-[#f7f3eb]"
              aria-label="Close Armory"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 overflow-y-auto p-6 sm:grid-cols-2 lg:grid-cols-4">
          {ARMORY_ITEMS.map((item) => {
            const canAfford = credits >= item.cost;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between border border-white/12 bg-[#1e1a15]/90 p-4"
              >
                <div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-[#f59e0b]">{item.category}</span>
                    <span className="text-[#a8a092]">{item.effectTag}</span>
                  </div>
                  <h3 className="mt-2 font-display text-xl font-bold leading-tight text-[#f7f3eb]">
                    {item.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#d6cfc2]">{item.description}</p>
                </div>

                <button
                  onClick={() => onBuy(item.id)}
                  disabled={!canAfford}
                  className={`mt-4 w-full py-2 font-mono-num text-xs font-bold transition-colors ${
                    canAfford
                      ? 'bg-[#f59e0b] text-[#0e0c0a] hover:bg-[#fbbf24]'
                      : 'cursor-not-allowed bg-white/6 text-[#78716c]'
                  }`}
                >
                  {canAfford ? `Buy · ${item.cost} CR` : `Need ${item.cost} CR`}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 px-6 py-3 text-xs text-[#a8a092]">
          <span>Press [B] or [Tab] anytime during play to open or close the Armory.</span>
          <button
            onClick={onClose}
            className="whitespace-nowrap bg-[#dc2626] px-5 py-2 font-display text-lg font-bold text-[#fff7ed] transition-colors hover:bg-[#ef4444]"
          >
            Return to Combat
          </button>
        </div>
      </div>
    </div>
  );
}
