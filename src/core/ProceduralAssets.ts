import * as THREE from 'three';

export interface MaterialBank {
  ground: THREE.MeshStandardMaterial;
  roadPrimary: THREE.MeshStandardMaterial;
  roadSecondary: THREE.MeshStandardMaterial;
  roadGoli: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  buildingCommercial: THREE.MeshStandardMaterial;
  buildingApartment: THREE.MeshStandardMaterial;
  buildingShop: THREE.MeshStandardMaterial;
  roofTin: THREE.MeshStandardMaterial;
  roofConcrete: THREE.MeshStandardMaterial;
  riverWater: THREE.MeshStandardMaterial;
  poleMetal: THREE.MeshStandardMaterial;
  streetLampGlow: THREE.MeshBasicMaterial;
  wireMat: THREE.LineBasicMaterial;
  woodStall: THREE.MeshStandardMaterial;
  tarpaulinBlue: THREE.MeshStandardMaterial;
  tarpaulinGreen: THREE.MeshStandardMaterial;
  treeBark: THREE.MeshStandardMaterial;
  treeCanopy: THREE.MeshStandardMaterial;
  treePalm: THREE.MeshStandardMaterial;
  envTexture: THREE.Texture;
}

const texLoader = new THREE.TextureLoader();

function loadPbrMap(url: string, repeatX: number, repeatY: number, isColor: boolean): THREE.Texture {
  const tex = texLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 16;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignboardTexture(
  labelBn: string,
  bgColor = '#0b4f3a',
  subText = 'রোজ খোলা • OPEN'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 320);
  grad.addColorStop(0, bgColor);
  grad.addColorStop(1, '#09151c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 320);

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 292);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 968, 264);

  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 84px "Noto Sans Bengali", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelBn, 512, 134);

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fde047';
  ctx.font = '600 32px "Noto Sans Bengali", "Segoe UI", sans-serif';
  ctx.fillText(subText, 512, 236);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralEnvTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1e4e79');
  grad.addColorStop(0.5, '#cfe8f7');
  grad.addColorStop(1, '#364134');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialBank(): MaterialBank {
  // Real Poly Haven CC0 PBR texture sets (public/textures/*)
  const asphaltMap = loadPbrMap('./textures/asphalt_diff.jpg', 2, 14, true);
  const asphaltNor = loadPbrMap('./textures/asphalt_nor.jpg', 2, 14, false);
  const asphaltRough = loadPbrMap('./textures/asphalt_rough.jpg', 2, 14, false);

  const sidewalkMap = loadPbrMap('./textures/sidewalk_diff.jpg', 1, 18, true);
  const sidewalkNor = loadPbrMap('./textures/sidewalk_nor.jpg', 1, 18, false);
  const sidewalkRough = loadPbrMap('./textures/sidewalk_rough.jpg', 1, 18, false);

  const beigeMap = loadPbrMap('./textures/wall_beige_diff.jpg', 2, 2, true);
  const beigeNor = loadPbrMap('./textures/wall_beige_nor.jpg', 2, 2, false);
  const beigeRough = loadPbrMap('./textures/wall_beige_rough.jpg', 2, 2, false);

  const blueMap = loadPbrMap('./textures/wall_blue_diff.jpg', 2, 2, true);
  const blueNor = loadPbrMap('./textures/wall_blue_nor.jpg', 2, 2, false);
  const blueRough = loadPbrMap('./textures/wall_blue_rough.jpg', 2, 2, false);

  const brickMap = loadPbrMap('./textures/wall_brick_diff.jpg', 2, 2, true);
  const brickNor = loadPbrMap('./textures/wall_brick_nor.jpg', 2, 2, false);
  const brickRough = loadPbrMap('./textures/wall_brick_rough.jpg', 2, 2, false);

  return {
    ground: new THREE.MeshStandardMaterial({ color: '#3b4a32', roughness: 0.96, metalness: 0.02 }),
    roadPrimary: new THREE.MeshStandardMaterial({
      map: asphaltMap,
      normalMap: asphaltNor,
      roughnessMap: asphaltRough,
      roughness: 0.88,
      metalness: 0.04
    }),
    roadSecondary: new THREE.MeshStandardMaterial({
      map: asphaltMap,
      normalMap: asphaltNor,
      roughnessMap: asphaltRough,
      color: '#d4d4d8',
      roughness: 0.9,
      metalness: 0.04
    }),
    roadGoli: new THREE.MeshStandardMaterial({
      map: brickMap,
      normalMap: brickNor,
      roughnessMap: brickRough,
      roughness: 0.92,
      metalness: 0.02
    }),
    sidewalk: new THREE.MeshStandardMaterial({
      map: sidewalkMap,
      normalMap: sidewalkNor,
      roughnessMap: sidewalkRough,
      roughness: 0.86,
      metalness: 0.03
    }),
    buildingCommercial: new THREE.MeshStandardMaterial({
      map: blueMap,
      normalMap: blueNor,
      roughnessMap: blueRough,
      roughness: 0.65,
      metalness: 0.12
    }),
    buildingApartment: new THREE.MeshStandardMaterial({
      map: beigeMap,
      normalMap: beigeNor,
      roughnessMap: beigeRough,
      roughness: 0.84,
      metalness: 0.04
    }),
    buildingShop: new THREE.MeshStandardMaterial({
      map: brickMap,
      normalMap: brickNor,
      roughnessMap: brickRough,
      roughness: 0.86,
      metalness: 0.03
    }),
    roofTin: new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.6 }),
    roofConcrete: new THREE.MeshStandardMaterial({
      map: sidewalkMap,
      normalMap: sidewalkNor,
      roughnessMap: sidewalkRough,
      color: '#cbd5e1',
      roughness: 0.9,
      metalness: 0.04
    }),
    riverWater: new THREE.MeshStandardMaterial({
      color: '#0e7490',
      roughness: 0.08,
      metalness: 0.62,
      transparent: true,
      opacity: 0.88
    }),
    poleMetal: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.72 }),
    streetLampGlow: new THREE.MeshBasicMaterial({ color: '#fef08a' }),
    wireMat: new THREE.LineBasicMaterial({ color: '#0f172a' }),
    woodStall: new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.88 }),
    tarpaulinBlue: new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.72 }),
    tarpaulinGreen: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.72 }),
    treeBark: new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.95 }),
    treeCanopy: new THREE.MeshStandardMaterial({ color: '#2d6a4f', roughness: 0.84 }),
    treePalm: new THREE.MeshStandardMaterial({ color: '#40916c', roughness: 0.8 }),
    envTexture: createProceduralEnvTexture()
  };
}
