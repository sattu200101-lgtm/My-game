import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { WeaponId } from './types';

export type MonsterKind =
  | 'shadow_stalker'
  | 'crawler'
  | 'spitter'
  | 'night_hunter'
  | 'brute'
  | 'phantom'
  | 'guardian_boss'
  | 'ancient_one';

export interface PlayerRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponMount: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Group>;
  flashlight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  skinMat: THREE.MeshPhysicalMaterial;
  jacketMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
}

export interface MonsterEntity {
  id: string;
  kind: MonsterKind;
  name: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hitFlashMats: THREE.MeshStandardMaterial[];
  weakPointMesh?: THREE.Mesh;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  detectRange: number;
  homePos: THREE.Vector3;
  patrolTarget: THREE.Vector3;
  state: 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'WINDUP' | 'ATTACK' | 'RETREAT' | 'STUNNED' | 'DEAD';
  stateTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
  phase: number;
  radius: number;
  height: number;
  isBoss: boolean;
  zone: string;
  distractTarget: THREE.Vector3 | null;
  distractTimer: number;
}

export function createPlayerRig(textures: ProceduralTextureSet): PlayerRig {
  const root = new THREE.Group();

  // Soft grounded contact shadow
  const shadowGeo = new THREE.PlaneGeometry(1.55, 1.55);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // Subsurface-like physical skin with micro-pore normal map & subtle sweat sheen
  const skinMat = new THREE.MeshPhysicalMaterial({
    map: textures.skinAlbedo,
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.56,
    metalness: 0.01,
    sheen: 0.42,
    sheenColor: new THREE.Color(0xd87a58),
    sheenRoughness: 0.65,
    clearcoat: 0.08,
    clearcoatRoughness: 0.5,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x161311, roughness: 0.72, metalness: 0.08 });
  const jacketMat = new THREE.MeshStandardMaterial({
    map: textures.fabricAlbedo,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: 0x8ea18f,
    roughness: 0.84,
    metalness: 0.03,
  });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x262522, roughness: 0.9, metalness: 0.0 });
  const pantsMat = new THREE.MeshStandardMaterial({
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0x3b3329,
    roughness: 0.88,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.52, metalness: 0.14 });
  const packMat = new THREE.MeshStandardMaterial({
    normalMap: textures.fabricNormal,
    color: 0x5c492d,
    roughness: 0.82,
    metalness: 0.05,
  });
  const strapMetalMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.22, metalness: 0.88 });

  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  // Pelvis & Tactical Belt
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.2, 0.25), pantsMat);
  pelvis.castShadow = true;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.06, 0.27), bootMat);
  belt.position.y = 0.08;
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.03), strapMetalMat);
  beltBuckle.position.set(0, 0.08, 0.14);
  hips.add(pelvis, belt, beltBuckle);

  // Torso with stitched jacket folds, collar & pockets
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.54, 14), jacketMat);
  chest.scale.set(1.12, 1.0, 0.72);
  chest.position.y = 0.27;
  chest.castShadow = true;
  torso.add(chest);

  // Jacket collar & chest pockets
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 14), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.54, 0.01);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 12), skinMat);
  neck.position.y = 0.58;
  torso.add(collar, neck);

  for (const px of [-0.11, 0.11]) {
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.04), jacketMat);
    pocket.position.set(px, 0.34, 0.16);
    torso.add(pocket);
  }

  // Survival Backpack with Bedroll & Carabiner
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.44, 0.2), packMat);
  pack.position.set(0, 0.3, -0.2);
  pack.castShadow = true;
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.38, 12), shirtMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.55, -0.2);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.04), strapMetalMat);
  buckle.position.set(0, 0.3, -0.31);
  torso.add(pack, bedroll, buckle);

  // Lifelike Head Anatomy (cranium, jaw, nose, brow ridge, eyes, eyebrows, lips, ears, layered hair)
  const head = new THREE.Group();
  head.position.y = 0.64;
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.148, 18, 16), skinMat);
  skull.scale.set(0.9, 1.06, 0.96);
  skull.position.y = 0.12;
  skull.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.16), skinMat);
  jaw.position.set(0, 0.04, 0.03);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.065, 6), skinMat);
  nose.rotation.x = Math.PI * 0.38;
  nose.position.set(0, 0.1, 0.145);
  const lips = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.018, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x8f4e42, roughness: 0.45 }),
  );
  lips.position.set(0, 0.045, 0.135);
  head.add(skull, jaw, nose, lips);

  // Ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
    ear.scale.set(0.45, 1.1, 0.75);
    ear.position.set(sx * 0.135, 0.11, 0);
    head.add(ear);
  }

  // Detailed Eyes & Eyebrows
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ec, roughness: 0.2, metalness: 0.05 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.15 });
  for (const sx of [-1, 1]) {
    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), scleraMat);
    eyeWhite.position.set(sx * 0.05, 0.135, 0.126);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), irisMat);
    iris.position.set(sx * 0.05, 0.135, 0.14);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.013, 0.02), hairMat);
    brow.position.set(sx * 0.052, 0.168, 0.135);
    brow.rotation.z = sx * -0.08;
    head.add(eyeWhite, iris, brow);
  }

  // Layered Hair Strands
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.position.set(0, 0.135, -0.018);
  hairCap.rotation.x = -0.22;
  head.add(hairCap);
  for (let h = 0; h < 5; h++) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.11, 6), hairMat);
    lock.position.set((h - 2) * 0.042, 0.22, 0.1 + (h % 2) * 0.015);
    lock.rotation.x = 1.15;
    lock.rotation.z = (h - 2) * -0.15;
    head.add(lock);
  }

  // Articulated Arms
  const buildArm = (side: number) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.3, 0.48, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), jacketMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.3, 12), jacketMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.044, 0.28, 12), skinMat);
    forearm.position.y = -0.4;
    forearm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), skinMat);
    hand.position.y = -0.56;
    armGroup.add(shoulder, upper, forearm, hand);
    return armGroup;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torso.add(leftArm, rightArm);

  // Weapon Mount attached to right hand
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.56, 0.08);
  rightArm.add(weaponMount);

  const weaponMeshes = buildAllWeaponMeshes();
  Object.values(weaponMeshes).forEach((m) => {
    m.visible = false;
    weaponMount.add(m);
  });
  weaponMeshes.wooden_stick.visible = true;

  // Flashlight attached to left shoulder strap
  const torchBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.035, 0.16, 10),
    new THREE.MeshStandardMaterial({ color: 0x1a1e22, roughness: 0.25, metalness: 0.88 }),
  );
  torchBody.rotation.x = Math.PI / 2;
  torchBody.position.set(-0.2, 0.46, 0.15);
  torso.add(torchBody);

  const flashlight = new THREE.SpotLight(0xfff1d0, 0, 38, Math.PI / 5.0, 0.5, 1.35);
  flashlight.position.set(-0.2, 0.46, 0.22);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.25, 12);
  torso.add(flashlightTarget);
  flashlight.target = flashlightTarget;
  torso.add(flashlight);

  // Legs with knee pads & rugged boots
  const buildLeg = (side: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.13, -0.05, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.075, 0.44, 12), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.05), bootMat);
    kneePad.position.set(0, -0.43, 0.07);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.42, 12), pantsMat);
    shin.position.y = -0.62;
    shin.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.12, 0.23), bootMat);
    boot.position.set(0, -0.84, 0.04);
    boot.castShadow = true;
    legGroup.add(thigh, kneePad, shin, boot);
    return legGroup;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hips.add(leftLeg, rightLeg);

  return {
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMount,
    weaponMeshes,
    flashlight,
    flashlightTarget,
    skinMat,
    jacketMat,
    pantsMat,
    contactShadow,
  };
}

