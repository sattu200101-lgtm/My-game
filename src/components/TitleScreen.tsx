import React, { useEffect } from 'react';
import { SaveSlotData } from '../game/types';

interface TitleScreenProps {
  hasContinue: boolean;
  saveSlots: SaveSlotData[];
  muted: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onLoadSlot: (slotId: string) => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasContinue,
  saveSlots,
  muted,
  onNewGame,
  onContinue,
  onLoadSlot,
  onOpenSettings,
  onOpenCredits,
  onToggleMute,
}) => {
  const [showLoadList, setShowLoadList] = React.useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (hasContinue) onContinue();
        else onNewGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasContinue, onContinue, onNewGame]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-14 bg-gradient-to-r from-[#050807]/90 via-[#050807]/45 to-transparent">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <div className="text-xs tracking-[0.28em] uppercase text-amber-400/85 font-semibold">
          Survival Horror · Action Adventure
        </div>
        <button
          onClick={onToggleMute}
          className="px-3.5 py-1.5 rounded border border-stone-700/80 bg-[#0b120f]/90 text-xs uppercase tracking-widest text-stone-300 hover:border-amber-500/60 hover:text-amber-200 transition-colors cursor-pointer"
        >
          Audio: {muted ? 'Muted' : 'On'}
        </button>
      </div>

      {/* Left-Aligned Title Lockup & Menu */}
      <div className="max-w-xl my-auto">
        {/* Bespoke inline SVG Title Lockup */}
        <svg viewBox="0 0 640 160" className="w-full max-w-[560px] mb-3 overflow-visible" aria-label="The Forgotten Jungle">
          <defs>
            <linearGradient id="goldLeaf" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="48%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <path d="M 10 26 L 210 26 M 430 26 L 630 26" stroke="#d97706" strokeWidth="1.5" strokeOpacity="0.6" />
          <text
            x="320"
            y="31"
            textAnchor="middle"
            fill="#fbbf24"
            fontSize="14"
            letterSpacing="8"
            fontFamily="Inter, sans-serif"
            fontWeight="600"
          >
            CHAPTERS I – VII
          </text>
          <text
            x="0"
            y="92"
            fill="url(#goldLeaf)"
            fontSize="52"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="800"
            letterSpacing="3"
          >
            THE FORGOTTEN
          </text>
          <text
            x="2"
            y="144"
            fill="#e7e5e4"
            fontSize="48"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="700"
            letterSpacing="12"
          >
            JUNGLE
          </text>
          <path d="M 0 156 L 410 156" stroke="#3ef2c8" strokeWidth="2" strokeOpacity="0.55" />
        </svg>

        <p className="text-stone-300/90 text-sm md:text-base tracking-wide mb-8 max-w-md leading-relaxed">
          Survive the Darkness. Fight the Unknown. Find Your Way Home.
        </p>

        {!showLoadList ? (
          <div className="flex flex-col gap-2.5 max-w-xs">
            {hasContinue && (
              <button
                onClick={onContinue}
                className="w-full text-left px-5 py-3.5 rounded bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold tracking-widest uppercase text-sm transition-colors cursor-pointer"
              >
                Continue Expedition
              </button>
            )}
            <button
              onClick={onNewGame}
              className={`w-full text-left px-5 py-3.5 rounded font-bold tracking-widest uppercase text-sm transition-colors cursor-pointer ${
                hasContinue
                  ? 'bg-[#0e1713]/90 hover:bg-[#17261f] text-stone-100 border border-stone-700/80'
                  : 'bg-amber-600 hover:bg-amber-500 text-stone-950'
              }`}
            >
              New Game
            </button>
            <button
              onClick={() => setShowLoadList(true)}
              className="w-full text-left px-5 py-3 rounded bg-[#0e1713]/90 hover:bg-[#17261f] text-stone-200 border border-stone-800 hover:border-stone-600 tracking-widest uppercase text-xs font-semibold transition-colors cursor-pointer"
            >
              Load Game ({saveSlots.length})
            </button>
            <button
              onClick={onOpenSettings}
              className="w-full text-left px-5 py-3 rounded bg-[#0e1713]/90 hover:bg-[#17261f] text-stone-200 border border-stone-800 hover:border-stone-600 tracking-widest uppercase text-xs font-semibold transition-colors cursor-pointer"
            >
              Settings & Controls
            </button>
            <button
              onClick={onOpenCredits}
              className="w-full text-left px-5 py-3 rounded bg-[#0e1713]/90 hover:bg-[#17261f] text-stone-200 border border-stone-800 hover:border-stone-600 tracking-widest uppercase text-xs font-semibold transition-colors cursor-pointer"
            >
              Credits
            </button>
          </div>
        ) : (
          <div className="bg-[#0a110e]/95 border border-stone-700/80 rounded p-4 max-w-md">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs uppercase tracking-widest text-amber-400 font-semibold">Saved Expeditions</span>
              <button
                onClick={() => setShowLoadList(false)}
                className="text-xs text-stone-400 hover:text-white cursor-pointer"
              >
                Back
              </button>
            </div>
            {saveSlots.length === 0 ? (
              <p className="text-sm text-stone-400 py-4">No saved games found yet.</p>
            ) : (
              <div className="flex flex-col gap-2 max-h-60 overflow-y-auto jungle-scroll">
                {saveSlots.map((slot) => (
                  <button
                    key={slot.slotId}
                    onClick={() => onLoadSlot(slot.slotId)}
                    className="text-left p-3 rounded bg-[#111c17] hover:bg-[#1a2b23] border border-stone-800 hover:border-amber-500/60 transition-colors cursor-pointer"
                  >
                    <div className="flex justify-between text-sm font-semibold text-stone-100">
                      <span>{slot.label}</span>
                      <span className="text-amber-400 font-mono-num">Ch. {slot.chapter}</span>
                    </div>
                    <div className="text-xs text-stone-400 mt-1 flex justify-between">
                      <span>{slot.zoneName}</span>
                      <span>{slot.savedAt}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Single flat control-hint line */}
      <div className="text-xs text-stone-400 tracking-wider font-mono-num">
        WASD Move · Mouse Look · LMB Attack · RMB Aim/Block · E Interact · F Flashlight · Q Heal · Tab Inventory · M Map · Esc Pause
      </div>
    </div>
  );
};
