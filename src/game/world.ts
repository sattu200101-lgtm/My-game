import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface InteractiveObject {
  id: string;
  type:
    | 'pickup'
    | 'radio'
    | 'campfire_spot'
    | 'water_source'
    | 'facility_power'
    | 'facility_gate'
    | 'lore'
    | 'relic'
    | 'temple_pillar'
    | 'temple_plate'
    | 'temple_water_valve'
    | 'ancient_pylon'
    | 'rescue_beacon'
    | 'barrel'
    | 'weapon_crate'
    | 'shelter';
  label: string;
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  radius: number;
  collected?: boolean;
  itemId?: string;
  quantity?: number;
  loreId?: string;
  weaponId?: string;
  pillarIndex?: number;
  pillarState?: number;
  plateIndex?: number;
  pylonIndex?: number;
  activated?: boolean;
}

export interface ZoneInfo {
  id: string;
  name: string;
  center: { x: number; z: number };
  radius: number;
  color: string;
}

export const WORLD_ZONES: ZoneInfo[] = [
  { id: 'crash_site', name: 'Flight 409 Crash Site', center: { x: 0, z: 0 }, radius: 26, color: '#e07a38' },
  { id: 'river_camp', name: 'Riverbank Camp & Falls', center: { x: 24, z: -44 }, radius: 28, color: '#38a3e0' },
  { id: 'research_facility', name: 'Abandoned Research Facility', center: { x: -58, z: -55 }, radius: 34, color: '#d9b438' },
  { id: 'forbidden_forest', name: 'The Forbidden Forest', center: { x: 52, z: -96 }, radius: 42, color: '#5cb85c' },
  { id: 'tribal_village', name: 'Abandoned Tribal Village', center: { x: 74, z: -56 }, radius: 26, color: '#b87a56' },
  { id: 'lost_temple', name: 'The Lost Temple', center: { x: 18, z: -138 }, radius: 32, color: '#3ef2c8' },
  { id: 'ancient_cavern', name: 'Cavern of The Ancient One', center: { x: -42, z: -158 }, radius: 38, color: '#9f44ff' },
  { id: 'rescue_ridge', name: 'Sunrise Ridge Rescue Station', center: { x: 82, z: -158 }, radius: 28, color: '#f5c542' },
];

export const PLAYABLE_BOUND = 195;

export function groundHeightAt(x: number, z: number): number {
  let h =
    Math.sin(x * 0.032) * Math.cos(z * 0.028) * 2.6 +
    Math.sin(x * 0.08 + z * 0.05) * 0.85 +
    Math.cos(x * 0.015 - z * 0.02) * 1.8;

  const dCrash = Math.hypot(x, z);
  if (dCrash < 26) {
    const t = THREE.MathUtils.smoothstep(dCrash, 10, 26);
    h = THREE.MathUtils.lerp(0.15, h, t);
  }

  const riverZ = -44 + Math.sin(x * 0.04) * 7;
  const distRiver = Math.abs(z - riverZ);
  if (distRiver < 11) {
    const rT = 1 - THREE.MathUtils.smoothstep(distRiver, 3.5, 11);
    h -= rT * 2.4;
  }

  const dFac = Math.hypot(x + 58, z + 55);
  if (dFac < 28) {
    const t = THREE.MathUtils.smoothstep(dFac, 16, 28);
    h = THREE.MathUtils.lerp(1.2, h, t);
  }

  const dVil = Math.hypot(x - 74, z + 56);
  if (dVil < 24) {
    const t = THREE.MathUtils.smoothstep(dVil, 14, 24);
    h = THREE.MathUtils.lerp(1.5, h, t);
  }

  const dTem = Math.hypot(x - 18, z + 138);
  if (dTem < 28) {
    const t = THREE.MathUtils.smoothstep(dTem, 18, 28);
    h = THREE.MathUtils.lerp(2.2, h, t);
  }

  const dCav = Math.hypot(x + 42, z + 158);
  if (dCav < 34) {
    const t = THREE.MathUtils.smoothstep(dCav, 22, 34);
    h = THREE.MathUtils.lerp(-1.2, h, t);
  }

  const dRes = Math.hypot(x - 82, z + 158);
  if (dRes < 34) {
    const t = THREE.MathUtils.smoothstep(dRes, 15, 34);
    h = THREE.MathUtils.lerp(7.5, h, t);
  }

  const radial = Math.max(Math.abs(x), Math.abs(z));
  if (radial > 175) {
    const rimT = THREE.MathUtils.smoothstep(radial, 175, 225);
    h += rimT * 26;
  }

  return h;
}

export function getZoneAt(x: number, z: number): ZoneInfo {
  let closest = WORLD_ZONES[0];
  let bestDist = Infinity;
  for (const zInfo of WORLD_ZONES) {
    const d = Math.hypot(x - zInfo.center.x, z - zInfo.center.z);
    if (d < zInfo.radius && d < bestDist) {
      bestDist = d;
      closest = zInfo;
    }
  }
  if (bestDist === Infinity) {
    return { id: 'deep_jungle', name: 'Uncharted Jungle', center: { x, z }, radius: 10, color: '#6b8f5e' };
  }
  return closest;
}

export interface WorldShaderUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
  uWetness: { value: number };
  uPlayerPos: { value: THREE.Vector3 };
  uSunDir: { value: THREE.Vector3 };
}

export interface BuiltWorld {
  group: THREE.Group;
  circleColliders: CircleCollider[];
  boxColliders: BoxCollider[];
  interactives: InteractiveObject[];
  uniforms: WorldShaderUniforms;
  waterMesh: THREE.Mesh;
  waterfallMesh: THREE.Mesh;
  godRaysGroup: THREE.Group;
  groundMistMesh: THREE.Mesh;
  crashFireLight: THREE.PointLight;
  facilityGateMesh: THREE.Mesh;
  facilityGateCollider: BoxCollider;
  facilityAlarmLights: THREE.PointLight[];
  templeDoorMesh: THREE.Mesh;
  templeDoorCollider: BoxCollider;
  templeWaterMesh: THREE.Mesh;
  templePillarMeshes: THREE.Group[];
  ancientBarrierMesh: THREE.Mesh;
  helicopterGroup: THREE.Group;
  birdsGroup: THREE.Group;
  firefliesPoints: THREE.Points;
  rainPoints: THREE.Points;
  flameParticles: THREE.Points;
  fallingLeavesPoints: THREE.Points;
  dispose: () => void;
}