function buildAllWeaponMeshes(): Record<WeaponId, THREE.Group> {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.85, metalness: 0.05 });
  const flintMat = new THREE.MeshStandardMaterial({ color: 0x353b40, roughness: 0.42, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd4, roughness: 0.22, metalness: 0.9 });
  const gunMetalMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.3, metalness: 0.84 });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xc2b280, roughness: 0.9, metalness: 0.0 });

  const makeStick = () => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.036, 0.95, 8), woodMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.35;
    g.add(shaft);
    return g;
  };

  const makeKnife = (bladeMat: THREE.Material) => {
    const g = new THREE.Group();
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), woodMat);
    hilt.rotation.x = Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.26, 4), bladeMat);
    blade.rotation.x = Math.PI / 2;
    blade.position.z = 0.2;
    g.add(hilt, blade);
    return g;
  };

  const makeSpear = () => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.75, 8), woodMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.55;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.24, 5), flintMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 1.52;
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.08, 8), cordMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.z = 1.38;
    g.add(shaft, tip, wrap);
    return g;
  };

  const makeBow = () => {
    const g = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.55, -0.08),
      new THREE.Vector3(0, -0.22, 0.14),
      new THREE.Vector3(0, 0, 0.18),
      new THREE.Vector3(0, 0.22, 0.14),
      new THREE.Vector3(0, 0.55, -0.08),
    ]);
    const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.02, 6, false), woodMat);
    const stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.08, 4), cordMat);
    stringMesh.position.set(0, 0, -0.08);
    g.add(limb, stringMesh);
    return g;
  };

  const makePistol = () => {
    const g = new THREE.Group();
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.06), woodMat);
    grip.position.set(0, -0.04, 0.02);
    grip.rotation.x = -0.2;
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, 0.24), gunMetalMat);
    slide.position.set(0, 0.04, 0.1);
    g.add(grip, slide);
    return g;
  };

  const makeShotgun = () => {
    const g = new THREE.Group();
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.28), woodMat);
    stock.position.set(0, -0.01, 0.02);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 8), gunMetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, 0.42);
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8), woodMat);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, 0.01, 0.42);
    g.add(stock, barrel, pump);
    return g;
  };

  const makeRifle = () => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.55), gunMetalMat);
    body.position.set(0, 0.02, 0.22);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 8), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, 0.65);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), gunMetalMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.09, 0.22);
    g.add(body, barrel, scope);
    return g;
  };

  return {
    wooden_stick: makeStick(),
    stone_knife: makeKnife(flintMat),
    spear: makeSpear(),
    hunting_knife: makeKnife(steelMat),
    bow: makeBow(),
    pistol: makePistol(),
    shotgun: makeShotgun(),
    rifle: makeRifle(),
  };
}

