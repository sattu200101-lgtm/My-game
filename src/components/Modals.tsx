import React from 'react';
import { DifficultyLevel, EndingType, GameSettings, GraphicsQuality, SaveSlotData } from '../game/types';

export const PauseModal: React.FC<{
  saveSlots: SaveSlotData[];
  onResume: () => void;
  onSaveSlot: (slotId: string, label: string) => void;
  onLoadSlot: (slotId: string) => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}> = ({ saveSlots, onResume, onSaveSlot, onLoadSlot, onOpenSettings, onReturnTitle }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
      <div className="w-full max-w-lg bg-[#0b120f] border border-stone-700 rounded-lg p-6 space-y-5">
        <div className="text-center border-b border-stone-800 pb-4">
          <h2 className="font-display text-2xl font-bold text-amber-400 tracking-widest">EXPEDITION PAUSED</h2>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="w-full py-3 rounded bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold uppercase tracking-widest text-xs cursor-pointer"
          >
            Resume Game
          </button>
          <button
            onClick={onOpenSettings}
            className="w-full py-2.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold uppercase tracking-widest text-xs cursor-pointer"
          >
            Settings & Accessibility
          </button>
        </div>

        <div className="border-t border-stone-800 pt-4">
          <div className="text-xs uppercase tracking-widest text-amber-400 font-bold mb-2">Manual Save Slots</div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {(['slot1', 'slot2', 'slot3'] as const).map((id, i) => (
              <button
                key={id}
                onClick={() => onSaveSlot(id, `Manual Save ${i + 1}`)}
                className="py-2 rounded bg-[#13201a] hover:bg-[#1b2e25] border border-stone-700 text-xs text-stone-200 font-semibold cursor-pointer"
              >
                Save Slot {i + 1}
              </button>
            ))}
          </div>

          {saveSlots.length > 0 && (
            <>
              <div className="text-xs uppercase tracking-widest text-stone-400 font-bold mb-2">Load Saved Game</div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto jungle-scroll">
                {saveSlots.map((s) => (
                  <button
                    key={s.slotId}
                    onClick={() => onLoadSlot(s.slotId)}
                    className="w-full text-left px-3 py-2 rounded bg-[#111a16] hover:bg-[#192821] border border-stone-800 text-xs flex justify-between cursor-pointer"
                  >
                    <span className="text-stone-100 font-semibold">{s.label} (Ch. {s.chapter})</span>
                    <span className="text-stone-400">{s.zoneName}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          onClick={onReturnTitle}
          className="w-full py-2.5 rounded border border-rose-800/70 bg-rose-950/30 hover:bg-rose-900/40 text-rose-200 text-xs uppercase tracking-widest font-semibold cursor-pointer"
        >
          Exit to Main Menu
        </button>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{
  settings: GameSettings;
  onSave: (next: GameSettings) => void;
  onClose: () => void;
}> = ({ settings, onSave, onClose }) => {
  const [draft, setDraft] = React.useState<GameSettings>({ ...settings });

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-2xl max-h-[85vh] bg-[#0b120f] border border-stone-700 rounded-lg flex flex-col overflow-hidden">
        <div className="flex justify-between items-center px-6 py-4 border-b border-stone-800 bg-[#080d0b]">
          <h2 className="font-display text-xl font-bold text-amber-400 tracking-wider">GAME SETTINGS</h2>
          <button onClick={onClose} className="text-xs text-stone-400 hover:text-white uppercase tracking-widest cursor-pointer">
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 jungle-scroll text-xs">
          {/* Graphics */}
          <div className="grid grid-cols-2 gap-4 items-center">
            <div>
              <div className="font-bold text-stone-200 uppercase">Graphics Preset</div>
              <div className="text-stone-400">Overall quality profile (updates sub-settings below).</div>
            </div>
            <select
              value={draft.graphics}
              onChange={(e) => {
                const q = e.target.value as GraphicsQuality;
                setDraft({
                  ...draft,
                  graphics: q,
                  shadowQuality: q,
                  foliageDensity: q,
                  postProcessing: q !== 'LOW',
                  reflectionQuality: q === 'HIGH' || q === 'ULTRA' ? 'HIGH' : 'STANDARD',
                  viewDistance: q === 'LOW' ? 'NEAR' : q === 'MEDIUM' ? 'MEDIUM' : 'FAR',
                  resolutionScale: q === 'LOW' ? 0.8 : q === 'MEDIUM' ? 0.9 : q === 'HIGH' ? 1.0 : 1.15,
                });
              }}
              className="bg-[#111b17] border border-stone-700 rounded px-3 py-2 text-stone-100"
            >
              <option value="LOW">Low (Performance)</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="ULTRA">Ultra (Maximum Detail)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4 items-center">
            <div className="font-bold text-stone-200 uppercase">Shadow Quality</div>
            <select
              value={draft.shadowQuality}
              onChange={(e) => setDraft({ ...draft, shadowQuality: e.target.value as GameSettings['shadowQuality'] })}
              className="bg-[#111b17] border border-stone-700 rounded px-3 py-2 text-stone-100"
            >
              <option value="LOW">Low (Minimal Shadows)</option>
              <option value="MEDIUM">Medium (1024px PCF)</option>
              <option value="HIGH">High (2048px Soft PCF)</option>
              <option value="ULTRA">Ultra (Maximum Resolution)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4 items-center">
            <div className="font-bold text-stone-200 uppercase">Foliage Density</div>
            <select
              value={draft.foliageDensity}
              onChange={(e) => setDraft({ ...draft, foliageDensity: e.target.value as GameSettings['foliageDensity'] })}
              className="bg-[#111b17] border border-stone-700 rounded px-3 py-2 text-stone-100"
            >
              <option value="LOW">Low (Sparse Underbrush)</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High (Dense Canopy)</option>
              <option value="ULTRA">Ultra (Lush Jungle Floor)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4 items-center">
            <div className="font-bold text-stone-200 uppercase">Reflections & View Distance</div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={draft.reflectionQuality}
                onChange={(e) => setDraft({ ...draft, reflectionQuality: e.target.value as GameSettings['reflectionQuality'] })}
                className="bg-[#111b17] border border-stone-700 rounded px-2 py-2 text-stone-100"
              >
                <option value="STANDARD">Std Reflections</option>
                <option value="HIGH">High IBL</option>
              </select>
              <select
                value={draft.viewDistance}
                onChange={(e) => setDraft({ ...draft, viewDistance: e.target.value as GameSettings['viewDistance'] })}
                className="bg-[#111b17] border border-stone-700 rounded px-2 py-2 text-stone-100"
              >
                <option value="NEAR">Near View</option>
                <option value="MEDIUM">Medium View</option>
                <option value="FAR">Far View</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 items-center">
            <div className="font-bold text-stone-200 uppercase">
              Resolution Scale ({Math.round(draft.resolutionScale * 100)}%)
            </div>
            <input
              type="range"
              min={0.6}
              max={1.25}
              step={0.05}
              value={draft.resolutionScale}
              onChange={(e) => setDraft({ ...draft, resolutionScale: parseFloat(e.target.value) })}
              className="accent-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 items-center">
            <label className="flex items-center gap-2 cursor-pointer text-stone-200 font-bold uppercase">
              <input
                type="checkbox"
                checked={draft.postProcessing}
                onChange={(e) => setDraft({ ...draft, postProcessing: e.target.checked })}
                className="accent-amber-500"
              />
              Post-Processing (Bloom & Rain Lens)
            </label>
            <button
              onClick={toggleFullscreen}
              className="py-2 px-3 rounded bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold cursor-pointer"
            >
              Toggle Fullscreen
            </button>
          </div>

          {/* Difficulty */}
          <div className="grid grid-cols-2 gap-4 items-center">
            <div>
              <div className="font-bold text-stone-200 uppercase">Difficulty</div>
              <div className="text-stone-400">Affects monster lethality and hunger/thirst decay.</div>
            </div>
            <select
              value={draft.difficulty}
              onChange={(e) => setDraft({ ...draft, difficulty: e.target.value as DifficultyLevel })}
              className="bg-[#111b17] border border-stone-700 rounded px-3 py-2 text-stone-100"
            >
              <option value="EXPLORER">Explorer (Story Focus)</option>
              <option value="SURVIVOR">Survivor (Standard)</option>
              <option value="NIGHTMARE">Nightmare (Brutal)</option>
            </select>
          </div>

          {/* Audio Sliders */}
          {(
            [
              ['Master Volume', 'masterVolume'],
              ['Music Volume', 'musicVolume'],
              ['SFX Volume', 'sfxVolume'],
            ] as const
          ).map(([label, key]) => (
            <div key={key} className="grid grid-cols-2 gap-4 items-center">
              <div className="font-bold text-stone-200 uppercase">
                {label} ({Math.round(draft[key] * 100)}%)
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: parseFloat(e.target.value) })}
                className="accent-amber-500"
              />
            </div>
          ))}

          {/* Sensitivity & FOV */}
          <div className="grid grid-cols-2 gap-4 items-center">
            <div className="font-bold text-stone-200 uppercase">
              Mouse Sensitivity ({draft.mouseSensitivity.toFixed(1)}x)
            </div>
            <input
              type="range"
              min={0.3}
              max={2.5}
              step={0.1}
              value={draft.mouseSensitivity}
              onChange={(e) => setDraft({ ...draft, mouseSensitivity: parseFloat(e.target.value) })}
              className="accent-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 items-center">
            <div className="font-bold text-stone-200 uppercase">Camera FOV ({draft.fov}°)</div>
            <input
              type="range"
              min={55}
              max={90}
              step={1}
              value={draft.fov}
              onChange={(e) => setDraft({ ...draft, fov: parseInt(e.target.value, 10) })}
              className="accent-amber-500"
            />
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-stone-200">
              <input
                type="checkbox"
                checked={draft.subtitles}
                onChange={(e) => setDraft({ ...draft, subtitles: e.target.checked })}
                className="accent-amber-500"
              />
              Cinematic Subtitles
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-stone-200">
              <input
                type="checkbox"
                checked={draft.invertY}
                onChange={(e) => setDraft({ ...draft, invertY: e.target.checked })}
                className="accent-amber-500"
              />
              Invert Look Y-Axis
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-stone-200">
              <input
                type="checkbox"
                checked={draft.highContrastHud}
                onChange={(e) => setDraft({ ...draft, highContrastHud: e.target.checked })}
                className="accent-amber-500"
              />
              High Contrast HUD (Accessibility)
            </label>
          </div>
        </div>

        <div className="p-4 border-t border-stone-800 bg-[#080d0b] flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded bg-stone-800 hover:bg-stone-700 text-xs uppercase tracking-widest text-stone-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="px-5 py-2 rounded bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs uppercase tracking-widest cursor-pointer"
          >
            Apply Settings
          </button>
        </div>
      </div>
    </div>
  );
};

export const CreditsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4">
    <div className="w-full max-w-md bg-[#0b120f] border border-stone-700 rounded-lg p-6 text-center space-y-4">
      <h2 className="font-display text-2xl font-bold text-amber-400 tracking-widest">THE FORGOTTEN JUNGLE</h2>
      <p className="text-xs text-stone-300 leading-relaxed">
        A real-time 3D WebGL survival horror & action-adventure experience featuring procedural PBR environments,
        adaptive Web Audio scoring, multi-phase boss encounters, and 7 interconnected story chapters.
      </p>
      <div className="text-xs text-stone-400 space-y-1 border-y border-stone-800 py-3">
        <div>Protagonist: Aarav</div>
        <div>Engine: Custom Three.js PBR & AI Pipeline</div>
        <div>Audio: Real-Time Procedural Web Audio Synthesizer</div>
      </div>
      <button
        onClick={onClose}
        className="px-6 py-2 rounded bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs uppercase tracking-widest cursor-pointer"
      >
        Return
      </button>
    </div>
  </div>
);

export const GameOverModal: React.FC<{
  reason: string;
  hasAutosave: boolean;
  onRetryAutosave: () => void;
  onRestart: () => void;
  onTitle: () => void;
}> = ({ reason, hasAutosave, onRetryAutosave, onRestart, onTitle }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/86 p-4">
    <div className="w-full max-w-md bg-[#12090a] border border-rose-800/70 rounded-lg p-7 text-center space-y-5">
      <h2 className="font-display text-3xl font-bold text-rose-500 tracking-widest">YOU DID NOT SURVIVE</h2>
      <p className="text-sm text-stone-300">{reason}</p>
      <div className="flex flex-col gap-2.5">
        {hasAutosave && (
          <button
            onClick={onRetryAutosave}
            className="w-full py-3 rounded bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs uppercase tracking-widest cursor-pointer"
          >
            Load Last Checkpoint
          </button>
        )}
        <button
          onClick={onRestart}
          className="w-full py-2.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold text-xs uppercase tracking-widest cursor-pointer"
        >
          Start New Expedition
        </button>
        <button
          onClick={onTitle}
          className="w-full py-2.5 rounded border border-stone-700 text-stone-300 hover:text-white text-xs uppercase tracking-widest cursor-pointer"
        >
          Main Menu
        </button>
      </div>
    </div>
  </div>
);

export const EndingModal: React.FC<{
  ending: EndingType;
  summary: string;
  onRestart: () => void;
  onTitle: () => void;
}> = ({ ending, summary, onRestart, onTitle }) => {
  const titleMap: Record<EndingType, { label: string; color: string }> = {
    GOOD: { label: 'GOOD ENDING — DAWN OVER THE CANOPY', color: 'text-emerald-400' },
    BAD: { label: 'BAD ENDING — THE EYE IN THE DARK', color: 'text-rose-400' },
    SECRET: { label: 'SECRET ENDING — SEAL OF THE ANCIENTS', color: 'text-amber-400' },
  };
  const info = titleMap[ending];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/88 p-4">
      <div className="w-full max-w-xl bg-[#0b120f] border border-amber-600/60 rounded-lg p-8 text-center space-y-5">
        <div className="text-xs uppercase tracking-[0.28em] text-stone-400">Chapter VII Complete</div>
        <h2 className={`font-display text-2xl md:text-3xl font-bold tracking-wider ${info.color}`}>{info.label}</h2>
        <p className="text-sm text-stone-200 leading-relaxed">{summary}</p>
        <div className="text-xs text-stone-400 border-t border-stone-800 pt-4">
          {ending === 'BAD'
            ? 'Hint: Activate all 3 Ancient Seal Pylons and examine the Sanctum Mural in Chapter 5 to unlock the Secret Ending.'
            : ending === 'GOOD'
            ? 'Hint: Read the Sanctum Mural in the Lost Temple and seal all 3 Pylons for the Secret Ending.'
            : 'You uncovered the complete truth of The Forgotten Jungle and permanently sealed the ancient threat.'}
        </div>
        <div className="flex gap-3 justify-center pt-2">
          <button
            onClick={onRestart}
            className="px-6 py-2.5 rounded bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs uppercase tracking-widest cursor-pointer"
          >
            Play Again
          </button>
          <button
            onClick={onTitle}
            className="px-6 py-2.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold text-xs uppercase tracking-widest cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
