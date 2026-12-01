export type GameScreen =
  | 'TITLE'
  | 'PLAYING'
  | 'PAUSED'
  | 'INVENTORY'
  | 'MAP'
  | 'SETTINGS'
  | 'CREDITS'
  | 'GAMEOVER'
  | 'ENDING';

export type ChapterId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type WeatherType = 'CLEAR' | 'MIST' | 'RAIN' | 'STORM' | 'WINDSTORM';

export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

export type DifficultyLevel = 'EXPLORER' | 'SURVIVOR' | 'NIGHTMARE';

export type EndingType = 'GOOD' | 'BAD' | 'SECRET';

export type WeaponId =
  | 'wooden_stick'
  | 'stone_knife'
  | 'spear'
  | 'bow'
  | 'hunting_knife'
  | 'pistol'
  | 'shotgun'
  | 'rifle';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  description: string;
  type: 'MELEE' | 'RANGED';
  damage: number;
  heavyDamage: number;
  range: number;
  cooldown: number;
  staminaCost: number;
  ammoItemId?: string;
  magSize?: number;
  reloadTime?: number;
  spread?: number;
  pellets?: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'RESOURCE' | 'MEDICAL' | 'FOOD' | 'AMMO' | 'KEY' | 'RELIC' | 'WEAPON' | 'TOOL';
  description: string;
  quantity: number;
  usable?: boolean;
  icon: string;
}

export interface CraftingRecipe {
  id: string;
  name: string;
  description: string;
  outputId: string;
  outputQty: number;
  category: 'SURVIVAL' | 'WEAPON' | 'MEDICAL' | 'CAMP';
  ingredients: { id: string; name: string; qty: number }[];
}

export interface ObjectiveState {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  isMain: boolean;
  targetZone?: string;
  targetPos?: { x: number; z: number };
}

