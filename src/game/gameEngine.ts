import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { audioEngine } from './audio';
import { createMonsterEntity, createPlayerRig, MonsterEntity, PlayerRig } from './entities';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  Achievement,
  CHAPTER_TITLES,
  ChapterId,
  CRAFTING_RECIPES,
  CutsceneState,
  DEFAULT_SETTINGS,
  EndingType,
  GameScreen,
  GameSettings,
  HudSnapshot,
  INITIAL_ACHIEVEMENTS,
  INITIAL_LORE_LOGS,
  InventoryItem,
  LoreLog,
  ObjectiveState,
  PlayerSurvivalStats,
  SaveSlotData,
  WEAPON_DEFS,
  WeaponId,
} from './types';
import {
  buildJungleWorld,
  BuiltWorld,
  getZoneAt,
  groundHeightAt,
  InteractiveObject,
  PLAYABLE_BOUND,
  WORLD_ZONES,
} from './world';

// Pre-allocated zero-GC math helpers
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _skyColor = new THREE.Color();

const CinematicLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRainDroplets: { value: 0 },
    uDamageRed: { value: 0 },
    uVignette: { value: 0.22 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uRainDroplets;
    uniform float uDamageRed;
    uniform float uVignette;
    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec2 uv = vUv;
      float dropSpec = 0.0;

      if (uRainDroplets > 0.02) {
        vec2 grid = vec2(14.0, 9.0);
        vec2 st = uv * grid;
        st.y += uTime * 0.42;
        vec2 id = floor(st);
        vec2 f = fract(st) - 0.5;
        float n = hash21(id);
        if (n > 0.62) {
          vec2 dropCenter = vec2((n - 0.8) * 0.6, sin(uTime * 1.4 + n * 6.28) * 0.12);
          float d = length((f - dropCenter) * vec2(1.0, 1.35));
          float r = 0.18 + fract(n * 19.3) * 0.1;
          if (d < r) {
            vec2 offset = (f - dropCenter) * (1.0 - d / r) * 0.014 * uRainDroplets;
            uv = clamp(uv - offset, 0.001, 0.999);
            dropSpec = smoothstep(r, r * 0.55, d) * 0.06 * uRainDroplets;
          }
        }
      }

      vec4 col = texture2D(tDiffuse, uv);
      col.rgb += vec3(dropSpec);

      // Filmic subtle vignette
      float dist = distance(vUv, vec2(0.5));
      float vig = smoothstep(0.92, 0.28, dist);
      col.rgb *= mix(1.0 - uVignette, 1.0, vig);

      // Low-health blood pulse border
      if (uDamageRed > 0.01) {
        float edge = smoothstep(0.32, 0.85, dist);
        col.rgb = mix(col.rgb, col.rgb * vec3(1.18, 0.45, 0.42) + vec3(0.14, 0.0, 0.0), edge * uDamageRed);
      }

      gl_FragColor = col;
    }
  `,
};

interface FootprintDecal {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  fromPlayer: boolean;
  damage: number;
  poison: boolean;
  life: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface DeployedObject {
  id: string;
  type: 'campfire' | 'trap' | 'flare' | 'shelter';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  life: number;
  light?: THREE.PointLight;
}

export interface GameEngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onScreenChange: (screen: GameScreen) => void;
  onGameOver: (reason: string) => void;
  onEnding: (ending: EndingType, summary: string) => void;
}

export class JungleGameEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private lensPass: ShaderPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;

  private textures!: ProceduralTextureSet;
  private world!: BuiltWorld;
  private builtFoliageDensity: GameSettings['foliageDensity'] = 'HIGH';
  private player!: PlayerRig;

  // Lighting
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;

  // Game Loop State
  private lastTime = performance.now();
  private screen: GameScreen = 'TITLE';
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hudSyncTimer = 0;
  private playTimeSeconds = 0;
  private autosaveTimer = 0;
  private worldAnimTime = 0;

  // Pooled ground footprints
  private footprints: FootprintDecal[] = [];
  private footprintIdx = 0;
  private footprintLeftSide = true;

  // Input State
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private isDraggingLook = false;
  private yaw = Math.PI; // Facing -Z into the jungle
  private pitch = 0.22;

  // Player Physics & Combat
  private playerPos = new THREE.Vector3(0, groundHeightAt(0, 6), 6);
  private playerVel = new THREE.Vector3();
  private playerYaw = Math.PI;
  private isGrounded = true;
  private isCrouching = false;
  private dodgeTimer = 0;
  private attackCooldown = 0;
  private swingAnimTimer = 0;
  private walkPhase = 0;
  private footstepTimer = 0;
  private flashlightOn = false;
  private flashlightBattery = 100;

  // Game State
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private chapter: ChapterId = 1;
  private chapterStep = 0;
  private timeOfDay = 22.5; // Starts stormy night at crash site!
  private dayCount = 1;
  private weather: HudSnapshot['weather'] = 'STORM';
  private weatherTimer = 75;
  private lightningTimer = 14;

  private stats: PlayerSurvivalStats = {
    health: 82,
    maxHealth: 100,
    stamina: 100,
    maxStamina: 100,
    hunger: 78,
    thirst: 74,
    temperature: 36.4,
    exhaustion: 18,
    bleeding: false,
    poisoned: false,
    injured: true,
    wetness: 0.6,
    dirtiness: 0.35,
  };

  private activeWeapon: WeaponId = 'wooden_stick';
  private unlockedWeapons: WeaponId[] = ['wooden_stick'];
  private weaponUpgrades: Record<string, number> = {};
  private ammoInMag: Record<string, number> = {
    bow: 1,
    pistol: 12,
    shotgun: 6,
    rifle: 20,
  };

  private inventory: InventoryItem[] = [];
  private loreLogs: LoreLog[] = [];
  private achievements: Achievement[] = [];
  private discoveredZones = new Set<string>(['crash_site']);
  private completedObjectives = new Set<string>();
  private unlockedSkills = new Set<string>();
  private playerSkillPoints = 1;
  private craftedCount = 0;

  private puzzleStates = {
    facilityPowerOn: false,
    facilityGateOpen: false,
    guardianDefeated: false,
    templePillarsAligned: false,
    templePlatesSolved: false,
    templeWaterLowered: false,
    ancientPylonsActivated: 0,
    ancientOneDefeated: false,
  };

  private karmaChoices = {
    sparedResearcherLog: true,
    decodedMuralTruth: false,
    sealedAncientCore: false,
  };

  private monsters: MonsterEntity[] = [];
  private projectiles: ActiveProjectile[] = [];
  private particles: ParticleBurst[] = [];
  private deployed: DeployedObject[] = [];

  private cutscene: CutsceneState | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private activePrompt: InteractiveObject | null = null;
  private secretsFound = 0;
  private titleOrbitAngle = 0.4;

  constructor(container: HTMLElement, callbacks: GameEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.loadSettings();
    this.initThree();
    this.resetNewGameState(false);
    this.bindEvents();
    this.startLoop();
  }

  private initThree() {
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphics !== 'LOW',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.applyGraphicsSettings();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    _skyColor.setHex(0x0b1514);
    this.scene.background = _skyColor.clone();
    this.fog = new THREE.FogExp2(0x0b1514, 0.015);
    this.scene.fog = this.fog;

    const aspect = w / h;
    const farDist =
      this.settings.viewDistance === 'NEAR' ? 185 : this.settings.viewDistance === 'MEDIUM' ? 255 : 340;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, aspect, 0.15, farDist);

    // Mandatory studio environment map for metallic/glass PBR realism
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = this.settings.reflectionQuality === 'HIGH' ? 1.1 : 0.65;
    pmrem.dispose();

    // Warm/cool 3D lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x7094a8, 0x24331d, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfba, 1.45);
    this.sunLight.position.set(35, 55, 25);
    this.sunLight.castShadow = !this.isSoftwareGl && this.settings.shadowQuality !== 'LOW';
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 145;
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.builtFoliageDensity = this.settings.foliageDensity;
    this.world = buildJungleWorld(this.textures, this.builtFoliageDensity);
    this.scene.add(this.world.group);

    this.player = createPlayerRig(this.textures);
    this.scene.add(this.player.root);

    // Pre-allocate pooled footprint decals (zero GC)
    const fpGeo = new THREE.PlaneGeometry(0.26, 0.42);
    fpGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.footprint,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const mesh = new THREE.Mesh(fpGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.footprints.push({ mesh, mat, life: 0 });
    }

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.28, 0.42, 0.88);
      this.composer.addPass(this.bloomPass);
      this.lensPass = new ShaderPass(CinematicLensShader);
      this.composer.addPass(this.lensPass);
      this.composer.addPass(new OutputPass());
    }

    this.applyGraphicsSettings();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public applyGraphicsSettings() {
    if (!this.renderer) return;
    const q = this.settings.graphics;
    const baseDpr = q === 'LOW' ? 1.0 : q === 'MEDIUM' ? 1.35 : q === 'HIGH' ? 1.75 : 2.0;
    const dpr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio * (this.settings.resolutionScale || 1.0), Math.max(1.0, baseDpr * 1.15));

    this.renderer.setPixelRatio(dpr);
    const shadowsEnabled = !this.isSoftwareGl && this.settings.shadowQuality !== 'LOW' && q !== 'LOW';
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    if (this.sunLight) {
      this.sunLight.castShadow = shadowsEnabled;
      const sq = this.settings.shadowQuality;
      const targetRes =
        sq === 'LOW' ? 512 : sq === 'MEDIUM' ? 1024 : sq === 'HIGH' ? 2048 : Math.min(4096, this.renderer.capabilities.maxTextureSize || 2048);
      if (this.sunLight.shadow.mapSize.x !== targetRes) {
        this.sunLight.shadow.mapSize.set(targetRes, targetRes);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
    }

    if (this.scene) {
      this.scene.environmentIntensity = this.settings.reflectionQuality === 'HIGH' ? 1.1 : 0.65;
    }

    if (this.camera) {
      this.camera.fov = this.settings.fov;
      this.camera.far =
        this.settings.viewDistance === 'NEAR' ? 185 : this.settings.viewDistance === 'MEDIUM' ? 255 : 340;
      this.camera.updateProjectionMatrix();
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }

    // Rebuild foliage/terrain dynamically if user changed foliageDensity
    if (this.world && this.builtFoliageDensity !== this.settings.foliageDensity) {
      const savedStates = new Map<string, { collected?: boolean; activated?: boolean; pillarState?: number; visible: boolean }>();
      this.world.interactives.forEach((obj) => {
        savedStates.set(obj.id, {
          collected: obj.collected,
          activated: obj.activated,
          pillarState: obj.pillarState,
          visible: obj.mesh.visible,
        });
      });
      const gateY = this.world.facilityGateMesh.position.y;
      const doorY = this.world.templeDoorMesh.position.y;
      const waterY = this.world.templeWaterMesh.position.y;

      this.scene.remove(this.world.group);
      this.world.dispose();

      this.builtFoliageDensity = this.settings.foliageDensity;
      this.world = buildJungleWorld(this.textures, this.builtFoliageDensity);
      this.world.interactives.forEach((obj) => {
        const st = savedStates.get(obj.id);
        if (st) {
          obj.collected = st.collected;
          obj.activated = st.activated;
          obj.pillarState = st.pillarState;
          obj.mesh.visible = st.visible;
          if (obj.type === 'temple_pillar' && st.pillarState !== undefined) {
            obj.mesh.rotation.y = st.pillarState * (Math.PI / 2);
          }
        }
      });
      this.world.facilityGateMesh.position.y = gateY;
      if (this.puzzleStates.facilityGateOpen) {
        this.world.facilityGateCollider.minX = 9999;
        this.world.facilityGateCollider.maxX = 9999;
      }
      this.world.templeWaterMesh.position.y = waterY;
      this.world.templeDoorMesh.position.y = doorY;
      if (this.puzzleStates.templePillarsAligned && this.puzzleStates.templePlatesSolved && this.puzzleStates.templeWaterLowered) {
        this.world.templeDoorCollider.minX = 9999;
        this.world.templeDoorCollider.maxX = 9999;
      }
      if (this.puzzleStates.facilityPowerOn) {
        this.world.facilityAlarmLights.forEach((l) => (l.intensity = 10));
      }
      this.scene.add(this.world.group);
    }
  }

  public resetNewGameState(startPlaying = true) {
    this.chapter = 1;
    this.chapterStep = 0;
    this.timeOfDay = 22.5;
    this.dayCount = 1;
    this.weather = 'STORM';
    this.playTimeSeconds = 0;
    this.secretsFound = 0;
    this.craftedCount = 0;

    this.playerPos.set(0, groundHeightAt(0, 6), 6);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.yaw = Math.PI;
    this.pitch = 0.22;

    this.stats = {
      health: 80,
      maxHealth: 100,
      stamina: 100,
      maxStamina: 100,
      hunger: 76,
      thirst: 72,
      temperature: 36.2,
      exhaustion: 18,
      bleeding: false,
      poisoned: false,
      injured: true,
      wetness: 0.65,
      dirtiness: 0.35,
    };

    this.activeWeapon = 'wooden_stick';
    this.unlockedWeapons = ['wooden_stick'];
    this.weaponUpgrades = {};
    this.ammoInMag = { bow: 1, pistol: 12, shotgun: 6, rifle: 20 };
    this.flashlightOn = false;
    this.flashlightBattery = 100;

    this.inventory = [
      { id: 'wood', name: 'Hardwood', category: 'RESOURCE', description: 'Sturdy jungle wood for tools, weapons, and campfires.', quantity: 2, icon: 'wood' },
      { id: 'stone', name: 'Sharp Flint', category: 'RESOURCE', description: 'Knapped stone for blades, arrowheads, and sparks.', quantity: 1, icon: 'stone' },
      { id: 'cloth', name: 'Torn Cloth', category: 'RESOURCE', description: 'Fabric from plane seats. Useful for bandages and torches.', quantity: 2, icon: 'cloth' },
      { id: 'water_bottle', name: 'Clean Water', category: 'FOOD', description: 'Restores +40 Thirst.', quantity: 1, usable: true, icon: 'water' },
      { id: 'ration', name: 'Emergency Ration', category: 'FOOD', description: 'Restores +45 Hunger and +10 Health.', quantity: 1, usable: true, icon: 'food' },
      { id: 'flare', name: 'Distraction Flare', category: 'TOOL', description: 'Throw (Use from Inventory) to distract the Shadow Stalker and light the dark.', quantity: 2, usable: true, icon: 'flare' },
    ];

    this.loreLogs = INITIAL_LORE_LOGS.map((l) => ({ ...l, collected: false }));
    this.achievements = INITIAL_ACHIEVEMENTS.map((a) => ({ ...a, unlocked: false }));
    this.discoveredZones = new Set(['crash_site']);
    this.completedObjectives = new Set();
    this.unlockedSkills = new Set();
    this.playerSkillPoints = 1;

    this.puzzleStates = {
      facilityPowerOn: false,
      facilityGateOpen: false,
      guardianDefeated: false,
      templePillarsAligned: false,
      templePlatesSolved: false,
      templeWaterLowered: false,
      ancientPylonsActivated: 0,
      ancientOneDefeated: false,
    };
    this.karmaChoices = {
      sparedResearcherLog: true,
      decodedMuralTruth: false,
      sealedAncientCore: false,
    };

    // Reset world interactives
    this.world.interactives.forEach((obj) => {
      obj.collected = false;
      obj.activated = false;
      obj.mesh.visible = true;
      if (obj.type === 'temple_pillar' && obj.pillarIndex !== undefined) {
        obj.pillarState = (obj.pillarIndex + 1) % 4;
        obj.mesh.rotation.y = obj.pillarState * (Math.PI / 2);
      }
    });
    this.world.facilityGateMesh.position.y = 2.5;
    this.world.facilityGateCollider.minX = -58 - 4;
    this.world.facilityGateCollider.maxX = -58 + 4;
    this.world.templeDoorMesh.position.y = 3.25;
    this.world.templeDoorCollider.minX = 18 - 4;
    this.world.templeDoorCollider.maxX = 18 + 4;
    this.world.templeWaterMesh.position.y = 1.1;
    this.world.helicopterGroup.position.set(0, 28, 0);

    // Clear dynamic entities
    this.deployed.forEach((d) => this.scene.remove(d.mesh));
    this.deployed = [];
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];

    this.spawnAllMonsters();
    this.equipWeapon('wooden_stick');

    if (startPlaying) {
      this.setScreen('PLAYING');
      audioEngine.init();
      audioEngine.setMood('MYSTERY');
      this.triggerCutscene(
        'CHAPTER I: THE CRASH',
        'Aarav: "My head... the storm tore the engine apart. Where is the pilot? I need a medkit and that emergency radio."',
        'Aarav',
        6.5,
      );
    }
    this.emitHud();
  }

  private spawnAllMonsters() {
    this.monsters.forEach((m) => this.scene.remove(m.root));
    this.monsters = [];

    const diffMult =
      this.settings.difficulty === 'EXPLORER' ? 0.72 : this.settings.difficulty === 'NIGHTMARE' ? 1.4 : 1.0;

    const defs: { id: string; kind: MonsterEntity['kind']; x: number; z: number; zone: string }[] = [
      // Chapter 2 Shadow Stalker patrolling near riverbank woods
      { id: 'm_stalker_1', kind: 'shadow_stalker', x: 34, z: -38, zone: 'river_camp' },
      // Jungle Crawlers in forest paths
      { id: 'm_crawler_1', kind: 'crawler', x: -24, z: -28, zone: 'research_facility' },
      { id: 'm_crawler_2', kind: 'crawler', x: -30, z: -34, zone: 'research_facility' },
      { id: 'm_crawler_3', kind: 'crawler', x: 42, z: -72, zone: 'forbidden_forest' },
      { id: 'm_crawler_4', kind: 'crawler', x: 48, z: -78, zone: 'forbidden_forest' },
      { id: 'm_crawler_5', kind: 'crawler', x: 64, z: -96, zone: 'forbidden_forest' },
      // Poison Spitters
      { id: 'm_spitter_1', kind: 'spitter', x: -40, z: -56, zone: 'research_facility' },
      { id: 'm_spitter_2', kind: 'spitter', x: 54, z: -88, zone: 'forbidden_forest' },
      { id: 'm_spitter_3', kind: 'spitter', x: 32, z: -112, zone: 'forbidden_forest' },
      // Night Hunters
      { id: 'm_hunter_1', kind: 'night_hunter', x: 76, z: -84, zone: 'forbidden_forest' },
      { id: 'm_hunter_2', kind: 'night_hunter', x: 24, z: -104, zone: 'forbidden_forest' },
      { id: 'm_hunter_3', kind: 'night_hunter', x: 58, z: -135, zone: 'rescue_ridge' },
      // Giant Brute guarding relic grove
      { id: 'm_brute_1', kind: 'brute', x: 84, z: -102, zone: 'forbidden_forest' },
      // Phantom near temple waterfall
      { id: 'm_phantom_1', kind: 'phantom', x: 18, z: -115, zone: 'lost_temple' },
      { id: 'm_phantom_2', kind: 'phantom', x: 60, z: -148, zone: 'rescue_ridge' },
      // Boss 1: The Mutated Guardian inside Research Facility
      { id: 'boss_guardian', kind: 'guardian_boss', x: -58, z: -58, zone: 'research_facility' },
      // Boss 2: The Ancient One inside Deep Cavern
      { id: 'boss_ancient_one', kind: 'ancient_one', x: -42, z: -158, zone: 'ancient_cavern' },
    ];

    defs.forEach((d) => {
      const y = groundHeightAt(d.x, d.z);
      const ent = createMonsterEntity(d.id, d.kind, new THREE.Vector3(d.x, y, d.z), d.zone, this.textures, diffMult);
      this.scene.add(ent.root);
      this.monsters.push(ent);
    });
  }

  public setScreen(screen: GameScreen) {
    this.screen = screen;
    if (screen !== 'PLAYING' && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.callbacks.onScreenChange(screen);
  }

  public getSettings(): GameSettings {
    return this.settings;
  }

  public updateSettings(next: GameSettings) {
    this.settings = next;
    localStorage.setItem('tfj_settings', JSON.stringify(next));
    audioEngine.setVolumes(next.masterVolume, next.musicVolume, next.sfxVolume, next.muted);
    this.applyGraphicsSettings();
  }

  private loadSettings() {
    try {
      const raw = localStorage.getItem('tfj_settings');
      if (raw) {
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // ignore
    }
    audioEngine.setVolumes(
      this.settings.masterVolume,
      this.settings.musicVolume,
      this.settings.sfxVolume,
      this.settings.muted,
    );
  }

  public toggleMute(): boolean {
    this.settings.muted = !this.settings.muted;
    this.updateSettings({ ...this.settings });
    return this.settings.muted;
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
  };

  private onBlur = () => {
    this.heldKeys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.isDraggingLook = false;
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.screen !== 'PLAYING') return;
    audioEngine.init();
    if (document.pointerLockElement !== this.renderer.domElement) {
      this.renderer.domElement.requestPointerLock?.();
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.isDraggingLook = true;
      if (!this.cutscene) this.performAttack(false);
    } else if (e.button === 2) {
      this.mouseDownRight = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.isDraggingLook = false;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.screen !== 'PLAYING') return;
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (!locked && !this.isDraggingLook) return;
    const sens = 0.0024 * this.settings.mouseSensitivity;
    this.yaw -= e.movementX * sens;
    const ySign = this.settings.invertY ? -1 : 1;
    this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * sens * ySign, -0.35, 0.95);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      if (this.screen === 'PLAYING') {
        if (this.cutscene) {
          this.cutscene = null;
        } else {
          this.setScreen('PAUSED');
        }
      } else if (this.screen === 'PAUSED' || this.screen === 'INVENTORY' || this.screen === 'MAP') {
        this.setScreen('PLAYING');
      }
      return;
    }

    if (this.screen === 'PLAYING') {
      if (e.code === 'Tab' || e.code === 'KeyI') {
        e.preventDefault();
        this.setScreen('INVENTORY');
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        this.setScreen('MAP');
        return;
      }
    } else if (this.screen === 'INVENTORY' && (e.code === 'Tab' || e.code === 'KeyI')) {
      e.preventDefault();
      this.setScreen('PLAYING');
      return;
    } else if (this.screen === 'MAP' && e.code === 'KeyM') {
      e.preventDefault();
      this.setScreen('PLAYING');
      return;
    }

    if (!this.heldKeys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.heldKeys.add(e.code);

    // Weapon hotkeys 1..8
    const idx = parseInt(e.key, 10) - 1;
    if (!isNaN(idx) && idx >= 0 && idx < this.unlockedWeapons.length && this.screen === 'PLAYING') {
      this.equipWeapon(this.unlockedWeapons[idx]);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  public equipWeapon(id: WeaponId) {
    if (!this.unlockedWeapons.includes(id)) return;
    this.activeWeapon = id;
    Object.entries(this.player.weaponMeshes).forEach(([k, mesh]) => {
      mesh.visible = k === id;
    });
    audioEngine.playPositional('ui', 0, 0);
    this.emitHud();
  }

  public addItem(id: string, qty: number) {
    const catalog: Record<string, Omit<InventoryItem, 'quantity'>> = {
      wood: { id: 'wood', name: 'Hardwood', category: 'RESOURCE', description: 'Sturdy jungle wood for tools, spears, and campfires.', icon: 'wood' },
      stone: { id: 'stone', name: 'Sharp Flint', category: 'RESOURCE', description: 'Sharp stone for blades and arrowheads.', icon: 'stone' },
      cloth: { id: 'cloth', name: 'Torn Cloth', category: 'RESOURCE', description: 'Cloth strips for bandages and flares.', icon: 'cloth' },
      vine: { id: 'vine', name: 'Jungle Vine', category: 'RESOURCE', description: 'Strong natural cordage for bows, traps, and bindings.', icon: 'vine' },
      herb: { id: 'herb', name: 'Medicinal Herb', category: 'RESOURCE', description: 'Healing flora used in bandages and antidotes.', icon: 'herb' },
      resin: { id: 'resin', name: 'Pine Resin', category: 'RESOURCE', description: 'Flammable sap for flares and torches.', icon: 'resin' },
      scrap_metal: { id: 'scrap_metal', name: 'Scrap Metal', category: 'RESOURCE', description: 'Salvaged alloy for traps and weapon upgrades.', icon: 'metal' },
      antidote_gland: { id: 'antidote_gland', name: 'Venom Gland', category: 'RESOURCE', description: 'Harvested from Spitters. Key ingredient for Field Medkits.', icon: 'gland' },
      bandage: { id: 'bandage', name: 'Cloth Bandage', category: 'MEDICAL', description: 'Stops bleeding and restores +25 Health.', usable: true, icon: 'bandage' },
      medkit: { id: 'medkit', name: 'Field Medical Kit', category: 'MEDICAL', description: 'Restores +65 Health, cures bleeding and poison.', usable: true, icon: 'medkit' },
      antidote: { id: 'antidote', name: 'Herbal Antidote', category: 'MEDICAL', description: 'Neutralizes poison and restores +15 Health.', usable: true, icon: 'antidote' },
      water_bottle: { id: 'water_bottle', name: 'Clean Water', category: 'FOOD', description: 'Restores +40 Thirst.', usable: true, icon: 'water' },
      ration: { id: 'ration', name: 'Emergency Ration', category: 'FOOD', description: 'Restores +45 Hunger and +10 Health.', usable: true, icon: 'food' },
      berries: { id: 'berries', name: 'Wild Jungle Berries', category: 'FOOD', description: 'Restores +18 Hunger and +12 Thirst.', usable: true, icon: 'berries' },
      flare: { id: 'flare', name: 'Distraction Flare', category: 'TOOL', description: 'Throw to distract the Shadow Stalker and brighten darkness.', usable: true, icon: 'flare' },
      snare_trap: { id: 'snare_trap', name: 'Spike Snare Trap', category: 'TOOL', description: 'Place on the ground to stun and wound charging monsters.', usable: true, icon: 'trap' },
      campfire_kit: { id: 'campfire_kit', name: 'Deployable Campfire', category: 'TOOL', description: 'Creates a warm campfire that wards off night creatures.', usable: true, icon: 'fire' },
      shelter_kit: { id: 'shelter_kit', name: 'Lean-To Shelter Kit', category: 'TOOL', description: 'Builds a shelter to rest, cure exhaustion, and autosave.', usable: true, icon: 'shelter' },
      arrows: { id: 'arrows', name: 'Flint Arrows', category: 'AMMO', description: 'Ammunition for the Recurve Survival Bow.', icon: 'ammo' },
      pistol_ammo: { id: 'pistol_ammo', name: '9mm Rounds', category: 'AMMO', description: 'Ammunition for the 9mm Expedition Pistol.', icon: 'ammo' },
      shotgun_ammo: { id: 'shotgun_ammo', name: '12-Gauge Shells', category: 'AMMO', description: 'Buckshot shells for the Pump Shotgun.', icon: 'ammo' },
      rifle_ammo: { id: 'rifle_ammo', name: '7.62mm Cartridges', category: 'AMMO', description: 'High-powered rounds for the Marksman Rifle.', icon: 'ammo' },
      facility_keycard: { id: 'facility_keycard', name: 'Facility Keycard', category: 'KEY', description: 'Level-3 clearance card for the Research Facility gate.', icon: 'key' },
      ancient_relic: { id: 'ancient_relic', name: 'Ancient Moon Relic', category: 'RELIC', description: 'Sacred relic carved by the lost jungle civilization.', icon: 'relic' },
    };

    const existing = this.inventory.find((i) => i.id === id);
    if (existing) {
      existing.quantity += qty;
    } else if (catalog[id]) {
      this.inventory.push({ ...catalog[id], quantity: qty });
    }
  }

  public getItemQty(id: string): number {
    return this.inventory.find((i) => i.id === id)?.quantity || 0;
  }

  private consumeItem(id: string, qty: number): boolean {
    const item = this.inventory.find((i) => i.id === id);
    if (!item || item.quantity < qty) return false;
    item.quantity -= qty;
    if (item.quantity <= 0) {
      this.inventory = this.inventory.filter((i) => i.id !== id);
    }
    return true;
  }

  public useInventoryItem(id: string) {
    const item = this.inventory.find((i) => i.id === id);
    if (!item || !item.usable || item.quantity <= 0) return;

    if (id === 'bandage') {
      this.consumeItem(id, 1);
      this.stats.bleeding = false;
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 25);
      this.showToast('Bandage applied — Bleeding stopped (+25 HP)');
    } else if (id === 'medkit') {
      this.consumeItem(id, 1);
      this.stats.bleeding = false;
      this.stats.poisoned = false;
      this.stats.injured = false;
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 65);
      this.showToast('Medical Kit used — Wounds treated (+65 HP)');
    } else if (id === 'antidote') {
      this.consumeItem(id, 1);
      this.stats.poisoned = false;
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 15);
      this.showToast('Antidote consumed — Poison neutralized');
    } else if (id === 'water_bottle') {
      this.consumeItem(id, 1);
      this.stats.thirst = Math.min(100, this.stats.thirst + 40);
      this.showToast('Drank clean water (+40 Thirst)');
    } else if (id === 'ration') {
      this.consumeItem(id, 1);
      this.stats.hunger = Math.min(100, this.stats.hunger + 45);
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 10);
      this.showToast('Ate Emergency Ration (+45 Hunger)');
    } else if (id === 'berries') {
      this.consumeItem(id, 1);
      this.stats.hunger = Math.min(100, this.stats.hunger + 18);
      this.stats.thirst = Math.min(100, this.stats.thirst + 12);
      this.showToast('Ate Wild Berries (+18 Hunger, +12 Thirst)');
    } else if (id === 'flare') {
      this.consumeItem(id, 1);
      this.deployFlare();
    } else if (id === 'snare_trap') {
      this.consumeItem(id, 1);
      this.deployTrap();
    } else if (id === 'campfire_kit') {
      this.consumeItem(id, 1);
      this.deployCampfire(this.playerPos.clone().add(new THREE.Vector3(Math.sin(this.playerYaw) * 2.2, 0, Math.cos(this.playerYaw) * 2.2)));
    } else if (id === 'shelter_kit') {
      this.consumeItem(id, 1);
      this.deployShelter(this.playerPos.clone().add(new THREE.Vector3(Math.sin(this.playerYaw) * 3.0, 0, Math.cos(this.playerYaw) * 3.0)));
    }
    audioEngine.playPositional('pickup', 0, 0);
    this.emitHud();
  }

  public craftRecipe(recipeId: string): boolean {
    const rec = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!rec) return false;
    for (const ing of rec.ingredients) {
      if (this.getItemQty(ing.id) < ing.qty) {
        this.showToast(`Missing ${ing.name}`);
        return false;
      }
    }
    for (const ing of rec.ingredients) {
      this.consumeItem(ing.id, ing.qty);
    }

    if (rec.outputId.startsWith('weapon_')) {
      const wId = rec.outputId.replace('weapon_', '') as WeaponId;
      if (!this.unlockedWeapons.includes(wId)) {
        this.unlockedWeapons.push(wId);
      }
      this.equipWeapon(wId);
      this.showToast(`Crafted ${rec.name}!`);
    } else {
      this.addItem(rec.outputId, rec.outputQty);
      this.showToast(`Crafted ${rec.name} x${rec.outputQty}`);
    }

    this.craftedCount++;
    if (this.craftedCount >= 5) this.unlockAchievement('ach_crafter');
    audioEngine.playPositional('craft', 0, 0);
    this.emitHud();
    return true;
  }

  public upgradeWeapon(weaponId: WeaponId): boolean {
    const level = this.weaponUpgrades[weaponId] || 0;
    if (level >= 3) return false;
    const costMetal = 2 + level * 2;
    const costWood = 2 + level;
    if (this.getItemQty('scrap_metal') < costMetal || this.getItemQty('wood') < costWood) {
      this.showToast(`Requires ${costMetal} Scrap Metal & ${costWood} Hardwood`);
      return false;
    }
    this.consumeItem('scrap_metal', costMetal);
    this.consumeItem('wood', costWood);
    this.weaponUpgrades[weaponId] = level + 1;
    audioEngine.playPositional('craft', 0, 0);
    this.showToast(`${WEAPON_DEFS[weaponId].name} upgraded to Tier ${level + 1}!`);
    this.emitHud();
    return true;
  }

  public unlockSkill(skillId: string): boolean {
    if (this.playerSkillPoints <= 0 || this.unlockedSkills.has(skillId)) return false;
    this.playerSkillPoints--;
    this.unlockedSkills.add(skillId);
    if (skillId === 'iron_vitality') {
      this.stats.maxHealth += 35;
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 35);
    } else if (skillId === 'jungle_endurance') {
      this.stats.maxStamina += 35;
      this.stats.stamina = this.stats.maxStamina;
    }
    audioEngine.playPositional('craft', 0, 0);
    this.showToast('Survival Skill Unlocked!');
    this.emitHud();
    return true;
  }

  private deployFlare() {
    const dir = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    const pos = this.playerPos.clone().addScaledVector(dir, 9);
    pos.y = groundHeightAt(pos.x, pos.z) + 0.15;

    const g = new THREE.Group();
    g.position.copy(pos);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.35, 8),
      new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff2211, emissiveIntensity: 3.0 }),
    );
    tube.rotation.z = Math.PI / 2;
    const light = new THREE.PointLight(0xff4433, 18, 28, 1.4);
    light.position.y = 0.5;
    g.add(tube, light);
    this.scene.add(g);
    this.deployed.push({ id: `flare_${Date.now()}`, type: 'flare', mesh: g, pos, life: 22, light });

    // Distract nearby monsters (especially Shadow Stalker!)
    this.monsters.forEach((m) => {
      if (m.state !== 'DEAD' && m.root.position.distanceTo(pos) < 38) {
        m.distractTarget = pos.clone();
        m.distractTimer = 14;
      }
    });
    this.showToast('Flare thrown! Monsters drawn to the flare.');
  }

  private deployTrap() {
    const pos = this.playerPos.clone().add(new THREE.Vector3(Math.sin(this.playerYaw) * 1.8, 0, Math.cos(this.playerYaw) * 1.8));
    pos.y = groundHeightAt(pos.x, pos.z) + 0.05;
    const g = new THREE.Group();
    g.position.copy(pos);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.06, 6, 12).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.3 }),
    );
    g.add(ring);
    this.scene.add(g);
    this.deployed.push({ id: `trap_${Date.now()}`, type: 'trap', mesh: g, pos, life: 120 });
    this.showToast('Spike Snare Trap deployed.');
  }

  private deployCampfire(pos: THREE.Vector3) {
    pos.y = groundHeightAt(pos.x, pos.z);
    const g = new THREE.Group();
    g.position.copy(pos);
    const logMat = new THREE.MeshStandardMaterial({ color: 0x4d331d, roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 6), logMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 4) * Math.PI;
      log.position.y = 0.1;
      g.add(log);
    }
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.75, 6),
      new THREE.MeshStandardMaterial({ color: 0xff8822, emissive: 0xff5500, emissiveIntensity: 3.5 }),
    );
    flame.position.y = 0.42;
    const light = new THREE.PointLight(0xff7722, 16, 26, 1.5);
    light.position.y = 0.8;
    g.add(flame, light);
    this.scene.add(g);
    this.deployed.push({ id: `fire_${Date.now()}`, type: 'campfire', mesh: g, pos, life: 300, light });
    this.showToast('Campfire lit! Warmth restored & Stalkers deterred.');
  }

  private deployShelter(pos: THREE.Vector3) {
    pos.y = groundHeightAt(pos.x, pos.z);
    const g = new THREE.Group();
    g.position.copy(pos);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x264b24, roughness: 0.92, side: THREE.DoubleSide });
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.8), leafMat);
    roof.position.set(0, 1.15, 0);
    roof.rotation.x = -Math.PI / 4;
    const pole1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), woodMat);
    pole1.position.set(-1.3, 1.0, 0.8);
    const pole2 = pole1.clone();
    pole2.position.x = 1.3;
    g.add(roof, pole1, pole2);
    this.scene.add(g);
    this.deployed.push({ id: `shelter_${Date.now()}`, type: 'shelter', mesh: g, pos, life: 9999 });
    this.stats.exhaustion = 0;
    this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 30);
    this.saveToSlot('auto', 'Autosave (Shelter)');
    this.showToast('Shelter built! Rested & progress saved.');
  }

  private showToast(msg: string) {
    this.toastMessage = msg;
    this.toastTimer = 4.2;
  }

  private triggerCutscene(title: string, subtitle: string, speaker: string, duration: number) {
    this.cutscene = { active: true, title, subtitle, speaker, duration, elapsed: 0 };
  }

  private unlockAchievement(id: string) {
    const ach = this.achievements.find((a) => a.id === id);
    if (ach && !ach.unlocked) {
      ach.unlocked = true;
      this.playerSkillPoints++;
      this.showToast(`Achievement Unlocked: ${ach.title} (+1 Skill Point)`);
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      if (!this.isSoftwareGl && this.composer && this.settings.postProcessing && this.settings.graphics !== 'LOW') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number) {
    // Animate ambient world regardless of Title vs Playing
    this.animateWorldEnvironment(dt);

    if (this.screen === 'TITLE') {
      this.titleOrbitAngle += dt * 0.08;
      const rad = 22;
      this.camera.position.set(
        Math.cos(this.titleOrbitAngle) * rad,
        groundHeightAt(0, 0) + 7.5,
        Math.sin(this.titleOrbitAngle) * rad - 4,
      );
      this.camera.lookAt(0, groundHeightAt(0, -4) + 1.5, -4);
      this.player.root.position.copy(this.playerPos);
      return;
    }

    if (this.screen !== 'PLAYING') {
      this.justPressed.clear();
      return;
    }

    this.playTimeSeconds += dt;
    this.autosaveTimer += dt;
    if (this.autosaveTimer > 45) {
      this.autosaveTimer = 0;
      this.saveToSlot('auto', 'Autosave');
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt);
      this.justPressed.clear();
      return;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    if (this.cutscene) {
      this.cutscene.elapsed += dt;
      if (this.cutscene.elapsed >= this.cutscene.duration || this.justPressed.has('Space') || this.justPressed.has('Enter')) {
        this.cutscene = null;
      }
    }

    this.pollGamepad(dt);
    this.updateDayNightAndWeather(dt);
    this.updatePlayer(dt);
    this.updateMonsters(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateDeployed(dt);
    this.updateCamera(dt);
    this.updateChapterLogic();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }

    this.justPressed.clear();
  }

  private pollGamepad(dt: number) {
    const pads = navigator.getGamepads?.();
    if (!pads || !pads[0]) return;
    const gp = pads[0];
    const sens = 2.2 * this.settings.controllerSensitivity * dt;
    if (Math.abs(gp.axes[2]) > 0.15) this.yaw -= gp.axes[2] * sens;
    if (Math.abs(gp.axes[3]) > 0.15) this.pitch = THREE.MathUtils.clamp(this.pitch + gp.axes[3] * sens, -0.35, 0.95);
    if (gp.buttons[7]?.pressed) this.performAttack(false);
  }

  private animateWorldEnvironment(dt: number) {
    this.worldAnimTime = (this.worldAnimTime + dt) % 3600;
    const t = this.worldAnimTime;

    // Update shared vegetation / terrain / water shader uniforms
    const targetWind =
      this.weather === 'STORM' || this.weather === 'WINDSTORM' ? 2.45 : this.weather === 'RAIN' ? 1.45 : 0.82;
    this.world.uniforms.uTime.value = t;
    this.world.uniforms.uWindStrength.value = THREE.MathUtils.damp(this.world.uniforms.uWindStrength.value, targetWind, 2.2, dt);
    const targetWet =
      this.weather === 'RAIN' || this.weather === 'STORM' ? 0.92 : this.weather === 'MIST' ? 0.55 : 0.18;
    this.world.uniforms.uWetness.value = THREE.MathUtils.damp(this.world.uniforms.uWetness.value, targetWet, 0.35, dt);
    this.world.uniforms.uPlayerPos.value.copy(this.playerPos);
    _v3.subVectors(this.sunLight.position, this.playerPos).normalize();
    this.world.uniforms.uSunDir.value.copy(_v3);

    // Water & Waterfall UV flow
    this.textures.waterNormal.offset.x = (t * 0.04) % 1;
    this.textures.waterNormal.offset.y = (t * 0.08) % 1;
    this.world.waterfallMesh.position.y = 8.2 + Math.sin(t * 6) * 0.08;

    // Volumetric sun shafts & drifting ground mist
    const inCavern = Math.hypot(this.playerPos.x + 42, this.playerPos.z + 158) < 32;
    const sunElev = Math.sin(((this.timeOfDay - 6) / 24) * Math.PI * 2);
    const rayDayFactor = THREE.MathUtils.clamp((sunElev + 0.05) / 0.75, 0, 1);
    this.world.godRaysGroup.visible = !inCavern && rayDayFactor > 0.05;
    if (this.world.godRaysGroup.visible) {
      this.world.godRaysGroup.position.set(
        this.playerPos.x,
        groundHeightAt(this.playerPos.x, this.playerPos.z),
        this.playerPos.z,
      );
      const firstShaft = this.world.godRaysGroup.children[0] as THREE.Mesh | undefined;
      if (firstShaft && firstShaft.material instanceof THREE.MeshBasicMaterial) {
        firstShaft.material.opacity = rayDayFactor * (this.weather === 'MIST' ? 0.075 : 0.042);
      }
    }

    this.world.groundMistMesh.position.set(
      this.playerPos.x + Math.sin(t * 0.25) * 4,
      groundHeightAt(this.playerPos.x, this.playerPos.z) + 0.65,
      this.playerPos.z + Math.cos(t * 0.2) * 4,
    );
    if (this.world.groundMistMesh.material instanceof THREE.MeshBasicMaterial) {
      this.world.groundMistMesh.material.opacity =
        this.weather === 'MIST' || this.weather === 'STORM' ? 0.14 : 0.065;
    }

    // Drifting falling leaves around player
    this.world.fallingLeavesPoints.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    const lPos = this.world.fallingLeavesPoints.geometry.attributes.position;
    const windDrift = this.world.uniforms.uWindStrength.value;
    for (let i = 0; i < lPos.count; i++) {
      let lx = lPos.getX(i) + Math.sin(t * 1.4 + i) * dt * 0.6 * windDrift;
      let ly = lPos.getY(i) - dt * (0.95 + (i % 4) * 0.18);
      if (ly < -1) {
        ly = 13 + (i % 5);
        lx = ((i * 73) % 48) - 24;
      }
      lPos.setXY(i, lx, ly);
    }
    lPos.needsUpdate = true;

    // Wreckage fire flicker
    this.world.crashFireLight.intensity = 10 + Math.sin(t * 14) * 2.5 + Math.cos(t * 23) * 1.5;

    // Flame sparks
    const fPos = this.world.flameParticles.geometry.attributes.position;
    const flameBase = groundHeightAt(-2.8, -2.5);
    for (let i = 0; i < fPos.count; i++) {
      let py = fPos.getY(i) + dt * 2.4;
      if (py > flameBase + 3.6) py = flameBase + 0.2;
      fPos.setY(i, py);
    }
    fPos.needsUpdate = true;

    // Birds circling overhead
    this.world.birdsGroup.rotation.y += dt * 0.12;
    this.world.birdsGroup.children.forEach((b, idx) => {
      b.position.y += Math.sin(t * 3 + idx) * 0.01;
    });

    // Ancient barrier spin
    this.world.ancientBarrierMesh.rotation.z += dt * 0.4;

    // Helicopter rotor spin
    const rotor = this.world.helicopterGroup.getObjectByName('mainRotor');
    if (rotor) rotor.rotation.y += dt * 18;
    if (this.chapter === 7) {
      const targetY = 1.65;
      this.world.helicopterGroup.position.y = THREE.MathUtils.damp(this.world.helicopterGroup.position.y, targetY, 0.45, dt);
    }

    // Update cinematic lens post-processing uniforms
    if (this.lensPass) {
      this.lensPass.uniforms.uTime.value = t;
      const rainDropTarget =
        this.screen === 'PLAYING' && (this.weather === 'STORM' ? 0.95 : this.weather === 'RAIN' ? 0.55 : 0.0) || 0.0;
      this.lensPass.uniforms.uRainDroplets.value = THREE.MathUtils.damp(
        this.lensPass.uniforms.uRainDroplets.value,
        rainDropTarget,
        2.5,
        dt,
      );
      const hpRatio = this.stats.health / Math.max(1, this.stats.maxHealth);
      const dmgTarget = this.screen === 'PLAYING' && hpRatio < 0.38 ? (1 - hpRatio / 0.38) * 0.85 : 0;
      this.lensPass.uniforms.uDamageRed.value = THREE.MathUtils.damp(
        this.lensPass.uniforms.uDamageRed.value,
        dmgTarget,
        4.0,
        dt,
      );
    }
  }

  private updateDayNightAndWeather(dt: number) {
    // 1 game hour = ~26 real seconds
    this.timeOfDay += dt * 0.038;
    if (this.timeOfDay >= 24) {
      this.timeOfDay -= 24;
      this.dayCount++;
    }

    // Weather transitions
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 55 + Math.random() * 45;
      const pool: HudSnapshot['weather'][] = ['CLEAR', 'MIST', 'RAIN', 'STORM', 'WINDSTORM'];
      this.weather = pool[Math.floor(Math.random() * pool.length)];
    }

    const isRaining = this.weather === 'RAIN' || this.weather === 'STORM';
    this.world.rainPoints.visible = isRaining;
    audioEngine.setRainIntensity(this.weather === 'STORM' ? 1.0 : this.weather === 'RAIN' ? 0.6 : 0.12);

    if (isRaining) {
      this.world.rainPoints.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      const rPos = this.world.rainPoints.geometry.attributes.position;
      for (let i = 0; i < rPos.count; i++) {
        let ry = rPos.getY(i) - dt * 24;
        if (ry < 0) ry = 25;
        rPos.setY(i, ry);
      }
      rPos.needsUpdate = true;
      this.stats.wetness = Math.min(1, this.stats.wetness + dt * 0.05);
    } else {
      this.stats.wetness = Math.max(0, this.stats.wetness - dt * 0.02);
    }

    // Thunder & lightning
    if (this.weather === 'STORM') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 10 + Math.random() * 14;
        this.sunLight.intensity = 4.2;
        audioEngine.playPositional('thunder', 8, Math.random() * 2 - 1);
      }
    }

    // Sun angle & Day/Night color temperature
    const sunAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const isNight = sunElev < 0.08;

    this.sunLight.position.set(
      this.playerPos.x + Math.cos(sunAngle) * 45,
      Math.max(12, sunElev * 65),
      this.playerPos.z + Math.sin(sunAngle) * 35,
    );
    this.sunLight.target.position.copy(this.playerPos);

    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.25) / 0.85, 0, 1);
    const targetSunInt = THREE.MathUtils.lerp(0.28, 1.95, dayFactor);
    this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, targetSunInt, 2.5, dt);

    if (dayFactor < 0.2) {
      _skyColor.setRGB(0.03, 0.055, 0.07);
      this.sunLight.color.setHex(0x6d93c4);
    } else if (dayFactor < 0.5) {
      _skyColor.setRGB(0.32, 0.23, 0.16); // Warm dawn/dusk
      this.sunLight.color.setHex(0xffa966);
    } else {
      _skyColor.setRGB(0.36, 0.52, 0.48); // Humid tropical daylight
      this.sunLight.color.setHex(0xfff0d4);
    }

    this.scene.background = _skyColor;
    this.fog.color.copy(_skyColor);
    const vdMult = this.settings.viewDistance === 'NEAR' ? 1.24 : this.settings.viewDistance === 'MEDIUM' ? 1.0 : 0.86;
    const targetFog = (this.weather === 'MIST' || this.weather === 'STORM' ? 0.021 : isNight ? 0.018 : 0.01) * vdMult;
    this.fog.density = THREE.MathUtils.damp(this.fog.density, targetFog, 1.5, dt);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.42, 0.95, dayFactor);

    // Night fireflies
    this.world.firefliesPoints.visible = isNight;
  }

  private updatePlayer(dt: number) {
    const kb = this.settings.keybindings;

    // Edge-triggered actions
    if (this.justPressed.has(kb.flashlight)) {
      this.flashlightOn = !this.flashlightOn;
      audioEngine.playPositional('ui', 0, 0);
    }
    if (this.justPressed.has(kb.crouch)) {
      this.isCrouching = !this.isCrouching;
    }
    if (this.justPressed.has(kb.heal)) {
      if (this.getItemQty('bandage') > 0) this.useInventoryItem('bandage');
      else if (this.getItemQty('medkit') > 0) this.useInventoryItem('medkit');
      else this.showToast('No bandages or medkits available.');
    }
    if (this.justPressed.has(kb.interact) && this.activePrompt) {
      this.interactWith(this.activePrompt);
    }
    if (this.justPressed.has('KeyR')) {
      this.reloadActiveWeapon();
    }

    // Flashlight battery drain & light intensity
    if (this.flashlightOn && this.flashlightBattery > 0) {
      this.flashlightBattery = Math.max(0, this.flashlightBattery - dt * 0.45);
      this.player.flashlight.intensity = 42;
      if (this.flashlightBattery <= 0) this.flashlightOn = false;
    } else {
      this.flashlightBattery = Math.min(100, this.flashlightBattery + dt * 0.8);
      this.player.flashlight.intensity = 0;
    }

    // Movement vector relative to camera yaw
    let moveF = 0;
    let moveR = 0;
    if (this.heldKeys.has(kb.forward) || this.heldKeys.has('ArrowUp')) moveF += 1;
    if (this.heldKeys.has(kb.backward) || this.heldKeys.has('ArrowDown')) moveF -= 1;
    if (this.heldKeys.has(kb.right) || this.heldKeys.has('ArrowRight')) moveR += 1;
    if (this.heldKeys.has(kb.left) || this.heldKeys.has('ArrowLeft')) moveR -= 1;

    // Gamepad left stick
    const gp = navigator.getGamepads?.()?.[0];
    if (gp) {
      if (Math.abs(gp.axes[1]) > 0.15) moveF -= gp.axes[1];
      if (Math.abs(gp.axes[0]) > 0.15) moveR += gp.axes[0];
    }

    const wantsSprint = this.heldKeys.has(kb.sprint) && moveF > 0 && !this.isCrouching && this.stats.stamina > 6;
    const isMoving = Math.abs(moveF) > 0.05 || Math.abs(moveR) > 0.05;

    // Dodge / Jump
    if (this.justPressed.has(kb.dodge) && this.dodgeTimer <= 0 && this.stats.stamina >= 16) {
      if (isMoving) {
        this.dodgeTimer = 0.34;
        this.stats.stamina -= 16;
        audioEngine.playPositional('melee', 0, 0);
      } else if (this.isGrounded) {
        this.playerVel.y = 6.8;
        this.isGrounded = false;
        this.stats.stamina -= 10;
      }
    }
    if (this.dodgeTimer > 0) this.dodgeTimer -= dt;

    // Compute world direction
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    _v1.set(forwardX * moveF + rightX * moveR, 0, forwardZ * moveF + rightZ * moveR);
    if (_v1.lengthSq() > 0.001) _v1.normalize();

    const injuredMult = this.stats.injured ? 0.82 : 1.0;
    const waterSlow = this.playerPos.y < -0.55 ? 0.72 : 1.0;
    let baseSpeed = this.isCrouching ? 3.2 : wantsSprint ? 9.2 : 5.6;
    if (this.dodgeTimer > 0) baseSpeed = 14.5;
    baseSpeed *= injuredMult * waterSlow;

    this.playerPos.x += _v1.x * baseSpeed * dt;
    this.playerPos.z += _v1.z * baseSpeed * dt;

    // Clamp to playable bounds & resolve colliders
    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -PLAYABLE_BOUND, PLAYABLE_BOUND);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, -PLAYABLE_BOUND, PLAYABLE_BOUND);
    this.resolveCollisions(this.playerPos, 0.55);

    // Terrain Gravity
    const groundY = groundHeightAt(this.playerPos.x, this.playerPos.z);
    if (!this.isGrounded || this.playerPos.y > groundY + 0.05) {
      this.playerVel.y -= 18 * dt;
      this.playerPos.y += this.playerVel.y * dt;
      if (this.playerPos.y <= groundY) {
        this.playerPos.y = groundY;
        this.playerVel.y = 0;
        this.isGrounded = true;
      }
    } else {
      this.playerPos.y = groundY;
    }

    // Rotate Aarav smoothly toward movement or aim direction
    if (this.mouseDownRight) {
      const aimAngle = this.yaw + Math.PI;
      this.playerYaw = this.lerpAngle(this.playerYaw, aimAngle, 14 * dt);
    } else if (isMoving) {
      const targetAngle = Math.atan2(_v1.x, _v1.z);
      this.playerYaw = this.lerpAngle(this.playerYaw, targetAngle, 12 * dt);
    }

    this.player.root.position.copy(this.playerPos);
    this.player.root.rotation.y = this.playerYaw;

    // Procedural Limb & Crouch & Combat Animations
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.swingAnimTimer > 0) this.swingAnimTimer -= dt;

    if (isMoving) {
      this.walkPhase += dt * (wantsSprint ? 13 : 8.5);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = wantsSprint ? 0.3 : 0.46;
        audioEngine.playPositional('footstep', 0, 0);
        if (this.isGrounded) {
          if (this.playerPos.y < -0.55) {
            this.spawnBurst(this.playerPos, 0xc2e6f5, 6, 3.2);
          } else {
            this.spawnFootprint();
          }
        }
      }
    } else {
      this.walkPhase = THREE.MathUtils.damp(this.walkPhase, 0, 6, dt);
    }

    this.updateFootprints(dt);

    const stride = isMoving ? Math.sin(this.walkPhase) * (wantsSprint ? 0.72 : 0.45) : 0;
    this.player.leftLeg.rotation.x = stride;
    this.player.rightLeg.rotation.x = -stride;
    this.player.leftArm.rotation.x = -stride * 0.7;

    if (this.swingAnimTimer > 0) {
      this.player.rightArm.rotation.x = -1.6 + Math.sin(this.swingAnimTimer * 18) * 1.3;
    } else if (this.mouseDownRight) {
      this.player.rightArm.rotation.x = -1.25; // Aim / block stance
    } else {
      this.player.rightArm.rotation.x = stride * 0.7;
    }

    const breath = 1 + Math.sin(this.worldAnimTime * (wantsSprint ? 4.4 : 2.1)) * 0.016;
    this.player.torso.scale.set(breath, 1, breath);

    this.player.hips.position.y = THREE.MathUtils.damp(
      this.player.hips.position.y,
      this.isCrouching ? 0.62 : 0.92,
      10,
      dt,
    );
    this.player.torso.rotation.x = THREE.MathUtils.damp(
      this.player.torso.rotation.x,
      this.isCrouching ? 0.35 : this.stats.injured ? 0.14 : 0.04,
      10,
      dt,
    );

    // Progressive clothing & skin sweat/rain wetness PBR response
    this.stats.dirtiness = Math.min(1, this.stats.dirtiness + (isMoving ? dt * 0.002 : 0));
    const wetDark = 1 - this.stats.wetness * 0.32;
    this.player.jacketMat.color.setRGB(0.56 * wetDark, 0.63 * wetDark, 0.56 * wetDark);
    this.player.jacketMat.roughness = 0.86 - this.stats.wetness * 0.38;
    this.player.skinMat.clearcoat = THREE.MathUtils.lerp(0.08, 0.75, this.stats.wetness);
    this.player.skinMat.roughness = THREE.MathUtils.lerp(0.56, 0.28, this.stats.wetness);

    // Survival Decay & Stamina
    if (wantsSprint) {
      const drain = this.unlockedSkills.has('jungle_endurance') ? 10 : 15;
      this.stats.stamina = Math.max(0, this.stats.stamina - drain * dt);
    } else {
      this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + 18 * dt);
    }

    const decayScale = this.settings.difficulty === 'EXPLORER' ? 0.45 : this.settings.difficulty === 'NIGHTMARE' ? 1.45 : 1.0;
    this.stats.hunger = Math.max(0, this.stats.hunger - 0.16 * decayScale * dt);
    this.stats.thirst = Math.max(0, this.stats.thirst - 0.22 * decayScale * dt);
    this.stats.exhaustion = Math.min(100, this.stats.exhaustion + 0.08 * decayScale * dt);

    // Temperature affected by night/rain vs near campfire
    const nearFire = this.deployed.some((d) => d.type === 'campfire' && d.pos.distanceTo(this.playerPos) < 7);
    const targetTemp = nearFire ? 37.1 : this.weather === 'STORM' ? 35.1 : 36.7;
    this.stats.temperature = THREE.MathUtils.damp(this.stats.temperature, targetTemp, 0.15, dt);

    if (this.stats.bleeding) this.damagePlayer(1.4 * dt, 'Blood Loss');
    if (this.stats.poisoned) this.damagePlayer(1.8 * dt, 'Jungle Venom');
    if (this.stats.hunger <= 0 || this.stats.thirst <= 0) this.damagePlayer(1.1 * dt, 'Starvation & Dehydration');

    // Zone Discovery & Nearest Interactive Prompt
    const zone = getZoneAt(this.playerPos.x, this.playerPos.z);
    if (zone.id !== 'deep_jungle' && !this.discoveredZones.has(zone.id)) {
      this.discoveredZones.add(zone.id);
      this.showToast(`Discovered: ${zone.name}`);
      audioEngine.playPositional('pickup', 0, 0);
    }

    let nearest: InteractiveObject | null = null;
    let bestD = Infinity;
    for (const obj of this.world.interactives) {
      if (obj.collected) continue;
      const d = obj.pos.distanceTo(this.playerPos);
      if (d <= obj.radius && d < bestD) {
        bestD = d;
        nearest = obj;
      }
    }
    this.activePrompt = nearest;
  }

  private spawnFootprint() {
    if (this.footprints.length === 0) return;
    const fp = this.footprints[this.footprintIdx];
    this.footprintIdx = (this.footprintIdx + 1) % this.footprints.length;
    const side = this.footprintLeftSide ? -0.14 : 0.14;
    this.footprintLeftSide = !this.footprintLeftSide;
    const fx = this.playerPos.x + Math.cos(this.playerYaw) * side;
    const fz = this.playerPos.z - Math.sin(this.playerYaw) * side;
    fp.mesh.position.set(fx, groundHeightAt(fx, fz) + 0.035, fz);
    fp.mesh.rotation.y = this.playerYaw;
    fp.life = 7.5;
    fp.mat.opacity = 0.42 + this.stats.wetness * 0.25;
    fp.mesh.visible = true;
  }

  private updateFootprints(dt: number) {
    for (let i = 0; i < this.footprints.length; i++) {
      const fp = this.footprints[i];
      if (!fp.mesh.visible) continue;
      fp.life -= dt;
      if (fp.life <= 0) {
        fp.mesh.visible = false;
      } else {
        fp.mat.opacity = Math.min(0.55, (fp.life / 7.5) * 0.5);
      }
    }
  }

  private resolveCollisions(pos: THREE.Vector3, radius: number) {
    for (const c of this.world.circleColliders) {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minD = c.radius + radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = (minD - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
    for (const b of this.world.boxColliders) {
      const closestX = THREE.MathUtils.clamp(pos.x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, b.minZ, b.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        const d = Math.sqrt(dSq) || 0.001;
        const pen = radius - d;
        pos.x += (dx / d) * pen;
        pos.z += (dz / d) * pen;
      }
    }
  }

  private performAttack(heavy: boolean) {
    if (this.attackCooldown > 0) return;
    const def = WEAPON_DEFS[this.activeWeapon];
    if (this.stats.stamina < def.staminaCost) return;

    this.attackCooldown = def.cooldown;
    this.swingAnimTimer = 0.28;
    this.stats.stamina -= def.staminaCost;

    const tierBonus = 1 + (this.weaponUpgrades[this.activeWeapon] || 0) * 0.25;
    const skillBonus = this.unlockedSkills.has('apex_striker') ? 1.2 : 1.0;
    const baseDmg = (heavy ? def.heavyDamage : def.damage) * tierBonus * skillBonus;

    if (def.type === 'MELEE') {
      audioEngine.playPositional('melee', 0, 0);
      const forward = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
      let hitAny = false;
      for (const m of this.monsters) {
        if (m.state === 'DEAD') continue;
        _v2.subVectors(m.root.position, this.playerPos);
        const dist = _v2.length();
        if (dist <= def.range + m.radius) {
          _v2.y = 0;
          _v2.normalize();
          const facing = forward.dot(_v2);
          if (facing > 0.2) {
            // Stealth backstab bonus if crouching & unseen
            const stealthMult = this.isCrouching && m.state === 'PATROL' ? 2.4 : 1.0;
            this.damageMonster(m, baseDmg * stealthMult, stealthMult > 1);
            hitAny = true;
          }
        }
      }
      if (hitAny) {
        this.hitstopTimer = 0.042;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
      }
    } else {
      // Ranged weapon check ammo
      const ammoId = def.ammoItemId!;
      if ((this.ammoInMag[this.activeWeapon] || 0) <= 0) {
        if (!this.reloadActiveWeapon()) {
          this.showToast(`Out of ${ammoId.replace('_', ' ')}!`);
          return;
        }
        return;
      }
      this.ammoInMag[this.activeWeapon]--;

      if (this.activeWeapon === 'bow') audioEngine.playPositional('bow', 0, 0);
      else if (this.activeWeapon === 'shotgun') audioEngine.playPositional('shotgun', 0, 0);
      else audioEngine.playPositional('gunshot', 0, 0);

      this.shakeIntensity = Math.max(this.shakeIntensity, this.activeWeapon === 'shotgun' ? 0.28 : 0.12);

      // Fire projectile / raycast from camera center
      const pellets = def.pellets || 1;
      const spread = def.spread || 0.01;
      for (let p = 0; p < pellets; p++) {
        _raycaster.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread), this.camera);
        const dir = _raycaster.ray.direction.clone().normalize();
        const origin = this.playerPos.clone().add(new THREE.Vector3(0, 1.45, 0));

        // Check explosive barrels first
        for (const obj of this.world.interactives) {
          if (obj.type === 'barrel' && !obj.collected) {
            const toBarrel = obj.pos.clone().sub(origin);
            const proj = toBarrel.dot(dir);
            if (proj > 0 && proj < def.range) {
              const perpSq = toBarrel.lengthSq() - proj * proj;
              if (perpSq < 1.4) {
                this.detonateBarrel(obj);
              }
            }
          }
        }

        // Check monster hit
        let bestM: MonsterEntity | null = null;
        let bestDist = def.range;
        let isHeadshot = false;
        for (const m of this.monsters) {
          if (m.state === 'DEAD') continue;
          const center = m.root.position.clone().add(new THREE.Vector3(0, m.height * 0.55, 0));
          const toM = center.sub(origin);
          const proj = toM.dot(dir);
          if (proj > 0 && proj < bestDist) {
            const perpSq = toM.lengthSq() - proj * proj;
            if (perpSq < (m.radius + 0.35) * (m.radius + 0.35)) {
              bestDist = proj;
              bestM = m;
              const hitY = origin.y + dir.y * proj;
              isHeadshot = hitY > m.root.position.y + m.height * 0.72;
            }
          }
        }
        if (bestM) {
          const mult = isHeadshot ? 1.85 : 1.0;
          this.damageMonster(bestM, baseDmg * mult, isHeadshot);
        }
      }

      // Auto reload bow immediately if arrows exist
      if (this.activeWeapon === 'bow' && this.getItemQty('arrows') > 0) {
        this.reloadActiveWeapon(true);
      }
    }
  }

  private reloadActiveWeapon(silent = false): boolean {
    const def = WEAPON_DEFS[this.activeWeapon];
    if (def.type !== 'RANGED' || !def.ammoItemId || !def.magSize) return false;
    const needed = def.magSize - (this.ammoInMag[this.activeWeapon] || 0);
    if (needed <= 0) return false;
    const avail = this.getItemQty(def.ammoItemId);
    if (avail <= 0) return false;
    const take = Math.min(needed, avail);
    this.consumeItem(def.ammoItemId, take);
    this.ammoInMag[this.activeWeapon] += take;
    if (!silent) {
      audioEngine.playPositional('ui', 0, 0);
      this.showToast(`Reloaded ${def.name}`);
    }
    return true;
  }

  private detonateBarrel(obj: InteractiveObject) {
    if (obj.collected) return;
    obj.collected = true;
    obj.mesh.visible = false;
    audioEngine.playPositional('explosion', obj.pos.distanceTo(this.playerPos), 0);
    this.shakeIntensity = 0.65;
    this.spawnBurst(obj.pos, 0xff6611, 24, 9);

    for (const m of this.monsters) {
      if (m.state === 'DEAD') continue;
      const d = m.root.position.distanceTo(obj.pos);
      if (d < 12) {
        this.damageMonster(m, 220 * (1 - d / 14), true);
        m.state = 'STUNNED';
        m.stateTimer = 2.4;
      }
    }
    this.showToast('Fuel Barrel Detonated!');
  }

  private damageMonster(m: MonsterEntity, amount: number, isCrit: boolean) {
    // Shadow Stalker in Chapter 2 flees instead of dying early
    if (m.kind === 'shadow_stalker' && this.chapter <= 2) {
      m.hp = Math.max(40, m.hp - amount);
      m.state = 'RETREAT';
      m.stateTimer = 8;
      this.spawnBurst(m.root.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xff2233, 10, 5);
      audioEngine.playPositional('roar', m.root.position.distanceTo(this.playerPos), 0);
      this.showToast('The Shadow Stalker recoils into the darkness!');
      return;
    }

    m.hp -= amount;
    m.hitFlashTimer = 0.14;
    if (m.state === 'PATROL' || m.state === 'INVESTIGATE') {
      m.state = 'CHASE';
    }
    audioEngine.playPositional('hit', m.root.position.distanceTo(this.playerPos), 0);
    this.spawnBurst(m.root.position.clone().add(new THREE.Vector3(0, m.height * 0.55, 0)), isCrit ? 0xffaa22 : 0xcc2233, 10, 5);

    if (m.hp <= 0) {
      m.hp = 0;
      m.state = 'DEAD';
      m.root.rotation.x = Math.PI / 2;
      m.root.position.y += 0.35;
      audioEngine.playPositional('roar', m.root.position.distanceTo(this.playerPos), 0);

      if (m.kind === 'spitter') {
        this.addItem('antidote_gland', 1);
        this.showToast('Defeated Poison Spitter (+1 Venom Gland)');
      } else if (m.kind === 'guardian_boss') {
        this.puzzleStates.guardianDefeated = true;
        this.playerSkillPoints += 2;
        this.unlockAchievement('ach_guardian');
        this.showToast('MUTATED GUARDIAN DEFEATED! (+2 Skill Points)');
      } else if (m.kind === 'ancient_one') {
        this.puzzleStates.ancientOneDefeated = true;
        if (this.puzzleStates.ancientPylonsActivated >= 3) {
          this.karmaChoices.sealedAncientCore = true;
        }
        this.unlockAchievement('ach_ancient');
        this.chapter = 7;
        this.chapterStep = 0;
        audioEngine.setMood('ESCAPE');
        this.triggerCutscene(
          'CHAPTER VII: THE WAY HOME',
          'The Ancient One collapses beneath the trembling cavern! Follow the compass East to Sunrise Ridge Rescue Station before dawn breaks!',
          'Aarav',
          7.0,
        );
      } else {
        this.showToast(`Defeated ${m.name}`);
      }
    }
  }

  private damagePlayer(amount: number, source: string) {
    if (this.dodgeTimer > 0) return; // i-frames during dodge
    const blockMult = this.mouseDownRight && WEAPON_DEFS[this.activeWeapon].type === 'MELEE' ? 0.38 : 1.0;
    this.stats.health -= amount * blockMult;
    if (amount > 5) {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.32);
      if (Math.random() < 0.2) this.stats.bleeding = true;
    }
    if (this.stats.health <= 0) {
      this.stats.health = 0;
      this.setScreen('GAMEOVER');
      this.callbacks.onGameOver(`Aarav perished in the jungle (${source}).`);
    }
  }

  private updateMonsters(dt: number) {
    const isNight = this.timeOfDay >= 19 || this.timeOfDay < 5.5;
    let closestThreatDist = Infinity;
    let activeBoss: MonsterEntity | null = null;

    for (const m of this.monsters) {
      if (m.state === 'DEAD') continue;

      if (m.hitFlashTimer > 0) {
        m.hitFlashTimer -= dt;
        m.hitFlashMats.forEach((mat) => mat.emissive.setHex(m.hitFlashTimer > 0 ? 0xaa2211 : 0x000000));
      }

      if (m.attackCooldown > 0) m.attackCooldown -= dt;

      const distToPlayer = m.root.position.distanceTo(this.playerPos);
      if (distToPlayer < closestThreatDist) closestThreatDist = distToPlayer;
      if (m.isBoss && distToPlayer < 46) activeBoss = m;

      // Check deployed snare traps
      for (const d of this.deployed) {
        if (d.type === 'trap' && d.life > 0 && d.pos.distanceTo(m.root.position) < m.radius + 0.8) {
          d.life = 0;
          this.scene.remove(d.mesh);
          this.damageMonster(m, 95, true);
          m.state = 'STUNNED';
          m.stateTimer = 2.8;
          this.showToast(`${m.name} caught in Spike Snare!`);
        }
      }

      // Shadow Stalker fear of campfire
      if (m.kind === 'shadow_stalker') {
        const nearCampfire = this.deployed.some((d) => d.type === 'campfire' && d.pos.distanceTo(m.root.position) < 9);
        if (nearCampfire && m.state !== 'RETREAT') {
          m.state = 'RETREAT';
          m.stateTimer = 5;
        }
      }

      // Distracted by flare
      if (m.distractTarget && m.distractTimer > 0) {
        m.distractTimer -= dt;
        this.moveMonsterToward(m, m.distractTarget, m.speed * 0.85, dt);
        continue;
      }

      // Multi-phase Boss logic
      if (m.kind === 'ancient_one') {
        const hpRatio = m.hp / m.maxHp;
        if (hpRatio < 0.72 && m.phase === 1) {
          m.phase = 2;
          this.showToast('THE ANCIENT ONE Phase II: Venomous Roots & Crawlers Awaken!');
          audioEngine.playPositional('roar', distToPlayer, 0);
          // Summon 2 crawlers
          for (let s = 0; s < 2; s++) {
            const sx = m.root.position.x + (s === 0 ? -6 : 6);
            const sz = m.root.position.z + 5;
            const cr = createMonsterEntity(`summon_${Date.now()}_${s}`, 'crawler', new THREE.Vector3(sx, groundHeightAt(sx, sz), sz), 'ancient_cavern', this.textures, 1);
            cr.state = 'CHASE';
            this.scene.add(cr.root);
            this.monsters.push(cr);
          }
        } else if (hpRatio < 0.38 && m.phase === 2) {
          m.phase = 3;
          this.showToast('Phase III: Cavern collapsing! Activate the 3 Ancient Seal Pylons!');
          this.shakeIntensity = 0.45;
        }
      }

      // AI State Machine
      const stealthFactor = this.isCrouching ? 0.52 : 1.0;
      const lightFactor = this.flashlightOn ? 1.35 : 1.0;
      const effectiveDetect = m.detectRange * stealthFactor * lightFactor * (isNight ? 1.25 : 0.9);

      if (m.state === 'STUNNED') {
        m.stateTimer -= dt;
        if (m.stateTimer <= 0) m.state = 'CHASE';
      } else if (m.state === 'RETREAT') {
        m.stateTimer -= dt;
        _v1.subVectors(m.root.position, this.playerPos).normalize();
        _v2.copy(m.root.position).addScaledVector(_v1, 10);
        this.moveMonsterToward(m, _v2, m.speed * 1.15, dt);
        if (m.stateTimer <= 0) m.state = 'PATROL';
      } else if (m.state === 'PATROL') {
        if (distToPlayer < effectiveDetect) {
          m.state = 'CHASE';
          audioEngine.playPositional('growl', distToPlayer, 0);
        } else {
          if (m.root.position.distanceTo(m.patrolTarget) < 1.5) {
            m.patrolTarget.set(
              m.homePos.x + (Math.random() - 0.5) * 14,
              m.homePos.y,
              m.homePos.z + (Math.random() - 0.5) * 14,
            );
          }
          this.moveMonsterToward(m, m.patrolTarget, m.speed * 0.42, dt);
        }
      } else if (m.state === 'CHASE') {
        if (distToPlayer > m.detectRange * 2.1 && !m.isBoss) {
          m.state = 'PATROL';
        } else if (distToPlayer <= m.attackRange && m.attackCooldown <= 0) {
          m.state = 'WINDUP';
          m.stateTimer = m.isBoss ? 0.65 : 0.42;
          audioEngine.playPositional('growl', distToPlayer, 0);
        } else {
          // Group flanking offset for crawlers
          const nightBoost = m.kind === 'night_hunter' && isNight ? 1.25 : 1.0;
          this.moveMonsterToward(m, this.playerPos, m.speed * nightBoost, dt);
        }
      } else if (m.state === 'WINDUP') {
        m.stateTimer -= dt;
        // Telegraph animation: raise arms high
        m.leftArm.rotation.x = -2.2;
        m.rightArm.rotation.x = -2.2;
        this.faceTarget(m, this.playerPos, dt * 8);
        if (m.stateTimer <= 0) {
          m.state = 'ATTACK';
          m.stateTimer = 0.25;
          m.attackCooldown = m.kind === 'spitter' ? 2.4 : 1.5;

          if (m.kind === 'spitter' || (m.kind === 'ancient_one' && m.phase >= 2 && distToPlayer > 7)) {
            this.fireMonsterProjectile(m);
          } else if (distToPlayer <= m.attackRange + 0.9) {
            this.damagePlayer(m.damage, m.name);
            audioEngine.playPositional('hit', 0, 0);
          }
        }
      } else if (m.state === 'ATTACK') {
        m.stateTimer -= dt;
        m.leftArm.rotation.x = 0.6;
        m.rightArm.rotation.x = 0.6;
        if (m.stateTimer <= 0) {
          m.state = 'CHASE';
        }
      }

      // Phantom teleportation flicker in fog
      if (m.kind === 'phantom' && m.state === 'CHASE' && Math.random() < 0.006) {
        const ang = Math.random() * Math.PI * 2;
        m.root.position.set(this.playerPos.x + Math.cos(ang) * 7, 0, this.playerPos.z + Math.sin(ang) * 7);
        m.root.position.y = groundHeightAt(m.root.position.x, m.root.position.z);
      }

      // Subtle living breathing scale
      const mBreath = 1 + Math.sin(this.worldAnimTime * 2.4 + m.root.position.x) * 0.025;
      m.bodyGroup.scale.set(mBreath, 1, mBreath);

      // Weakpoint pulse
      if (m.weakPointMesh) {
        m.weakPointMesh.rotation.y += dt * 2.5;
      }
    }

    // Dynamic adaptive music mood
    if (activeBoss) {
      audioEngine.setMood('BOSS');
    } else if (closestThreatDist < 22) {
      audioEngine.setMood('HORROR');
    } else if (this.chapter === 7) {
      audioEngine.setMood('ESCAPE');
    } else if (this.chapter === 3 || this.chapter === 5) {
      audioEngine.setMood('MYSTERY');
    } else {
      audioEngine.setMood('EXPLORATION');
    }
  }

  private moveMonsterToward(m: MonsterEntity, target: THREE.Vector3, spd: number, dt: number) {
    _v1.subVectors(target, m.root.position);
    _v1.y = 0;
    const dist = _v1.length();
    if (dist > 0.1) {
      _v1.divideScalar(dist);
      m.root.position.x += _v1.x * spd * dt;
      m.root.position.z += _v1.z * spd * dt;
      m.root.position.y = groundHeightAt(m.root.position.x, m.root.position.z);
      this.faceTarget(m, target, dt * 8);

      const t = performance.now() * 0.008;
      m.leftLeg.rotation.x = Math.sin(t) * 0.55;
      m.rightLeg.rotation.x = -Math.sin(t) * 0.55;
      m.leftArm.rotation.x = -Math.sin(t) * 0.45;
      m.rightArm.rotation.x = Math.sin(t) * 0.45;
    }
  }

  private faceTarget(m: MonsterEntity, target: THREE.Vector3, alpha: number) {
    const targetYaw = Math.atan2(target.x - m.root.position.x, target.z - m.root.position.z);
    m.root.rotation.y = this.lerpAngle(m.root.rotation.y, targetYaw, alpha);
  }

  private fireMonsterProjectile(m: MonsterEntity) {
    const start = m.root.position.clone().add(new THREE.Vector3(0, m.height * 0.72, 0));
    const target = this.playerPos.clone().add(new THREE.Vector3(0, 1.1, 0));
    const dir = target.sub(start).normalize();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: m.kind === 'ancient_one' ? 0x3ef2c8 : 0x62ff44 }),
    );
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      vel: dir.multiplyScalar(19),
      fromPlayer: false,
      damage: m.damage * 0.85,
      poison: true,
      life: 2.5,
    });
    audioEngine.playPositional('spit', m.root.position.distanceTo(this.playerPos), 0);
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      let remove = p.life <= 0;

      if (!p.fromPlayer && p.mesh.position.distanceTo(this.playerPos.clone().add(new THREE.Vector3(0, 1.0, 0))) < 0.9) {
        this.damagePlayer(p.damage, 'Venom Projectile');
        if (p.poison) this.stats.poisoned = true;
        this.spawnBurst(p.mesh.position, 0x62ff44, 10, 4);
        remove = true;
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private spawnBurst(pos: THREE.Vector3, colorHex: number, count: number, speed: number) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed),
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vel.y -= 9.8 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life / pt.maxLife));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateDeployed(dt: number) {
    for (let i = this.deployed.length - 1; i >= 0; i--) {
      const d = this.deployed[i];
      d.life -= dt;
      if (d.light) {
        d.light.intensity = 14 + Math.sin(performance.now() * 0.015 + i) * 3;
      }
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.deployed.splice(i, 1);
      }
    }
  }

  private interactWith(obj: InteractiveObject) {
    if (obj.type === 'pickup' && obj.itemId) {
      obj.collected = true;
      obj.mesh.visible = false;
      this.addItem(obj.itemId, obj.quantity || 1);
      audioEngine.playPositional('pickup', 0, 0);
      this.showToast(`Collected ${obj.label.replace('Collect ', '')} (+${obj.quantity || 1})`);
    } else if (obj.type === 'weapon_crate' && obj.weaponId) {
      obj.collected = true;
      obj.mesh.visible = false;
      const wId = obj.weaponId as WeaponId;
      if (!this.unlockedWeapons.includes(wId)) this.unlockedWeapons.push(wId);
      this.equipWeapon(wId);
      audioEngine.playPositional('craft', 0, 0);
      this.showToast(`Acquired ${WEAPON_DEFS[wId].name}!`);
    } else if (obj.type === 'lore' && obj.loreId) {
      obj.collected = true;
      obj.mesh.visible = false;
      const log = this.loreLogs.find((l) => l.id === obj.loreId);
      if (log) {
        log.collected = true;
        this.secretsFound++;
        if (obj.loreId === 'log_temple_mural') this.karmaChoices.decodedMuralTruth = true;
        if (this.loreLogs.filter((l) => l.collected).length >= 5) this.unlockAchievement('ach_lore');
        audioEngine.playPositional('radio', 0, 0);
        this.triggerCutscene(log.title, log.text, log.source, 7.5);
      }
    } else if (obj.type === 'radio') {
      if (this.chapter === 1) {
        obj.collected = true;
        audioEngine.playPositional('radio', 0, 0);
        this.unlockAchievement('ach_crash');
        this.chapter = 2;
        this.chapterStep = 0;
        this.triggerCutscene(
          'CHAPTER II: THE FIRST NIGHT',
          'Radio Static: "...distress beacon received... seek shelter near the river north..." Suddenly, something tall growls from the treeline!',
          'Emergency Radio',
          7.0,
        );
      }
    } else if (obj.type === 'water_source') {
      this.stats.thirst = 100;
      this.addItem('water_bottle', 1);
      audioEngine.playPositional('pickup', 0, 0);
      this.showToast('Drank fresh river water & filled a bottle.');
    } else if (obj.type === 'campfire_spot') {
      if (this.getItemQty('wood') >= 4 && this.getItemQty('stone') >= 2) {
        this.consumeItem('wood', 4);
        this.consumeItem('stone', 2);
        this.deployCampfire(obj.pos.clone());
        this.deployShelter(obj.pos.clone().add(new THREE.Vector3(2.8, 0, 0)));
        obj.collected = true;
        if (this.chapter === 2) {
          this.unlockAchievement('ach_night');
          this.chapter = 3;
          this.chapterStep = 0;
          this.timeOfDay = 7.2; // Sunrise after surviving the first night!
          this.triggerCutscene(
            'CHAPTER III: THE ABANDONED RESEARCH FACILITY',
            'As dawn breaks, the Shadow Stalker retreats behind the trees. To the northwest lies an old concrete research facility...',
            'Aarav',
            7.5,
          );
        }
      } else {
        this.showToast('Gather 4 Hardwood and 2 Sharp Flint to build Camp & Shelter.');
      }
    } else if (obj.type === 'facility_power') {
      obj.activated = true;
      obj.collected = true;
      this.puzzleStates.facilityPowerOn = true;
      this.world.facilityAlarmLights.forEach((l) => (l.intensity = 10));
      audioEngine.playPositional('puzzle', 0, 0);
      this.showToast('Facility Generator Restored! Security terminal is online.');
    } else if (obj.type === 'facility_gate') {
      if (!this.puzzleStates.facilityPowerOn) {
        this.showToast('Power is offline. Restore the East Generator first.');
        return;
      }
      if (this.getItemQty('facility_keycard') <= 0) {
        this.showToast('Requires Facility Keycard (search near the facility yard).');
        return;
      }
      obj.collected = true;
      this.puzzleStates.facilityGateOpen = true;
      this.world.facilityGateMesh.position.y = 7.2;
      this.world.facilityGateCollider.minX = 9999;
      this.world.facilityGateCollider.maxX = 9999;
      audioEngine.playPositional('puzzle', 0, 0);
      this.showToast('Containment Gate Unlocked! Beware the Mutated Guardian inside.');
    } else if (obj.type === 'barrel') {
      this.detonateBarrel(obj);
    } else if (obj.type === 'relic') {
      obj.collected = true;
      obj.mesh.visible = false;
      this.addItem('ancient_relic', 1);
      audioEngine.playPositional('pickup', 0, 0);
      const count = this.getItemQty('ancient_relic');
      this.showToast(`Collected Ancient Relic (${count}/4)`);
      if (count >= 4 && this.chapter === 4) {
        this.unlockAchievement('ach_relics');
        this.chapter = 5;
        this.chapterStep = 0;
        this.triggerCutscene(
          'CHAPTER V: THE LOST TEMPLE',
          'All four Moon Relics resonate together! Follow the waterfall north to unlock the Lost Temple.',
          'Aarav',
          7.0,
        );
      }
    } else if (obj.type === 'temple_water_valve') {
      obj.activated = true;
      obj.collected = true;
      this.puzzleStates.templeWaterLowered = true;
      this.world.templeWaterMesh.position.y = -1.5;
      audioEngine.playPositional('puzzle', 0, 0);
      this.showToast('Floodwater Drained! Hidden pressure plates revealed.');
    } else if (obj.type === 'temple_plate') {
      obj.activated = true;
      obj.collected = true;
      const platesDone = this.world.interactives.filter((i) => i.type === 'temple_plate' && i.activated).length;
      if (platesDone >= 2) this.puzzleStates.templePlatesSolved = true;
      audioEngine.playPositional('puzzle', 0, 0);
      this.showToast(`Pressure Plate Activated (${platesDone}/2)`);
      this.checkTempleSolved();
    } else if (obj.type === 'temple_pillar' && obj.pillarIndex !== undefined) {
      obj.pillarState = ((obj.pillarState || 0) + 1) % 4;
      obj.mesh.rotation.y = obj.pillarState * (Math.PI / 2);
      audioEngine.playPositional('puzzle', 0, 0);
      const aligned = this.world.interactives.filter((i) => i.type === 'temple_pillar' && i.pillarState === 0).length;
      if (aligned >= 3) this.puzzleStates.templePillarsAligned = true;
      this.showToast(`Rune Pillar rotated (${aligned}/3 aligned North)`);
      this.checkTempleSolved();
    } else if (obj.type === 'ancient_pylon') {
      if (!obj.activated) {
        obj.activated = true;
        obj.collected = true;
        this.puzzleStates.ancientPylonsActivated++;
        audioEngine.playPositional('puzzle', 0, 0);
        this.showToast(`Ancient Seal Pylon Activated (${this.puzzleStates.ancientPylonsActivated}/3)`);
        const boss = this.monsters.find((m) => m.kind === 'ancient_one');
        if (boss && boss.state !== 'DEAD') {
          this.damageMonster(boss, 160, true);
          boss.state = 'STUNNED';
          boss.stateTimer = 2.5;
        }
      }
    } else if (obj.type === 'rescue_beacon') {
      if (this.chapter < 7 && !this.puzzleStates.ancientOneDefeated) {
        this.showToast('Extraction unavailable until the cavern threat is resolved!');
        return;
      }
      audioEngine.playPositional('radio', 0, 0);
      // Determine Ending based on player discoveries & choices!
      let ending: EndingType = 'BAD';
      let summary =
        'Aarav boards the rescue helicopter at sunrise and escapes the jungle—yet deep beneath the canopy, a glowing eye opens in the darkness.';
      if (this.puzzleStates.ancientPylonsActivated >= 3 && this.karmaChoices.decodedMuralTruth) {
        ending = 'SECRET';
        summary =
          'Having deciphered the Sanctum Mural and activated all three Ancient Seal Pylons, Aarav permanently seals the subterranean rift beneath the Lost Temple before escaping at sunrise. The jungle is finally at peace.';
      } else if (this.puzzleStates.ancientPylonsActivated >= 3 || this.puzzleStates.guardianDefeated) {
        ending = 'GOOD';
        summary =
          'With the Ancient One defeated and the facility threat neutralized, Aarav transmits the distress signal at sunrise and boards the rescue helicopter home.';
      }
      this.setScreen('ENDING');
      this.callbacks.onEnding(ending, summary);
    }
    this.emitHud();
  }

  private checkTempleSolved() {
    if (this.puzzleStates.templeWaterLowered && this.puzzleStates.templePlatesSolved && this.puzzleStates.templePillarsAligned) {
      this.world.templeDoorMesh.position.y = 9.5;
      this.world.templeDoorCollider.minX = 9999;
      this.world.templeDoorCollider.maxX = 9999;
      this.unlockAchievement('ach_temple');
      if (this.chapter === 5) {
        this.chapter = 6;
        this.chapterStep = 0;
        this.triggerCutscene(
          'CHAPTER VI: THE ANCIENT ONE',
          'The Waterfall Sanctum opens! Descend West into the Glowing Cavern to confront THE ANCIENT ONE.',
          'Aarav',
          7.0,
        );
      }
    }
  }

  private updateChapterLogic() {
    if (this.chapter === 3 && this.puzzleStates.guardianDefeated) {
      this.chapter = 4;
      this.chapterStep = 0;
      this.triggerCutscene(
        'CHAPTER IV: THE FORBIDDEN FOREST',
        'With the Mutated Guardian defeated, head East into the Forbidden Forest and Tribal Village to recover the 4 Ancient Relics.',
        'Aarav',
        7.0,
      );
    }
  }

  private updateCamera(dt: number) {
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    }
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.45;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.45;

    const camDist = this.mouseDownRight ? 2.55 : 4.6;
    const targetFov = this.mouseDownRight ? this.settings.fov - 12 : this.settings.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    const shoulderOffset = this.mouseDownRight ? 0.65 : 0.4;
    const camX = this.playerPos.x + Math.sin(this.yaw) * camDist * Math.cos(this.pitch) + Math.cos(this.yaw) * shoulderOffset;
    const camZ = this.playerPos.z + Math.cos(this.yaw) * camDist * Math.cos(this.pitch) - Math.sin(this.yaw) * shoulderOffset;
    const minGround = groundHeightAt(camX, camZ) + 0.65;
    const camY = Math.max(minGround, this.playerPos.y + 1.65 + Math.sin(this.pitch) * camDist);

    _camDesired.set(camX + shakeX, camY + shakeY, camZ);
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 14, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 14, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 14, dt);

    _camTarget.set(
      this.playerPos.x - Math.sin(this.yaw) * 4,
      this.playerPos.y + 1.45 - Math.sin(this.pitch) * 1.6,
      this.playerPos.z - Math.cos(this.yaw) * 4,
    );
    this.camera.lookAt(_camTarget);
  }

  private getCurrentObjectives(): ObjectiveState[] {
    const ch = this.chapter;
    const objs: ObjectiveState[] = [];
    if (ch === 1) {
      objs.push({
        id: 'obj_ch1_medkit',
        title: 'Find the First-Aid Kit in the wreckage',
        description: 'Search near the burning wing for medical supplies.',
        completed: this.getItemQty('medkit') > 0 || !this.stats.injured,
        isMain: true,
        targetZone: 'Crash Site',
        targetPos: { x: -5.5, z: 4.2 },
      });
      objs.push({
        id: 'obj_ch1_radio',
        title: 'Send Distress Signal via Emergency Radio',
        description: 'Locate the working radio by the aircraft cockpit and transmit Mayday.',
        completed: false,
        isMain: true,
        targetZone: 'Crash Site',
        targetPos: { x: 4.5, z: 3.5 },
      });
    } else if (ch === 2) {
      objs.push({
        id: 'obj_ch2_water',
        title: 'Drink clean water at the Riverbank',
        description: 'Head North toward the river and hydrate.',
        completed: this.stats.thirst > 85,
        isMain: true,
        targetZone: 'Riverbank Camp',
        targetPos: { x: 24, z: -38 },
      });
      objs.push({
        id: 'obj_ch2_camp',
        title: 'Build Campfire & Shelter (4 Wood, 2 Flint)',
        description: 'Gather wood & flint, then build camp at the stone ring to survive the Shadow Stalker.',
        completed: false,
        isMain: true,
        targetZone: 'Riverbank Camp',
        targetPos: { x: 24, z: -30 },
      });
    } else if (ch === 3) {
      objs.push({
        id: 'obj_ch3_power',
        title: 'Restore Research Facility Power',
        description: 'Activate the generator on the East side of the Facility.',
        completed: this.puzzleStates.facilityPowerOn,
        isMain: true,
        targetZone: 'Research Facility',
        targetPos: { x: -38, z: -47 },
      });
      objs.push({
        id: 'obj_ch3_gate',
        title: 'Find Keycard & Unlock Containment Gate',
        description: 'Grab the Facility Keycard and defeat The Mutated Guardian inside.',
        completed: this.puzzleStates.guardianDefeated,
        isMain: true,
        targetZone: 'Research Facility',
        targetPos: { x: -58, z: -55 },
      });
    } else if (ch === 4) {
      const rel = this.getItemQty('ancient_relic');
      objs.push({
        id: 'obj_ch4_relics',
        title: `Recover 4 Ancient Relics (${rel}/4)`,
        description: 'Explore the Tribal Village and Forbidden Forest ruins to collect all 4 Moon Relics.',
        completed: rel >= 4,
        isMain: true,
        targetZone: 'Forbidden Forest',
        targetPos: { x: 74, z: -56 },
      });
    } else if (ch === 5) {
      objs.push({
        id: 'obj_ch5_temple',
        title: 'Solve the Lost Temple Mechanisms',
        description: 'Lower the floodwater valve, press 2 plates, and align all 3 Rune Pillars North.',
        completed: this.puzzleStates.templePillarsAligned && this.puzzleStates.templePlatesSolved && this.puzzleStates.templeWaterLowered,
        isMain: true,
        targetZone: 'The Lost Temple',
        targetPos: { x: 18, z: -138 },
      });
    } else if (ch === 6) {
      objs.push({
        id: 'obj_ch6_boss',
        title: 'Defeat THE ANCIENT ONE',
        description: 'Enter the Cavern West of the Temple, activate the 3 Seal Pylons, and defeat the Ancient One.',
        completed: this.puzzleStates.ancientOneDefeated,
        isMain: true,
        targetZone: 'Cavern of The Ancient One',
        targetPos: { x: -42, z: -158 },
      });
    } else if (ch === 7) {
      objs.push({
        id: 'obj_ch7_escape',
        title: 'Reach Sunrise Ridge Rescue Station',
        description: 'Head East up the mountain ridge and trigger the extraction beacon.',
        completed: false,
        isMain: true,
        targetZone: 'Sunrise Ridge',
        targetPos: { x: 82, z: -158 },
      });
    }
    return objs;
  }

  public emitHud() {
    const zone = getZoneAt(this.playerPos.x, this.playerPos.z);
    const objectives = this.getCurrentObjectives();
    const activeObjective = objectives.find((o) => !o.completed) || objectives[0] || null;
    const activeBossEntity = this.monsters.find(
      (m) => m.isBoss && m.state !== 'DEAD' && m.root.position.distanceTo(this.playerPos) < 46,
    );

    const anyChasing = this.monsters.some((m) => m.state === 'CHASE' || m.state === 'WINDUP' || m.state === 'ATTACK');
    const anyClose = this.monsters.some((m) => m.state !== 'DEAD' && m.root.position.distanceTo(this.playerPos) < 16);

    const snapshot: HudSnapshot = {
      chapter: this.chapter,
      chapterTitle: CHAPTER_TITLES[this.chapter].title,
      timeOfDay: this.timeOfDay,
      dayCount: this.dayCount,
      weather: this.weather,
      zoneName: zone.name,
      stats: { ...this.stats },
      activeWeapon: this.activeWeapon,
      unlockedWeapons: [...this.unlockedWeapons],
      weaponUpgrades: { ...this.weaponUpgrades },
      ammoInMag: { ...this.ammoInMag },
      flashlightOn: this.flashlightOn,
      flashlightBattery: this.flashlightBattery,
      compassHeading: this.yaw,
      playerPos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      interactPrompt: this.activePrompt ? this.activePrompt.label : null,
      activeObjective,
      objectives,
      boss: activeBossEntity
        ? {
            active: true,
            name: activeBossEntity.name,
            subtitle: activeBossEntity.kind === 'ancient_one' ? `Phase ${activeBossEntity.phase} / 4` : 'Underground Containment Alpha',
            health: activeBossEntity.hp,
            maxHealth: activeBossEntity.maxHp,
            phase: activeBossEntity.phase,
            maxPhases: activeBossEntity.kind === 'ancient_one' ? 4 : 1,
          }
        : null,
      cutscene: this.cutscene ? { ...this.cutscene } : null,
      toastMessage: this.toastMessage,
      stealthState: anyChasing ? 'DANGER' : anyClose ? 'CAUTION' : 'HIDDEN',
      relicsCollected: this.getItemQty('ancient_relic'),
      secretsFound: this.secretsFound,
      discoveredZones: Array.from(this.discoveredZones),
      playerSkillPoints: this.playerSkillPoints,
      unlockedSkills: Array.from(this.unlockedSkills),
      inventory: this.inventory.map((i) => ({ ...i })),
      loreLogs: this.loreLogs.map((l) => ({ ...l })),
      achievements: this.achievements.map((a) => ({ ...a })),
      karmaChoices: { ...this.karmaChoices },
    };
    this.callbacks.onHudUpdate(snapshot);
  }

  public saveToSlot(slotId: string, label: string): SaveSlotData {
    const data: SaveSlotData = {
      slotId,
      label,
      savedAt: new Date().toLocaleString(),
      chapter: this.chapter,
      zoneName: getZoneAt(this.playerPos.x, this.playerPos.z).name,
      playTimeSeconds: Math.floor(this.playTimeSeconds),
      snapshot: {
        playerPos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
        yaw: this.yaw,
        chapter: this.chapter,
        chapterStep: this.chapterStep,
        timeOfDay: this.timeOfDay,
        dayCount: this.dayCount,
        stats: { ...this.stats },
        activeWeapon: this.activeWeapon,
        unlockedWeapons: [...this.unlockedWeapons],
        weaponUpgrades: { ...this.weaponUpgrades },
        ammoInMag: { ...this.ammoInMag },
        flashlightBattery: this.flashlightBattery,
        inventory: this.inventory.map((i) => ({ ...i })),
        discoveredZones: Array.from(this.discoveredZones),
        completedObjectives: Array.from(this.completedObjectives),
        collectedNodes: this.world.interactives.filter((i) => i.collected).map((i) => i.id),
        collectedLore: this.loreLogs.filter((l) => l.collected).map((l) => l.id),
        unlockedAchievements: this.achievements.filter((a) => a.unlocked).map((a) => a.id),
        unlockedSkills: Array.from(this.unlockedSkills),
        playerSkillPoints: this.playerSkillPoints,
        puzzleStates: { ...this.puzzleStates },
        karmaChoices: { ...this.karmaChoices },
      },
    };
    localStorage.setItem(`tfj_save_${slotId}`, JSON.stringify(data));
    if (slotId !== 'auto') this.showToast(`Game Saved (${label})`);
    return data;
  }

  public getSaveSlots(): SaveSlotData[] {
    const ids = ['auto', 'slot1', 'slot2', 'slot3'];
    const out: SaveSlotData[] = [];
    for (const id of ids) {
      const raw = localStorage.getItem(`tfj_save_${id}`);
      if (raw) {
        try {
          out.push(JSON.parse(raw));
        } catch {
          // ignore
        }
      }
    }
    return out;
  }

  public loadFromSlot(slotId: string): boolean {
    const raw = localStorage.getItem(`tfj_save_${slotId}`);
    if (!raw) return false;
    try {
      const data: SaveSlotData = JSON.parse(raw);
      const s = data.snapshot;
      this.resetNewGameState(false);
      this.playerPos.set(s.playerPos.x, s.playerPos.y, s.playerPos.z);
      this.yaw = s.yaw;
      this.chapter = s.chapter;
      this.chapterStep = s.chapterStep;
      this.timeOfDay = s.timeOfDay;
      this.dayCount = s.dayCount;
      this.stats = { ...s.stats };
      this.unlockedWeapons = [...s.unlockedWeapons];
      this.weaponUpgrades = { ...s.weaponUpgrades };
      this.ammoInMag = { ...s.ammoInMag };
      this.flashlightBattery = s.flashlightBattery;
      this.inventory = s.inventory.map((i) => ({ ...i }));
      this.discoveredZones = new Set(s.discoveredZones);
      this.unlockedSkills = new Set(s.unlockedSkills);
      this.playerSkillPoints = s.playerSkillPoints;
      this.puzzleStates = { ...s.puzzleStates };
      this.karmaChoices = { ...s.karmaChoices };

      this.world.interactives.forEach((obj) => {
        if (s.collectedNodes.includes(obj.id)) {
          obj.collected = true;
          obj.activated = true;
          if (obj.type !== 'temple_pillar' && obj.type !== 'temple_plate') obj.mesh.visible = false;
        }
      });
      if (this.puzzleStates.facilityGateOpen) {
        this.world.facilityGateMesh.position.y = 7.2;
        this.world.facilityGateCollider.minX = 9999;
        this.world.facilityGateCollider.maxX = 9999;
      }
      if (this.puzzleStates.templeWaterLowered) this.world.templeWaterMesh.position.y = -1.5;
      if (this.puzzleStates.templePillarsAligned && this.puzzleStates.templePlatesSolved && this.puzzleStates.templeWaterLowered) {
        this.world.templeDoorMesh.position.y = 9.5;
        this.world.templeDoorCollider.minX = 9999;
        this.world.templeDoorCollider.maxX = 9999;
      }

      this.loreLogs.forEach((l) => {
        if (s.collectedLore.includes(l.id)) l.collected = true;
      });
      this.achievements.forEach((a) => {
        if (s.unlockedAchievements.includes(a.id)) a.unlocked = true;
      });
      this.equipWeapon(s.activeWeapon);
      this.setScreen('PLAYING');
      audioEngine.init();
      this.showToast(`Loaded: ${data.label}`);
      this.emitHud();
      return true;
    } catch {
      return false;
    }
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.world.dispose();
    this.textures.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { WORLD_ZONES };