export function createMonsterEntity(
  id: string,
  kind: MonsterKind,
  pos: THREE.Vector3,
  zone: string,
  textures: ProceduralTextureSet,
  difficultyMult: number,
): MonsterEntity {
  const root = new THREE.Group();
  root.position.copy(pos);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const headGroup = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const hitFlashMats: THREE.MeshStandardMaterial[] = [];

  let name = 'Jungle Creature';
  let hp = 80;
  let speed = 5.2;
  let damage = 14;
  let attackRange = 2.4;
  let detectRange = 24;
  let radius = 0.7;
  let height = 2.0;
  let isBoss = false;
  let weakPointMesh: THREE.Mesh | undefined;

  const regMat = (opts: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial({
      normalMap: textures.monsterNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      ...opts,
    });
    hitFlashMats.push(m);
    return m;
  };

  const toothMat = new THREE.MeshStandardMaterial({ color: 0xd6cbb8, roughness: 0.35, metalness: 0.1 });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });

  if (kind === 'shadow_stalker') {
    name = 'The Shadow Stalker';
    hp = 420;
    speed = 7.4;
    damage = 28;
    attackRange = 3.0;
    detectRange = 36;
    radius = 0.85;
    height = 3.4;

    const skin = regMat({ map: textures.monsterSkin, color: 0x262d32, roughness: 0.48, metalness: 0.12 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff1122, emissiveIntensity: 3.8 });

    const ribcage = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.15, 1.5, 10), skin);
    ribcage.position.y = 1.9;
    ribcage.rotation.x = 0.24;
    ribcage.castShadow = true;
    bodyGroup.add(ribcage);

    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 5), skin);
      sp.position.set(0, 1.55 + i * 0.24, -0.22);
      sp.rotation.x = -0.85;
      bodyGroup.add(sp);
    }

    headGroup.position.set(0, 2.75, 0.26);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), skin);
    skull.scale.set(0.78, 1.32, 1.15);
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
    e1.position.set(-0.08, 0.04, 0.22);
    const e2 = e1.clone();
    e2.position.x = 0.08;
    // Jagged teeth
    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.06, 4), toothMat);
      tooth.position.set(t * 0.032, -0.14, 0.21);
      tooth.rotation.x = Math.PI;
      headGroup.add(tooth);
    }
    headGroup.add(skull, e1, e2);
    bodyGroup.add(headGroup);

    // Muscular elongated arms + 3-clawed hands
    const buildStalkerArm = (side: number) => {
      const g = new THREE.Group();
      g.position.set(side * 0.35, 2.48, 0.1);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.9, 8), skin);
      upper.position.y = -0.45;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.95, 8), skin);
      lower.position.y = -1.32;
      g.add(upper, lower);
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.36, 4), eyeMat);
        claw.position.set(c * 0.045, -1.92, 0.04);
        claw.rotation.x = Math.PI + 0.15;
        g.add(claw);
      }
      return g;
    };
    const la = buildStalkerArm(-1);
    const ra = buildStalkerArm(1);
    leftArm.add(la.children[0], la.children[1], la.children[2], la.children[3], la.children[4]);
    leftArm.position.copy(la.position);
    rightArm.add(ra.children[0], ra.children[1], ra.children[2], ra.children[3], ra.children[4]);
    rightArm.position.copy(ra.position);

    leftLeg.position.set(-0.18, 1.25, 0);
    const ll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 1.3, 8), skin);
    ll.position.y = -0.65;
    leftLeg.add(ll);
    rightLeg.position.set(0.18, 1.25, 0);
    rightLeg.add(ll.clone());
    bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);
  } else if (kind === 'crawler') {
    name = 'Jungle Crawler';
    hp = 65;
    speed = 7.2;
    damage = 11;
    attackRange = 2.0;
    detectRange = 22;
    radius = 0.6;
    height = 1.0;

    const skin = regMat({ map: textures.monsterSkin, color: 0x5c4234, roughness: 0.35, metalness: 0.18 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffaa22, emissive: 0xff8800, emissiveIntensity: 2.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.72, 8, 12), skin);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.55;
    body.castShadow = true;
    bodyGroup.add(body);

    headGroup.position.set(0, 0.65, 0.52);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 8), skin);
    head.rotation.x = Math.PI / 2;
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), eyeMat);
    e1.position.set(-0.08, 0.08, 0.12);
    const e2 = e1.clone();
    e2.position.x = 0.08;
    headGroup.add(head, e1, e2);
    bodyGroup.add(headGroup);

    leftArm.position.set(-0.34, 0.55, 0.28);
    leftArm.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.1), skin));
    rightArm.position.set(0.34, 0.55, 0.28);
    rightArm.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.1), skin));
    leftLeg.position.set(-0.32, 0.5, -0.3);
    leftLeg.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.1), skin));
    rightLeg.position.set(0.32, 0.5, -0.3);
    rightLeg.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.1), skin));
    bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);
  } else if (kind === 'spitter') {
    name = 'Poison Spitter';
    hp = 85;
    speed = 4.5;
    damage = 14;
    attackRange = 16;
    detectRange = 28;
    radius = 0.65;
    height = 1.9;

    const skin = regMat({ map: textures.monsterSkin, color: 0x3b693f, roughness: 0.34, metalness: 0.1 });
    const venomMat = new THREE.MeshStandardMaterial({ color: 0x62ff44, emissive: 0x44ee22, emissiveIntensity: 2.5 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.9, 10), skin);
    torso.position.y = 1.05;
    torso.castShadow = true;
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), venomMat);
    sac.position.set(0, 1.15, -0.25);
    bodyGroup.add(torso, sac);

    headGroup.position.set(0, 1.65, 0.15);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), skin);
    const maw = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.06, 0.22, 8), venomMat);
    maw.rotation.x = Math.PI / 2;
    maw.position.z = 0.18;
    headGroup.add(skull, maw);
    bodyGroup.add(headGroup);

    leftArm.position.set(-0.34, 1.4, 0);
    leftArm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.6, 8), skin));
    rightArm.position.set(0.34, 1.4, 0);
    rightArm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.6, 8), skin));
    leftLeg.position.set(-0.16, 0.6, 0);
    leftLeg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.6, 8), skin));
    rightLeg.position.set(0.16, 0.6, 0);
    rightLeg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.6, 8), skin));
    bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);
  } else if (kind === 'night_hunter') {
    name = 'Night Hunter';
    hp = 120;
    speed = 8.4;
    damage = 20;
    attackRange = 2.4;
    detectRange = 30;
    radius = 0.7;
    height = 2.1;

    const skin = regMat({ map: textures.monsterSkin, color: 0x2d243b, roughness: 0.44, metalness: 0.24 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xaa44ff, emissive: 0x9922ff, emissiveIntensity: 3.2 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.85, 0.35), skin);
    torso.position.y = 1.25;
    torso.rotation.x = 0.18;
    torso.castShadow = true;
    bodyGroup.add(torso);

    headGroup.position.set(0, 1.82, 0.12);
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), skin);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36, 6), skin);
    hornL.position.set(-0.14, 0.2, -0.05);
    hornL.rotation.z = 0.4;
    const hornR = hornL.clone();
    hornR.position.x = 0.14;
    hornR.rotation.z = -0.4;
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
    e1.position.set(-0.08, 0.04, 0.18);
    const e2 = e1.clone();
    e2.position.x = 0.08;
    headGroup.add(skull, hornL, hornR, e1, e2);
    bodyGroup.add(headGroup);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 0.12), skin);
    arm.position.y = -0.35;
    leftArm.position.set(-0.35, 1.55, 0);
    leftArm.add(arm);
    rightArm.position.set(0.35, 1.55, 0);
    rightArm.add(arm.clone());
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 0.14), skin);
    leg.position.y = -0.4;
    leftLeg.position.set(-0.16, 0.85, 0);
    leftLeg.add(leg);
    rightLeg.position.set(0.16, 0.85, 0);
    rightLeg.add(leg.clone());
    bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);
  } else if (kind === 'brute') {
    name = 'The Giant Brute';
    hp = 260;
    speed = 4.6;
    damage = 34;
    attackRange = 3.2;
    detectRange = 25;
    radius = 1.25;
    height = 3.2;

    const skin = regMat({ map: textures.monsterSkin, color: 0x5c4239, roughness: 0.68, metalness: 0.15 });
    const armor = regMat({ color: 0x6c6252, roughness: 0.42, metalness: 0.45 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff5511, emissive: 0xff4400, emissiveIntensity: 2.8 });

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), skin);
    torso.scale.set(1.15, 1.2, 0.9);
    torso.position.y = 1.75;
    torso.castShadow = true;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.95), armor);
    plate.position.y = 2.1;
    bodyGroup.add(torso, plate);

    headGroup.position.set(0, 2.55, 0.35);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.46), armor);
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), eyeMat);
    e1.position.set(-0.12, 0.05, 0.24);
    const e2 = e1.clone();
    e2.position.x = 0.12;
    headGroup.add(skull, e1, e2);
    bodyGroup.add(headGroup);

    const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.35, 8), skin);
    armMesh.position.y = -0.62;
    leftArm.position.set(-0.98, 2.2, 0);
    leftArm.add(armMesh);
    rightArm.position.set(0.98, 2.2, 0);
    rightArm.add(armMesh.clone());
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.0, 8), skin);
    legMesh.position.y = -0.5;
    leftLeg.position.set(-0.42, 1.0, 0);
    leftLeg.add(legMesh);
    rightLeg.position.set(0.42, 1.0, 0);
    rightLeg.add(legMesh.clone());
    bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);
  } else if (kind === 'phantom') {
    name = 'The Phantom';
    hp = 135;
    speed = 6.8;
    damage = 22;
    attackRange = 2.6;
    detectRange = 30;
    radius = 0.7;
    height = 2.4;

    const cloak = regMat({
      color: 0x3b5861,
      emissive: 0x102830,
      roughness: 0.3,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
    });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x55f2ff, emissive: 0x33ddff, emissiveIntensity: 3.5 });

    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.8, 10, 1, true), cloak);
    robe.position.y = 1.1;
    bodyGroup.add(robe);

    headGroup.position.set(0, 2.05, 0);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), cloak);
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeMat);
    e1.position.set(-0.08, 0, 0.2);
    const e2 = e1.clone();
    e2.position.x = 0.08;
    headGroup.add(hood, e1, e2);
    bodyGroup.add(headGroup);

    const wisp = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.75, 6), cloak);
    wisp.position.y = -0.35;
    leftArm.position.set(-0.36, 1.65, 0);
    leftArm.add(wisp);
    rightArm.position.set(0.36, 1.65, 0);
    rightArm.add(wisp.clone());
    bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);
  } else if (kind === 'guardian_boss') {
    name = 'THE MUTATED GUARDIAN';
    hp = 680;
    speed = 5.4;
    damage = 32;
    attackRange = 3.8;
    detectRange = 34;
    radius = 1.6;
    height = 3.8;
    isBoss = true;

    const flesh = regMat({ map: textures.monsterSkin, color: 0x7a343b, roughness: 0.42, metalness: 0.14 });
    const bone = regMat({ color: 0xb2a694, roughness: 0.38, metalness: 0.2 });
    const bioCoreMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff6600, emissiveIntensity: 3.5 });

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(1.18, 1), flesh);
    torso.scale.set(1.22, 1.12, 1.0);
    torso.position.y = 2.0;
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Shoulder bone spurs
    for (const sx of [-1.05, 1.05]) {
      const spur = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.75, 6), bone);
      spur.position.set(sx, 2.95, 0);
      spur.rotation.z = sx > 0 ? -0.45 : 0.45;
      bodyGroup.add(spur);
    }

    // Bio-core weakpoint on chest
    weakPointMesh = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 14), bioCoreMat);
    weakPointMesh.position.set(0, 2.05, 0.98);
    bodyGroup.add(weakPointMesh);

    headGroup.position.set(0, 3.05, 0.55);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.68), bone);
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), bioCoreMat);
    e1.position.set(-0.18, 0.08, 0.34);
    const e2 = e1.clone();
    e2.position.x = 0.18;
    headGroup.add(skull, e1, e2);
    bodyGroup.add(headGroup);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 1.75, 10), flesh);
    arm.position.y = -0.8;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.68, 6), bone);
    claw.position.y = -1.85;
    claw.rotation.x = Math.PI;
    leftArm.position.set(-1.35, 2.6, 0.1);
    leftArm.add(arm, claw);
    rightArm.position.set(1.35, 2.6, 0.1);
    rightArm.add(arm.clone(), claw.clone());

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 1.25, 10), flesh);
    leg.position.y = -0.6;
    leftLeg.position.set(-0.55, 1.15, 0);
    leftLeg.add(leg);
    rightLeg.position.set(0.55, 1.15, 0);
    rightLeg.add(leg.clone());
    bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);
  } else if (kind === 'ancient_one') {
    name = 'THE ANCIENT ONE';
    hp = 1400;
    speed = 5.0;
    damage = 38;
    attackRange = 5.2;
    detectRange = 55;
    radius = 2.4;
    height = 6.2;
    isBoss = true;

    const barkFlesh = regMat({ map: textures.bark, normalMap: textures.barkNormal, color: 0x45584c, roughness: 0.65, metalness: 0.22 });
    const stoneCarapace = regMat({ map: textures.stoneRuins, normalMap: textures.stoneNormal, color: 0x5c665f, roughness: 0.42, metalness: 0.35 });
    const eldritchGlow = new THREE.MeshStandardMaterial({ color: 0x3ef2c8, emissive: 0x18e0b0, emissiveIntensity: 3.6 });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.72, 3.6, 12), barkFlesh);
    trunk.position.y = 2.5;
    trunk.castShadow = true;
    bodyGroup.add(trunk);

    const carapace = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6, 1), stoneCarapace);
    carapace.position.set(0, 3.6, -0.2);
    carapace.castShadow = true;
    bodyGroup.add(carapace);

    // Glowing biological rib veins
    for (let r = 0; r < 4; r++) {
      const vein = new THREE.Mesh(new THREE.TorusGeometry(1.35 - r * 0.1, 0.04, 6, 18, Math.PI * 0.9), eldritchGlow);
      vein.position.set(0, 2.0 + r * 0.55, 0.25);
      vein.rotation.x = 0.2;
      bodyGroup.add(vein);
    }

    // Crown Weakpoint
    weakPointMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 1), eldritchGlow);
    weakPointMesh.position.set(0, 4.15, 1.18);
    bodyGroup.add(weakPointMesh);

    // Halo antlers
    for (let i = 0; i < 6; i++) {
      const ang = (i / 5) * Math.PI - Math.PI / 2;
      const antler = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.7, 6), stoneCarapace);
      antler.position.set(Math.sin(ang) * 1.45, 5.25 + Math.cos(ang) * 0.5, -0.2);
      antler.rotation.z = -ang * 0.85;
      bodyGroup.add(antler);
    }

    headGroup.position.set(0, 4.9, 0.55);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.28, 0.84), stoneCarapace);
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), eldritchGlow);
    e1.position.set(-0.28, 0.16, 0.44);
    const e2 = e1.clone();
    e2.position.x = 0.28;
    const e3 = e1.clone();
    e3.position.set(0, 0.44, 0.44);
    headGroup.add(mask, e1, e2, e3);
    bodyGroup.add(headGroup);

    const limbGeo = new THREE.CylinderGeometry(0.34, 0.24, 3.1, 8);
    const limbL = new THREE.Mesh(limbGeo, barkFlesh);
    limbL.position.y = -1.5;
    const tipGlow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 6), eldritchGlow);
    tipGlow.position.y = -3.1;
    tipGlow.rotation.x = Math.PI;
    leftArm.position.set(-1.8, 3.8, 0.2);
    leftArm.add(limbL, tipGlow);

    rightArm.position.set(1.8, 3.8, 0.2);
    rightArm.add(limbL.clone(), tipGlow.clone());

    const legGeo = new THREE.CylinderGeometry(0.42, 0.34, 1.9, 8);
    leftLeg.position.set(-0.85, 1.4, 0);
    leftLeg.add(new THREE.Mesh(legGeo, barkFlesh));
    rightLeg.position.set(0.85, 1.4, 0);
    rightLeg.add(new THREE.Mesh(legGeo, barkFlesh));
    bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);
  }

  const cShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.9, radius * 2.9).rotateX(-Math.PI / 2),
    shadowMat,
  );
  cShadow.position.y = 0.04;
  root.add(cShadow);

  const scaledHp = Math.round(hp * difficultyMult);
  return {
    id,
    kind,
    name,
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hitFlashMats,
    weakPointMesh,
    hp: scaledHp,
    maxHp: scaledHp,
    speed,
    damage: Math.round(damage * difficultyMult),
    attackRange,
    detectRange,
    homePos: pos.clone(),
    patrolTarget: pos.clone(),
    state: 'PATROL',
    stateTimer: 0,
    attackCooldown: 0,
    hitFlashTimer: 0,
    phase: 1,
    radius,
    height,
    isBoss,
    zone,
    distractTarget: null,
    distractTimer: 0,
  };
}