export interface LoreLog {
  id: string;
  title: string;
  source: string;
  chapter: number;
  text: string;
  collected: boolean;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface GameSettings {
  graphics: GraphicsQuality;
  shadowQuality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
  foliageDensity: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
  postProcessing: boolean;
  reflectionQuality: 'STANDARD' | 'HIGH';
  viewDistance: 'NEAR' | 'MEDIUM' | 'FAR';
  resolutionScale: number;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  mouseSensitivity: number;
  controllerSensitivity: number;
  invertY: boolean;
  fov: number;
  subtitles: boolean;
  difficulty: DifficultyLevel;
  highContrastHud: boolean;
  keybindings: {
    forward: string;
    backward: string;
    left: string;
    right: string;
    sprint: string;
    crouch: string;
    interact: string;
    flashlight: string;
    heal: string;
    dodge: string;
  };
}

export interface PlayerSurvivalStats {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  hunger: number; // 0-100 (100 = full)
  thirst: number; // 0-100 (100 = hydrated)
  temperature: number; // 37.0 normal C
  exhaustion: number; // 0-100 (0 = rested)
  bleeding: boolean;
  poisoned: boolean;
  injured: boolean;
  wetness: number; // 0-1
  dirtiness: number; // 0-1
}

export interface CutsceneState {
  active: boolean;
  title: string;
  subtitle: string;
  speaker?: string;
  duration: number;
  elapsed: number;
}

export interface BossHudState {
  active: boolean;
  name: string;
  subtitle: string;
  health: number;
  maxHealth: number;
  phase: number;
  maxPhases: number;
}

export interface HudSnapshot {
  chapter: ChapterId;
  chapterTitle: string;
  timeOfDay: number; // 0..24 hours
  dayCount: number;
  weather: WeatherType;
  zoneName: string;
  stats: PlayerSurvivalStats;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  weaponUpgrades: Record<string, number>;
  ammoInMag: Record<string, number>;
  flashlightOn: boolean;
  flashlightBattery: number;
  compassHeading: number; // radians
  playerPos: { x: number; y: number; z: number };
  interactPrompt: string | null;
  activeObjective: ObjectiveState | null;
  objectives: ObjectiveState[];
  boss: BossHudState | null;
  cutscene: CutsceneState | null;
  toastMessage: string | null;
  stealthState: 'HIDDEN' | 'CAUTION' | 'DANGER';
  relicsCollected: number;
  secretsFound: number;
  discoveredZones: string[];
  playerSkillPoints: number;
  unlockedSkills: string[];
  inventory: InventoryItem[];
  loreLogs: LoreLog[];
  achievements: Achievement[];
  karmaChoices: {
    sparedResearcherLog: boolean;
    decodedMuralTruth: boolean;
    sealedAncientCore: boolean;
  };
}

export interface SaveSlotData {
  slotId: string;
  label: string;
  savedAt: string;
  chapter: ChapterId;
  zoneName: string;
  playTimeSeconds: number;
  snapshot: {
    playerPos: { x: number; y: number; z: number };
    yaw: number;
    chapter: ChapterId;
    chapterStep: number;
    timeOfDay: number;
    dayCount: number;
    stats: PlayerSurvivalStats;
    activeWeapon: WeaponId;
    unlockedWeapons: WeaponId[];
    weaponUpgrades: Record<string, number>;
    ammoInMag: Record<string, number>;
    flashlightBattery: number;
    inventory: InventoryItem[];
    discoveredZones: string[];
    completedObjectives: string[];
    collectedNodes: string[];
    collectedLore: string[];
    unlockedAchievements: string[];
    unlockedSkills: string[];
    playerSkillPoints: number;
    puzzleStates: {
      facilityPowerOn: boolean;
      facilityGateOpen: boolean;
      guardianDefeated: boolean;
      templePillarsAligned: boolean;
      templePlatesSolved: boolean;
      templeWaterLowered: boolean;
      ancientPylonsActivated: number;
      ancientOneDefeated: boolean;
    };
    karmaChoices: {
      sparedResearcherLog: boolean;
      decodedMuralTruth: boolean;
      sealedAncientCore: boolean;
    };
  };
}

export const CHAPTER_TITLES: Record<ChapterId, { title: string; subtitle: string }> = {
  1: { title: 'CHAPTER I: THE CRASH', subtitle: 'Escape the burning wreckage and signal for help' },
  2: { title: 'CHAPTER II: THE FIRST NIGHT', subtitle: 'Survive the darkness and evade the Shadow Stalker' },
  3: { title: 'CHAPTER III: ABANDONED FACILITY', subtitle: 'Uncover the truth behind the jungle experiments' },
  4: { title: 'CHAPTER IV: THE FORBIDDEN FOREST', subtitle: 'Recover the four ancient tribal relics' },
  5: { title: 'CHAPTER V: THE LOST TEMPLE', subtitle: 'Solve the mechanisms behind the waterfall' },
  6: { title: 'CHAPTER VI: THE ANCIENT ONE', subtitle: 'Confront the awakened terror beneath the roots' },
  7: { title: 'CHAPTER VII: THE WAY HOME', subtitle: 'Reach the ridge rescue station at sunrise' },
};

export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  wooden_stick: {
    id: 'wooden_stick',
    name: 'Hardwood Club',
    description: 'Sturdy jungle branch. Light damage, reliable for breaking crates and fending off crawlers.',
    type: 'MELEE',
    damage: 18,
    heavyDamage: 32,
    range: 2.6,
    cooldown: 0.45,
    staminaCost: 10,
  },
  stone_knife: {
    id: 'stone_knife',
    name: 'Flint Stone Knife',
    description: 'Hand-knapped obsidian blade. Fast strikes and lethal stealth backstabs.',
    type: 'MELEE',
    damage: 26,
    heavyDamage: 48,
    range: 2.3,
    cooldown: 0.34,
    staminaCost: 8,
  },
  spear: {
    id: 'spear',
    name: 'Improvised Spear',
    description: 'Long-reach sharpened spear. Keeps predators at bay with piercing thrusts.',
    type: 'MELEE',
    damage: 38,
    heavyDamage: 66,
    range: 3.4,
    cooldown: 0.55,
    staminaCost: 14,
  },
  hunting_knife: {
    id: 'hunting_knife',
    name: 'Tactical Hunting Knife',
    description: 'Forged steel blade recovered from research staff. Devastating criticals.',
    type: 'MELEE',
    damage: 44,
    heavyDamage: 82,
    range: 2.5,
    cooldown: 0.32,
    staminaCost: 9,
  },
  bow: {
    id: 'bow',
    name: 'Recurve Survival Bow',
    description: 'Silent ranged weapon. Fires crafted arrows without alerting nearby monsters.',
    type: 'RANGED',
    damage: 54,
    heavyDamage: 85,
    range: 48,
    cooldown: 0.72,
    staminaCost: 12,
    ammoItemId: 'arrows',
    magSize: 1,
    reloadTime: 0.6,
    spread: 0.008,
  },
  pistol: {
    id: 'pistol',
    name: '9mm Expedition Pistol',
    description: 'Standard-issue facility sidearm. Accurate, fast reload, crisp headshot multiplier.',
    type: 'RANGED',
    damage: 42,
    heavyDamage: 72,
    range: 55,
    cooldown: 0.32,
    staminaCost: 3,
    ammoItemId: 'pistol_ammo',
    magSize: 12,
    reloadTime: 1.3,
    spread: 0.015,
  },
  shotgun: {
    id: 'shotgun',
    name: '12-Gauge Pump Shotgun',
    description: 'Devastating close-quarters stopping power with buckshot spread.',
    type: 'RANGED',
    damage: 24,
    heavyDamage: 36,
    range: 24,
    cooldown: 0.85,
    staminaCost: 6,
    ammoItemId: 'shotgun_ammo',
    magSize: 6,
    reloadTime: 1.8,
    spread: 0.065,
    pellets: 6,
  },
  rifle: {
    id: 'rifle',
    name: 'Tactical Marksman Rifle',
    description: 'High-velocity carbine built to pierce mutated armor and Ancient One weak points.',
    type: 'RANGED',
    damage: 78,
    heavyDamage: 120,
    range: 85,
    cooldown: 0.42,
    staminaCost: 5,
    ammoItemId: 'rifle_ammo',
    magSize: 20,
    reloadTime: 1.6,
    spread: 0.006,
  },
};

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'craft_bandage',
    name: 'Cloth Bandage',
    description: 'Stops bleeding and restores +20 Health.',
    outputId: 'bandage',
    outputQty: 1,
    category: 'MEDICAL',
    ingredients: [
      { id: 'cloth', name: 'Torn Cloth', qty: 2 },
      { id: 'herb', name: 'Jungle Herb', qty: 1 },
    ],
  },
  {
    id: 'craft_medkit',
    name: 'Field Medical Kit',
    description: 'Restores +65 Health, cures bleeding and poison.',
    outputId: 'medkit',
    outputQty: 1,
    category: 'MEDICAL',
    ingredients: [
      { id: 'bandage', name: 'Cloth Bandage', qty: 2 },
      { id: 'herb', name: 'Jungle Herb', qty: 2 },
      { id: 'antidote_gland', name: 'Venom Gland', qty: 1 },
    ],
  },
  {
    id: 'craft_antidote',
    name: 'Herbal Antidote',
    description: 'Neutralizes poison and restores +15 Health.',
    outputId: 'antidote',
    outputQty: 1,
    category: 'MEDICAL',
    ingredients: [
      { id: 'herb', name: 'Jungle Herb', qty: 2 },
      { id: 'water_bottle', name: 'Clean Water', qty: 1 },
    ],
  },
  {
    id: 'craft_stone_knife',
    name: 'Flint Stone Knife',
    description: 'Sharp stone blade for fast melee & stealth takedowns.',
    outputId: 'weapon_stone_knife',
    outputQty: 1,
    category: 'WEAPON',
    ingredients: [
      { id: 'wood', name: 'Hardwood', qty: 1 },
      { id: 'stone', name: 'Sharp Flint', qty: 2 },
    ],
  },
  {
    id: 'craft_spear',
    name: 'Improvised Spear',
    description: 'Long-reach wooden spear tipped with honed flint.',
    outputId: 'weapon_spear',
    outputQty: 1,
    category: 'WEAPON',
    ingredients: [
      { id: 'wood', name: 'Hardwood', qty: 3 },
      { id: 'stone', name: 'Sharp Flint', qty: 2 },
      { id: 'vine', name: 'Jungle Vine', qty: 2 },
    ],
  },
  {
    id: 'craft_bow',
    name: 'Recurve Survival Bow',
    description: 'Silent hunting bow crafted from supple jungle wood and vine.',
    outputId: 'weapon_bow',
    outputQty: 1,
    category: 'WEAPON',
    ingredients: [
      { id: 'wood', name: 'Hardwood', qty: 4 },
      { id: 'vine', name: 'Jungle Vine', qty: 3 },
      { id: 'scrap_metal', name: 'Scrap Metal', qty: 1 },
    ],
  },
  {
    id: 'craft_arrows',
    name: 'Bundle of 5 Arrows',
    description: 'Feathered flint-tipped arrows for the survival bow.',
    outputId: 'arrows',
    outputQty: 5,
    category: 'WEAPON',
    ingredients: [
      { id: 'wood', name: 'Hardwood', qty: 2 },
      { id: 'stone', name: 'Sharp Flint', qty: 1 },
    ],
  },
  {
    id: 'craft_flare',
    name: 'Distraction Flare / Torch',
    description: 'Throw or ignite to distract the Shadow Stalker and illuminate darkness.',
    outputId: 'flare',
    outputQty: 2,
    category: 'SURVIVAL',
    ingredients: [
      { id: 'wood', name: 'Hardwood', qty: 1 },
      { id: 'cloth', name: 'Torn Cloth', qty: 1 },
      { id: 'resin', name: 'Pine Resin', qty: 1 },
    ],
  },
  {
    id: 'craft_trap',
    name: 'Spike Snare Trap',
    description: 'Deploys a lethal snare trap on the jungle floor that stuns and damages monsters.',
    outputId: 'snare_trap',
    outputQty: 1,
    category: 'SURVIVAL',
    ingredients: [
      { id: 'wood', name: 'Hardwood', qty: 2 },
      { id: 'scrap_metal', name: 'Scrap Metal', qty: 2 },
      { id: 'vine', name: 'Jungle Vine', qty: 1 },
    ],
  },
  {
    id: 'craft_campfire',
    name: 'Deployable Campfire',
    description: 'Places a warm campfire anywhere to restore warmth, cook food, and deter stalkers.',
    outputId: 'campfire_kit',
    outputQty: 1,
    category: 'CAMP',
    ingredients: [
      { id: 'wood', name: 'Hardwood', qty: 4 },
      { id: 'stone', name: 'Sharp Flint', qty: 2 },
    ],
  },
  {
    id: 'craft_shelter',
    name: 'Lean-To Shelter Kit',
    description: 'Builds a rain-proof leaf shelter to rest, reduce exhaustion, and save progress.',
    outputId: 'shelter_kit',
    outputQty: 1,
    category: 'CAMP',
    ingredients: [
      { id: 'wood', name: 'Hardwood', qty: 5 },
      { id: 'vine', name: 'Jungle Vine', qty: 3 },
      { id: 'cloth', name: 'Torn Cloth', qty: 2 },
    ],
  },
];

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'HIGH',
  shadowQuality: 'HIGH',
  foliageDensity: 'HIGH',
  postProcessing: true,
  reflectionQuality: 'HIGH',
  viewDistance: 'FAR',
  resolutionScale: 1.0,
  masterVolume: 0.8,
  musicVolume: 0.65,
  sfxVolume: 0.85,
  muted: false,
  mouseSensitivity: 1.0,
  controllerSensitivity: 1.0,
  invertY: false,
  fov: 68,
  subtitles: true,
  difficulty: 'SURVIVOR',
  highContrastHud: false,
  keybindings: {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    sprint: 'ShiftLeft',
    crouch: 'KeyC',
    interact: 'KeyE',
    flashlight: 'KeyF',
    heal: 'KeyQ',
    dodge: 'Space',
  },
};

