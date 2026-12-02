import * as THREE from 'three';

export interface VeyloLandingCallbacks {
  onReady?: () => void;
  onRadioClick?: () => void;
  onRadioHoverChange?: (hovering: boolean) => void;
}

interface CloudLayer {
  mesh: THREE.Mesh;
  speed: number;
  baseY: number;
  phase: number;
  baseOpacity: number;
}

interface BirdEntry {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  uStart: number;
  uEnd: number;
  vBase: number;
  vAmp: number;
  progress: number;
  speed: number;
  flapSpeed: number;
  phase: number;
  baseScale: number;
}

interface SteamPuff {
  mesh: THREE.Mesh;
  originX: number;
  originY: number;
  age: number;
  life: number;
  driftX: number;
}

interface MusicNoteEntry {
  group: THREE.Group;
  age: number;
  life: number;
  driftX: number;
}

const IMAGE_PATH = '/assets/aistudio/kerala_clean_bg.jpg';
const DEFAULT_IMG_ASPECT = 16 / 9;
const CAM_DIST = 10;
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

function makeGlowParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 252, 230, 1)');
  g.addColorStop(0.38, 'rgba(253, 224, 130, 0.6)');
  g.addColorStop(1, 'rgba(253, 224, 130, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class VeyloLandingScene {
  private container: HTMLElement;
  private callbacks: VeyloLandingCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private disposed = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private readyNotified = false;

  private imgAspect = DEFAULT_IMG_ASPECT;
  private bgMesh!: THREE.Mesh;
  private bgUniforms: {
    uMap: { value: THREE.Texture | null };
    uTime: { value: number };
    uHasTex: { value: number };
    uEffectStrength: { value: number };
    uParallax: { value: THREE.Vector2 };
  };

  private extraTextures: THREE.Texture[] = [];
  private clouds: CloudLayer[] = [];
  private birds: BirdEntry[] = [];
  private steamPuffs: SteamPuff[] = [];
  private musicNotes: MusicNoteEntry[] = [];
  private motes!: THREE.Points;

  private radioHitMesh!: THREE.Mesh;
  private radioGlowSprite!: THREE.Mesh;
  private radioPlaying = false;
  private musicNoteTimer = 0;
  private isHoveringRadio = false;

  private targetMode: 'welcome' | 'login' = 'welcome';
  private cameraMotionEnabled = true;
  private graphicsQuality: 'low' | 'medium' | 'high' = 'high';
  private pointerTarget = { x: 0, y: 0 };
  private pointerSmooth = { x: 0, y: 0 };
  private camX = 0;
  private camY = 0;
  private maxPanX = 0.05;
  private maxPanY = 0.03;

  private handleResizeBound: () => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(container: HTMLElement, callbacks: VeyloLandingCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(44, w / Math.max(h, 1), 0.1, 60);
    this.camera.position.set(0, 0, 0);

    // Three-point outdoor lighting for birds, notes & atmospheric particles
    this.scene.add(new THREE.HemisphereLight('#FFFBEB', '#1C4B38', 1.35));
    const sunLight = new THREE.DirectionalLight('#FFE5A3', 2.0);
    sunLight.position.set(-6, 3.8, 3);
    this.scene.add(sunLight);
    const fillLight = new THREE.DirectionalLight('#93C5FD', 0.65);
    fillLight.position.set(5, 2.5, 4);
    this.scene.add(fillLight);

    this.bgUniforms = {
      uMap: { value: null },
      uTime: { value: 0 },
      uHasTex: { value: 0 },
      uEffectStrength: { value: 1.0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    };

    this.buildDepthParallaxBase();
    this.buildDriftingCloudsAndMist();
    this.buildFlying3DBirds();
    this.buildForegroundSteamAndRadio();
    this.motes = this.buildSunMotes();

    this.onResize();

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (this.disposed) return;
      const tex = new THREE.Texture(img);
      tex.needsUpdate = true;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      this.extraTextures.push(tex);
      this.bgUniforms.uMap.value = tex;
      this.bgUniforms.uHasTex.value = 1;

      const aspect = (img.naturalWidth || img.width) / Math.max(1, img.naturalHeight || img.height);
      if (Math.abs(aspect - this.imgAspect) > 0.01) {
        this.imgAspect = aspect;
        this.bgMesh.geometry.dispose();
        this.bgMesh.geometry = new THREE.PlaneGeometry(2 * this.imgAspect, 2);
        this.onResize();
      }
    };
    img.onerror = () => {
      if (!this.disposed && !this.readyNotified) {
        this.readyNotified = true;
        this.callbacks.onReady?.();
      }
    };
    img.src = IMAGE_PATH;

    this.handleResizeBound = this.onResize.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handleContextLostBound = (e: Event) => e.preventDefault();
    this.handleContextRestoredBound = () => this.animate();

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDownBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.animate();
  }

  private uvToWorld(u: number, v: number, z: number): THREE.Vector3 {
    const scale = Math.abs(z) / CAM_DIST;
    return new THREE.Vector3(
      (u - 0.5) * 2 * this.imgAspect * scale,
      (v - 0.5) * 2 * scale,
      z
    );
  }

  private buildDepthParallaxBase() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.bgUniforms,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform float uHasTex;
        uniform float uEffectStrength;
        uniform vec2 uParallax;
        varying vec2 vUv;

        float radialBlob(vec2 uv, vec2 c, vec2 r) {
          vec2 d = (uv - c) / r;
          return smoothstep(1.0, 0.12, dot(d, d));
        }

        void main() {
          if (uHasTex < 0.5) {
            gl_FragColor = vec4(0.0);
            return;
          }

          // Multi-layer depth weight (0.0 sky/mountains -> 0.35 village -> 0.52 river -> 1.0 foreground table/flowers/tree)
          float depth = 0.05;
          depth = mix(depth, 0.32, smoothstep(0.56, 0.38, vUv.y));
          depth = mix(depth, 0.54, smoothstep(0.36, 0.16, vUv.y));
          float fgMask = max(
            smoothstep(0.24, 0.06, vUv.y),
            max(
              smoothstep(0.56, 0.72, vUv.x) * smoothstep(0.38, 0.24, vUv.y),
              max(
                smoothstep(0.24, 0.08, vUv.x) * smoothstep(0.32, 0.16, vUv.y),
                smoothstep(0.76, 0.92, vUv.x) * smoothstep(0.45, 0.72, vUv.y)
              )
            )
          );
          depth = mix(depth, 0.96, fgMask);

          vec2 uv = clamp(vUv + uParallax * depth * 0.014, 0.002, 0.998);

          // 1. River Mask (flows smoothly from distant valley u=0.25,v=0.45 across wide center river u=0.10..0.70,v=0.14..0.42)
          float riverLeft = mix(0.16, 0.06, smoothstep(0.45, 0.22, uv.y));
          float riverRight = mix(0.32, 0.68, smoothstep(0.45, 0.16, uv.y));
          float riverMask = smoothstep(riverLeft, riverLeft + 0.04, uv.x)
            * smoothstep(riverRight, riverRight - 0.04, uv.x)
            * smoothstep(0.46, 0.39, uv.y)
            * smoothstep(0.11, 0.165, uv.y);

          // Exclude foreground wooden table, balcony rail, baby palm & left flowers ONLY (baked boats are already gone!)
          riverMask *= 1.0 - smoothstep(0.535, 0.61, uv.x) * smoothstep(0.35, 0.20, uv.y);
          riverMask *= 1.0 - smoothstep(0.22, 0.14, uv.x) * smoothstep(0.34, 0.22, uv.y);
          riverMask *= 1.0 - radialBlob(uv, vec2(0.295, 0.145), vec2(0.055, 0.075));

          // 2. Coconut Trees, Mango Tree & Flowers Breeze Sway Masks
          float treeMask = 0.0;
          treeMask = max(treeMask, radialBlob(uv, vec2(0.055, 0.435), vec2(0.085, 0.125))); // Left coconut palm
          treeMask = max(treeMask, radialBlob(uv, vec2(0.295, 0.155), vec2(0.058, 0.085))); // Lower baby palm
          treeMask = max(treeMask, radialBlob(uv, vec2(0.885, 0.720), vec2(0.155, 0.255)) * smoothstep(0.75, 0.80, uv.x)); // Mango tree
          treeMask = max(treeMask, radialBlob(uv, vec2(0.805, 0.565), vec2(0.068, 0.105))); // Right palm 1
          treeMask = max(treeMask, radialBlob(uv, vec2(0.900, 0.545), vec2(0.068, 0.105))); // Right palm 2
          treeMask = max(treeMask, radialBlob(uv, vec2(0.675, 0.375), vec2(0.055, 0.068))); // Village tree
          float flowerMask = max(
            radialBlob(uv, vec2(0.085, 0.140), vec2(0.115, 0.145)),
            radialBlob(uv, vec2(0.275, 0.055), vec2(0.075, 0.065))
          );

          vec2 breezeA = vec2(
            sin(uTime * 1.45 + uv.x * 14.0 + uv.y * 9.0),
            cos(uTime * 2.1 - uv.x * 20.0 + uv.y * 12.0)
          );
          vec2 foliageOffset = vec2(breezeA.x * 0.00075, breezeA.y * 0.00035)
            * max(treeMask * 0.55, flowerMask * 0.5) * uEffectStrength;

          // 3. Perspective-Scaled Clear Flowing Water Waves & Downstream Ripples
          float persp = mix(2.2, 0.9, smoothstep(0.42, 0.14, uv.y));
          float wave1 = sin(uv.y * 145.0 * persp + uTime * 2.2 + sin(uv.x * 68.0 - uTime * 1.15) * 1.4);
          float wave2 = cos(uv.x * 165.0 - uTime * 1.45 + uv.y * 98.0 * persp + uTime * 2.45);
          float micro = sin(uv.y * 290.0 * persp - uTime * 3.1 + uv.x * 95.0);
          vec2 waterOffset = vec2(wave1 * 0.00072 + micro * 0.0002, wave2 * 0.00040) * riverMask * uEffectStrength;

          vec2 finalUv = clamp(uv + foliageOffset + waterOffset, 0.001, 0.999);
          vec4 col = texture2D(uMap, finalUv);

          // Crisp HD Micro-Contrast Sharpening across entire scene (zero blur)
          vec2 texel = vec2(1.0 / 1672.0, 1.0 / 941.0);
          vec3 blurAvg = (
            texture2D(uMap, clamp(finalUv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            texture2D(uMap, clamp(finalUv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            texture2D(uMap, clamp(finalUv + vec2(0.0, texel.y), 0.001, 0.999)).rgb +
            texture2D(uMap, clamp(finalUv - vec2(0.0, texel.y), 0.001, 0.999)).rgb
          ) * 0.25;
          col.rgb = clamp(col.rgb + (col.rgb - blurAvg) * 0.20, 0.0, 1.0);

          // 4. Subtle crisp sky-reflection clarity tint on open river (zero glint/sparkle)
          float sunsetBand = smoothstep(0.54, 0.18, uv.x);
          vec3 skyRefl = mix(vec3(0.28, 0.66, 0.96), vec3(0.98, 0.72, 0.36), sunsetBand * 0.75);
          col.rgb = mix(col.rgb, col.rgb * 0.92 + skyRefl * 0.08, riverMask * 0.22 * uEffectStrength);

          gl_FragColor = col;
        }
      `,
    });

    this.bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * this.imgAspect, 2), mat);
    this.bgMesh.position.z = -CAM_DIST;
    this.scene.add(this.bgMesh);
  }

  private buildDriftingCloudsAndMist() {
    // Keep sky sharp & crystal-clear — avoid blurry low-res gradient cloud rectangles
    this.clouds = [];
  }

  private create3DBird(color: string): { group: THREE.Group; leftWing: THREE.Mesh; rightWing: THREE.Mesh } {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.005, 8, 6), mat);
    body.scale.set(1.8, 0.65, 0.8);
    group.add(body);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.014, 0.011, 0.026, 0.004);
    wingShape.quadraticCurveTo(0.013, 0.001, 0, -0.002);
    wingShape.closePath();

    const leftWing = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), mat);
    leftWing.scale.x = -1;
    const rightWing = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), mat);

    group.add(leftWing, rightWing);
    return { group, leftWing, rightWing };
  }

  private buildFlying3DBirds() {
    const specs = [
      { uStart: 0.36, uEnd: 0.72, vBase: 0.86, vAmp: 0.024, progress: 0.14, speed: 0.025, scale: 0.95, col: '#2D241E' },
      { uStart: 0.38, uEnd: 0.75, vBase: 0.89, vAmp: 0.022, progress: 0.38, speed: 0.028, scale: 1.05, col: '#2D241E' },
      { uStart: 0.42, uEnd: 0.78, vBase: 0.84, vAmp: 0.020, progress: 0.62, speed: 0.024, scale: 0.88, col: '#3B2F27' },
      { uStart: 0.66, uEnd: 0.30, vBase: 0.87, vAmp: 0.025, progress: 0.25, speed: 0.022, scale: 0.82, col: '#3B2F27' },
      { uStart: 0.18, uEnd: 0.56, vBase: 0.81, vAmp: 0.018, progress: 0.55, speed: 0.026, scale: 0.76, col: '#FFFBEB' },
      { uStart: 0.22, uEnd: 0.60, vBase: 0.78, vAmp: 0.016, progress: 0.82, speed: 0.024, scale: 0.7, col: '#FFFBEB' },
      { uStart: 0.74, uEnd: 0.36, vBase: 0.83, vAmp: 0.021, progress: 0.48, speed: 0.023, scale: 0.78, col: '#2D241E' },
      { uStart: 0.12, uEnd: 0.48, vBase: 0.88, vAmp: 0.019, progress: 0.05, speed: 0.021, scale: 0.74, col: '#FFFBEB' },
    ];

    specs.forEach((b, idx) => {
      const built = this.create3DBird(b.col);
      built.group.position.z = -8.2;
      this.scene.add(built.group);
      this.birds.push({
        group: built.group,
        leftWing: built.leftWing,
        rightWing: built.rightWing,
        uStart: b.uStart,
        uEnd: b.uEnd,
        vBase: b.vBase,
        vAmp: b.vAmp,
        progress: b.progress,
        speed: b.speed,
        flapSpeed: 6.2 + (idx % 3) * 0.95,
        phase: idx * 1.4,
        baseScale: b.scale,
      });
    });
  }

  private buildForegroundSteamAndRadio() {
    const steamTex = makeGlowParticleTexture();
    this.extraTextures.push(steamTex);
    const steamMat = new THREE.MeshBasicMaterial({
      map: steamTex,
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      toneMapped: false,
    });

    // Crisp delicate rising steam wisps from Tea Glass & Steel Kettle
    const teaPos = this.uvToWorld(0.728, 0.24, -3.4);
    const kettlePos = this.uvToWorld(0.808, 0.29, -3.4);

    for (let s = 0; s < 4; s++) {
      const puffT = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.024), steamMat.clone());
      this.scene.add(puffT);
      this.steamPuffs.push({
        mesh: puffT,
        originX: teaPos.x,
        originY: teaPos.y,
        age: s * 0.48,
        life: 1.9,
        driftX: (s % 2 === 0 ? 1 : -1) * 0.006,
      });

      const puffK = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.028), steamMat.clone());
      this.scene.add(puffK);
      this.steamPuffs.push({
        mesh: puffK,
        originX: kettlePos.x,
        originY: kettlePos.y,
        age: s * 0.55 + 0.2,
        life: 2.1,
        driftX: (s % 2 === 0 ? -1 : 1) * 0.008,
      });
    }

    // Invisible interactive hit box + subtle warm dial glow over the Vintage Radio on the wooden table
    const radioPos = this.uvToWorld(0.916, 0.255, -3.2);
    this.radioHitMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    this.radioHitMesh.position.copy(radioPos);
    this.scene.add(this.radioHitMesh);

    this.radioGlowSprite = new THREE.Mesh(
      new THREE.PlaneGeometry(0.085, 0.075),
      new THREE.MeshBasicMaterial({
        map: steamTex,
        color: '#FBBF24',
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    this.radioGlowSprite.position.set(radioPos.x, radioPos.y, radioPos.z - 0.02);
    this.scene.add(this.radioGlowSprite);
  }

  private buildSunMotes(): THREE.Points {
    const tex = makeGlowParticleTexture();
    this.extraTextures.push(tex);
    const count = 36;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Keep warm sky/foliage sun motes above the river & outside the MY KERALA title band
      const u = 0.42 + Math.random() * 0.54;
      const v = 0.50 + Math.random() * 0.38;
      const p = this.uvToWorld(u, v, -2.8);
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: tex,
      size: 0.011,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    return pts;
  }

  private spawnMusicNote() {
    const g = new THREE.Group();
    const noteMat = new THREE.MeshBasicMaterial({ color: '#FDE047', toneMapped: false });
    const head = new THREE.Mesh(new THREE.CircleGeometry(0.008, 8), noteMat);
    const stem = new THREE.Mesh(new THREE.PlaneGeometry(0.0025, 0.022), noteMat);
    stem.position.set(0.006, 0.011, 0);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.005), noteMat);
    flag.position.set(0.011, 0.02, 0);
    flag.rotation.z = -0.35;
    g.add(head, stem, flag);

    const origin = this.uvToWorld(0.916, 0.305, -3.1);
    g.position.set(origin.x + (Math.random() - 0.5) * 0.04, origin.y, origin.z);
    this.scene.add(g);
    this.musicNotes.push({
      group: g,
      age: 0,
      life: 1.9,
      driftX: (Math.random() - 0.5) * 0.04,
    });
  }

  public setMode(mode: 'welcome' | 'login') {
    this.targetMode = mode;
  }

  public setRadioPlaying(playing: boolean) {
    this.radioPlaying = playing;
  }

  public setGraphicsQuality(quality: 'low' | 'medium' | 'high') {
    this.graphicsQuality = quality;
    const maxDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    if (quality === 'low') {
      this.renderer.setPixelRatio(Math.min(0.85, maxDpr));
      this.bgUniforms.uEffectStrength.value = 0.58;
      this.motes.visible = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(1.25, maxDpr));
      this.bgUniforms.uEffectStrength.value = 0.85;
      this.motes.visible = true;
    } else {
      this.renderer.setPixelRatio(maxDpr);
      this.bgUniforms.uEffectStrength.value = 1.0;
      this.motes.visible = true;
    }
    this.onResize();
  }

  public setCameraMotionEnabled(enabled: boolean) {
    this.cameraMotionEnabled = enabled;
  }

  private stepFrame(dt: number) {
    const elapsed = this.clock.getElapsedTime();
    this.bgUniforms.uTime.value = elapsed;

    // 1. Drifting Clouds across sky
    const wrapLimit = this.imgAspect * 1.12;
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt;
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 0.32 + c.phase) * 0.012;
      if (c.mesh.position.x > wrapLimit) c.mesh.position.x = -wrapLimit;
      (c.mesh.material as THREE.MeshBasicMaterial).opacity =
        c.baseOpacity * (this.graphicsQuality === 'low' ? 0.65 : 1.0);
    }

    // 5. Flying 3D Birds
    for (const bird of this.birds) {
      bird.progress = (bird.progress + bird.speed * dt) % 1;
      const u = THREE.MathUtils.lerp(bird.uStart, bird.uEnd, bird.progress);
      const v = bird.vBase + Math.sin(bird.progress * Math.PI * 2 + bird.phase) * bird.vAmp;
      const pos = this.uvToWorld(u, v, bird.group.position.z);
      bird.group.position.x = pos.x;
      bird.group.position.y = pos.y;
      bird.group.scale.setScalar(bird.baseScale * (0.86 + 0.18 * Math.sin(bird.progress * Math.PI)));
      const dirSign = bird.uEnd >= bird.uStart ? 1 : -1;
      const climbSlope = Math.cos(bird.progress * Math.PI * 2 + bird.phase) * 0.24;
      bird.group.rotation.z = dirSign * climbSlope;
      bird.group.rotation.y = dirSign > 0 ? 0.12 : Math.PI - 0.12;

      const flap = Math.sin(elapsed * bird.flapSpeed + bird.phase);
      bird.leftWing.rotation.z = -0.15 + flap * 0.52;
      bird.rightWing.rotation.z = 0.15 - flap * 0.52;

      const fade = Math.min(1, Math.min(bird.progress, 1 - bird.progress) / 0.12);
      bird.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (!mat.transparent) mat.transparent = true;
          mat.opacity = fade * 0.92;
        }
      });
    }

    // 6. Delicate Rising Steam from Chaya Tea Glass & Kettle
    for (const puff of this.steamPuffs) {
      puff.age += dt;
      if (puff.age > puff.life) puff.age = 0;
      const t = puff.age / puff.life;
      puff.mesh.position.set(
        puff.originX + puff.driftX * t * 2 + Math.sin(elapsed * 2 + t * 5) * 0.004,
        puff.originY + t * 0.065,
        -3.4
      );
      puff.mesh.scale.setScalar(0.6 + t * 1.1);
      (puff.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.18;
    }

    // 8. Radio Glow & Floating Musical Notes
    if (this.radioGlowSprite) {
      const mat = this.radioGlowSprite.material as THREE.MeshBasicMaterial;
      if (this.radioPlaying) {
        const beat = 0.5 + 0.5 * Math.sin(elapsed * 7.2);
        mat.opacity = 0.25 + beat * 0.24;
        this.radioGlowSprite.scale.setScalar(1 + beat * 0.12);
        this.musicNoteTimer += dt;
        if (this.musicNoteTimer > 0.65) {
          this.musicNoteTimer = 0;
          this.spawnMusicNote();
        }
      } else {
        mat.opacity = this.isHoveringRadio ? 0.22 : 0.1;
        this.radioGlowSprite.scale.setScalar(1);
      }
    }

    for (let i = this.musicNotes.length - 1; i >= 0; i--) {
      const n = this.musicNotes[i];
      n.age += dt;
      if (n.age >= n.life) {
        this.scene.remove(n.group);
        n.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry.dispose();
            (m.material as THREE.Material).dispose();
          }
        });
        this.musicNotes.splice(i, 1);
      } else {
        const t = n.age / n.life;
        n.group.position.y += dt * 0.065;
        n.group.position.x += n.driftX * dt;
        n.group.scale.setScalar(1 - t * 0.35);
      }
    }

    // 9. Atmospheric Sunlight Motes
    if (this.motes.visible) {
      this.motes.position.x = Math.sin(elapsed * 0.22) * 0.03;
      this.motes.position.y = Math.cos(elapsed * 0.18) * 0.025;
    }

    // 10. Gentle Cinematic Camera Movement with Multi-Depth Parallax
    const motionMult = this.cameraMotionEnabled ? 1 : 0;
    const px = this.pointerTarget.x * motionMult;
    const py = this.pointerTarget.y * motionMult;
    this.pointerSmooth.x += (px - this.pointerSmooth.x) * Math.min(1, dt * 3.8);
    this.pointerSmooth.y += (py - this.pointerSmooth.y) * Math.min(1, dt * 3.8);

    const modeOffsetX = this.targetMode === 'login' ? 0.015 : 0;
    const targetCamX = Math.max(
      -this.maxPanX,
      Math.min(
        this.maxPanX,
        Math.sin(elapsed * 0.24) * 0.018 * motionMult + this.pointerSmooth.x * 0.035 + modeOffsetX
      )
    );
    const targetCamY = Math.max(
      -this.maxPanY,
      Math.min(
        this.maxPanY,
        Math.cos(elapsed * 0.28) * 0.012 * motionMult + this.pointerSmooth.y * 0.02
      )
    );

    const alpha = Math.min(1, dt * 4);
    this.camX += (targetCamX - this.camX) * alpha;
    this.camY += (targetCamY - this.camY) * alpha;

    this.camera.position.set(this.camX, this.camY, 0);
    this.camera.lookAt(this.camX * 0.45, this.camY * 0.45, -CAM_DIST);
    this.bgUniforms.uParallax.value.set(this.pointerSmooth.x + Math.sin(elapsed * 0.24) * 0.35 * motionMult, this.pointerSmooth.y);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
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

  private animate = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.stepFrame(dt);
    this.renderer.render(this.scene, this.camera);

    if (!this.readyNotified && this.bgUniforms.uHasTex.value > 0.5) {
      this.readyNotified = true;
      this.callbacks.onReady?.();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.animate);
    } else {
      this.frameId = requestAnimationFrame(this.animate);
    }
  };

  private onResize() {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const viewAspect = w / Math.max(h, 1);

    // Cover-fit Perspective frustum with crisp 2.8% margin for gentle 3D parallax without soft upscaling
    const zoom = 1.028;
    let visibleHalfW: number;
    let visibleHalfH: number;
    if (viewAspect >= this.imgAspect) {
      visibleHalfW = this.imgAspect / zoom;
      visibleHalfH = visibleHalfW / viewAspect;
    } else {
      visibleHalfH = 1 / zoom;
      visibleHalfW = visibleHalfH * viewAspect;
    }

    this.maxPanX = Math.max(0.01, (this.imgAspect - visibleHalfW) * 0.6);
    this.maxPanY = Math.max(0.01, (1 - visibleHalfH) * 0.6);

    this.camera.aspect = viewAspect;
    this.camera.fov = (2 * Math.atan(visibleHalfH / CAM_DIST) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerTarget.x = Math.max(-1, Math.min(1, _pointer.x));
    this.pointerTarget.y = Math.max(-1, Math.min(1, _pointer.y));
  }

  private hitTestRadio(): boolean {
    if (!this.radioHitMesh) return false;
    _raycaster.setFromCamera(_pointer, this.camera);
    return _raycaster.intersectObject(this.radioHitMesh, false).length > 0;
  }

  private onPointerMove(e: PointerEvent) {
    this.updatePointerNdc(e);
    const hovering = this.hitTestRadio();
    if (hovering !== this.isHoveringRadio) {
      this.isHoveringRadio = hovering;
      this.renderer.domElement.style.cursor = hovering ? 'pointer' : 'default';
      this.callbacks.onRadioHoverChange?.(hovering);
    }
  }

  private onPointerDown(e: PointerEvent) {
    this.updatePointerNdc(e);
    if (this.hitTestRadio()) {
      this.callbacks.onRadioClick?.();
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDownBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    for (const tex of this.extraTextures) tex.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else if (m.material) {
          m.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
