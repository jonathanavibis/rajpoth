import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GraphicsQuality, WeatherMode } from '../types/game';

export type ActiveRenderer = THREE.WebGLRenderer | WebGPURenderer;

export class GameRenderer {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  renderer!: ActiveRenderer;
  backendName = 'WebGL2';

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDome: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private rainPoints: THREE.Points;
  private rainPositions: Float32Array;
  private weather: WeatherMode = 'clear';
  private timeOfDay = 10.5;
  private targetFov = 60;

  constructor(private canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7ec4e8');
    this.scene.fog = new THREE.FogExp2('#9bc6df', 0.0022);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, 620);
    this.camera.position.set(0, 8, 16);

    // Atmospheric Sky Dome
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.createSkyTexture(),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 20), this.skyMat);
    this.scene.add(this.skyDome);

    this.hemiLight = new THREE.HemisphereLight('#d6eeff', '#4b5940', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff4d6', 2.4);
    this.sunLight.position.set(60, 95, 45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 280;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Monsoon rain particle system
    const rainCount = 3200;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 95;
      this.rainPositions[i * 3 + 1] = Math.random() * 48;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 95;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: '#e2e8f0',
      size: 0.24,
      transparent: true,
      opacity: 0.55
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  private createSkyTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#1a528a');
    grad.addColorStop(0.38, '#5ea9d9');
    grad.addColorStop(0.5, '#cfe8f7');
    grad.addColorStop(0.56, '#768d7a');
    grad.addColorStop(1, '#26302a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Soft clouds
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 28; i++) {
      const cx = Math.random() * 512;
      const cy = 120 + Math.random() * 95;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 34 + Math.random() * 45, 8 + Math.random() * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  async init(quality: GraphicsQuality): Promise<void> {
    let initializedWebGPU = false;

    if ('gpu' in navigator) {
      try {
        const gpuRenderer = new WebGPURenderer({
          canvas: this.canvas,
          antialias: quality !== 'low',
          powerPreference: 'high-performance'
        });
        await gpuRenderer.init();
        this.renderer = gpuRenderer;
        this.backendName = 'WebGPU';
        initializedWebGPU = true;
      } catch {
        initializedWebGPU = false;
      }
    }

    if (!initializedWebGPU) {
      const glRenderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: quality !== 'low',
        powerPreference: 'high-performance'
      });
      glRenderer.shadowMap.enabled = true;
      glRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer = glRenderer;
      this.backendName = 'WebGL2';
    }

    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyQuality(quality);

    window.addEventListener('resize', this.onResize);
    this.onResize();
  }

  applyQuality(quality: GraphicsQuality): void {
    const dpr =
      quality === 'high'
        ? Math.min(window.devicePixelRatio, 2)
        : quality === 'medium'
          ? Math.min(window.devicePixelRatio, 1.4)
          : 1;
    this.renderer.setPixelRatio(dpr);
    this.sunLight.castShadow = quality !== 'low';
    this.camera.far = quality === 'high' ? 620 : quality === 'medium' ? 440 : 320;
    this.camera.updateProjectionMatrix();
  }

  setEnvironment(envTex: THREE.Texture): void {
    this.scene.environment = envTex;
    this.loadHdriSky();
  }

  private loadHdriSky(): void {
    const loader = new RGBELoader();
    loader.load(
      './assets/hdri/sky_1k.hdr',
      (hdrTex) => {
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        this.scene.environment = hdrTex;
        this.scene.background = hdrTex;
        this.skyDome.visible = false;
      },
      undefined,
      () => {
        // Keep procedural sky dome & env texture if HDR fails
      }
    );
  }

  setWeather(weather: WeatherMode): void {
    this.weather = weather;
    this.rainPoints.visible = weather === 'monsoon';
  }

  setTimeOfDay(hours: number): void {
    this.timeOfDay = ((hours % 24) + 24) % 24;
  }

  getTimeOfDay(): number {
    return this.timeOfDay;
  }

  setSpeedFov(speedRatio: number, dt: number): void {
    this.targetFov = 58 + Math.min(1, Math.max(0, speedRatio)) * 12;
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov += (this.targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  updateAtmosphere(dt: number, focusPos: THREE.Vector3): void {
    this.timeOfDay = (this.timeOfDay + dt / 30) % 24;
    this.skyDome.position.copy(focusPos);

    const angle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(angle);
    const sunHoriz = Math.cos(angle);

    this.sunLight.position.set(
      focusPos.x + sunHoriz * 105,
      Math.max(14, sunElev * 120),
      focusPos.z + 50
    );
    this.sunLight.target.position.copy(focusPos);
    this.sunLight.target.updateMatrixWorld();

    const dayFactor = Math.max(0, Math.min(1, (sunElev + 0.15) / 0.85));
    const isMonsoon = this.weather === 'monsoon';
    const isFoggy = this.weather === 'foggy';

    const skyDay = isMonsoon ? new THREE.Color('#5a6d7c') : new THREE.Color('#95cbe8');
    const skyDusk = new THREE.Color('#e07a48');
    const skyNight = new THREE.Color('#0c152e');

    let skyColor: THREE.Color;
    if (dayFactor > 0.35) {
      skyColor = skyDay.clone();
    } else if (dayFactor > 0.08) {
      skyColor = skyDusk.clone().lerp(skyDay, (dayFactor - 0.08) / 0.27);
    } else {
      skyColor = skyNight.clone().lerp(skyDusk, dayFactor / 0.08);
    }

    if (this.skyDome.visible) {
      this.scene.background = skyColor;
      this.skyMat.color.copy(
        isMonsoon
          ? new THREE.Color('#708496')
          : dayFactor > 0.35
            ? new THREE.Color('#ffffff')
            : skyColor.clone().multiplyScalar(1.35)
      );
    } else {
      this.scene.backgroundIntensity = isMonsoon ? 0.45 : Math.max(0.18, dayFactor);
      this.scene.environmentIntensity = isMonsoon ? 0.55 : Math.max(0.25, dayFactor * 1.15);
    }

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(skyColor);
      this.scene.fog.density = isFoggy ? 0.0075 : isMonsoon ? 0.0038 : 0.0011;
    }

    this.sunLight.intensity = (isMonsoon ? 0.95 : 2.35) * (0.22 + dayFactor * 0.78);
    this.hemiLight.intensity = (isMonsoon ? 0.7 : 0.95) * (0.3 + dayFactor * 0.7);

    if (this.rainPoints.visible) {
      this.rainPoints.position.set(focusPos.x, 0, focusPos.z);
      const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let y = this.rainPositions[i * 3 + 1] - dt * 38;
        if (y < 0) y = 44;
        this.rainPositions[i * 3 + 1] = y;
      }
      posAttr.needsUpdate = true;
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
  }
}