export const INITIAL_LORE_LOGS: LoreLog[] = [
  {
    id: 'log_pilot',
    title: 'Flight 409 Black Box Fragment',
    source: 'Crashed Aircraft Cockpit',
    chapter: 1,
    text: 'Mayday! Magnetic instruments went haywire over the uncharted basin. Something massive moved across the canopy before the port engine exploded. Aarav—if you wake up, follow the river north.',
    collected: false,
  },
  {
    id: 'log_camp_notes',
    title: 'Survivor Torn Journal',
    source: 'Riverbank Camp',
    chapter: 2,
    text: 'Do not shine your light directly at the tall ones after midnight. They hunt by sound and glare. Fire keeps them at the treeline, and thrown flares pull them away.',
    collected: false,
  },
  {
    id: 'log_dr_rao_1',
    title: 'Project Chrysalis — Memo 04',
    source: 'Research Facility Lab A',
    chapter: 3,
    text: 'Dr. Vikram Rao: The serum extracted from the subterranean roots accelerates cellular regeneration by 400%, but subjects display violent aggression and photophobia. Containment Sector B is failing.',
    collected: false,
  },
  {
    id: 'log_dr_rao_2',
    title: 'Emergency Evacuation Order',
    source: 'Underground Containment Bay',
    chapter: 3,
    text: 'Subject Alpha breached the reinforced steel bulkhead. Our drilling into the temple aquifer woke something far older than our mutations. Seal the lower elevator. May God forgive us.',
    collected: false,
  },
  {
    id: 'log_tribal_1',
    title: 'Elder Stone Tablet',
    source: 'Abandoned Tribal Village',
    chapter: 4,
    text: 'Before iron and glass, we bound the Whisperer Beneath the Roots using four Moon Relics and the Waterfall Gate. When the pale outsiders drilled the earth, the seal cracked.',
    collected: false,
  },
  {
    id: 'log_temple_mural',
    title: 'Sanctum Mural Inscription',
    source: 'The Lost Temple',
    chapter: 5,
    text: 'To permanently bind the Ancient One rather than merely wound its vessel, one must align all three Seal Pylons inside the Heart Cavern before striking the glowing crown.',
    collected: false,
  },
  {
    id: 'log_rescue_beacon',
    title: 'Ridge Station Log #12',
    source: 'Mountain Rescue Station',
    chapter: 7,
    text: 'Automated sunrise extraction chopper stands by at 06:00 once the ridge dish is powered. If the cavern tremor stops, maybe the jungle can finally sleep.',
    collected: false,
  },
];

export const INITIAL_ACHIEVEMENTS: Achievement[] = [
  { id: 'ach_crash', title: 'Out of the Ashes', description: 'Escape the burning plane wreckage and send the distress signal.', unlocked: false },
  { id: 'ach_night', title: 'First Dawn', description: 'Survive your first encounter with the Shadow Stalker.', unlocked: false },
  { id: 'ach_guardian', title: 'Apex Breaker', description: 'Defeat the Mutated Guardian in the Research Facility.', unlocked: false },
  { id: 'ach_relics', title: 'Keeper of the Forgotten', description: 'Recover all 4 Ancient Relics in the Forbidden Forest.', unlocked: false },
  { id: 'ach_temple', title: 'Voice Behind the Falls', description: 'Solve the mechanisms of the Lost Temple.', unlocked: false },
  { id: 'ach_ancient', title: 'Heart of the Canopy', description: 'Defeat The Ancient One beneath the jungle.', unlocked: false },
  { id: 'ach_crafter', title: 'Jungle Artisan', description: 'Craft at least 5 survival items or weapons.', unlocked: false },
  { id: 'ach_lore', title: 'Truth Seeker', description: 'Collect 5 lore recordings or documents.', unlocked: false },
];
