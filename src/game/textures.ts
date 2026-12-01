import * as THREE from 'three';

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Converts a grayscale height canvas into a true Tangent-Space Normal Map
function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nCanvas, nCtx] = createCanvas(w);
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);
  return nCanvas;
}

export interface ProceduralTextureSet {
  jungleGround: THREE.CanvasTexture;
  jungleGroundNormal: THREE.CanvasTexture;
  jungleGroundRoughness: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  leafCutout: THREE.CanvasTexture;
  leafNormal: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  stoneRuins: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  stoneRuneGlow: THREE.CanvasTexture;
  metalHull: THREE.CanvasTexture;
  metalNormal: THREE.CanvasTexture;
  concreteLab: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  skinAlbedo: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  fabricAlbedo: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  monsterSkin: THREE.CanvasTexture;
  monsterNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  footprint: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const textures: THREE.Texture[] = [];

  const registerColor = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    textures.push(tex);
    return tex;
  };

  const registerData = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    textures.push(tex);
    return tex;
  };

  // 1. ULTRA-DETAILED JUNGLE GROUND (Loam, Moss, Pebbles, Fallen Leaves, Wet Puddles)
  const [gCanvas, gCtx] = createCanvas(1024);
  const [ghCanvas, ghCtx] = createCanvas(512);
  const [grCanvas, grCtx] = createCanvas(512);

  gCtx.fillStyle = '#242e1b';
  gCtx.fillRect(0, 0, 1024, 1024);
  ghCtx.fillStyle = '#808080';
  ghCtx.fillRect(0, 0, 512, 512);
  grCtx.fillStyle = '#e0e0e0'; // High roughness default
  grCtx.fillRect(0, 0, 512, 512);

  // Organic soil patches & moss beds
  for (let i = 0; i < 6500; i++) {
    const x = hash2D(i, 1) * 1024;
    const y = hash2D(i, 2) * 1024;
    const r = 2 + hash2D(i, 3) * 11;
    const pick = hash2D(i, 4);
    if (pick < 0.36) gCtx.fillStyle = 'rgba(28, 46, 20, 0.45)';
    else if (pick < 0.68) gCtx.fillStyle = 'rgba(56, 40, 24, 0.42)';
    else if (pick < 0.88) gCtx.fillStyle = 'rgba(72, 84, 34, 0.34)';
    else gCtx.fillStyle = 'rgba(92, 62, 32, 0.35)'; // Fallen dry leaves
    gCtx.beginPath();
    gCtx.ellipse(x, y, r, r * (0.5 + hash2D(i, 5) * 0.5), hash2D(i, 6) * Math.PI, 0, Math.PI * 2);
    gCtx.fill();

    const hVal = Math.floor(100 + hash2D(i, 7) * 90);
    ghCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    ghCtx.beginPath();
    ghCtx.arc(x * 0.5, y * 0.5, r * 0.5, 0, Math.PI * 2);
    ghCtx.fill();
  }

  // Wet muddy puddles (smooth specular roughness = dark in roughnessMap)
  for (let p = 0; p < 18; p++) {
    const px = hash2D(p, 91) * 512;
    const py = hash2D(p, 92) * 512;
    const pr = 14 + hash2D(p, 93) * 26;
    const grad = grCtx.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(0, '#1e1e1e');
    grad.addColorStop(0.75, '#444444');
    grad.addColorStop(1, 'rgba(224,224,224,0)');
    grCtx.fillStyle = grad;
    grCtx.beginPath();
    grCtx.arc(px, py, pr, 0, Math.PI * 2);
    grCtx.fill();

    gCtx.fillStyle = 'rgba(24, 22, 18, 0.48)';
    gCtx.beginPath();
    gCtx.arc(px * 2, py * 2, pr * 1.85, 0, Math.PI * 2);
    gCtx.fill();
  }

  // Small pebbles & twigs
  for (let i = 0; i < 400; i++) {
    const px = hash2D(i, 101) * 1024;
    const py = hash2D(i, 102) * 1024;
    gCtx.fillStyle = hash2D(i, 103) > 0.5 ? '#5b5f59' : '#3d3328';
    gCtx.beginPath();
    gCtx.arc(px, py, 1.5 + hash2D(i, 104) * 3.5, 0, Math.PI * 2);
    gCtx.fill();
  }

  const jungleGround = registerColor(gCanvas, 34, 34);
  const jungleGroundNormal = registerData(heightCanvasToNormalCanvas(ghCanvas, 3.2), 34, 34);
  const jungleGroundRoughness = registerData(grCanvas, 34, 34);

  // 2. DEEP-CRACKED TREE BARK + MOSS + FUNGI + TANGENT NORMAL
  const [bCanvas, bCtx] = createCanvas(512);
  const [bhCanvas, bhCtx] = createCanvas(512);
  bCtx.fillStyle = '#36271a';
  bCtx.fillRect(0, 0, 512, 512);
  bhCtx.fillStyle = '#888888';
  bhCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 420; i++) {
    const x = hash2D(i, 21) * 512;
    const w = 2 + hash2D(i, 22) * 8;
    const dark = hash2D(i, 23) > 0.45;
    bCtx.fillStyle = dark ? 'rgba(20, 14, 9, 0.7)' : 'rgba(78, 60, 40, 0.45)';
    bCtx.fillRect(x, 0, w, 512);

    bhCtx.fillStyle = dark ? '#2a2a2a' : '#d2d2d2';
    bhCtx.fillRect(x, 0, w * 0.8, 512);
  }
  // Bark moss & lichen patches
  for (let i = 0; i < 180; i++) {
    const x = hash2D(i, 24) * 512;
    const y = hash2D(i, 25) * 512;
    bCtx.fillStyle = hash2D(i, 26) > 0.25 ? 'rgba(42, 74, 30, 0.45)' : 'rgba(130, 140, 105, 0.32)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, 5 + hash2D(i, 27) * 12, 12 + hash2D(i, 28) * 20, 0, 0, Math.PI * 2);
    bCtx.fill();
  }
  const bark = registerColor(bCanvas, 2, 4);
  const barkNormal = registerData(heightCanvasToNormalCanvas(bhCanvas, 3.8), 2, 4);

  // 3. DETAILED LEAF BLADE WITH VEINS & SERRATED ALPHA CUTOUT
  const [lCanvas, lCtx] = createCanvas(256);
  const [lhCanvas, lhCtx] = createCanvas(256);
  lCtx.clearRect(0, 0, 256, 256);
  lhCtx.fillStyle = '#808080';
  lhCtx.fillRect(0, 0, 256, 256);

  // Leaf silhouette
  lCtx.save();
  lCtx.beginPath();
  lCtx.moveTo(128, 10);
  lCtx.bezierCurveTo(215, 68, 228, 175, 128, 246);
  lCtx.bezierCurveTo(28, 175, 41, 68, 128, 10);
  lCtx.closePath();
  const lGrad = lCtx.createLinearGradient(0, 10, 0, 246);
  lGrad.addColorStop(0, '#3e7d32');
  lGrad.addColorStop(0.5, '#2b5e24');
  lGrad.addColorStop(1, '#1b4018');
  lCtx.fillStyle = lGrad;
  lCtx.fill();

  // Midrib & lateral veins
  lCtx.strokeStyle = '#5da346';
  lCtx.lineWidth = 4;
  lCtx.beginPath();
  lCtx.moveTo(128, 14);
  lCtx.lineTo(128, 242);
  lCtx.stroke();

  lhCtx.strokeStyle = '#ffffff';
  lhCtx.lineWidth = 5;
  lhCtx.beginPath();
  lhCtx.moveTo(128, 14);
  lhCtx.lineTo(128, 242);
  lhCtx.stroke();

  lCtx.lineWidth = 2;
  lhCtx.lineWidth = 2.5;
  for (let v = 38; v <= 210; v += 24) {
    const spread = Math.sin(((v - 10) / 236) * Math.PI) * 76;
    lCtx.beginPath();
    lCtx.moveTo(128, v);
    lCtx.quadraticCurveTo(128 - spread * 0.5, v - 10, 128 - spread, v - 22);
    lCtx.moveTo(128, v);
    lCtx.quadraticCurveTo(128 + spread * 0.5, v - 10, 128 + spread, v - 22);
    lCtx.stroke();

    lhCtx.beginPath();
    lhCtx.moveTo(128, v);
    lhCtx.quadraticCurveTo(128 - spread * 0.5, v - 10, 128 - spread, v - 22);
    lhCtx.moveTo(128, v);
    lhCtx.quadraticCurveTo(128 + spread * 0.5, v - 10, 128 + spread, v - 22);
    lhCtx.stroke();
  }
  lCtx.restore();

  const leafCutout = registerColor(lCanvas, 1, 1);
  leafCutout.wrapS = THREE.ClampToEdgeWrapping;
  leafCutout.wrapT = THREE.ClampToEdgeWrapping;
  const leafNormal = registerData(heightCanvasToNormalCanvas(lhCanvas, 2.2), 1, 1);

  // Canopy leaf cluster texture
  const [fCanvas, fCtx] = createCanvas(512);
  fCtx.fillStyle = '#1b3d1d';
  fCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1600; i++) {
    const x = hash2D(i, 31) * 512;
    const y = hash2D(i, 32) * 512;
    const rad = 5 + hash2D(i, 33) * 12;
    const pick = hash2D(i, 34);
    fCtx.fillStyle =
      pick > 0.65 ? 'rgba(54, 114, 44, 0.65)' : pick > 0.3 ? 'rgba(30, 74, 30, 0.68)' : 'rgba(16, 42, 18, 0.72)';
    fCtx.beginPath();
    fCtx.ellipse(x, y, rad, rad * 0.48, hash2D(i, 35) * Math.PI, 0, Math.PI * 2);
    fCtx.fill();
  }
  const foliage = registerColor(fCanvas, 2, 2);

  // 4. ANCIENT WEATHERED STONE RUINS + NORMAL MAP
  const [sCanvas, sCtx] = createCanvas(512);
  const [shCanvas, shCtx] = createCanvas(512);
  sCtx.fillStyle = '#4e524a';
  sCtx.fillRect(0, 0, 512, 512);
  shCtx.fillStyle = '#909090';
  shCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const offset = (row % 2) * 48;
    for (let col = -1; col < 6; col++) {
      const x = col * 96 + offset;
      const shade = 64 + Math.floor(hash2D(row, col) * 28);
      sCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade - 5})`;
      sCtx.fillRect(x + 2, y + 2, 92, 60);
      sCtx.strokeStyle = 'rgba(18, 22, 16, 0.75)';
      sCtx.lineWidth = 4;
      sCtx.strokeRect(x + 1, y + 1, 94, 62);

      shCtx.fillStyle = `rgb(${150 + Math.floor(hash2D(row, col) * 55)},150,150)`;
      shCtx.fillRect(x + 3, y + 3, 90, 58);
      shCtx.strokeStyle = '#222';
      shCtx.lineWidth = 4;
      shCtx.strokeRect(x + 1, y + 1, 94, 62);
    }
  }
  for (let i = 0; i < 320; i++) {
    sCtx.fillStyle = 'rgba(42, 68, 30, 0.36)';
    sCtx.beginPath();
    sCtx.arc(hash2D(i, 41) * 512, hash2D(i, 42) * 512, 4 + hash2D(i, 43) * 14, 0, Math.PI * 2);
    sCtx.fill();
  }
  const stoneRuins = registerColor(sCanvas, 3, 3);
  const stoneNormal = registerData(heightCanvasToNormalCanvas(shCanvas, 3.0), 3, 3);

  // 5. ANCIENT CARVED RUNE STONE
  const [rCanvas, rCtx] = createCanvas(256);
  rCtx.fillStyle = '#252a27';
  rCtx.fillRect(0, 0, 256, 256);
  rCtx.strokeStyle = '#3ef2c8';
  rCtx.lineWidth = 6;
  rCtx.strokeRect(24, 24, 208, 208);
  rCtx.beginPath();
  rCtx.arc(128, 128, 64, 0, Math.PI * 2);
  rCtx.moveTo(128, 40);
  rCtx.lineTo(128, 216);
  rCtx.moveTo(40, 128);
  rCtx.lineTo(216, 128);
  rCtx.stroke();
  const stoneRuneGlow = registerColor(rCanvas, 1, 1);

  // 6. AIRCRAFT METAL HULL + RIVET NORMAL MAP
  const [mCanvas, mCtx] = createCanvas(256);
  const [mhCanvas, mhCtx] = createCanvas(256);
  mCtx.fillStyle = '#9aa3ab';
  mCtx.fillRect(0, 0, 256, 256);
  mhCtx.fillStyle = '#909090';
  mhCtx.fillRect(0, 0, 256, 256);
  mCtx.strokeStyle = '#525d68';
  mCtx.lineWidth = 2;
  mCtx.strokeRect(8, 8, 240, 116);
  mCtx.strokeRect(8, 132, 240, 116);
  mhCtx.strokeStyle = '#353535';
  mhCtx.lineWidth = 3;
  mhCtx.strokeRect(8, 8, 240, 116);
  mhCtx.strokeRect(8, 132, 240, 116);
  mCtx.fillStyle = '#b93822';
  mCtx.fillRect(0, 108, 256, 36);
  for (let i = 0; i < 65; i++) {
    mCtx.fillStyle = 'rgba(20, 18, 16, 0.25)';
    mCtx.beginPath();
    mCtx.arc(hash2D(i, 51) * 256, hash2D(i, 52) * 256, 4 + hash2D(i, 53) * 18, 0, Math.PI * 2);
    mCtx.fill();
  }
  const metalHull = registerColor(mCanvas, 2, 2);
  const metalNormal = registerData(heightCanvasToNormalCanvas(mhCanvas, 2.2), 2, 2);

  // 7. LAB CONCRETE
  const [cCanvas, cCtx] = createCanvas(256);
  cCtx.fillStyle = '#686e6c';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 800; i++) {
    cCtx.fillStyle = hash2D(i, 61) > 0.5 ? 'rgba(35,40,36,0.22)' : 'rgba(130,136,128,0.18)';
    cCtx.fillRect(hash2D(i, 62) * 256, hash2D(i, 63) * 256, 5, 5);
  }
  cCtx.fillStyle = '#c89b1e';
  cCtx.fillRect(0, 218, 256, 22);
  cCtx.fillStyle = '#1d1d1b';
  for (let x = -32; x < 288; x += 32) {
    cCtx.beginPath();
    cCtx.moveTo(x, 218);
    cCtx.lineTo(x + 16, 218);
    cCtx.lineTo(x + 4, 240);
    cCtx.lineTo(x - 12, 240);
    cCtx.closePath();
    cCtx.fill();
  }
  const concreteLab = registerColor(cCanvas, 2, 2);

  // 8. WATER RIPPLE NORMAL MAP
  const [whCanvas, whCtx] = createCanvas(512);
  whCtx.fillStyle = '#808080';
  whCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 360; i++) {
    const x = hash2D(i, 71) * 512;
    const y = hash2D(i, 72) * 512;
    const rx = 12 + hash2D(i, 73) * 28;
    whCtx.strokeStyle = i % 2 === 0 ? 'rgba(215, 215, 215, 0.35)' : 'rgba(55, 55, 55, 0.35)';
    whCtx.lineWidth = 3;
    whCtx.beginPath();
    whCtx.ellipse(x, y, rx, rx * 0.4, 0, 0, Math.PI * 2);
    whCtx.stroke();
  }
  const waterNormal = registerData(heightCanvasToNormalCanvas(whCanvas, 2.0), 10, 18);

  // 9. REALISTIC HUMAN SKIN MICRO-PORES & TONE VARIATION
  const [skCanvas, skCtx] = createCanvas(256);
  const [skhCanvas, skhCtx] = createCanvas(256);
  skCtx.fillStyle = '#b9825c';
  skCtx.fillRect(0, 0, 256, 256);
  skhCtx.fillStyle = '#808080';
  skhCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    const x = hash2D(i, 121) * 256;
    const y = hash2D(i, 122) * 256;
    skCtx.fillStyle = hash2D(i, 123) > 0.5 ? 'rgba(165, 108, 76, 0.14)' : 'rgba(210, 156, 120, 0.1)';
    skCtx.fillRect(x, y, 2, 2);
    skhCtx.fillStyle = i % 2 === 0 ? '#727272' : '#8d8d8d';
    skhCtx.fillRect(x, y, 1.5, 1.5);
  }
  const skinAlbedo = registerColor(skCanvas, 2, 2);
  const skinNormal = registerData(heightCanvasToNormalCanvas(skhCanvas, 1.4), 2, 2);

  // 10. TACTICAL FABRIC WEAVE + STITCHING
  const [fbCanvas, fbCtx] = createCanvas(256);
  const [fbhCanvas, fbhCtx] = createCanvas(256);
  fbCtx.fillStyle = '#3c4c3e';
  fbCtx.fillRect(0, 0, 256, 256);
  fbhCtx.fillStyle = '#808080';
  fbhCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    fbCtx.fillStyle = 'rgba(25, 34, 26, 0.25)';
    fbCtx.fillRect(0, y, 256, 1.5);
    fbhCtx.fillStyle = '#686868';
    fbhCtx.fillRect(0, y, 256, 1.5);
  }
  for (let x = 0; x < 256; x += 4) {
    fbCtx.fillStyle = 'rgba(85, 102, 86, 0.18)';
    fbCtx.fillRect(x, 0, 1.5, 256);
    fbhCtx.fillStyle = '#9a9a9a';
    fbhCtx.fillRect(x, 0, 1.5, 256);
  }
  const fabricAlbedo = registerColor(fbCanvas, 4, 4);
  const fabricNormal = registerData(heightCanvasToNormalCanvas(fbhCanvas, 1.8), 4, 4);

  // 11. MONSTER ORGANIC SINEW / SCARS / EXOSKELETON TEXTURE
  const [msCanvas, msCtx] = createCanvas(256);
  const [mshCanvas, mshCtx] = createCanvas(256);
  msCtx.fillStyle = '#3a2b28';
  msCtx.fillRect(0, 0, 256, 256);
  mshCtx.fillStyle = '#808080';
  mshCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 480; i++) {
    const x = hash2D(i, 151) * 256;
    const y = hash2D(i, 152) * 256;
    const len = 8 + hash2D(i, 153) * 26;
    msCtx.strokeStyle = hash2D(i, 154) > 0.35 ? 'rgba(25, 16, 16, 0.45)' : 'rgba(115, 58, 52, 0.35)';
    msCtx.lineWidth = 2;
    msCtx.beginPath();
    msCtx.moveTo(x, y);
    msCtx.lineTo(x + len, y + (hash2D(i, 155) - 0.5) * 14);
    msCtx.stroke();

    mshCtx.strokeStyle = i % 2 === 0 ? '#404040' : '#c2c2c2';
    mshCtx.lineWidth = 2.5;
    mshCtx.beginPath();
    mshCtx.moveTo(x, y);
    mshCtx.lineTo(x + len, y + (hash2D(i, 155) - 0.5) * 14);
    mshCtx.stroke();
  }
  const monsterSkin = registerColor(msCanvas, 2, 2);
  const monsterNormal = registerData(heightCanvasToNormalCanvas(mshCanvas, 3.0), 2, 2);

  // 12. CONTACT SHADOW & MUD FOOTPRINT DECAL
  const [csCanvas, csCtx] = createCanvas(128);
  const grad = csCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;
  textures.push(contactShadow);

  const [fpCanvas, fpCtx] = createCanvas(64);
  fpCtx.clearRect(0, 0, 64, 64);
  fpCtx.fillStyle = 'rgba(18, 13, 9, 0.65)';
  fpCtx.beginPath();
  fpCtx.ellipse(32, 24, 10, 15, 0, 0, Math.PI * 2);
  fpCtx.ellipse(32, 46, 8, 9, 0, 0, Math.PI * 2);
  fpCtx.fill();
  const footprint = new THREE.CanvasTexture(fpCanvas);
  footprint.colorSpace = THREE.SRGBColorSpace;
  footprint.needsUpdate = true;
  textures.push(footprint);

  return {
    jungleGround,
    jungleGroundNormal,
    jungleGroundRoughness,
    bark,
    barkNormal,
    leafCutout,
    leafNormal,
    foliage,
    stoneRuins,
    stoneNormal,
    stoneRuneGlow,
    metalHull,
    metalNormal,
    concreteLab,
    waterNormal,
    skinAlbedo,
    skinNormal,
    fabricAlbedo,
    fabricNormal,
    monsterSkin,
    monsterNormal,
    contactShadow,
    footprint,
    dispose: () => {
      textures.forEach((t) => t.dispose());
    },
  };
}
