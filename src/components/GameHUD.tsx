import React from 'react';
import { HudSnapshot, WEAPON_DEFS } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  subtitlesEnabled: boolean;
  highContrast: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onEquipWeapon: (id: HudSnapshot['activeWeapon']) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  subtitlesEnabled,
  highContrast,
  muted,
  onToggleMute,
  onEquipWeapon,
}) => {
  const { stats, activeObjective, boss, cutscene, toastMessage } = hud;
  const weaponDef = WEAPON_DEFS[hud.activeWeapon];
  const ammoCount =
    weaponDef.type === 'RANGED'
      ? `${hud.ammoInMag[hud.activeWeapon] || 0} / ${
          hud.inventory.find((i) => i.id === weaponDef.ammoItemId)?.quantity || 0
        }`
      : 'MELEE';

  const hours = Math.floor(hud.timeOfDay);
  const mins = Math.floor((hud.timeOfDay - hours) * 60);
  const timeStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

  // Compass bearing toward active objective
  let objDirLabel = '';
  if (activeObjective?.targetPos) {
    const dx = activeObjective.targetPos.x - hud.playerPos.x;
    const dz = activeObjective.targetPos.z - hud.playerPos.z;
    const dist = Math.round(Math.hypot(dx, dz));
    const angleToObj = Math.atan2(-dx, -dz);
    let rel = angleToObj - hud.compassHeading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const arrow = Math.abs(rel) < 0.4 ? '▲' : rel > 0 ? '◀' : '▶';
    objDirLabel = `${arrow} ${dist}m`;
  }

  const cardBg = highContrast ? 'bg-[#050807]' : 'bg-[#090f0c]/88';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* TOP BAR: Objective Tracker (Top-Left), Compass (Top-Center), Zone/Clock (Top-Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Objective Tracker */}
        <div className={`${cardBg} border border-stone-700/75 rounded px-3.5 py-2.5 max-w-xs`}>
          <div className="text-[10px] uppercase tracking-[0.2em] text-amber-400 font-bold">
            {hud.chapterTitle}
          </div>
          {activeObjective && (
            <div className="mt-1">
              <div className="text-xs font-semibold text-stone-100 leading-snug">
                {activeObjective.title}
              </div>
              <div className="text-[11px] text-stone-400 mt-0.5 flex items-center gap-2 font-mono-num">
                <span>{activeObjective.targetZone}</span>
                {objDirLabel && <span className="text-emerald-400 font-semibold">{objDirLabel}</span>}
              </div>
            </div>
          )}
        </div>

        {/* Center Compass & Boss Bar */}
        <div className="flex flex-col items-center gap-2 flex-1 max-w-md">
          <div className={`${cardBg} border border-stone-700/70 rounded px-4 py-1 flex items-center gap-4 text-[11px] font-mono-num text-stone-300`}>
            <span>DAY {hud.dayCount}</span>
            <span className="text-amber-300">{timeStr}</span>
            <span>{hud.weather}</span>
            <span
              className={`font-bold ${
                hud.stealthState === 'DANGER'
                  ? 'text-rose-400'
                  : hud.stealthState === 'CAUTION'
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            >
              {hud.stealthState}
            </span>
          </div>

          {boss && boss.active && (
            <div className={`${cardBg} border border-rose-800/80 rounded px-4 py-2 w-full`}>
              <div className="flex justify-between items-baseline text-xs mb-1">
                <span className="font-display font-bold text-rose-300 tracking-wider">{boss.name}</span>
                <span className="text-[10px] text-stone-400 font-mono-num">{boss.subtitle}</span>
              </div>
              <div className="w-full h-2.5 bg-stone-900 rounded overflow-hidden border border-stone-700">
                <div
                  className="h-full bg-gradient-to-r from-rose-700 to-amber-500 transition-all duration-150"
                  style={{ width: `${Math.max(0, (boss.health / boss.maxHealth) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Zone & Mute Button */}
        <div className="flex items-center gap-2">
          <div className={`${cardBg} border border-stone-700/75 rounded px-3 py-1.5 text-right`}>
            <div className="text-xs font-semibold text-stone-100">{hud.zoneName}</div>
            <div className="text-[10px] text-stone-400 font-mono-num">
              Relics {hud.relicsCollected}/4 · Logs {hud.loreLogs.filter((l) => l.collected).length}/7
            </div>
          </div>
          <button
            onClick={onToggleMute}
            className="pointer-events-auto px-2.5 py-2 rounded border border-stone-700/80 bg-[#090f0c]/90 text-[11px] font-mono-num text-stone-300 hover:border-amber-500 cursor-pointer"
            title="Toggle Audio"
          >
            {muted ? 'MUTE' : 'SFX'}
          </button>
        </div>
      </div>

      {/* CENTER: Crosshair, Toast, Interact Prompt, Subtitles */}
      <div className="flex flex-col items-center justify-center gap-3 my-auto">
        {toastMessage && (
          <div className="bg-[#0a120e]/92 border border-amber-500/60 text-amber-200 text-xs font-medium px-4 py-1.5 rounded">
            {toastMessage}
          </div>
        )}

        {/* Minimal Center Reticle */}
        <svg width="18" height="18" viewBox="0 0 18 18" className="opacity-70">
          <circle cx="9" cy="9" r="1.5" fill="#f5f5f4" />
          <circle cx="9" cy="9" r="6" fill="none" stroke="#f5f5f4" strokeWidth="0.8" strokeOpacity="0.45" />
        </svg>

        {hud.interactPrompt && (
          <div className="bg-[#09110d]/92 border border-emerald-500/70 px-4 py-1.5 rounded text-xs text-stone-100 font-medium">
            <span className="inline-block bg-emerald-500 text-stone-950 font-bold px-1.5 py-0.5 rounded mr-2 font-mono-num">
              E
            </span>
            {hud.interactPrompt}
          </div>
        )}
      </div>

      {/* BOTTOM ROW: Survival Vitals (Bottom-Left), Cutscene Subtitle (Center), Weapon & Quick Slots (Bottom-Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Survival Bars */}
        <div className={`${cardBg} border border-stone-700/75 rounded p-3 w-64`}>
          <div className="flex items-center justify-between text-[11px] font-mono-num mb-1">
            <span className="text-rose-400 font-semibold">HEALTH</span>
            <span className="text-stone-200">{Math.ceil(stats.health)} / {stats.maxHealth}</span>
          </div>
          <div className="w-full h-2 bg-stone-900 rounded overflow-hidden mb-2">
            <div
              className="h-full bg-rose-600 transition-all duration-150"
              style={{ width: `${Math.max(0, (stats.health / stats.maxHealth) * 100)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono-num mb-1">
            <span className="text-emerald-400 font-semibold">STAMINA</span>
            <span className="text-stone-300">{Math.round(stats.stamina)}%</span>
          </div>
          <div className="w-full h-1.5 bg-stone-900 rounded overflow-hidden mb-2.5">
            <div
              className="h-full bg-emerald-500 transition-all duration-100"
              style={{ width: `${Math.max(0, (stats.stamina / stats.maxStamina) * 100)}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 text-[10px] font-mono-num text-stone-300">
            <div>
              <div className="text-amber-400">HUNGER</div>
              <div>{Math.round(stats.hunger)}%</div>
            </div>
            <div>
              <div className="text-sky-400">THIRST</div>
              <div>{Math.round(stats.thirst)}%</div>
            </div>
            <div>
              <div className="text-orange-300">TEMP</div>
              <div>{stats.temperature.toFixed(1)}°C</div>
            </div>
          </div>

          {(stats.bleeding || stats.poisoned || stats.injured) && (
            <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] font-bold uppercase tracking-wider">
              {stats.bleeding && <span className="px-1.5 py-0.5 bg-rose-900/90 text-rose-200 rounded">Bleeding</span>}
              {stats.poisoned && <span className="px-1.5 py-0.5 bg-lime-900/90 text-lime-200 rounded">Poisoned</span>}
              {stats.injured && <span className="px-1.5 py-0.5 bg-amber-900/90 text-amber-200 rounded">Injured</span>}
            </div>
          )}
        </div>

        {/* Subtitles / Cinematic Dialogue */}
        {subtitlesEnabled && cutscene && cutscene.active && (
          <div className="bg-[#060a08]/95 border border-amber-600/55 rounded px-6 py-3.5 max-w-xl text-center">
            <div className="text-[11px] uppercase tracking-[0.22em] text-amber-400 font-bold mb-1">
              {cutscene.title}
            </div>
            <p className="text-sm text-stone-100 leading-relaxed">{cutscene.subtitle}</p>
            <div className="text-[10px] text-stone-500 mt-1.5 font-mono-num">Press Space / Enter to continue</div>
          </div>
        )}

        {/* Weapon & Flashlight Panel */}
        <div className={`${cardBg} border border-stone-700/75 rounded p-3 w-64 text-right`}>
          <div className="text-xs font-bold text-stone-100">{weaponDef.name}</div>
          <div className="text-sm font-mono-num text-amber-400 font-bold mt-0.5">{ammoCount}</div>
          <div className="text-[10px] text-stone-400 mt-1 font-mono-num">
            Flashlight [F]: {hud.flashlightOn ? 'ON' : 'OFF'} ({Math.round(hud.flashlightBattery)}%)
          </div>
          <div className="pointer-events-auto flex flex-wrap justify-end gap-1 mt-2">
            {hud.unlockedWeapons.map((wId, idx) => (
              <button
                key={wId}
                onClick={() => onEquipWeapon(wId)}
                className={`px-1.5 py-0.5 text-[10px] font-mono-num rounded border cursor-pointer ${
                  hud.activeWeapon === wId
                    ? 'bg-amber-600 text-stone-950 border-amber-400 font-bold'
                    : 'bg-stone-900 text-stone-300 border-stone-700 hover:border-stone-500'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