export function buildJungleWorld(
  textures: ProceduralTextureSet,
  foliageDensity: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA',
): BuiltWorld {
  const group = new THREE.Group();
  const circleColliders: CircleCollider[] = [];
  const boxColliders: BoxCollider[] = [];
  const interactives: InteractiveObject[] = [];
  const disposables: { dispose: () => void }[] = [];

  // Shared real-time shader uniforms updated every frame
  const uniforms: WorldShaderUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
    uWetness: { value: 0.35 },
    uPlayerPos: { value: new THREE.Vector3() },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
  };

  // 1. PHOTOREALISTIC JUNGLE TERRAIN (Normal Map + Roughness Puddles + Rain Wetness Shader)
  const segs = foliageDensity === 'LOW' ? 110 : 180;
  const terrainGeo = new THREE.PlaneGeometry(480, 480, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.jungleGround,
    normalMap: textures.jungleGroundNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: textures.jungleGroundRoughness,
    roughness: 0.94,
    metalness: 0.04,
  });
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.fragmentShader = 'uniform float uWetness;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.42, uWetness * 0.75);
      `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      diffuseColor.rgb *= mix(1.0, 0.74, uWetness * 0.7);
      `,
    );
  };
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // 2. PHOTOREALISTIC WATER & WATERFALL WITH CAUSTICS + FRESNEL + FOAM
  const waterGeo = new THREE.PlaneGeometry(440, 26, 56, 12);
  waterGeo.rotateX(-Math.PI / 2);
  const wPos = waterGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const wz = wPos.getZ(i);
    wPos.setZ(i, wz - 44 + Math.sin(wx * 0.04) * 7);
  }
  waterGeo.computeVertexNormals();

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x113d42,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.09,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.86,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\nvarying vec3 vWorldW;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      transformed.y += sin(position.x * 0.65 + uTime * 2.2) * 0.035 + cos(position.z * 0.8 - uTime * 1.8) * 0.025;
      vWorldW = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `,
    );
    shader.fragmentShader = 'uniform float uTime;\nvarying vec3 vWorldW;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float caustic = sin(vWorldW.x * 1.9 + uTime * 2.4) * sin(vWorldW.z * 1.9 - uTime * 2.0);
      diffuseColor.rgb += vec3(0.05, 0.14, 0.15) * max(0.0, caustic);
      `,
    );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -0.82;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // Wooden Bridge across River
  const bridgeGroup = new THREE.Group();
  const bz = -44 + Math.sin(16 * 0.04) * 7;
  bridgeGroup.position.set(16, -0.35, bz);
  const plankMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    normalMap: textures.barkNormal,
    color: 0x73563c,
    roughness: 0.84,
    metalness: 0.04,
  });
  for (let i = -7; i <= 7; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.05), plankMat);
    plank.position.set(0, 0.25, i * 1.2);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);
  }
  for (const side of [-1.7, 1.7]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 17.5), plankMat);
    rail.position.set(side, 1.05, 0);
    bridgeGroup.add(rail);
    for (let p = -6; p <= 6; p += 3) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.4, 6), plankMat);
      post.position.set(side, 0.55, p * 1.2);
      bridgeGroup.add(post);
    }
  }
  group.add(bridgeGroup);

  // Waterfall Cliff & Foam Basin behind Lost Temple (18, -122)
  const wfMat = new THREE.MeshStandardMaterial({
    map: textures.waterNormal,
    color: 0x7ad0e0,
    emissive: 0x1a4854,
    roughness: 0.15,
    metalness: 0.18,
    transparent: true,
    opacity: 0.78,
  });
  const waterfallMesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 18), wfMat);
  waterfallMesh.position.set(18, 8.2, -122);
  group.add(waterfallMesh);

  // Wet rocks framing the waterfall
  const wetRockMat = new THREE.MeshStandardMaterial({
    map: textures.stoneRuins,
    normalMap: textures.stoneNormal,
    roughness: 0.28,
    metalness: 0.12,
  });
  for (const rx of [9.5, 26.5]) {
    const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(6.5, 1), wetRockMat);
    cliff.scale.set(0.9, 2.2, 1.1);
    cliff.position.set(rx, 6.5, -122);
    cliff.castShadow = true;
    cliff.receiveShadow = true;
    group.add(cliff);
  }

  // 3. CHAPTER 1: CRASHED AIRCRAFT (10-part hero prop)
  const planeGroup = new THREE.Group();
  planeGroup.position.set(0, groundHeightAt(0, -4), -4);
  planeGroup.rotation.set(0.08, 0.42, -0.14);

  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.metalHull,
    normalMap: textures.metalNormal,
    roughness: 0.34,
    metalness: 0.72,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.4, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ec8dc,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.52,
  });
  const fireEmissive = new THREE.MeshStandardMaterial({ color: 0xff6611, emissive: 0xff4400, emissiveIntensity: 3.8 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.15, 10.5, 16), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 1.25;
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  planeGroup.add(fuselage);

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1.32, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), glassMat);
  cockpit.rotation.x = Math.PI / 2;
  cockpit.position.set(0, 1.32, 4.9);
  planeGroup.add(cockpit);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 2.2), hullMat);
  wingL.position.set(-3.8, 1.15, 0.5);
  wingL.rotation.z = -0.12;
  wingL.castShadow = true;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 2.1), hullMat);
  wingR.position.set(3.4, 0.85, 0.2);
  wingR.rotation.z = 0.25;
  wingR.castShadow = true;
  planeGroup.add(wingL, wingR);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 1.7), hullMat);
  tailFin.position.set(0, 2.5, -4.6);
  tailFin.rotation.x = -0.25;
  tailFin.castShadow = true;
  planeGroup.add(tailFin);

  const enginePod = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.42, 1.6, 12), darkMetalMat);
  enginePod.rotation.x = Math.PI / 2;
  enginePod.position.set(-3.2, 0.9, 1.2);
  const emberCore = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), fireEmissive);
  emberCore.position.set(-3.2, 0.9, 1.9);
  planeGroup.add(enginePod, emberCore);

  for (let i = 0; i < 4; i++) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.45, 0.55),
      new THREE.MeshStandardMaterial({
        normalMap: textures.fabricNormal,
        color: i % 2 === 0 ? 0x6a3328 : 0x2f3b47,
        roughness: 0.78,
      }),
    );
    bag.position.set(-4 + i * 2.5, 0.25, 5.2 + (i % 2) * 1.4);
    bag.rotation.y = i * 0.9;
    bag.castShadow = true;
    planeGroup.add(bag);
  }
  group.add(planeGroup);
  circleColliders.push({ x: 0, z: -4, radius: 4.0 });

  const crashFireLight = new THREE.PointLight(0xff6b22, 14, 24, 1.5);
  crashFireLight.position.set(-2.8, groundHeightAt(-2.8, -2.5) + 1.4, -2.5);
  group.add(crashFireLight);

  // Emergency Radio
  const radioMesh = new THREE.Group();
  const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.4), darkMetalMat);
  const radioScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x33ff99, emissive: 0x22cc77, emissiveIntensity: 2.2 }),
  );
  radioScreen.position.set(0, 0.04, 0.21);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.7, 6), darkMetalMat);
  antenna.position.set(0.18, 0.42, 0);
  radioMesh.add(radioBox, radioScreen, antenna);
  const radioPos = new THREE.Vector3(4.5, groundHeightAt(4.5, 3.5) + 0.3, 3.5);
  radioMesh.position.copy(radioPos);
  group.add(radioMesh);
  interactives.push({
    id: 'crash_radio',
    type: 'radio',
    label: 'Send Distress Signal (Emergency Radio)',
    mesh: radioMesh,
    pos: radioPos,
    radius: 2.8,
  });

  // 4. RIVERBANK CAMP & WATER SOURCE
  const campPos = new THREE.Vector3(24, groundHeightAt(24, -30), -30);
  const campRing = new THREE.Group();
  campRing.position.copy(campPos);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneRuins,
    normalMap: textures.stoneNormal,
    roughness: 0.82,
    metalness: 0.06,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
    st.position.set(Math.cos(a) * 0.75, 0.14, Math.sin(a) * 0.75);
    campRing.add(st);
  }
  const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 6), plankMat);
  log1.rotation.z = Math.PI / 2;
  log1.position.y = 0.14;
  campRing.add(log1);
  group.add(campRing);
  interactives.push({
    id: 'camp_fire_spot',
    type: 'campfire_spot',
    label: 'Build Campfire & Shelter (Requires 4 Wood, 2 Stone)',
    mesh: campRing,
    pos: campPos,
    radius: 3.0,
  });

  const waterSrcPos = new THREE.Vector3(24, groundHeightAt(24, bz + 4), bz + 4);
  const waterMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.8, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x38c2ff, side: THREE.DoubleSide }),
  );
  waterMarker.position.copy(waterSrcPos).setY(-0.76);
  group.add(waterMarker);
  interactives.push({
    id: 'river_water_source',
    type: 'water_source',
    label: 'Drink & Refill Clean Water',
    mesh: waterMarker,
    pos: waterSrcPos,
    radius: 3.8,
  });

  // 5. ABANDONED RESEARCH FACILITY
  const facPos = new THREE.Vector3(-58, groundHeightAt(-58, -55), -55);
  const facGroup = new THREE.Group();
  facGroup.position.copy(facPos);
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concreteLab,
    normalMap: textures.stoneNormal,
    roughness: 0.82,
    metalness: 0.15,
  });
  const rustSteelMat = new THREE.MeshStandardMaterial({
    normalMap: textures.metalNormal,
    color: 0x523f35,
    roughness: 0.5,
    metalness: 0.75,
  });

  const addFacWall = (wx: number, wz: number, w: number, h: number, d: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concreteMat);
    m.position.set(wx, h / 2, wz);
    m.castShadow = true;
    m.receiveShadow = true;
    facGroup.add(m);
    boxColliders.push({
      minX: facPos.x + wx - w / 2,
      maxX: facPos.x + wx + w / 2,
      minZ: facPos.z + wz - d / 2,
      maxZ: facPos.z + wz + d / 2,
    });
  };
  addFacWall(-16, 0, 1.5, 5.5, 32);
  addFacWall(16, 0, 1.5, 5.5, 32);
  addFacWall(0, -16, 32, 5.5, 1.5);
  addFacWall(-10, 16, 12, 5.5, 1.5);
  addFacWall(10, 16, 12, 5.5, 1.5);

  for (let z = -12; z <= 12; z += 8) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(33, 0.5, 0.7), rustSteelMat);
    beam.position.set(0, 5.5, z);
    facGroup.add(beam);
  }
  for (const tx of [-9, 9]) {
    const table = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 2.0), rustSteelMat);
    table.position.set(tx, 0.5, -5);
    table.castShadow = true;
    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.65, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x113322, emissive: 0x22ffaa, emissiveIntensity: 1.6 }),
    );
    monitor.position.set(tx, 1.35, -5);
    facGroup.add(table, monitor);
  }
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 4.2, 16),
    new THREE.MeshPhysicalMaterial({ color: 0x44aa77, roughness: 0.1, clearcoat: 1.0, transparent: true, opacity: 0.45 }),
  );
  tank.position.set(0, 2.1, -10);
  facGroup.add(tank);

  const facilityGateMesh = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 0.8), rustSteelMat);
  facilityGateMesh.position.set(0, 2.5, 16);
  facilityGateMesh.castShadow = true;
  facGroup.add(facilityGateMesh);
  const facilityGateCollider: BoxCollider = {
    minX: facPos.x - 4,
    maxX: facPos.x + 4,
    minZ: facPos.z + 15.4,
    maxZ: facPos.z + 16.6,
  };
  boxColliders.push(facilityGateCollider);

  const genPos = new THREE.Vector3(facPos.x + 20, groundHeightAt(facPos.x + 20, facPos.z + 8), facPos.z + 8);
  const genMesh = new THREE.Group();
  genMesh.position.copy(genPos);
  const genBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.6, 1.4),
    new THREE.MeshStandardMaterial({ color: 0xb88628, roughness: 0.42, metalness: 0.68 }),
  );
  genBody.position.y = 0.8;
  genMesh.add(genBody);
  group.add(genMesh);
  interactives.push({
    id: 'facility_power_switch',
    type: 'facility_power',
    label: 'Restore Facility Generator Power',
    mesh: genMesh,
    pos: genPos,
    radius: 3.0,
  });

  const termPos = new THREE.Vector3(facPos.x + 5.2, facPos.y + 1.2, facPos.z + 17.2);
  const termMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.4, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0x0088ff, emissiveIntensity: 1.8 }),
  );
  termMesh.position.copy(termPos);
  group.add(termMesh);
  interactives.push({
    id: 'facility_gate_terminal',
    type: 'facility_gate',
    label: 'Unlock Containment Gate (Requires Power & Keycard)',
    mesh: termMesh,
    pos: termPos,
    radius: 2.8,
  });

  const barrelPositions = [
    new THREE.Vector3(facPos.x - 6, facPos.y, facPos.z + 2),
    new THREE.Vector3(facPos.x + 6, facPos.y, facPos.z + 2),
    new THREE.Vector3(facPos.x, facPos.y, facPos.z - 6),
  ];
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0xb92218, roughness: 0.38, metalness: 0.62 });
  barrelPositions.forEach((bp, idx) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.45, 12), barrelMat);
    barrel.position.set(bp.x, bp.y + 0.72, bp.z);
    barrel.castShadow = true;
    group.add(barrel);
    interactives.push({
      id: `facility_barrel_${idx}`,
      type: 'barrel',
      label: 'Detonate Fuel Barrel (Shoot or Press E)',
      mesh: barrel,
      pos: bp.clone(),
      radius: 2.8,
      collected: false,
    });
  });

  const facilityAlarmLights: THREE.PointLight[] = [];
  for (const ax of [-8, 8]) {
    const al = new THREE.PointLight(0xff3322, 0, 18, 1.5);
    al.position.set(facPos.x + ax, facPos.y + 4.5, facPos.z);
    group.add(al);
    facilityAlarmLights.push(al);
  }
  group.add(facGroup);

  // 6. TRIBAL VILLAGE & 4 ANCIENT RELICS
  const vilPos = new THREE.Vector3(74, groundHeightAt(74, -56), -56);
  const vilGroup = new THREE.Group();
  vilGroup.position.copy(vilPos);
  const thatchMat = new THREE.MeshStandardMaterial({ color: 0x7d6538, roughness: 0.95, metalness: 0.0 });
  for (let h = 0; h < 4; h++) {
    const ang = (h / 4) * Math.PI * 2 + 0.4;
    const hx = Math.cos(ang) * 11;
    const hz = Math.sin(ang) * 11;
    const hut = new THREE.Group();
    hut.position.set(hx, 0, hz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 2.2, 8), plankMat);
    base.position.y = 1.1;
    base.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.4, 8), thatchMat);
    roof.position.y = 3.3;
    roof.castShadow = true;
    hut.add(base, roof);
    vilGroup.add(hut);
    circleColliders.push({ x: vilPos.x + hx, z: vilPos.z + hz, radius: 2.6 });
  }
  group.add(vilGroup);

  const relicLocations = [
    { id: 'relic_1', name: 'Relic of the Sun', x: 74, z: -56 },
    { id: 'relic_2', name: 'Relic of the River', x: 45, z: -92 },
    { id: 'relic_3', name: 'Relic of the Roots', x: 88, z: -108 },
    { id: 'relic_4', name: 'Relic of the Moon', x: 18, z: -96 },
  ];
  const relicMat = new THREE.MeshStandardMaterial({
    color: 0xffd266,
    emissive: 0xffaa22,
    emissiveIntensity: 2.5,
    roughness: 0.18,
    metalness: 0.88,
  });
  relicLocations.forEach((rel) => {
    const ry = groundHeightAt(rel.x, rel.z);
    const pedestal = new THREE.Group();
    pedestal.position.set(rel.x, ry, rel.z);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.1, 8), stoneMat);
    plinth.position.y = 0.55;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), relicMat);
    orb.position.y = 1.6;
    pedestal.add(plinth, orb);
    group.add(pedestal);
    interactives.push({
      id: rel.id,
      type: 'relic',
      label: `Collect ${rel.name}`,
      mesh: orb,
      pos: new THREE.Vector3(rel.x, ry + 1.0, rel.z),
      radius: 2.8,
      itemId: 'ancient_relic',
      quantity: 1,
      collected: false,
    });
  });

  // 7. THE LOST TEMPLE WITH BROKEN PILLARS & STATUES
  const temPos = new THREE.Vector3(18, groundHeightAt(18, -138), -138);
  const temGroup = new THREE.Group();
  temGroup.position.copy(temPos);
  const runeMat = new THREE.MeshStandardMaterial({
    map: textures.stoneRuneGlow,
    normalMap: textures.stoneNormal,
    emissive: 0x22d9b2,
    emissiveIntensity: 1.2,
    roughness: 0.42,
    metalness: 0.25,
  });

  const addTemWall = (wx: number, wz: number, w: number, h: number, d: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    m.position.set(wx, h / 2, wz);
    m.castShadow = true;
    m.receiveShadow = true;
    temGroup.add(m);
    boxColliders.push({
      minX: temPos.x + wx - w / 2,
      maxX: temPos.x + wx + w / 2,
      minZ: temPos.z + wz - d / 2,
      maxZ: temPos.z + wz + d / 2,
    });
  };
  addTemWall(-16, 0, 2, 7.5, 32);
  addTemWall(16, 0, 2, 7.5, 32);
  addTemWall(-10, -16, 12, 7.5, 2);
  addTemWall(10, -16, 12, 7.5, 2);

  // Mossy Temple Statues & Broken Columns
  for (const sx of [-13, 13]) {
    const statueBase = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.2, 2.0), stoneMat);
    statueBase.position.set(sx, 0.6, 12);
    const guardianFig = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 6), stoneMat);
    guardianFig.position.set(sx, 2.8, 12);
    guardianFig.castShadow = true;
    temGroup.add(statueBase, guardianFig);
  }

  const templeDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(8, 6.5, 1.4), runeMat);
  templeDoorMesh.position.set(0, 3.25, -16);
  temGroup.add(templeDoorMesh);
  const templeDoorCollider: BoxCollider = {
    minX: temPos.x - 4,
    maxX: temPos.x + 4,
    minZ: temPos.z - 16.8,
    maxZ: temPos.z - 15.2,
  };
  boxColliders.push(templeDoorCollider);

  const templeWaterMesh = new THREE.Mesh(new THREE.PlaneGeometry(28, 28).rotateX(-Math.PI / 2), waterMat);
  templeWaterMesh.position.set(0, 1.1, -2);
  temGroup.add(templeWaterMesh);

  const templePillarMeshes: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const px = -7 + i * 7;
    const pz = -4;
    const pGroup = new THREE.Group();
    pGroup.position.set(px, 0, pz);
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.8, 1.4), runeMat);
    col.position.y = 1.9;
    col.castShadow = true;
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.8, 4),
      new THREE.MeshStandardMaterial({ color: 0x3ef2c8, emissive: 0x3ef2c8, emissiveIntensity: 2.4 }),
    );
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 4.1, 0.5);
    pGroup.add(col, arrow);
    temGroup.add(pGroup);
    templePillarMeshes.push(pGroup);

    interactives.push({
      id: `temple_pillar_${i}`,
      type: 'temple_pillar',
      label: `Rotate Rune Pillar ${i + 1} (Align North)`,
      mesh: pGroup,
      pos: new THREE.Vector3(temPos.x + px, temPos.y + 1.5, temPos.z + pz),
      radius: 3.0,
      pillarIndex: i,
      pillarState: (i + 1) % 4,
    });
    pGroup.rotation.y = ((i + 1) % 4) * (Math.PI / 2);
  }

  const valvePos = new THREE.Vector3(temPos.x + 11, temPos.y + 1.0, temPos.z + 6);
  const valveMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.12, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xdaa520, roughness: 0.26, metalness: 0.88 }),
  );
  valveMesh.position.copy(valvePos);
  group.add(valveMesh);
  interactives.push({
    id: 'temple_water_valve',
    type: 'temple_water_valve',
    label: 'Lower Temple Floodwater Gate',
    mesh: valveMesh,
    pos: valvePos,
    radius: 3.0,
    activated: false,
  });

  for (let p = 0; p < 2; p++) {
    const plx = p === 0 ? -6 : 6;
    const plz = 6;
    const plMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.22, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x455852, emissive: 0x11332a, emissiveIntensity: 1.0 }),
    );
    plMesh.position.set(plx, 0.12, plz);
    temGroup.add(plMesh);
    interactives.push({
      id: `temple_plate_${p}`,
      type: 'temple_plate',
      label: `Activate Sun/Moon Pressure Plate ${p + 1}`,
      mesh: plMesh,
      pos: new THREE.Vector3(temPos.x + plx, temPos.y + 0.5, temPos.z + plz),
      radius: 2.8,
      plateIndex: p,
      activated: false,
    });
  }
  group.add(temGroup);

  // 8. CAVERN OF THE ANCIENT ONE (Stalactites, Stalagmites, Glowing Fungi & Pillars)
  const cavPos = new THREE.Vector3(-42, groundHeightAt(-42, -158), -158);
  const cavGroup = new THREE.Group();
  cavGroup.position.copy(cavPos);

  const glowRootMat = new THREE.MeshStandardMaterial({
    color: 0x22f0c4,
    emissive: 0x15c89e,
    emissiveIntensity: 2.4,
    roughness: 0.3,
  });

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * 23;
    const pz = Math.sin(a) * 23;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 18, 9), wetRockMat);
    pillar.position.set(px, 9, pz);
    pillar.castShadow = true;
    cavGroup.add(pillar);
    circleColliders.push({ x: cavPos.x + px, z: cavPos.z + pz, radius: 1.9 });

    // Stalagmites & Bioluminescent Fungi clusters
    const stalagmite = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.6, 6), wetRockMat);
    stalagmite.position.set(px * 0.85, 1.8, pz * 0.85);
    const fungi = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), glowRootMat);
    fungi.scale.set(1.4, 0.45, 1.4);
    fungi.position.set(px * 0.8, 0.35, pz * 0.8);
    cavGroup.add(stalagmite, fungi);
  }

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const px = cavPos.x + Math.cos(a) * 14;
    const pz = cavPos.z + Math.sin(a) * 14;
    const py = groundHeightAt(px, pz);
    const pylon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.7, 2.8, 6),
      new THREE.MeshStandardMaterial({ color: 0x2a3b38, emissive: 0x18e0b0, emissiveIntensity: 0.8 }),
    );
    pylon.position.set(px, py + 1.4, pz);
    group.add(pylon);
    interactives.push({
      id: `ancient_pylon_${i}`,
      type: 'ancient_pylon',
      label: `Activate Ancient Seal Pylon ${i + 1}`,
      mesh: pylon,
      pos: new THREE.Vector3(px, py + 1.2, pz),
      radius: 3.2,
      pylonIndex: i,
      activated: false,
    });
  }

  const cavLight = new THREE.PointLight(0x28f0c0, 18, 52, 1.3);
  cavLight.position.set(0, 10, 0);
  cavGroup.add(cavLight);

  const ancientBarrierMesh = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.35, 8, 24), glowRootMat);
  ancientBarrierMesh.position.set(0, 4.5, 0);
  ancientBarrierMesh.rotation.x = Math.PI / 2;
  cavGroup.add(ancientBarrierMesh);
  group.add(cavGroup);

  // 9. SUNRISE RIDGE RESCUE STATION & HELICOPTER
  const resPos = new THREE.Vector3(82, groundHeightAt(82, -158), -158);
  const resGroup = new THREE.Group();
  resGroup.position.copy(resPos);

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.5, 0.6, 16), concreteMat);
  pad.position.y = 0.3;
  pad.receiveShadow = true;
  resGroup.add(pad);

  const hMark = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 4.8, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xf0c430 }),
  );
  hMark.position.y = 0.62;
  resGroup.add(hMark);

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 9, 8), rustSteelMat);
  tower.position.set(-10, 4.5, -5);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), hullMat);
  dish.position.set(-10, 9.2, -5);
  dish.rotation.x = Math.PI / 3;
  resGroup.add(tower, dish);

  const beaconPos = new THREE.Vector3(resPos.x - 8, resPos.y + 1.0, resPos.z - 4);
  const beaconBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.6, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xd09222, emissive: 0x33ff99, emissiveIntensity: 1.6 }),
  );
  beaconBox.position.copy(beaconPos);
  group.add(beaconBox);
  interactives.push({
    id: 'rescue_station_beacon',
    type: 'rescue_beacon',
    label: 'Transmit Extraction Signal & Board Helicopter',
    mesh: beaconBox,
    pos: beaconPos,
    radius: 3.4,
  });

  const helicopterGroup = new THREE.Group();
  helicopterGroup.position.set(0, 28, 0);
  const heliBody = new THREE.Mesh(new THREE.CapsuleGeometry(1.4, 3.8, 8, 12), hullMat);
  heliBody.rotation.x = Math.PI / 2;
  const heliGlass = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 10), glassMat);
  heliGlass.position.z = 1.6;
  const heliTail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 4.2), hullMat);
  heliTail.position.set(0, 0.4, -3.5);
  const rotor = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.08, 0.4), darkMetalMat);
  rotor.position.set(0, 1.8, 0);
  rotor.name = 'mainRotor';
  helicopterGroup.add(heliBody, heliGlass, heliTail, rotor);
  resGroup.add(helicopterGroup);
  group.add(resGroup);

  // 10. SUPPLIES, WEAPON CRATES & LORE LOGS
  const addPickup = (
    id: string,
    label: string,
    x: number,
    z: number,
    itemId: string,
    quantity: number,
    colorHex: number,
    shape: 'box' | 'sphere' | 'cylinder' = 'box',
  ) => {
    const y = groundHeightAt(x, z);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.4,
      roughness: 0.42,
      metalness: 0.25,
    });
    let geo: THREE.BufferGeometry;
    if (shape === 'sphere') geo = new THREE.SphereGeometry(0.3, 10, 10);
    else if (shape === 'cylinder') geo = new THREE.CylinderGeometry(0.22, 0.22, 0.55, 8);
    else geo = new THREE.BoxGeometry(0.55, 0.38, 0.45);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.3, z);
    mesh.castShadow = true;
    group.add(mesh);
    interactives.push({
      id,
      type: 'pickup',
      label,
      mesh,
      pos: new THREE.Vector3(x, y + 0.3, z),
      radius: 2.5,
      itemId,
      quantity,
      collected: false,
    });
  };

  addPickup('crash_medkit', 'Collect First-Aid Kit', -5.5, 4.2, 'medkit', 1, 0xe63946, 'box');
  addPickup('crash_supplies_1', 'Collect Emergency Rations & Cloth', 6.2, -1.5, 'ration', 2, 0xd4a373, 'box');
  addPickup('crash_cloth', 'Collect Torn Cloth & Resin', -3.5, -8.5, 'cloth', 3, 0xcbd5e1, 'box');
  addPickup('crash_wood_1', 'Collect Hardwood & Flint', 9.0, 6.0, 'wood', 4, 0x8b5a2b, 'cylinder');

  const resourceNodes = [
    { x: 14, z: -15, item: 'wood', qty: 4, label: 'Gather Hardwood', col: 0x8b5a2b },
    { x: 19, z: -22, item: 'stone', qty: 4, label: 'Gather Sharp Flint', col: 0x7a8288 },
    { x: 29, z: -26, item: 'berries', qty: 3, label: 'Forage Wild Berries', col: 0xbe185d },
    { x: 10, z: -28, item: 'herb', qty: 3, label: 'Harvest Medicinal Herbs', col: 0x22c55e },
    { x: 32, z: -34, item: 'vine', qty: 4, label: 'Cut Jungle Vines', col: 0x4d7c0f },
    { x: -18, z: -30, item: 'wood', qty: 4, label: 'Gather Hardwood', col: 0x8b5a2b },
    { x: -30, z: -48, item: 'scrap_metal', qty: 3, label: 'Salvage Scrap Metal', col: 0x94a3b8 },
    { x: -46, z: -50, item: 'pistol_ammo', qty: 12, label: 'Collect 9mm Ammo', col: 0xf59e0b },
    { x: -58, z: -48, item: 'facility_keycard', qty: 1, label: 'Take Security Keycard', col: 0x38bdf8 },
    { x: -64, z: -60, item: 'shotgun_ammo', qty: 8, label: 'Collect 12-Gauge Shells', col: 0xef4444 },
    { x: 48, z: -64, item: 'arrows', qty: 8, label: 'Collect Quiver of Arrows', col: 0xd97706 },
    { x: 68, z: -50, item: 'herb', qty: 4, label: 'Harvest Tribal Herbs', col: 0x22c55e },
    { x: 64, z: -85, item: 'resin', qty: 3, label: 'Collect Pine Resin', col: 0xeab308 },
    { x: 26, z: -120, item: 'rifle_ammo', qty: 15, label: 'Collect Rifle Cartridges', col: 0xf97316 },
    { x: 12, z: -135, item: 'medkit', qty: 2, label: 'Collect Expedition Medkits', col: 0xe63946 },
    { x: -24, z: -145, item: 'rifle_ammo', qty: 20, label: 'Collect Marksman Ammo', col: 0xf97316 },
  ];
  resourceNodes.forEach((n, idx) => {
    addPickup(`res_${idx}`, n.label, n.x, n.z, n.item, n.qty, n.col, n.item === 'berries' ? 'sphere' : 'box');
  });

  const weaponCrates = [
    { id: 'wc_knife', label: 'Take Tactical Hunting Knife', x: -51, z: -52, weaponId: 'hunting_knife' },
    { id: 'wc_pistol', label: 'Take 9mm Expedition Pistol', x: -62, z: -52, weaponId: 'pistol' },
    { id: 'wc_shotgun', label: 'Take 12-Gauge Pump Shotgun', x: -58, z: -65, weaponId: 'shotgun' },
    { id: 'wc_rifle', label: 'Take Tactical Marksman Rifle', x: 18, z: -150, weaponId: 'rifle' },
  ];
  weaponCrates.forEach((wc) => {
    const wy = groundHeightAt(wc.x, wc.z);
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.52, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x2d4a36, roughness: 0.42, metalness: 0.48 }),
    );
    crate.position.set(wc.x, wy + 0.28, wc.z);
    crate.castShadow = true;
    group.add(crate);
    interactives.push({
      id: wc.id,
      type: 'weapon_crate',
      label: wc.label,
      mesh: crate,
      pos: new THREE.Vector3(wc.x, wy + 0.3, wc.z),
      radius: 2.8,
      weaponId: wc.weaponId,
      collected: false,
    });
  });

  const loreSpots = [
    { id: 'lore_1', loreId: 'log_pilot', label: 'Inspect Cockpit Black Box', x: 2.2, z: 1.8 },
    { id: 'lore_2', loreId: 'log_camp_notes', label: 'Read Survivor Torn Journal', x: 21, z: -28 },
    { id: 'lore_3', loreId: 'log_dr_rao_1', label: 'Play Dr. Rao Lab Recording', x: -50, z: -58 },
    { id: 'lore_4', loreId: 'log_dr_rao_2', label: 'Read Evacuation Order', x: -64, z: -62 },
    { id: 'lore_5', loreId: 'log_tribal_1', label: 'Translate Tribal Stone Tablet', x: 74, z: -50 },
    { id: 'lore_6', loreId: 'log_temple_mural', label: 'Examine Temple Sanctum Mural', x: 18, z: -146 },
    { id: 'lore_7', loreId: 'log_rescue_beacon', label: 'Read Rescue Station Log', x: 76, z: -154 },
  ];
  loreSpots.forEach((ls) => {
    const ly = groundHeightAt(ls.x, ls.z);
    const tablet = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.55, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 2.0 }),
    );
    tablet.position.set(ls.x, ly + 0.5, ls.z);
    group.add(tablet);
    interactives.push({
      id: ls.id,
      type: 'lore',
      label: ls.label,
      mesh: tablet,
      pos: new THREE.Vector3(ls.x, ly + 0.5, ls.z),
      radius: 2.8,
      loreId: ls.loreId,
      collected: false,
    });
  });

  // 11. MULTI-SPECIES JUNGLE TREES, BUTTRESS ROOTS, HANGING VINES & SUBSURFACE FOLIAGE SHADER
  const densityMult =
    foliageDensity === 'LOW' ? 0.55 : foliageDensity === 'MEDIUM' ? 0.85 : foliageDensity === 'HIGH' ? 1.15 : 1.5;

  const isZoneClear = (x: number, z: number) => {
    if (Math.hypot(x, z) < 16) return false;
    if (Math.hypot(x + 58, z + 55) < 25) return false;
    if (Math.hypot(x - 18, z + 138) < 25) return false;
    if (Math.hypot(x + 42, z + 158) < 30) return false;
    if (Math.hypot(x - 82, z + 158) < 20) return false;
    if (Math.hypot(x - 24, z + 30) < 12) return false;
    if (Math.hypot(x - 74, z + 56) < 17) return false;
    const riverZ = -44 + Math.sin(x * 0.04) * 7;
    if (Math.abs(z - riverZ) < 11) return false;
    return true;
  };

  // Foliage Subsurface Scattering + Wind Sway Shader
  const canopyMat = new THREE.MeshStandardMaterial({
    map: textures.foliage,
    normalMap: textures.leafNormal,
    roughness: 0.72,
    metalness: 0.02,
  });
  canopyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.vertexShader = 'uniform float uTime;\nuniform float uWindStrength;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 wPos = instanceMatrix * vec4(position, 1.0);
      float sway = sin(uTime * 1.8 + wPos.x * 0.35 + wPos.z * 0.25) * 0.22 * uWindStrength;
      transformed.x += sway * max(0.0, (position.y - 5.0) * 0.25);
      transformed.z += cos(uTime * 1.4 + wPos.z * 0.3) * 0.14 * uWindStrength * max(0.0, (position.y - 5.0) * 0.25);
      `,
    );
    shader.fragmentShader = 'uniform float uWetness;\nuniform vec3 uSunDir;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.28, uWetness * 0.65);
      `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      // Subtle translucent subsurface leaf glow when facing sunlight
      float sss = pow(max(0.0, dot(normalize(vNormal), -uSunDir)), 2.0) * 0.24;
      gl_FragColor.rgb += vec3(0.16, 0.28, 0.06) * sss;
      #include <dithering_fragment>
      `,
    );
  };

  // Species A: Ancient Banyan / Kapok Trees with Buttress Roots & Multi-Tier Crown
  const treeCount = Math.round(520 * densityMult);
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.72, 8.2, 8);
  trunkGeo.translate(0, 4.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughness: 0.9,
    metalness: 0.02,
  });
  const canopyGeo = new THREE.DodecahedronGeometry(3.4, 1);
  canopyGeo.scale(1.32, 0.68, 1.32);
  canopyGeo.translate(0, 8.4, 0);

  const trunkInstances = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInstances = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  trunkInstances.castShadow = true;
  trunkInstances.receiveShadow = true;
  canopyInstances.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let placed = 0;
  let attempts = 0;

  while (placed < treeCount && attempts < treeCount * 6) {
    attempts++;
    const seed = attempts * 1.371;
    const rx = (Math.sin(seed * 12.9898) * 43758.5453) % 1;
    const rz = (Math.sin(seed * 78.233) * 43758.5453) % 1;
    const x = (Math.abs(rx) * 2 - 1) * 195;
    const z = (Math.abs(rz) * 2 - 1) * 195;
    if (!isZoneClear(x, z)) continue;

    const y = groundHeightAt(x, z);
    const sc = 0.85 + Math.abs(Math.sin(seed * 3.1)) * 0.65;
    dummy.position.set(x, y - 0.25, z);
    dummy.rotation.set(0, seed % (Math.PI * 2), 0);
    dummy.scale.set(sc, sc * (0.9 + Math.abs(Math.cos(seed)) * 0.4), sc);
    dummy.updateMatrix();

    trunkInstances.setMatrixAt(placed, dummy.matrix);
    canopyInstances.setMatrixAt(placed, dummy.matrix);

    const tint = 0.72 + Math.abs(Math.sin(seed * 9.7)) * 0.42;
    color.setRGB(tint * 0.88, tint * 1.06, tint * 0.82);
    canopyInstances.setColorAt(placed, color);

    circleColliders.push({ x, z, radius: 0.7 * sc });
    placed++;
  }
  trunkInstances.count = placed;
  canopyInstances.count = placed;
  trunkInstances.instanceMatrix.needsUpdate = true;
  canopyInstances.instanceMatrix.needsUpdate = true;
  if (canopyInstances.instanceColor) canopyInstances.instanceColor.needsUpdate = true;
  trunkInstances.computeBoundingSphere();
  canopyInstances.computeBoundingSphere();
  group.add(trunkInstances, canopyInstances);
  disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);

  // Species B: Tropical Palms along riverbanks & forest edges
  const palmCount = Math.round(130 * densityMult);
  const palmTrunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 7.0, 6);
  palmTrunkGeo.translate(0, 3.5, 0);
  const palmFrondGeo = new THREE.ConeGeometry(2.8, 1.4, 6);
  palmFrondGeo.rotateX(Math.PI);
  palmFrondGeo.translate(0, 7.0, 0);
  const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, palmCount);
  const palmCrowns = new THREE.InstancedMesh(palmFrondGeo, canopyMat, palmCount);
  let pPlaced = 0;
  for (let i = 0; i < palmCount * 3 && pPlaced < palmCount; i++) {
    const x = Math.sin(i * 53.7) * 185;
    const z = Math.cos(i * 41.3) * 185;
    if (!isZoneClear(x, z)) continue;
    const y = groundHeightAt(x, z);
    const sc = 0.85 + (i % 5) * 0.12;
    dummy.position.set(x, y - 0.15, z);
    dummy.rotation.set((Math.random() - 0.5) * 0.12, i * 1.2, (Math.random() - 0.5) * 0.12);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    palmTrunks.setMatrixAt(pPlaced, dummy.matrix);
    palmCrowns.setMatrixAt(pPlaced, dummy.matrix);
    pPlaced++;
  }
  palmTrunks.count = pPlaced;
  palmCrowns.count = pPlaced;
  palmTrunks.instanceMatrix.needsUpdate = true;
  palmCrowns.instanceMatrix.needsUpdate = true;
  palmTrunks.computeBoundingSphere();
  palmCrowns.computeBoundingSphere();
  group.add(palmTrunks, palmCrowns);

  // INTERACTIVE LEAFY FERNS & GRASS BLADES (Bend away from Aarav's feet + Wind Gusts!)
  const fernCount = Math.round(1150 * densityMult);
  const fernGeo = new THREE.PlaneGeometry(1.15, 1.2, 1, 3);
  fernGeo.translate(0, 0.6, 0);
  const fernMat = new THREE.MeshStandardMaterial({
    map: textures.leafCutout,
    normalMap: textures.leafNormal,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.62,
    metalness: 0.02,
  });
  fernMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uPlayerPos = uniforms.uPlayerPos;
    shader.vertexShader =
      'uniform float uTime;\nuniform float uWindStrength;\nuniform vec3 uPlayerPos;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float hFactor = clamp(position.y, 0.0, 1.2);
      float gust = sin(uTime * 2.4 + instWorld.x * 0.5 + instWorld.z * 0.4) * 0.18 * uWindStrength;
      transformed.x += gust * hFactor;
      // Bend grass & ferns away when Aarav walks through
      vec2 toPlant = instWorld.xz - uPlayerPos.xz;
      float pDist = length(toPlant);
      if (pDist < 2.2 && pDist > 0.01) {
        float push = (1.0 - pDist / 2.2) * 0.85 * hFactor;
        vec2 pushDir = normalize(toPlant);
        transformed.x += pushDir.x * push;
        transformed.z += pushDir.y * push;
        transformed.y -= push * 0.25;
      }
      `,
    );
  };

  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
  let fPlaced = 0;
  for (let i = 0; i < fernCount * 2 && fPlaced < fernCount; i++) {
    const x = (Math.sin(i * 45.1) * 0.5 + 0.5 * Math.cos(i * 19.3)) * 185;
    const z = (Math.cos(i * 33.7) * 0.5 + 0.5 * Math.sin(i * 27.9)) * 185;
    const y = groundHeightAt(x, z);
    if (y < -0.5) continue;
    const s = 0.75 + ((i * 7) % 10) * 0.085;
    dummy.position.set(x, y - 0.04, z);
    dummy.rotation.set(0.28, i * 1.1, 0);
    dummy.scale.set(s, s * 0.85, s);
    dummy.updateMatrix();
    fernInst.setMatrixAt(fPlaced, dummy.matrix);
    color.setRGB(0.75 + (i % 5) * 0.06, 0.98, 0.7);
    fernInst.setColorAt(fPlaced, color);
    fPlaced++;
  }
  fernInst.count = fPlaced;
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  fernInst.computeBoundingSphere();
  group.add(fernInst);
  disposables.push(fernGeo, fernMat);

  // Instanced Mossy Boulders
  const rockCount = 130;
  const rockGeo = new THREE.DodecahedronGeometry(1.2, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.stoneRuins,
    normalMap: textures.stoneNormal,
    roughness: 0.86,
    metalness: 0.06,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  let rPlaced = 0;
  for (let i = 0; i < rockCount * 2 && rPlaced < rockCount; i++) {
    const x = Math.sin(i * 91.7) * 180;
    const z = Math.cos(i * 63.3) * 180;
    if (!isZoneClear(x, z)) continue;
    const y = groundHeightAt(x, z);
    const s = 0.8 + (i % 6) * 0.35;
    dummy.position.set(x, y + s * 0.32, z);
    dummy.rotation.set(i * 0.4, i * 0.9, i * 0.2);
    dummy.scale.set(s * 1.2, s * 0.82, s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rPlaced, dummy.matrix);
    circleColliders.push({ x, z, radius: s * 1.05 });
    rPlaced++;
  }
  rockInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // 12. VOLUMETRIC GOD-RAYS (SUN SHAFTS THROUGH CANOPY) & DRIFTING GROUND MIST
  const godRaysGroup = new THREE.Group();
  const rayGeo = new THREE.ConeGeometry(4.5, 26, 12, 1, true);
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
    transparent: true,
    opacity: 0.045,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 12; i++) {
    const shaft = new THREE.Mesh(rayGeo, rayMat);
    const ang = (i / 12) * Math.PI * 2;
    const dist = 12 + (i % 3) * 14;
    shaft.position.set(Math.cos(ang) * dist, 11, Math.sin(ang) * dist);
    shaft.rotation.z = -0.32;
    shaft.rotation.x = 0.22;
    godRaysGroup.add(shaft);
  }
  group.add(godRaysGroup);

  const groundMistMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 110).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x9eb8b4,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    }),
  );
  groundMistMesh.position.y = 0.7;
  group.add(groundMistMesh);

  // 13. BIRDS, FIREFLIES, RAIN, WRECKAGE FLAMES, & DRIFTING FALLING LEAVES
  const birdsGroup = new THREE.Group();
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x201c1a, roughness: 0.7 });
  for (let b = 0; b < 16; b++) {
    const bird = new THREE.Group();
    const wing1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.18), birdMat);
    wing1.position.x = -0.22;
    const wing2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.18), birdMat);
    wing2.position.x = 0.22;
    bird.add(wing1, wing2);
    const ang = (b / 16) * Math.PI * 2;
    bird.position.set(Math.cos(ang) * 45, 22 + (b % 4) * 3, Math.sin(ang) * 45 - 40);
    birdsGroup.add(bird);
  }
  group.add(birdsGroup);

  const ffCount = 300;
  const ffPos = new Float32Array(ffCount * 3);
  for (let i = 0; i < ffCount; i++) {
    ffPos[i * 3] = (Math.random() - 0.5) * 260;
    ffPos[i * 3 + 1] = 1.5 + Math.random() * 5;
    ffPos[i * 3 + 2] = (Math.random() - 0.5) * 260;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({ color: 0xc2ff66, size: 0.24, transparent: true, opacity: 0.78 });
  const firefliesPoints = new THREE.Points(ffGeo, ffMat);
  group.add(firefliesPoints);

  const rainCount = foliageDensity === 'LOW' ? 700 : 2000;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 58;
    rainPos[i * 3 + 1] = Math.random() * 28;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 58;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0xb6dcf8, size: 0.15, transparent: true, opacity: 0.52 });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  group.add(rainPoints);

  // Drifting jungle leaves
  const leafPCount = 160;
  const leafPPos = new Float32Array(leafPCount * 3);
  for (let i = 0; i < leafPCount; i++) {
    leafPPos[i * 3] = (Math.random() - 0.5) * 48;
    leafPPos[i * 3 + 1] = 1 + Math.random() * 14;
    leafPPos[i * 3 + 2] = (Math.random() - 0.5) * 48;
  }
  const leafPGeo = new THREE.BufferGeometry();
  leafPGeo.setAttribute('position', new THREE.BufferAttribute(leafPPos, 3));
  const leafPMat = new THREE.PointsMaterial({ color: 0x6ea644, size: 0.18, transparent: true, opacity: 0.7 });
  const fallingLeavesPoints = new THREE.Points(leafPGeo, leafPMat);
  group.add(fallingLeavesPoints);

  const flameCount = 80;
  const flamePos = new Float32Array(flameCount * 3);
  for (let i = 0; i < flameCount; i++) {
    flamePos[i * 3] = -2.8 + (Math.random() - 0.5) * 1.4;
    flamePos[i * 3 + 1] = groundHeightAt(-2.8, -2.5) + Math.random() * 2.5;
    flamePos[i * 3 + 2] = -2.5 + (Math.random() - 0.5) * 1.4;
  }
  const flameGeo = new THREE.BufferGeometry();
  flameGeo.setAttribute('position', new THREE.BufferAttribute(flamePos, 3));
  const flameMat = new THREE.PointsMaterial({ color: 0xff8822, size: 0.28, transparent: true, opacity: 0.88 });
  const flameParticles = new THREE.Points(flameGeo, flameMat);
  group.add(flameParticles);

  return {
    group,
    circleColliders,
    boxColliders,
    interactives,
    uniforms,
    waterMesh,
    waterfallMesh,
    godRaysGroup,
    groundMistMesh,
    crashFireLight,
    facilityGateMesh,
    facilityGateCollider,
    facilityAlarmLights,
    templeDoorMesh,
    templeDoorCollider,
    templeWaterMesh,
    templePillarMeshes,
    ancientBarrierMesh,
    helicopterGroup,
    birdsGroup,
    firefliesPoints,
    rainPoints,
    flameParticles,
    fallingLeavesPoints,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
