import React, { useState } from 'react';
import { CRAFTING_RECIPES, HudSnapshot, WEAPON_DEFS, WeaponId } from '../game/types';

interface InventoryModalProps {
  hud: HudSnapshot;
  onUseItem: (id: string) => void;
  onCraft: (recipeId: string) => void;
  onEquipWeapon: (id: WeaponId) => void;
  onUpgradeWeapon: (id: WeaponId) => void;
  onUnlockSkill: (skillId: string) => void;
  onClose: () => void;
}

const SKILLS = [
  { id: 'iron_vitality', name: 'Iron Vitality', desc: 'Permanently increases Max Health by +35 and heals +35 HP.' },
  { id: 'jungle_endurance', name: 'Jungle Endurance', desc: 'Increases Max Stamina by +35 and reduces sprint drain.' },
  { id: 'apex_striker', name: 'Apex Striker', desc: 'All melee and ranged weapon damage increased by +20%.' },
];

export const InventoryModal: React.FC<InventoryModalProps> = ({
  hud,
  onUseItem,
  onCraft,
  onEquipWeapon,
  onUpgradeWeapon,
  onUnlockSkill,
  onClose,
}) => {
  const [tab, setTab] = useState<'BAG' | 'CRAFT' | 'WEAPONS' | 'MISSIONS'>('BAG');

  const qtyOf = (id: string) => hud.inventory.find((i) => i.id === id)?.quantity || 0;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl h-[82vh] bg-[#0b120f] border border-stone-700 rounded-lg flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-800 bg-[#080d0b]">
          <div>
            <h2 className="font-display text-xl font-bold text-amber-400 tracking-wider">SURVIVOR PACK & WORKBENCH</h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Skill Points: <span className="text-emerald-400 font-mono-num font-bold">{hud.playerSkillPoints}</span> ·
              Scrap Metal: <span className="text-stone-200 font-mono-num">{qtyOf('scrap_metal')}</span> ·
              Hardwood: <span className="text-stone-200 font-mono-num">{qtyOf('wood')}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-xs uppercase tracking-widest text-stone-200 cursor-pointer"
          >
            Resume [Tab]
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-stone-800 bg-[#0d1612] px-6 gap-2 pt-2">
          {(['BAG', 'CRAFT', 'WEAPONS', 'MISSIONS'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-xs font-bold tracking-widest uppercase rounded-t cursor-pointer transition-colors ${
                tab === t
                  ? 'bg-[#0b120f] text-amber-400 border-t border-x border-stone-700'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              {t === 'BAG' ? 'Inventory' : t === 'CRAFT' ? 'Crafting' : t === 'WEAPONS' ? 'Weapons & Skills' : 'Missions & Lore'}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 jungle-scroll">
          {tab === 'BAG' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {hud.inventory.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded bg-[#111b17] border border-stone-800 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-stone-100">{item.name}</span>
                      <span className="text-xs font-mono-num px-1.5 py-0.5 rounded bg-stone-800 text-amber-300">
                        x{item.quantity}
                      </span>
                    </div>
                    <p className="text-xs text-stone-400 mt-1">{item.description}</p>
                  </div>
                  {item.usable && (
                    <button
                      onClick={() => onUseItem(item.id)}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold text-xs uppercase tracking-wider shrink-0 cursor-pointer"
                    >
                      Use
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'CRAFT' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CRAFTING_RECIPES.map((rec) => {
                const canCraft = rec.ingredients.every((ing) => qtyOf(ing.id) >= ing.qty);
                return (
                  <div
                    key={rec.id}
                    className="p-4 rounded bg-[#111b17] border border-stone-800 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-bold text-stone-100">{rec.name}</span>
                        <span className="text-[10px] uppercase tracking-widest text-amber-400">{rec.category}</span>
                      </div>
                      <p className="text-xs text-stone-400 mt-1">{rec.description}</p>
                      <div className="flex flex-wrap gap-2 mt-2.5">
                        {rec.ingredients.map((ing) => {
                          const have = qtyOf(ing.id);
                          const ok = have >= ing.qty;
                          return (
                            <span
                              key={ing.id}
                              className={`text-[11px] font-mono-num px-2 py-0.5 rounded border ${
                                ok
                                  ? 'border-emerald-700/60 bg-emerald-950/50 text-emerald-300'
                                  : 'border-rose-800/60 bg-rose-950/40 text-rose-300'
                              }`}
                            >
                              {ing.name} {have}/{ing.qty}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      disabled={!canCraft}
                      onClick={() => onCraft(rec.id)}
                      className={`w-full py-2 rounded text-xs font-bold uppercase tracking-widest transition-colors ${
                        canCraft
                          ? 'bg-amber-600 hover:bg-amber-500 text-stone-950 cursor-pointer'
                          : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      {canCraft ? 'Craft Item' : 'Missing Resources'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'WEAPONS' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs uppercase tracking-widest text-amber-400 font-bold mb-3">Unlocked Arsenal</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {hud.unlockedWeapons.map((wId) => {
                    const def = WEAPON_DEFS[wId];
                    const tier = hud.weaponUpgrades[wId] || 0;
                    const costMetal = 2 + tier * 2;
                    const costWood = 2 + tier;
                    const equipped = hud.activeWeapon === wId;
                    return (
                      <div key={wId} className="p-4 rounded bg-[#111b17] border border-stone-800 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex justify-between items-center">
                            <span className="text-sm font-bold text-stone-100">
                              {def.name} {tier > 0 && <span className="text-amber-400">+{tier}</span>}
                            </span>
                            <span className="text-[11px] font-mono-num text-emerald-400">
                              DMG {Math.round(def.damage * (1 + tier * 0.25))}
                            </span>
                          </div>
                          <p className="text-xs text-stone-400 mt-1">{def.description}</p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => onEquipWeapon(wId)}
                            className={`flex-1 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                              equipped
                                ? 'bg-emerald-700 text-white'
                                : 'bg-stone-800 hover:bg-stone-700 text-stone-200'
                            }`}
                          >
                            {equipped ? 'Equipped' : 'Equip'}
                          </button>
                          {tier < 3 && (
                            <button
                              onClick={() => onUpgradeWeapon(wId)}
                              className="flex-1 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-bold uppercase tracking-wider cursor-pointer"
                            >
                              Upgrade ({costMetal}M, {costWood}W)
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-xs uppercase tracking-widest text-amber-400 font-bold mb-3">
                  Survivor Skills (Points Available: {hud.playerSkillPoints})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {SKILLS.map((sk) => {
                    const unlocked = hud.unlockedSkills.includes(sk.id);
                    return (
                      <div key={sk.id} className="p-4 rounded bg-[#111b17] border border-stone-800 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-stone-100">{sk.name}</div>
                          <p className="text-xs text-stone-400 mt-1">{sk.desc}</p>
                        </div>
                        <button
                          disabled={unlocked || hud.playerSkillPoints <= 0}
                          onClick={() => onUnlockSkill(sk.id)}
                          className={`py-1.5 rounded text-xs font-bold uppercase tracking-wider ${
                            unlocked
                              ? 'bg-emerald-900/70 text-emerald-300'
                              : hud.playerSkillPoints > 0
                              ? 'bg-amber-600 hover:bg-amber-500 text-stone-950 cursor-pointer'
                              : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          {unlocked ? 'Unlocked' : 'Unlock (1 Pt)'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'MISSIONS' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs uppercase tracking-widest text-amber-400 font-bold mb-2">Active Objectives</h3>
                <div className="space-y-2">
                  {hud.objectives.map((o) => (
                    <div key={o.id} className="p-3 rounded bg-[#111b17] border border-stone-800 flex justify-between items-center">
                      <div>
                        <div className={`text-sm font-semibold ${o.completed ? 'line-through text-stone-500' : 'text-stone-100'}`}>
                          {o.title}
                        </div>
                        <div className="text-xs text-stone-400">{o.description}</div>
                      </div>
                      <span className={`text-xs font-mono-num ${o.completed ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {o.completed ? 'DONE' : o.targetZone}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs uppercase tracking-widest text-amber-400 font-bold mb-2">
                  Recovered Recordings & Tablets ({hud.loreLogs.filter((l) => l.collected).length}/{hud.loreLogs.length})
                </h3>
                <div className="space-y-2">
                  {hud.loreLogs.map((log) => (
                    <div key={log.id} className="p-3 rounded bg-[#111b17] border border-stone-800">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className={log.collected ? 'text-sky-300' : 'text-stone-500'}>
                          {log.collected ? log.title : `Undiscovered Log (Ch. ${log.chapter})`}
                        </span>
                        <span className="text-stone-500">{log.source}</span>
                      </div>
                      {log.collected && <p className="text-xs text-stone-300 mt-1.5 leading-relaxed">{log.text}</p>}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs uppercase tracking-widest text-amber-400 font-bold mb-2">Achievements</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {hud.achievements.map((a) => (
                    <div
                      key={a.id}
                      className={`p-3 rounded border ${
                        a.unlocked ? 'bg-amber-950/25 border-amber-600/60' : 'bg-[#111b17] border-stone-800 opacity-60'
                      }`}
                    >
                      <div className="text-xs font-bold text-stone-100">{a.title}</div>
                      <div className="text-[11px] text-stone-400 mt-0.5">{a.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
