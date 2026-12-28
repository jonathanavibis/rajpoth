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

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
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

  // Outer metallic trim & inner neon border
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 292);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 968, 264);

  // Crisp Bangla title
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
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#1e4e79');
  grad.addColorStop(0.35, '#6baed6');
  grad.addColorStop(0.49, '#e9dfc8');
  grad.addColorStop(0.52, '#5a6351');
  grad.addColorStop(1, '#262d24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  const sunGrad = ctx.createRadialGradient(720, 145, 8, 720, 145, 110);
  sunGrad.addColorStop(0, 'rgba(255,250,230,1)');
  sunGrad.addColorStop(0.3, 'rgba(255,235,180,0.65)');
  sunGrad.addColorStop(1, 'rgba(255,235,180,0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(580, 20, 280, 260);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialBank(): MaterialBank {
  const groundTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#3b4d33';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4500; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 1 + Math.random() * 4;
        ctx.fillStyle = Math.random() > 0.45 ? 'rgba(34, 52, 28, 0.28)' : 'rgba(98, 92, 68, 0.2)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    64,
    64
  );

  // High-res realistic asphalt with double yellow center line & crisp edge lines
  const asphaltTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#25292e';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 5000; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Subtle tire wear tracks
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(w * 0.2, 0, w * 0.14, h);
      ctx.fillRect(w * 0.66, 0, w * 0.14, h);
      // White edge lines
      ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
      ctx.fillRect(14, 0, 8, h);
      ctx.fillRect(w - 22, 0, 8, h);
      // Dashed yellow center divider
      ctx.fillStyle = '#facc15';
      for (let y = 16; y < h; y += 96) {
        ctx.fillRect(w * 0.5 - 5, y, 10, 56);
      }
    },
    1,
    6
  );

  const asphaltBump = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) {
        const v = 100 + Math.floor(Math.random() * 60);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    },
    4,
    24,
    false
  );

  const secondaryRoadTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#2f343b';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3500; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.1)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.fillStyle = 'rgba(226, 232, 240, 0.7)';
      for (let y = 16; y < h; y += 96) {
        ctx.fillRect(w * 0.5 - 4, y, 8, 48);
      }
    },
    1,
    5
  );

  const goliTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#6c584c';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        for (let x = 0; x < w; x += 64) {
          const ox = ((y / 32) % 2) * 32;
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(165, 110, 82, 0.35)' : 'rgba(70, 50, 40, 0.25)';
          ctx.fillRect((x + ox) % w, y, 60, 28);
        }
      }
    },
    2,
    10
  );

  const sidewalkTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(30,41,59,0.28)';
      ctx.lineWidth = 3;
      for (let y = 0; y < h; y += 64) {
        for (let x = 0; x < w; x += 64) {
          ctx.strokeRect(x, y, 64, 64);
        }
      }
    },
    1,
    8
  );

  const facadeTex = (base: string, trim: string, glassTop: string, glassBot: string) =>
    makeCanvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural floor bands
      for (let y = 0; y < h; y += 128) {
        ctx.fillStyle = trim;
        ctx.fillRect(0, y, w, 14);
      }

      // Crisp multi-pane windows with sky reflection gradient & frames
      for (let y = 26; y < h - 20; y += 128) {
        for (let x = 28; x < w - 20; x += 96) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x - 4, y - 4, 68, 84);
          const wg = ctx.createLinearGradient(x, y, x, y + 76);
          wg.addColorStop(0, glassTop);
          wg.addColorStop(1, glassBot);
          ctx.fillStyle = wg;
          ctx.fillRect(x, y, 60, 76);
          // Window mullion
          ctx.fillStyle = '#334155';
          ctx.fillRect(x + 28, y, 4, 76);
          ctx.fillRect(x, y + 36, 60, 4);
        }
      }
    });

  const tinTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 12) {
        ctx.fillStyle = x % 24 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, 0, 6, h);
      }
    },
    3,
    3
  );

  const envTexture = createProceduralEnvTexture();

  return {
    ground: new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, metalness: 0.02 }),
    roadPrimary: new THREE.MeshStandardMaterial({
      map: asphaltTex,
      bumpMap: asphaltBump,
      bumpScale: 0.04,
      roughness: 0.78,
      metalness: 0.08
    }),
    roadSecondary: new THREE.MeshStandardMaterial({
      map: secondaryRoadTex,
      bumpMap: asphaltBump,
      bumpScale: 0.04,
      roughness: 0.82,
      metalness: 0.06
    }),
    roadGoli: new THREE.MeshStandardMaterial({ map: goliTex, roughness: 0.9, metalness: 0.03 }),
    sidewalk: new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.86, metalness: 0.04 }),
    buildingCommercial: new THREE.MeshStandardMaterial({
      map: facadeTex('#cbd5e1', '#94a3b8', '#7dd3fc', '#0369a1'),
      roughness: 0.42,
      metalness: 0.28
    }),
    buildingApartment: new THREE.MeshStandardMaterial({
      map: facadeTex('#e2c7aa', '#c29b78', '#334155', '#0f172a'),
      roughness: 0.76,
      metalness: 0.06
    }),
    buildingShop: new THREE.MeshStandardMaterial({
      map: facadeTex('#c7926b', '#8d5b3e', '#475569', '#1e293b'),
      roughness: 0.82,
      metalness: 0.05
    }),
    roofTin: new THREE.MeshStandardMaterial({ map: tinTex, roughness: 0.52, metalness: 0.55 }),
    roofConcrete: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88, metalness: 0.05 }),
    riverWater: new THREE.MeshStandardMaterial({
      color: '#0e7490',
      roughness: 0.08,
      metalness: 0.58,
      transparent: true,
      opacity: 0.88
    }),
    poleMetal: new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.65 }),
    streetLampGlow: new THREE.MeshBasicMaterial({ color: '#fef08a' }),
    wireMat: new THREE.LineBasicMaterial({ color: '#0f172a' }),
    woodStall: new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.86 }),
    tarpaulinBlue: new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.72 }),
    tarpaulinGreen: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.72 }),
    treeBark: new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.94 }),
    treeCanopy: new THREE.MeshStandardMaterial({ color: '#2d6a4f', roughness: 0.82 }),
    treePalm: new THREE.MeshStandardMaterial({ color: '#40916c', roughness: 0.78 }),
    envTexture
  };
}
