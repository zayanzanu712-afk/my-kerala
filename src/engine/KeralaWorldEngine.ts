import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  AnimalAnimState,
  AnimalSpecies,
  AnimationState,
  AvatarConfig,
  DistrictInfo,
  HomeDesign,
  MapLocation,
  RemotePlayerState,
  TimeOfDayPeriod,
  WeatherType,
} from '../game/types';
import { KERALA_DISTRICTS, WORLD_LOCATIONS, getNearestDistrict, getNearestLocation, getTerrainHeight } from '../game/worldData';
import { audioEngine } from '../lib/audio';
import { createAnimalRig, type AnimalRig } from './animalRig';
import {
  createAdventureParkSet,
  createAvatarRig,
  createBeachSpot,
  createCityStreetPlaza,
  createCoastalCliffFormation,
  createCoastalFortLandmark,
  createDamReservoirLandmark,
  createDistrictLandmark,
  createGymBuilding,
  createHeritageTemplePalace,
  createHillLookout,
  createHospitalBuilding,
  createKeralaBackwaterHouseboat,
  createKeralaBridge,
  createKeralaHouse,
  createLighthouseBeacon,
  createLodgeResort,
  createLuxury5StarVilla,
  createMasjidLandmark,
  createPaddyFieldPlot,
  createParkSet,
  createPartyStage,
  createSupermarketBuilding,
  createSwimmingPool,
  createTeaEstateSlopes,
  createTeaShop,
  createVehicleMesh,
  createVehicleShowroomBuilding,
  createWaterfallLandmark,
  createWildlifeReservePost,
  type AvatarRig,
  type LuxuryVillaRig,
} from './models';
import { createProceduralTextures, type ProceduralTextures } from './textures';

// Module-scope reusable math helpers (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export interface ScreenLabel {
  id: string;
  label: string;
  sublabel?: string;
  chatBubble?: string;
  x: number;
  y: number;
  isNpc?: boolean;
  uid?: string;
}

export interface NearbyInteractable {
  id: string;
  kind:
    | 'tea_shop'
    | 'pool'
    | 'park'
    | 'adventure_park'
    | 'coconut'
    | 'treasure'
    | 'world_coin'
    | 'mystery_box'
    | 'station'
    | 'home'
    | 'friend_home'
    | 'luxury_home'
    | 'minigame'
    | 'lodge'
    | 'party'
    | 'attraction'
    | 'beach'
    | 'hill_station'
    | 'backwater'
    | 'waterfall'
    | 'fort'
    | 'temple_palace'
    | 'dam'
    | 'tea_estate'
    | 'city_street'
    | 'wildlife'
    | 'restaurant'
    | 'shop'
    | 'masjid'
    | 'hospital'
    | 'supermarket'
    | 'gym_normal'
    | 'gym_luxury'
    | 'car_showroom'
    | 'bike_showroom';
  label: string;
  districtId: string;
  locationId?: string;
  x: number;
  z: number;
}

export interface EngineCallbacks {
  onDistrictChange: (district: DistrictInfo) => void;
  onNearbyChange: (item: NearbyInteractable | null) => void;
  onMoveBroadcast: (state: {
    x: number;
    y: number;
    z: number;
    ry: number;
    anim: AnimationState;
    district: string;
    locationId: string;
    locationName: string;
    activePetAnim: AnimalAnimState;
  }) => void;
  onLabelsUpdate: (labels: ScreenLabel[]) => void;
  onCollectiblePicked: (
    kind: 'coconut' | 'treasure' | 'world_coin' | 'diamond' | 'flower' | 'fruit',
    id: string
  ) => void;
  onMysteryBoxActivated?: (boxId: string) => void;
  onEnvironmentChange?: (period: TimeOfDayPeriod, weather: WeatherType) => void;
  onCollisionHurt?: (damage: number) => void;
  onPetClicked?: (isOwnedPet: boolean, species: AnimalSpecies, name?: string) => void;
}

interface RemoteRigEntry {
  state: RemotePlayerState;
  rig: AvatarRig;
  vehicleMesh?: THREE.Group;
  vehicleId?: string;
  vehicleColor?: string;
  petRig?: AnimalRig;
  petSpecies?: string;
  petColor?: string;
  petPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  targetRy: number;
}

interface WildlifeAgent {
  id: string;
  species: AnimalSpecies;
  label: string;
  rig: AnimalRig;
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  targetPos: THREE.Vector3;
  ry: number;
  radius: number;
  walkSpeed: number;
  runSpeed: number;
  state: AnimalAnimState;
  waitUntil: number;
  interactUntil: number;
  isWater: boolean;
  isFlying: boolean;
  baseAltitude: number;
  phase: number;
  bankAngle: number;
  pitchAngle: number;
}

interface CollectibleEntry {
  id: string;
  kind: 'coconut' | 'treasure' | 'world_coin' | 'diamond' | 'flower' | 'fruit';
  mesh: THREE.Group;
  x: number;
  z: number;
  respawnAt: number;
}

interface MysteryBoxEntry {
  id: string;
  mesh: THREE.Group;
  x: number;
  z: number;
  respawnAt: number;
}

interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

const RANDOM_WEATHER_POOL: WeatherType[] = [
  'sunny',
  'cloudy',
  'light_rain',
  'heavy_rain',
  'thunderstorm',
  'misty_morning',
];

export class KeralaWorldEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;

  // Lighting, Sky, Moon, Stars & Weather
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private moonMesh!: THREE.Mesh;
  private starsPoints!: THREE.Points;
  private roadMat!: THREE.MeshStandardMaterial;
  private weather: WeatherType = 'sunny';
  private autoWeather = true;
  private nextWeatherChangeAt = 0;
  private nextLightningAt = 0;
  private lightningFlash = 0;
  private nextNightSoundAt = 0;
  private timeOfDay = 0.42; // 0..1 (0.25 dawn, 0.5 noon, 0.75 sunset, 0.94 night)
  private currentPeriod: TimeOfDayPeriod = 'afternoon';
  private autoCycle = true;
  private rainPoints: THREE.Points;
  private rainGeo: THREE.BufferGeometry;
  private waterMesh: THREE.Mesh;
  private waterUniforms = { uTime: { value: 0 } };

  // Local Player
  private playerRig: AvatarRig;
  private playerPos = new THREE.Vector3(-22, 0.4, 8);
  private playerVelY = 0;
  private playerRy = Math.PI;
  private playerAnim: AnimationState = 'idle';
  private forcedEmoteAnim: AnimationState | null = null;
  private forcedEmoteUntil = 0;
  private activeVehicle: string | undefined;
  private activeVehicleColor: string | undefined;
  private vehicleGroup: THREE.Group | null = null;
  private vehicleSpeed = 0;
  private vehicleControls = { accelerate: false, brake: false, reverse: false };
  private lastCollisionHurtAt = 0;
  private activePet: AnimalSpecies | undefined;
  private activePetName: string | undefined;
  private activePetColor: string | undefined;
  private petRig: AnimalRig | null = null;
  private petPos = new THREE.Vector3(-24, 0.4, 8);
  private petRy = Math.PI;
  private petFollow = true;
  private petRoamTarget = new THREE.Vector3(-24, 0.4, 8);
  private petRoamWaitUntil = 0;
  private petAnim: AnimalAnimState = 'idle';
  private petInteractUntil = 0;
  private currentDistrict: DistrictInfo = KERALA_DISTRICTS[7];

  // Player Home (Regular or 5-Star Luxury Villa with TV, Bathroom & Servant)
  private homeGroup: THREE.Group;
  private friendHomeGroup: THREE.Group | null = null;
  private luxuryVillaRig: LuxuryVillaRig | null = null;
  private homeAnchor = new THREE.Vector3(-8, 0, 22);
  private friendHomeAnchor = new THREE.Vector3(14, 0, 22);
  private homeDesignState: HomeDesign;
  private tvPower = true;
  private tvChannel = 0;
  private tvVolume = 0.6;
  private bathroomDoorOpen = false;
  private lastTvDrawAt = 0;

  // Remote Players, NPCs, Wildlife, Colliders & Collectibles
  private remotePlayers = new Map<string, RemoteRigEntry>();
  private npcs: Array<{ id: string; name: string; role: string; rig: AvatarRig; homePos: THREE.Vector3; wanderRadius: number; phase: number }> = [];
  private wildlife: WildlifeAgent[] = [];
  private collectibles: CollectibleEntry[] = [];
  private mysteryBoxes: MysteryBoxEntry[] = [];
  private colliders: BoxCollider[] = [];
  private interactables: NearbyInteractable[] = [];
  private poolBounds: Array<{ x: number; z: number; hw: number; hd: number; y: number }> = [];
  private bridgeSurfaces: Array<{ x: number; z: number; hw: number; hd: number; deckY: number }> = [];
  private openingBoxes: Array<{ entry: MysteryBoxEntry; startedAt: number }> = [];
  private bonfireFlames: THREE.Mesh[] = [];
  private partyDiscos: Array<{ ringMat: THREE.MeshStandardMaterial; bulbs: THREE.Mesh[] }> = [];
  private houseWindowMats: THREE.MeshStandardMaterial[] = [];
  private waterfallSheets: THREE.Mesh[] = [];
  private streetLampBulbs: THREE.Mesh[] = [];
  private backwaterBoats: Array<{
    mesh: THREE.Group;
    baseX: number;
    baseZ: number;
    axis: 'x' | 'z';
    range: number;
    speed: number;
    phase: number;
  }> = [];
  private coastalFoamLine: THREE.Mesh | null = null;
  private dynamicLocationIds = new Set<string>();
  private customLocationsList: MapLocation[] = [];
  private passengerOfUid: string | null = null;
  private wasSwimming = false;
  private splashDrops: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }> = [];
  private waypointGroup: THREE.Group | null = null;
  private waypointRing: THREE.Mesh | null = null;

  // Input & Camera
  private keys = new Set<string>();
  private joystickInput = { x: 0, y: 0 };
  private cameraYaw = 0;
  private cameraPitch = 0.36;
  private cameraDist = 9.5;
  private camCurrentPos = new THREE.Vector3(-22, 5, 18);
  private camLookTarget = new THREE.Vector3(-22, 1.5, 8);
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointer = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private photoMode = false;
  private selfieMode = false;
  private photoWithPet = false;
  private lastBroadcastAt = 0;
  private lastLabelUpdateAt = 0;
  private clock = new THREE.Clock();

  constructor(
    container: HTMLElement,
    initialAvatar: AvatarConfig,
    initialHome: HomeDesign,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.homeDesignState = { ...initialHome };
    this.tvPower = initialHome.tvPower ?? true;
    this.tvChannel = initialHome.tvChannel ?? 0;
    this.tvVolume = initialHome.tvVolume ?? 0.6;
    this.bathroomDoorOpen = initialHome.bathroomDoorOpen ?? false;

    // 1. Software WebGL detection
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
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Studio IBL
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#87CEEB');
    this.scene.fog = new THREE.FogExp2('#9AD4EC', 0.0052);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      460
    );

    this.textures = createProceduralTextures(this.renderer);

    // 3. Lighting Rig, Moon & Starfield
    this.hemiLight = new THREE.HemisphereLight('#BAE6FD', '#3F6212', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFF7ED', 1.55);
    this.sunLight.position.set(45, 70, 35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 190;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#FEF9C3' })
    );
    this.moonMesh.visible = false;
    this.scene.add(this.moonMesh);

    const starCount = 320;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const rad = 180;
      starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * rad;
      starPos[i * 3 + 1] = Math.cos(phi) * rad + 18;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * rad;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starsPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#F8FAFC', size: 1.15, transparent: true, opacity: 0.9 })
    );
    this.starsPoints.visible = false;
    this.scene.add(this.starsPoints);

    // 4. Build Kerala Terrain, Ocean, Roads, Districts, Palms, Coins, Mystery Boxes
    this.waterMesh = this.buildTerrainAndWater();
    this.buildDistrictsAndProps();
    this.buildCoinsAndMysteryBoxes();
    this.buildInstancedFoliage();
    this.buildNpcsAndWildlife();

    // 5. Player Home (supports both standard houses + bathroom & 5-Star Luxury Villa)
    this.homeGroup = new THREE.Group();
    this.buildPlayerHome(initialHome);
    this.interactables.push({
      id: 'player_home',
      kind: 'home',
      label: initialHome.type === 'luxury_5star' ? 'Your 5-Star Luxury Home (TV / Servant / Bath)' : 'Your Kerala Home (Customize / Bathroom)',
      districtId: 'ernakulam',
      x: this.homeAnchor.x,
      z: this.homeAnchor.z + 5.2,
    });

    // 6. Local Player Avatar
    this.playerPos.y = getTerrainHeight(this.playerPos.x, this.playerPos.z);
    this.playerRig = createAvatarRig(initialAvatar, this.textures.contactShadow);
    this.playerRig.group.position.copy(this.playerPos);
    this.scene.add(this.playerRig.group);

    // 7. Rain Particle System
    const rainCount = 1200;
    const positions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 28;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: '#DBEAFE',
      size: 0.17,
      transparent: true,
      opacity: 0.72,
    });
    this.rainPoints = new THREE.Points(this.rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Pooled 3D water splash droplet particles
    const dropGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const dropMat = new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      emissive: '#38BDF8',
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 14; i++) {
      const dm = new THREE.Mesh(dropGeo, dropMat);
      dm.visible = false;
      this.scene.add(dm);
      this.splashDrops.push({ mesh: dm, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    this.nextWeatherChangeAt = performance.now() + 85_000;

    // Pre-compile shaders on real GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.attachEvents();
    this.tick();
  }

  private addBoxCollider(cx: number, cz: number, hw: number, hd: number, tag?: string) {
    this.colliders.push({
      minX: cx - hw,
      maxX: cx + hw,
      minZ: cz - hd,
      maxZ: cz + hd,
      tag,
    });
  }

  private buildPlayerHome(design: HomeDesign) {
    this.homeAnchor.y = getTerrainHeight(this.homeAnchor.x, this.homeAnchor.z);
    if (this.homeGroup.parent) this.scene.remove(this.homeGroup);
    this.luxuryVillaRig = null;
    this.houseWindowMats = [];

    if (design.type === 'luxury_5star') {
      const villa = createLuxury5StarVilla(design, this.textures);
      villa.group.position.copy(this.homeAnchor);
      this.homeGroup = villa.group;
      this.luxuryVillaRig = villa;
      this.scene.add(this.homeGroup);
      // Private 5-star pool swim bounds (deduplicated on rebuild)
      const hx = this.homeAnchor.x - 5.2;
      const hz = this.homeAnchor.z + 3.2;
      this.poolBounds = this.poolBounds.filter(
        (pb) => Math.abs(pb.x - hx) > 0.05 || Math.abs(pb.z - hz) > 0.05
      );
      this.poolBounds.push({
        x: hx,
        z: hz,
        hw: 2.3,
        hd: 1.7,
        y: this.homeAnchor.y + 0.15,
      });
      // Outer structural colliders leaving porch & rooms accessible
      this.addBoxCollider(this.homeAnchor.x, this.homeAnchor.z - 4.4, 5.2, 0.5);
    } else {
      this.homeGroup = createKeralaHouse(design, this.textures);
      this.homeGroup.position.copy(this.homeAnchor);
      if (Array.isArray(this.homeGroup.userData?.windowMats)) {
        this.houseWindowMats = this.homeGroup.userData.windowMats as THREE.MeshStandardMaterial[];
      }
      const bDoor = this.homeGroup.userData?.bathroomDoor as THREE.Group | undefined;
      if (bDoor) {
        bDoor.rotation.y = this.bathroomDoorOpen ? Math.PI * 0.46 : 0;
      }
      const hx = this.homeAnchor.x - 5.2;
      const hz = this.homeAnchor.z + 3.2;
      this.poolBounds = this.poolBounds.filter(
        (pb) => Math.abs(pb.x - hx) > 0.05 || Math.abs(pb.z - hz) > 0.05
      );
      this.scene.add(this.homeGroup);
      // House side/back walls with open front porch
      this.addBoxCollider(this.homeAnchor.x, this.homeAnchor.z - 2.6, 3.8, 0.5);
      this.addBoxCollider(this.homeAnchor.x - 3.6, this.homeAnchor.z, 0.4, 2.5);
      this.addBoxCollider(this.homeAnchor.x + 3.6, this.homeAnchor.z, 0.4, 2.5);
    }
  }

  private buildTerrainAndWater(): THREE.Mesh {
    // High-resolution Kerala world terrain mesh (340 x 680 meters centered at x=20, z=-30)
    const width = 340;
    const depth = 680;
    const offsetX = 20;
    const offsetZ = -30;
    const segX = 128;
    const segZ = 240;
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const wetSand = new THREE.Color('#CBB286');
    const beachSand = new THREE.Color('#E6CFA0');
    const highlandGreen = new THREE.Color('#265E32');
    const peakSlate = new THREE.Color('#475E54');
    const lowlandGreen = new THREE.Color('#3E7E3D');
    const lushTint = new THREE.Color('#2F6E39');

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + offsetX;
      const wz = pos.getZ(i) + offsetZ;
      const y = getTerrainHeight(wx, wz);
      pos.setY(i, y);

      const mottle = 0.5 + 0.5 * Math.sin(wx * 0.11 + wz * 0.08);
      if (y < 0.16 && wx < -42) {
        _color.copy(wetSand).lerp(beachSand, Math.max(0, y / 0.16));
      } else if (wx < -44) {
        // Golden coastal beach sand with subtle sun-warmed variation
        _color.copy(beachSand).offsetHSL(0, 0, (mottle - 0.5) * 0.04);
      } else if (y > 4.2) {
        // High Western Ghats tea ridges & misty granite peaks
        const peakBlend = Math.min(1, (y - 4.2) / 3.8);
        _color.copy(highlandGreen).lerp(peakSlate, peakBlend * 0.65);
      } else if (wx > 42) {
        // Deep tea-estate & Western Ghats forest green
        _color.copy(highlandGreen).lerp(lushTint, mottle * 0.35);
      } else {
        // Lush tropical Kerala lowlands & coconut groves
        _color.copy(lowlandGreen).lerp(lushTint, mottle * 0.45);
      }
      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.textures.grass,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.position.set(offsetX, 0, offsetZ);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Arabian Sea & Backwaters animated water plane at y = -0.05
    const waterGeo = new THREE.PlaneGeometry(260, 720, 48, 96);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#0891B2',
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.88,
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterUniforms.uTime;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(position.x * 0.25 + uTime * 1.8) * 0.12 + cos(position.z * 0.22 + uTime * 1.4) * 0.12;`
      );
    };
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(-165, -0.05, offsetZ);
    water.receiveShadow = true;
    this.scene.add(water);

    // Coastal surf foam ribbon gently tracing the Arabian Sea shoreline
    const foamSegs = 110;
    const foamGeo = new THREE.PlaneGeometry(2.8, 550, 1, foamSegs);
    foamGeo.rotateX(-Math.PI / 2);
    const foamPos = foamGeo.attributes.position;
    for (let i = 0; i < foamPos.count; i++) {
      const wz = foamPos.getZ(i) - 30;
      const coastX = -54 + Math.sin(wz * 0.025) * 3;
      foamPos.setX(i, foamPos.getX(i) + coastX + 0.35);
    }
    foamGeo.computeVertexNormals();
    const foamMat = new THREE.MeshStandardMaterial({
      color: '#E0F2FE',
      emissive: '#BAE6FD',
      emissiveIntensity: 0.18,
      roughness: 0.4,
      transparent: true,
      opacity: 0.44,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.coastalFoamLine = new THREE.Mesh(foamGeo, foamMat);
    this.coastalFoamLine.position.set(0, 0.02, -30);
    this.scene.add(this.coastalFoamLine);

    // Terrain-conforming Kerala Highway Network & Laterite Shoulders connecting all 14 districts
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.road,
      roughness: 0.78,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const shoulderMat = new THREE.MeshStandardMaterial({
      color: '#A16227',
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: 1,
    });

    const addSegmentedRoad = (ax: number, az: number, bx: number, bz: number, roadWidth = 4.2) => {
      const totalDx = bx - ax;
      const totalDz = bz - az;
      const totalLen = Math.hypot(totalDx, totalDz);
      if (totalLen < 2) return;
      const steps = Math.max(1, Math.ceil(totalLen / 9));
      const yaw = Math.atan2(totalDx, totalDz);

      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const x0 = ax + totalDx * t0;
        const z0 = az + totalDz * t0;
        const x1 = ax + totalDx * t1;
        const z1 = az + totalDz * t1;
        const y0 = getTerrainHeight(x0, z0);
        const y1 = getTerrainHeight(x1, z1);
        const segHoriz = totalLen / steps;
        const dy = y1 - y0;
        const segLen3D = Math.hypot(segHoriz, dy) + 0.18;
        const pitch = -Math.atan2(dy, segHoriz);

        const seg = new THREE.Mesh(new THREE.BoxGeometry(roadWidth, 0.12, segLen3D), this.roadMat!);
        seg.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.06, (z0 + z1) / 2);
        seg.rotation.order = 'YXZ';
        seg.rotation.y = yaw;
        seg.rotation.x = pitch;
        seg.receiveShadow = true;
        this.scene.add(seg);

        const shoulder = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 1.0, 0.08, segLen3D), shoulderMat);
        shoulder.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.02, (z0 + z1) / 2);
        shoulder.rotation.order = 'YXZ';
        shoulder.rotation.y = yaw;
        shoulder.rotation.x = pitch;
        shoulder.receiveShadow = true;
        this.scene.add(shoulder);
      }
    };

    for (let i = 0; i < KERALA_DISTRICTS.length - 1; i++) {
      const a = KERALA_DISTRICTS[i];
      const b = KERALA_DISTRICTS[i + 1];
      addSegmentedRoad(a.x, a.z, b.x, b.z, 4.4);
    }

    // East-West Highland & Backwater Connectors
    const byId = new Map(KERALA_DISTRICTS.map((d) => [d.id, d]));
    const spurs: Array<[string, string]> = [
      ['kozhikode', 'wayanad'],
      ['thrissur', 'palakkad'],
      ['ernakulam', 'idukki'],
      ['kottayam', 'idukki'],
      ['kollam', 'pathanamthitta'],
    ];
    spurs.forEach(([idA, idB]) => {
      const a = byId.get(idA);
      const b = byId.get(idB);
      if (a && b) addSegmentedRoad(a.x, a.z, b.x, b.z, 3.6);
    });

    // Scenic Kerala Backwater Lagoons, Winding Rivers & Walkable Arched Bridges
    const canalWaterMat = new THREE.MeshPhysicalMaterial({
      color: '#0E7490',
      roughness: 0.12,
      metalness: 0.14,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.87,
    });
    const riverBankMat = new THREE.MeshStandardMaterial({ color: '#1E5B32', roughness: 0.92 });

    const addRiverRibbon = (pts: Array<[number, number]>, width: number, yOffset = 0.05) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[i + 1];
        const dx = x1 - x0;
        const dz = z1 - z0;
        const len = Math.hypot(dx, dz) + 0.6;
        const yaw = Math.atan2(dx, dz);
        const mx = (x0 + x1) / 2;
        const mz = (z0 + z1) / 2;
        const baseY = Math.min(getTerrainHeight(x0, z0), getTerrainHeight(x1, z1), getTerrainHeight(mx, mz)) + yOffset;

        const strip = new THREE.Mesh(new THREE.PlaneGeometry(width, len), canalWaterMat);
        strip.rotation.x = -Math.PI / 2;
        strip.rotation.z = -yaw;
        strip.position.set(mx, baseY, mz);
        strip.receiveShadow = true;
        this.scene.add(strip);

        // Soft vegetated riverbanks along outer edges
        const bank = new THREE.Mesh(new THREE.BoxGeometry(width + 1.4, 0.08, len), riverBankMat);
        bank.position.set(mx, baseY - 0.05, mz);
        bank.rotation.y = yaw;
        this.scene.add(bank);
      }
    };

    // Periyar River Channel (Fort Kochi harbor eastwards under bridge)
    addRiverRibbon(
      [
        [-56, 6],
        [-36, 6],
        [-22, 8],
        [-10, 12],
      ],
      8.6
    );
    // Bharathapuzha River Channel (Thrissur-Palakkad plains)
    addRiverRibbon(
      [
        [-54, -56],
        [-34, -54],
        [-14, -55],
        [6, -54],
        [24, -52],
      ],
      6.4
    );
    // Vembanad Backwater Lagoon (Kumarakom to Punnamada / Alappuzha)
    addRiverRibbon(
      [
        [-34, 46],
        [-24, 54],
        [-16, 54],
        [-12, 66],
        [-22, 82],
        [-22, 98],
        [-29, 114],
      ],
      9.4
    );
    // Ashtamudi Backwater Estuary (Kollam)
    addRiverRibbon(
      [
        [-55, 162],
        [-38, 162],
        [-24, 162],
        [-12, 160],
      ],
      8.8
    );

    const bridgeSpots: Array<{ x: number; z: number; rotY: number }> = [
      { x: -36, z: 6, rotY: Math.PI / 2 },    // Fort Kochi coastal canal
      { x: -16, z: 54, rotY: 0 },             // Kumarakom backwaters
      { x: -22, z: 98, rotY: 0 },             // Alappuzha Punnamada crossing
      { x: -24, z: 162, rotY: Math.PI / 2 },  // Ashtamudi backwaters
    ];
    bridgeSpots.forEach((bs) => {
      const baseY = getTerrainHeight(bs.x, bs.z);
      const bridge = createKeralaBridge(14, 3.8, this.textures);
      bridge.position.set(bs.x, baseY, bs.z);
      bridge.rotation.y = bs.rotY;
      this.scene.add(bridge);

      const alongZ = Math.abs(Math.sin(bs.rotY)) < 0.5;
      this.bridgeSurfaces.push({
        x: bs.x,
        z: bs.z,
        hw: alongZ ? 2.0 : 6.8,
        hd: alongZ ? 6.8 : 2.0,
        deckY: baseY + 0.94,
      });
      // Thin bridge side rail colliders so player walks straight across safely
      if (alongZ) {
        this.addBoxCollider(bs.x - 1.95, bs.z, 0.25, 4.2);
        this.addBoxCollider(bs.x + 1.95, bs.z, 0.25, 4.2);
      } else {
        this.addBoxCollider(bs.x, bs.z - 1.95, 4.2, 0.25);
        this.addBoxCollider(bs.x, bs.z + 1.95, 4.2, 0.25);
      }
    });

    // Animated 3D Kettuvallam Backwater Houseboats gliding through Kerala canals & lagoon
    const houseboatRoutes: Array<{
      x: number;
      z: number;
      axis: 'x' | 'z';
      range: number;
      speed: number;
      phase: number;
    }> = [
      { x: -45, z: 6, axis: 'x', range: 5.5, speed: 0.24, phase: 0.2 },
      { x: -22, z: 78, axis: 'z', range: 11.0, speed: 0.2, phase: 1.4 },
      { x: -34, z: 162, axis: 'x', range: 6.0, speed: 0.22, phase: 2.7 },
      { x: -64, z: 42, axis: 'z', range: 16.0, speed: 0.18, phase: 4.1 },
    ];
    houseboatRoutes.forEach((hr) => {
      const boat = createKeralaBackwaterHouseboat(this.textures);
      const waterY = hr.x < -55 ? 0.0 : getTerrainHeight(hr.x, hr.z) + 0.06;
      boat.position.set(hr.x, waterY, hr.z);
      this.scene.add(boat);
      this.backwaterBoats.push({
        mesh: boat,
        baseX: hr.x,
        baseZ: hr.z,
        axis: hr.axis,
        range: hr.range,
        speed: hr.speed,
        phase: hr.phase,
      });
    });

    return water;
  }

  private buildDistrictsAndProps() {
    const plazaMat = new THREE.MeshStandardMaterial({ color: '#E5DEC9', roughness: 0.85 });
    const pookalamMat = new THREE.MeshStandardMaterial({
      map: this.textures.pookalam,
      transparent: true,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const coconutMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.2, metalness: 0.85 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.7 });

    KERALA_DISTRICTS.forEach((d, idx) => {
      const baseH = getTerrainHeight(d.x, d.z);

      // District central plaza disc
      const plaza = new THREE.Mesh(new THREE.CylinderGeometry(16, 16.4, 0.16, 24), plazaMat);
      plaza.position.set(d.x, baseH + 0.05, d.z);
      plaza.receiveShadow = true;
      this.scene.add(plaza);

      // Glowing Night Street Lamps around each plaza
      [-13, 13].forEach((lx) => {
        const sx = d.x + lx;
        const sz = d.z + (lx > 0 ? -10 : 10);
        const sy = getTerrainHeight(sx, sz);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), poleMat);
        post.position.set(sx, sy + 1.8, sz);
        const bulbMat = new THREE.MeshStandardMaterial({
          color: '#FEF3C7',
          emissive: '#F59E0B',
          emissiveIntensity: 0.2,
          roughness: 0.3,
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), bulbMat);
        bulb.position.set(sx, sy + 3.65, sz);
        this.scene.add(post, bulb);
        this.streetLampBulbs.push(bulb);
        this.addBoxCollider(sx, sz, 0.35, 0.35);
      });

      // Unique District Landmark
      const landmark = createDistrictLandmark(d, this.textures);
      landmark.position.set(d.x - 10, baseH, d.z - 8);
      this.scene.add(landmark);
      this.addBoxCollider(d.x - 10, d.z - 8, 2.2, 2.2);

      // Kerala Tea Shop (Chaya Kada)
      if (d.hasTeaShop) {
        const teaShop = createTeaShop(this.textures);
        teaShop.position.set(d.x + 9, baseH, d.z - 6);
        teaShop.rotation.y = -0.35;
        this.scene.add(teaShop);
        this.addBoxCollider(d.x + 9, d.z - 6, 2.4, 1.8);
        this.interactables.push({
          id: `tea_${d.id}`,
          kind: 'tea_shop',
          label: `${d.name} Chaya Kada — Tea & Samosa (10 Coins)`,
          districtId: d.id,
          x: d.x + 8,
          z: d.z - 3,
        });
      }

      // Park & Garden
      if (d.hasPark && idx % 2 === 1) {
        const park = createParkSet(this.textures);
        park.position.set(d.x + 11, baseH, d.z + 10);
        this.scene.add(park);
        this.addBoxCollider(d.x + 11, d.z + 10, 2.3, 2.3);
        this.addBoxCollider(d.x + 11 - 4.6, d.z + 10 - 3.5, 1.3, 0.7);
        this.interactables.push({
          id: `park_${d.id}`,
          kind: 'park',
          label: `${d.name} Public Garden — Sit & Relax`,
          districtId: d.id,
          x: d.x + 11,
          z: d.z + 10,
        });
      }

      // Swimming Pool
      if (d.hasPool) {
        const pool = createSwimmingPool(this.textures);
        pool.position.set(d.x - 12, baseH, d.z + 12);
        this.scene.add(pool);
        this.poolBounds.push({ x: d.x - 12, z: d.z + 12, hw: 5.0, hd: 3.0, y: baseH + 0.25 });
        this.interactables.push({
          id: `pool_${d.id}`,
          kind: 'pool',
          label: `${d.name} Swimming Pool — Swim Challenge`,
          districtId: d.id,
          x: d.x - 12,
          z: d.z + 12,
        });
      }

      // Festival Onam Pookalam carpet in Ernakulam & Thrissur
      if (d.id === 'ernakulam' || d.id === 'thrissur') {
        const pookalam = new THREE.Mesh(new THREE.CircleGeometry(3.8, 24), pookalamMat);
        pookalam.rotation.x = -Math.PI / 2;
        pookalam.position.set(d.x, baseH + 0.16, d.z);
        this.scene.add(pookalam);
      }

      // Transport Station Signpost
      this.interactables.push({
        id: `station_${d.id}`,
        kind: 'station',
        label: `${d.name} ${d.hasStation.toUpperCase()} Station — Fast Travel Map`,
        districtId: d.id,
        x: d.x,
        z: d.z + 13,
      });

      // Collectible Coconuts (3 per district)
      for (let c = 0; c < 3; c++) {
        const ang = (c / 3) * Math.PI * 2 + idx;
        const cx = d.x + Math.cos(ang) * 19;
        const cz = d.z + Math.sin(ang) * 19;
        const cg = new THREE.Group();
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), coconutMat);
        nut.position.y = 0.35;
        nut.castShadow = true;
        cg.add(nut);
        cg.position.set(cx, getTerrainHeight(cx, cz), cz);
        this.scene.add(cg);
        this.collectibles.push({
          id: `coco_${d.id}_${c}`,
          kind: 'coconut',
          mesh: cg,
          x: cx,
          z: cz,
          respawnAt: 0,
        });
      }

      // Hidden Treasure Chest (1 per district)
      const tx = d.x - 18;
      const tz = d.z - 16;
      const tg = new THREE.Group();
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.65), goldMat);
      chest.position.y = 0.3;
      chest.castShadow = true;
      tg.add(chest);
      tg.position.set(tx, getTerrainHeight(tx, tz), tz);
      this.scene.add(tg);
      this.collectibles.push({
        id: `treas_${d.id}`,
        kind: 'treasure',
        mesh: tg,
        x: tx,
        z: tz,
        respawnAt: 0,
      });
    });

    // Emerald Paddy Fields across Kuttanad, Palakkad & Wayanad plains
    const paddyPlots: Array<{ x: number; z: number; rotY: number }> = [
      { x: -34, z: 34, rotY: 0.12 },
      { x: -12, z: -46, rotY: -0.08 },
      { x: -4, z: 92, rotY: 0.05 },
      { x: 8, z: 60, rotY: -0.2 },
      { x: 38, z: -118, rotY: 0.18 },
    ];
    paddyPlots.forEach((pp) => {
      const py = getTerrainHeight(pp.x, pp.z);
      const plot = createPaddyFieldPlot(this.textures);
      plot.position.set(pp.x, py, pp.z);
      plot.rotation.y = pp.rotY;
      this.scene.add(plot);
    });

    // Residential Kerala Village Cottages & Homesteads along district lanes
    const villageHomes: Array<{
      x: number;
      z: number;
      rotY: number;
      wallColor: string;
      roofColor: string;
      type: HomeDesign['type'];
    }> = [
      { x: -32, z: 22, rotY: 0.35, wallColor: '#FEF3C7', roofColor: '#9A3412', type: 'traditional_nalukettu' },
      { x: 28, z: 12, rotY: -0.45, wallColor: '#F5EFE6', roofColor: '#B45309', type: 'modern_villa' },
      { x: -14, z: 68, rotY: 0.18, wallColor: '#ECFDF5', roofColor: '#7C2D12', type: 'village_cottage' },
      { x: 22, z: -62, rotY: -0.25, wallColor: '#FFFBEB', roofColor: '#991B1B', type: 'beach_house' },
    ];
    villageHomes.forEach((vh) => {
      const vy = getTerrainHeight(vh.x, vh.z);
      const house = createKeralaHouse(
        { type: vh.type, wallColor: vh.wallColor, roofColor: vh.roofColor },
        this.textures
      );
      house.position.set(vh.x, vy, vh.z);
      house.rotation.y = vh.rotY;
      this.scene.add(house);
      this.addBoxCollider(vh.x, vh.z, 3.6, 2.5);
    });

    // Dramatic Laterite Coastal Cliffs (Varkala, Kappil, Muzhappilangad, Bekal)
    const coastalCliffs: Array<{ x: number; z: number; rotY: number; scale: number }> = [
      { x: -48.5, z: 196, rotY: Math.PI * 0.45, scale: 1.15 },
      { x: -47.5, z: 174, rotY: Math.PI * 0.52, scale: 0.95 },
      { x: -46.5, z: -206, rotY: Math.PI * 0.48, scale: 1.0 },
      { x: -46.5, z: -266, rotY: Math.PI * 0.44, scale: 1.1 },
    ];
    coastalCliffs.forEach((cf) => {
      const cliff = createCoastalCliffFormation(this.textures);
      cliff.scale.setScalar(cf.scale);
      cliff.position.set(cf.x, getTerrainHeight(cf.x, cf.z) - 0.15, cf.z);
      cliff.rotation.y = cf.rotY;
      this.scene.add(cliff);
      this.addBoxCollider(cf.x, cf.z, 4.2 * cf.scale, 2.6 * cf.scale);
    });

    // Connected 3D Adventure Map Locations (all 99 real places + dynamic OpenStreetMap places)
    WORLD_LOCATIONS.forEach((loc) => {
      this.spawnLocationInWorld(loc);
    });
  }

  private spawnLocationInWorld(loc: MapLocation) {
    if (this.dynamicLocationIds.has(loc.id)) return;
    this.dynamicLocationIds.add(loc.id);

    const parentDist = KERALA_DISTRICTS.find((d) => d.id === loc.districtId);
    const locY = getTerrainHeight(loc.x, loc.z);

    if (parentDist) {
      const dx = loc.x - parentDist.x;
      const dz = loc.z - parentDist.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 6 && dist < 85) {
        const pathMat = new THREE.MeshStandardMaterial({
          color: '#D6B88D',
          roughness: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        const pathMesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, dist), pathMat);
        const mx = (loc.x + parentDist.x) / 2;
        const mz = (loc.z + parentDist.z) / 2;
        pathMesh.position.set(mx, getTerrainHeight(mx, mz) + 0.03, mz);
        pathMesh.rotation.y = Math.atan2(dx, dz);
        this.scene.add(pathMesh);
      }
    }

    const propX = loc.x;
    const propZ = loc.z - 4.8;
    const propY = getTerrainHeight(propX, propZ);
    const style = loc.landmarkStyle || loc.category;

    let kind: NearbyInteractable['kind'] = 'attraction';

    if (style === 'waterfall') {
      const wf = createWaterfallLandmark(loc.accentColor, this.textures);
      wf.group.position.set(propX, propY, propZ);
      this.scene.add(wf.group);
      this.waterfallSheets.push(wf.waterSheet);
      this.addBoxCollider(propX, propZ, 3.2, 2.4);
      kind = 'waterfall';
    } else if (style === 'fort') {
      const fort = createCoastalFortLandmark(loc.accentColor, this.textures);
      fort.position.set(propX, propY, propZ);
      this.scene.add(fort);
      this.addBoxCollider(propX, propZ, 3.4, 3.0);
      kind = 'fort';
    } else if (style === 'temple_palace') {
      const heritage = createHeritageTemplePalace(loc.accentColor, this.textures);
      heritage.position.set(propX, propY, propZ);
      this.scene.add(heritage);
      this.addBoxCollider(propX, propZ, 3.2, 3.2);
      kind = 'temple_palace';
    } else if (style === 'dam') {
      const dam = createDamReservoirLandmark(loc.accentColor);
      dam.position.set(propX, propY, propZ);
      this.scene.add(dam);
      this.addBoxCollider(propX, propZ, 4.2, 1.8);
      kind = 'dam';
    } else if (style === 'tea_estate') {
      const estate = createTeaEstateSlopes(loc.accentColor, this.textures);
      estate.position.set(propX, propY, propZ);
      this.scene.add(estate);
      kind = 'tea_estate';
    } else if (style === 'city_street' || style === 'shop' || style === 'restaurant') {
      const street = createCityStreetPlaza(loc.accentColor, this.textures);
      street.position.set(propX, propY, propZ);
      this.scene.add(street);
      this.addBoxCollider(propX, propZ, 2.8, 2.0);
      kind = style === 'restaurant' ? 'restaurant' : style === 'shop' ? 'shop' : 'city_street';
    } else if (style === 'wildlife') {
      const post = createWildlifeReservePost(loc.accentColor, this.textures);
      post.position.set(propX, propY, propZ);
      this.scene.add(post);
      this.addBoxCollider(propX, propZ, 2.2, 1.8);
      kind = 'wildlife';
    } else if (style === 'lighthouse') {
      const lh = createLighthouseBeacon(loc.accentColor, this.textures);
      lh.position.set(propX, propY, propZ);
      this.scene.add(lh);
      this.addBoxCollider(propX, propZ, 1.6, 1.6);
      kind = loc.category === 'beach' ? 'beach' : 'attraction';
    } else if (style === 'tea_shop') {
      const distToDistrictTea = parentDist
        ? Math.hypot(loc.x - (parentDist.x + 8), loc.z - (parentDist.z - 3))
        : 99;
      if (distToDistrictTea > 8) {
        const shop = createTeaShop(this.textures);
        shop.position.set(propX, propY, propZ);
        this.scene.add(shop);
        this.addBoxCollider(propX, propZ, 2.4, 1.8);
      }
      kind = 'tea_shop';
    } else if (style === 'lodge') {
      const lodge = createLodgeResort(loc.accentColor, this.textures);
      lodge.position.set(propX, propY, propZ);
      this.scene.add(lodge);
      this.addBoxCollider(propX, propZ, 3.0, 2.4);
      kind = 'lodge';
    } else if (style === 'party') {
      const party = createPartyStage(loc.accentColor, this.textures);
      party.group.position.set(propX, propY, propZ);
      this.scene.add(party.group);
      this.bonfireFlames.push(party.flame);
      this.partyDiscos.push({ ringMat: party.discoRingMat, bulbs: party.discoBulbs });
      this.addBoxCollider(propX - 3.8, propZ - 2.5, 0.7, 0.6);
      this.addBoxCollider(propX + 3.8, propZ - 2.5, 0.7, 0.6);
      kind = 'party';
    } else if (style === 'hill_station') {
      const lookout = createHillLookout(loc.accentColor, this.textures);
      lookout.position.set(propX, propY, propZ);
      this.scene.add(lookout);
      this.addBoxCollider(propX, propZ, 1.8, 1.8);
      kind = 'hill_station';
    } else if (style === 'beach') {
      const beach = createBeachSpot(loc.accentColor, this.textures);
      beach.position.set(propX, locY, propZ);
      this.scene.add(beach);
      kind = 'beach';
    } else if (style === 'backwater') {
      const pierBoat = createVehicleMesh('veh_boat');
      pierBoat.scale.set(1.2, 1.2, 1.2);
      pierBoat.position.set(loc.x - 5.5, -0.05, loc.z);
      this.scene.add(pierBoat);
      kind = 'backwater';
    } else if (style === 'park') {
      const park = createParkSet(this.textures);
      park.position.set(propX, propY, propZ);
      this.scene.add(park);
      this.addBoxCollider(propX, propZ, 2.3, 2.3);
      kind = 'park';
    } else if (style === 'adventure_park') {
      const adv = createAdventureParkSet(this.textures);
      adv.position.set(propX, propY, propZ);
      this.scene.add(adv);
      const advPool = createSwimmingPool(this.textures);
      advPool.position.set(propX + 7.5, propY, propZ);
      this.scene.add(advPool);
      this.poolBounds.push({ x: propX + 7.5, z: propZ, hw: 5.0, hd: 3.0, y: propY + 0.25 });
      this.addBoxCollider(propX - 3.0, propZ - 3.0, 1.6, 1.6);
      this.addBoxCollider(propX + 2.5, propZ - 2.8, 1.4, 1.4);
      kind = 'adventure_park';
    } else if (style === 'masjid') {
      const masjid = createMasjidLandmark(this.textures);
      masjid.position.set(propX, propY, propZ);
      this.scene.add(masjid);
      // Keep prayer entrance open while side walls are solid
      this.addBoxCollider(propX - 4.2, propZ, 0.7, 3.8);
      this.addBoxCollider(propX + 4.2, propZ, 0.7, 3.8);
      this.addBoxCollider(propX, propZ - 3.8, 4.4, 0.7);
      kind = 'masjid';
    } else if (style === 'hospital') {
      const hosp = createHospitalBuilding(this.textures);
      hosp.position.set(propX, propY, propZ);
      this.scene.add(hosp);
      this.addBoxCollider(propX, propZ - 1.5, 4.2, 2.2);
      kind = 'hospital';
    } else if (style === 'supermarket') {
      const market = createSupermarketBuilding(this.textures);
      market.position.set(propX, propY, propZ);
      this.scene.add(market);
      this.addBoxCollider(propX, propZ - 1.2, 4.0, 2.0);
      kind = 'supermarket';
    } else if (style === 'gym_normal' || style === 'gym_luxury') {
      const isLux = style === 'gym_luxury';
      const gym = createGymBuilding(isLux, this.textures);
      gym.position.set(propX, propY, propZ);
      this.scene.add(gym);
      this.addBoxCollider(propX, propZ - 1.5, 3.6, 1.8);
      kind = isLux ? 'gym_luxury' : 'gym_normal';
    } else if (style === 'car_showroom' || style === 'bike_showroom') {
      const isCar = style === 'car_showroom';
      const showroom = createVehicleShowroomBuilding(isCar, this.textures);
      showroom.position.set(propX, propY, propZ);
      this.scene.add(showroom);
      const displayVeh = createVehicleMesh(isCar ? 'veh_car_luxury_sport' : 'veh_bike_super');
      displayVeh.position.set(propX, propY + 0.25, propZ + 0.5);
      displayVeh.rotation.y = 0.5;
      this.scene.add(displayVeh);
      this.addBoxCollider(propX, propZ - 1.5, 4.2, 1.8);
      kind = isCar ? 'car_showroom' : 'bike_showroom';
    } else if (style === 'luxury_home') {
      const showVilla = createLuxury5StarVilla(
        {
          type: 'luxury_5star',
          wallColor: '#FAF5EE',
          roofColor: '#0F172A',
          tvPower: true,
        },
        this.textures
      );
      showVilla.group.position.set(propX, propY, propZ);
      this.scene.add(showVilla.group);
      this.poolBounds.push({ x: propX - 5.2, z: propZ + 3.2, hw: 2.3, hd: 1.7, y: propY + 0.15 });
      this.addBoxCollider(propX, propZ - 4.4, 5.2, 0.5);
      kind = 'luxury_home';
    } else {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(3.8, 4.1, 0.2, 18),
        new THREE.MeshStandardMaterial({ color: '#E5DEC9', roughness: 0.85 })
      );
      pad.position.set(loc.x, locY + 0.08, loc.z);
      pad.receiveShadow = true;
      this.scene.add(pad);
      if (parentDist) {
        const spotMark = createDistrictLandmark(parentDist, this.textures);
        spotMark.scale.setScalar(0.8);
        spotMark.position.set(propX, propY, propZ);
        this.scene.add(spotMark);
      }
      kind = 'attraction';
    }

    this.interactables.push({
      id: loc.id,
      kind,
      label: `${loc.name} — ${loc.activityLabel}`,
      districtId: loc.districtId,
      locationId: loc.id,
      x: loc.x,
      z: loc.z,
    });
  }

  private buildCoinsAndMysteryBoxes() {
    // 1. Random spinning 3D Gold Coins across Kerala parks, roadsides, beaches & central village
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: '#D97706',
      emissiveIntensity: 0.35,
      metalness: 0.85,
      roughness: 0.2,
    });
    const coinCoords: Array<[number, number]> = [
      [-18, 10], [-14, 14], [-25, 4], [-10, 4], [-4, 10], [2, 16], [-28, -8],
      [-20, -16], [10, 8], [16, -2], [-6, -12], [6, -18], [-34, 16], [-38, -2],
      [-20, 48], [-18, 92], [-46, 222], [64, 14], [-44, -210], [54, -176],
      [14, -74], [-38, -110], [22, 128], [-12, 162],
    ];
    coinCoords.forEach(([cx, cz], idx) => {
      const g = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 16), coinMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.y = 0.65;
      disc.castShadow = true;
      g.add(disc);
      g.position.set(cx, getTerrainHeight(cx, cz), cz);
      this.scene.add(g);
      this.collectibles.push({
        id: `wcoin_${idx}`,
        kind: 'world_coin',
        mesh: g,
        x: cx,
        z: cz,
        respawnAt: 0,
      });
    });

    // 2. Glowing 3D Mystery Diamond Boxes across parks, beaches, and central hubs
    const boxBodyMat = new THREE.MeshStandardMaterial({
      color: '#7C3AED',
      emissive: '#6D28D9',
      emissiveIntensity: 0.45,
      metalness: 0.55,
      roughness: 0.25,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0EA5E9',
      emissiveIntensity: 0.75,
      metalness: 0.85,
      roughness: 0.15,
    });
    const mysteryCoords: Array<[number, number]> = [
      [-12, 6], [-2, 4], [12, 6], [-26, 20], [-30, -12],
      [20, -8], [-22, 92], [-45, 224], [62, 18], [-42, -214],
    ];
    mysteryCoords.forEach(([mx, mz], idx) => {
      const mg = new THREE.Group();
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.95), boxBodyMat);
      cube.position.y = 0.39;
      cube.castShadow = true;
      const band1 = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, 1.02), trimMat);
      band1.position.y = 0.52;

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.8, -0.47);
      const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.98), trimMat);
      lidMesh.position.set(0, 0.1, 0.47);
      lidPivot.add(lidMesh);

      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), trimMat);
      diamond.position.y = 1.48;
      const innerDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), trimMat);
      innerDiamond.position.y = 0.65;
      innerDiamond.visible = false;

      mg.add(cube, band1, lidPivot, diamond, innerDiamond);
      mg.position.set(mx, getTerrainHeight(mx, mz), mz);
      mg.userData = { mysteryBoxId: `mbox_${idx}`, lidPivot, innerDiamond };
      this.scene.add(mg);
      this.mysteryBoxes.push({
        id: `mbox_${idx}`,
        mesh: mg,
        x: mx,
        z: mz,
        respawnAt: 0,
      });
      this.interactables.push({
        id: `mbox_int_${idx}`,
        kind: 'mystery_box',
        label: 'Mystery Diamond Box — Open & Spin Wheel!',
        districtId: getNearestDistrict(mx, mz).id,
        x: mx,
        z: mz,
      });
    });

    // 3. Collectible World Diamonds
    const diaMat = new THREE.MeshPhysicalMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.75,
      metalness: 0.45,
      roughness: 0.12,
      clearcoat: 0.9,
    });
    const diaCoords: Array<[number, number]> = [
      [-16, 18], [6, -14], [-34, 8], [-18, 88], [66, 20], [-44, 218], [52, -172], [-40, -108],
    ];
    diaCoords.forEach(([dx, dz], idx) => {
      const dg = new THREE.Group();
      const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), diaMat);
      oct.position.y = 0.85;
      oct.castShadow = true;
      dg.add(oct);
      dg.position.set(dx, getTerrainHeight(dx, dz), dz);
      this.scene.add(dg);
      this.collectibles.push({
        id: `wdia_${idx}`,
        kind: 'diamond',
        mesh: dg,
        x: dx,
        z: dz,
        respawnAt: 0,
      });
    });

    // 4. Collectible Kerala Flowers (Hibiscus & Onam Marigold clusters)
    const stemMat = new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.8 });
    const flowerColors = ['#F43F5E', '#F59E0B', '#EC4899'];
    const flowerCoords: Array<[number, number]> = [
      [-10, 14], [-26, 10], [-4, 18], [14, 12], [-20, 52], [-42, 206], [60, 10], [18, -72], [-34, -104], [48, -174],
    ];
    flowerCoords.forEach(([fx, fz], idx) => {
      const fg = new THREE.Group();
      const petalMat = new THREE.MeshStandardMaterial({
        color: flowerColors[idx % flowerColors.length],
        emissive: flowerColors[idx % flowerColors.length],
        emissiveIntensity: 0.25,
        roughness: 0.5,
      });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 6), stemMat);
      stem.position.y = 0.21;
      fg.add(stem);
      for (let p = 0; p < 5; p++) {
        const ang = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), petalMat);
        petal.position.set(Math.cos(ang) * 0.16, 0.46, Math.sin(ang) * 0.16);
        fg.add(petal);
      }
      fg.position.set(fx, getTerrainHeight(fx, fz), fz);
      this.scene.add(fg);
      this.collectibles.push({
        id: `wflw_${idx}`,
        kind: 'flower',
        mesh: fg,
        x: fx,
        z: fz,
        respawnAt: 0,
      });
    });

    // 5. Collectible Malabar Tropical Fruits (Golden Mango / Jackfruit clusters)
    const fruitMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#B45309',
      emissiveIntensity: 0.25,
      roughness: 0.38,
    });
    const fruitCoords: Array<[number, number]> = [
      [-15, -6], [4, 22], [-29, 14], [12, -16], [-14, 58], [-26, 102], [58, 24], [-38, -206], [24, 122], [52, -78],
    ];
    fruitCoords.forEach(([mx, mz], idx) => {
      const mg = new THREE.Group();
      const f1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), fruitMat);
      f1.scale.set(0.85, 1.15, 0.85);
      f1.position.set(-0.1, 0.42, 0);
      const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), fruitMat);
      f2.position.set(0.14, 0.36, 0.08);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.14), stemMat);
      leaf.position.set(0, 0.64, 0);
      leaf.rotation.z = 0.35;
      mg.add(f1, f2, leaf);
      mg.position.set(mx, getTerrainHeight(mx, mz), mz);
      this.scene.add(mg);
      this.collectibles.push({
        id: `wfrt_${idx}`,
        kind: 'fruit',
        mesh: mg,
        x: mx,
        z: mz,
        respawnAt: 0,
      });
    });
  }

  public addDynamicLocation(loc: MapLocation) {
    if (!this.customLocationsList.some((x) => x.id === loc.id)) {
      this.customLocationsList.push(loc);
    }
    this.spawnLocationInWorld(loc);
  }

  private buildInstancedFoliage() {
    // 420 Instanced Authentic Curved Coconut Palm Trunks & Arched Frond Crowns
    const palmCount = 420;

    // 3-segment gently leaning coconut trunk merged into one draw call
    const trunkLower = new THREE.CylinderGeometry(0.24, 0.34, 2.2, 7).translate(0, 1.1, 0).toNonIndexed();
    const trunkMid = new THREE.CylinderGeometry(0.2, 0.24, 2.2, 7);
    trunkMid.rotateZ(-0.07);
    trunkMid.translate(0.08, 3.15, 0);
    const trunkTop = new THREE.CylinderGeometry(0.15, 0.2, 2.0, 7);
    trunkTop.rotateZ(-0.14);
    trunkTop.translate(0.24, 5.1, 0);
    const trunkGeo = mergeGeometries([trunkLower, trunkMid.toNonIndexed(), trunkTop.toNonIndexed()]);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78553A', roughness: 0.9 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
    trunks.castShadow = !this.isSoftwareGl;

    // 8-frond arching palm canopy + coconut fruit cluster merged into one draw call
    const frondParts: THREE.BufferGeometry[] = [];
    const crownHub = new THREE.SphereGeometry(0.32, 7, 6).translate(0.34, 6.08, 0).toNonIndexed();
    frondParts.push(crownHub);

    for (let f = 0; f < 8; f++) {
      const ang = (f / 8) * Math.PI * 2;
      // Inner rising frond segment
      const innerBlade = new THREE.ConeGeometry(0.46, 2.2, 4);
      innerBlade.scale(1.0, 1.0, 0.28);
      innerBlade.rotateX(Math.PI * 0.42);
      innerBlade.translate(0, 0, 1.15);
      innerBlade.rotateY(ang);
      innerBlade.translate(0.34, 6.22, 0);
      frondParts.push(innerBlade.toNonIndexed());

      // Outer drooping palm frond tip
      const outerTip = new THREE.ConeGeometry(0.34, 1.85, 4);
      outerTip.scale(1.0, 1.0, 0.24);
      outerTip.rotateX(Math.PI * 0.68);
      outerTip.translate(0, -0.35, 2.35);
      outerTip.rotateY(ang);
      outerTip.translate(0.34, 6.22, 0);
      frondParts.push(outerTip.toNonIndexed());
    }
    const canopyGeo = mergeGeometries(frondParts);
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#2F855A', roughness: 0.72 });
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, palmCount);
    canopies.castShadow = !this.isSoftwareGl;

    const isClearOfHubs = (px: number, pz: number, distRadius = 17, locRadius = 10): boolean => {
      for (const d of KERALA_DISTRICTS) {
        const dx = px - d.x;
        const dz = pz - d.z;
        if (dx * dx + dz * dz < distRadius * distRadius) return false;
      }
      for (const loc of WORLD_LOCATIONS) {
        const dx = px - loc.x;
        const dz = pz - loc.z;
        if (dx * dx + dz * dz < locRadius * locRadius) return false;
      }
      return true;
    };

    let placed = 0;
    let attempts = 0;
    while (placed < palmCount && attempts < 3600) {
      attempts++;
      const px = -48 + Math.random() * 176;
      const pz = -295 + Math.random() * 515;
      if (!isClearOfHubs(px, pz)) continue;

      const py = getTerrainHeight(px, pz);
      if (py < 0.15) continue;

      const s = 0.82 + Math.random() * 0.38;
      _v1.set(px, py, pz);
      _quat.setFromEuler(
        new THREE.Euler((Math.random() - 0.5) * 0.12, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.12)
      );
      _scale.set(s, s, s);
      _mat4.compose(_v1, _quat, _scale);
      trunks.setMatrixAt(placed, _mat4);
      canopies.setMatrixAt(placed, _mat4);
      _color.setHSL(0.35 + (Math.random() - 0.5) * 0.06, 0.54, 0.33 + Math.random() * 0.1);
      canopies.setColorAt(placed, _color);
      this.addBoxCollider(px, pz, 0.4, 0.4);
      placed++;
    }
    trunks.count = placed;
    canopies.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.scene.add(trunks, canopies);

    // 160 Instanced Coastal & Western Ghats Granite Boulders + Lush Tropical Ferns
    const rockCount = 160;
    const rockGeo = new THREE.DodecahedronGeometry(0.65, 0);
    rockGeo.scale(1.25, 0.72, 1.0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.92 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.receiveShadow = true;

    const bushCount = 160;
    const bushGeo = new THREE.DodecahedronGeometry(0.58, 0);
    bushGeo.scale(1.15, 0.75, 1.15);
    const bushMat = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.84 });
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);

    let rPlaced = 0;
    let bPlaced = 0;
    let rAttempts = 0;
    while ((rPlaced < rockCount || bPlaced < bushCount) && rAttempts < 2400) {
      rAttempts++;
      const px = -51 + Math.random() * 176;
      const pz = -290 + Math.random() * 510;
      if (!isClearOfHubs(px, pz, 18, 11)) continue;
      const py = getTerrainHeight(px, pz);
      if (py < 0.08) continue;

      if (rPlaced < rockCount && (px < -43 || py > 2.2)) {
        const rs = 0.65 + Math.random() * 1.1;
        _v1.set(px, py + 0.16 * rs, pz);
        _quat.setFromEuler(new THREE.Euler(Math.random() * 0.3, Math.random() * Math.PI * 2, Math.random() * 0.3));
        _scale.set(rs, rs * 0.8, rs);
        _mat4.compose(_v1, _quat, _scale);
        rocks.setMatrixAt(rPlaced, _mat4);
        _color.setHSL(0.58, 0.1, 0.38 + Math.random() * 0.14);
        rocks.setColorAt(rPlaced, _color);
        rPlaced++;
      } else if (bPlaced < bushCount && px > -42) {
        const bs = 0.7 + Math.random() * 0.9;
        _v1.set(px, py + 0.22 * bs, pz);
        _quat.setFromEuler(new THREE.Euler(0, Math.random() * Math.PI * 2, 0));
        _scale.set(bs, bs * 0.85, bs);
        _mat4.compose(_v1, _quat, _scale);
        bushes.setMatrixAt(bPlaced, _mat4);
        _color.setHSL(0.36 + (Math.random() - 0.5) * 0.05, 0.56, 0.28 + Math.random() * 0.1);
        bushes.setColorAt(bPlaced, _color);
        bPlaced++;
      }
    }
    rocks.count = rPlaced;
    bushes.count = bPlaced;
    rocks.instanceMatrix.needsUpdate = true;
    bushes.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
    rocks.computeBoundingSphere();
    bushes.computeBoundingSphere();
    this.scene.add(rocks, bushes);
  }

  private buildNpcsAndWildlife() {
    // Clearly labeled Kerala NPCs (so never confused with real players)
    const npcConfigs: Array<{ id: string; name: string; role: string; x: number; z: number; shirt: string; gender?: 'male' | 'female' }> = [
      { id: 'npc_chaya', name: 'Chaya Chettan', role: 'Tea Master', x: -14, z: -3, shirt: '#D97706', gender: 'male' },
      { id: 'npc_guide', name: 'Meera', role: 'Kerala Guide', x: -24, z: 4, shirt: '#0D7377', gender: 'female' },
      { id: 'npc_doctor', name: 'Dr. Ananya', role: 'Hospital Doctor', x: 8, z: 32, shirt: '#F8FAFC', gender: 'female' },
      { id: 'npc_boat', name: 'Kuttan', role: 'Houseboat Captain', x: -34, z: 96, shirt: '#0369A1', gender: 'male' },
      { id: 'npc_spice', name: 'Rajan', role: 'Munnar Planter', x: 68, z: 16, shirt: '#15803D', gender: 'male' },
      { id: 'npc_dj_kannur', name: 'DJ Arjun', role: 'Party DJ Host', x: 12, z: 16, shirt: '#DB2777', gender: 'male' },
      { id: 'npc_varkala', name: 'Nila', role: 'Bonfire Musician', x: -39, z: 203, shirt: '#9333EA', gender: 'female' },
      { id: 'npc_gavi', name: 'Babu', role: 'Forest Homestay Host', x: 54, z: 132, shirt: '#166534', gender: 'male' },
      { id: 'npc_kovalam', name: 'Surya', role: 'Kovalam Lifeguard', x: -46, z: 225, shirt: '#DC2626', gender: 'male' },
    ];
    npcConfigs.forEach((n, idx) => {
      const rig = createAvatarRig(
        {
          face: 'warm',
          skinTone: '#B57B50',
          eyeColor: '#1E1B18',
          hairStyle: idx === 1 ? 'braids' : 'short',
          hairColor: '#1C1917',
          shirt: n.shirt,
          trousers: 'mundu_white_gold',
          shoes: 'sandals_leather',
        },
        this.textures.contactShadow
      );
      const y = getTerrainHeight(n.x, n.z);
      rig.group.position.set(n.x, y, n.z);
      this.scene.add(rig.group);
      this.npcs.push({
        id: n.id,
        name: n.name,
        role: n.role,
        rig,
        homePos: new THREE.Vector3(n.x, y, n.z),
        wanderRadius: 2.2,
        phase: idx * 1.7,
      });
    });

    // Live 3D Kerala Wildlife across all 10 animated species with AI waypoint navigation
    const animals: Array<{
      id: string;
      species: AnimalSpecies;
      label: string;
      x: number;
      z: number;
      radius: number;
      walkSpeed: number;
      runSpeed: number;
      color?: string;
      altitude?: number;
    }> = [
      { id: 'wild_dog_1', species: 'dog', label: 'Coastal Dog', x: -18, z: 12, radius: 9, walkSpeed: 2.2, runSpeed: 4.5 },
      { id: 'wild_cat_1', species: 'cat', label: 'Chaya Shop Cat', x: -12, z: -2, radius: 6, walkSpeed: 1.8, runSpeed: 4.0 },
      { id: 'wild_rabbit_1', species: 'rabbit', label: 'Garden Rabbit', x: -6, z: 16, radius: 7, walkSpeed: 2.0, runSpeed: 4.2 },
      { id: 'wild_cow_1', species: 'cow', label: 'Vechur Cow', x: 56, z: -74, radius: 9, walkSpeed: 1.4, runSpeed: 2.8 },
      { id: 'wild_goat_1', species: 'goat', label: 'Hill Goat', x: 12, z: -110, radius: 8, walkSpeed: 1.9, runSpeed: 3.6 },
      { id: 'wild_horse_1', species: 'horse', label: 'Beach Stallion', x: -46, z: 10, radius: 13, walkSpeed: 2.8, runSpeed: 6.2 },
      // Sky-soaring Kerala Birds across backwaters, beaches, sanctuaries, cities & mountains
      { id: 'wild_bird_1', species: 'bird', label: 'Malabar Hornbill', x: -28, z: 4, radius: 22, walkSpeed: 5.2, runSpeed: 8.4, color: '#0EA5E9', altitude: 6.2 },
      { id: 'wild_bird_2', species: 'bird', label: 'Kumarakom Bird', x: 14, z: 54, radius: 24, walkSpeed: 5.0, runSpeed: 8.0, color: '#0284C7', altitude: 6.8 },
      { id: 'wild_bird_3', species: 'bird', label: 'Fort Kochi Seagull', x: -34, z: -6, radius: 26, walkSpeed: 5.4, runSpeed: 8.6, color: '#F8FAFC', altitude: 7.4 },
      { id: 'wild_bird_4', species: 'bird', label: 'Marine Drive Seagull', x: -24, z: 18, radius: 24, walkSpeed: 5.2, runSpeed: 8.2, color: '#E2E8F0', altitude: 8.2 },
      { id: 'wild_bird_5', species: 'bird', label: 'Vembanad Kingfisher', x: -22, z: 48, radius: 22, walkSpeed: 5.6, runSpeed: 8.8, color: '#06B6D4', altitude: 5.4 },
      { id: 'wild_bird_6', species: 'bird', label: 'Alappuzha Egret', x: -38, z: 64, radius: 25, walkSpeed: 4.8, runSpeed: 7.6, color: '#FEFCE8', altitude: 6.5 },
      { id: 'wild_bird_7', species: 'bird', label: 'Munnar Hill Eagle', x: 66, z: 8, radius: 30, walkSpeed: 6.0, runSpeed: 9.4, color: '#78350F', altitude: 10.2 },
      { id: 'wild_bird_8', species: 'bird', label: 'Wayanad Hornbill', x: 46, z: -182, radius: 28, walkSpeed: 5.5, runSpeed: 8.8, color: '#0EA5E9', altitude: 9.0 },
      { id: 'wild_bird_9', species: 'bird', label: 'Kadalundi Sanctuary Bird', x: -4, z: -118, radius: 25, walkSpeed: 5.1, runSpeed: 8.1, color: '#38BDF8', altitude: 6.6 },
      { id: 'wild_bird_10', species: 'bird', label: 'Nilambur Parakeet', x: 22, z: -112, radius: 22, walkSpeed: 5.8, runSpeed: 9.0, color: '#16A34A', altitude: 7.2 },
      { id: 'wild_bird_11', species: 'bird', label: 'Athirappilly Swift', x: 10, z: -56, radius: 24, walkSpeed: 5.7, runSpeed: 9.2, color: '#0F766E', altitude: 8.0 },
      { id: 'wild_bird_12', species: 'bird', label: 'Kovalam Sea Gull', x: -34, z: 162, radius: 26, walkSpeed: 5.3, runSpeed: 8.5, color: '#F8FAFC', altitude: 7.5 },
      { id: 'wild_bird_13', species: 'bird', label: 'Varkala Cliff Kite', x: -42, z: 136, radius: 26, walkSpeed: 5.5, runSpeed: 8.6, color: '#92400E', altitude: 9.4 },
      { id: 'wild_bird_14', species: 'bird', label: 'Bekal Fort Tern', x: -36, z: -260, radius: 26, walkSpeed: 5.2, runSpeed: 8.2, color: '#F1F5F9', altitude: 8.4 },
      { id: 'wild_bird_15', species: 'bird', label: 'Kozhikode Golden Oriole', x: -32, z: -136, radius: 24, walkSpeed: 5.4, runSpeed: 8.5, color: '#F59E0B', altitude: 7.0 },
      { id: 'wild_bird_16', species: 'bird', label: 'Ashtamudi Heron', x: -36, z: 112, radius: 24, walkSpeed: 4.9, runSpeed: 7.8, color: '#CBD5E1', altitude: 6.4 },
      { id: 'wild_deer_1', species: 'deer', label: 'Munnar Deer', x: 66, z: 22, radius: 10, walkSpeed: 2.4, runSpeed: 5.2 },
      { id: 'wild_deer_2', species: 'deer', label: 'Nilambur Deer', x: 24, z: -114, radius: 9, walkSpeed: 2.2, runSpeed: 5.0 },
      { id: 'wild_elephant_1', species: 'elephant', label: 'Wayanad Elephant', x: 56, z: -178, radius: 9, walkSpeed: 1.5, runSpeed: 3.0 },
      { id: 'wild_elephant_2', species: 'elephant', label: 'Konni Elephant', x: 58, z: 126, radius: 9, walkSpeed: 1.4, runSpeed: 2.8 },
      { id: 'wild_fish_1', species: 'fish', label: 'Pearl Karimeen', x: -72, z: 6, radius: 11, walkSpeed: 2.4, runSpeed: 4.4 },
      { id: 'wild_fish_2', species: 'fish', label: 'Vembanad Fish', x: -76, z: 92, radius: 12, walkSpeed: 2.2, runSpeed: 4.2 },
    ];
    animals.forEach((a, idx) => {
      const rig = createAnimalRig(a.species, a.color, this.textures.contactShadow);
      const isWater = a.species === 'fish';
      const isFlying = a.species === 'bird';
      const baseAltitude = isFlying ? (a.altitude ?? 6.8) : 0;
      const groundBase = isFlying ? Math.max(0.5, getTerrainHeight(a.x, a.z)) : getTerrainHeight(a.x, a.z);
      const y = isWater ? -0.35 : groundBase + baseAltitude;
      const startAng = idx * 1.15;
      rig.group.position.set(a.x, y, a.z);
      rig.group.userData = { animalKind: 'wildlife', animalId: a.id, species: a.species, label: a.label };
      this.scene.add(rig.group);
      this.wildlife.push({
        id: a.id,
        species: a.species,
        label: a.label,
        rig,
        homePos: new THREE.Vector3(a.x, y, a.z),
        pos: new THREE.Vector3(a.x, y, a.z),
        targetPos: new THREE.Vector3(
          a.x + Math.cos(startAng) * (isFlying ? a.radius * 0.65 : 2),
          y,
          a.z + Math.sin(startAng) * (isFlying ? a.radius * 0.65 : 2)
        ),
        ry: startAng,
        radius: a.radius,
        walkSpeed: a.walkSpeed,
        runSpeed: a.runSpeed,
        state: 'walk',
        waitUntil: 0,
        interactUntil: 0,
        isWater,
        isFlying,
        baseAltitude,
        phase: idx * 1.37,
        bankAngle: 0,
        pitchAngle: 0,
      });
    });
  }

  private attachEvents() {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      this.keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const dom = this.renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      this.isDragging = true;
      this.pointerDownPos.x = e.clientX;
      this.pointerDownPos.y = e.clientY;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
      this.cameraYaw -= dx * 0.0065;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.005, 0.08, 1.15);
    };
    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.isDragging = false;
      if (moved < 6) {
        this.handleCanvasTap(e.clientX, e.clientY);
      }
    };
    const onWheel = (e: WheelEvent) => {
      this.cameraDist = THREE.MathUtils.clamp(this.cameraDist + e.deltaY * 0.006, 3.2, 22);
    };
    const onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('resize', onResize);

    this.cleanupEvents = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
    };
  }

  private handleCanvasTap(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);

    // Check Mystery Diamond Boxes first
    const activeBoxes = this.mysteryBoxes.filter((b) => b.respawnAt === 0).map((b) => b.mesh);
    if (activeBoxes.length > 0) {
      const boxHits = this.raycaster.intersectObjects(activeBoxes, true);
      if (boxHits.length > 0) {
        let bObj: THREE.Object3D | null = boxHits[0].object;
        while (bObj && !bObj.userData?.mysteryBoxId) bObj = bObj.parent;
        const boxId = bObj?.userData?.mysteryBoxId as string | undefined;
        if (boxId) {
          this.openMysteryBox(boxId);
          return;
        }
      }
    }

    const targets: THREE.Object3D[] = [];
    if (this.petRig) targets.push(this.petRig.group);
    for (const w of this.wildlife) targets.push(w.rig.group);
    if (targets.length === 0) return;

    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return;

    let obj: THREE.Object3D | null = hits[0].object;
    while (obj && !obj.userData?.animalKind) {
      obj = obj.parent;
    }
    if (!obj) return;

    if (obj.userData.animalKind === 'owned_pet' && this.activePet) {
      this.triggerPetInteract(3000);
      this.callbacks.onPetClicked?.(true, this.activePet, this.activePetName);
    } else if (obj.userData.animalKind === 'wildlife') {
      const agent = this.wildlife.find((w) => w.id === obj?.userData.animalId);
      if (agent) {
        agent.state = 'interact';
        agent.interactUntil = performance.now() + 2800;
        agent.rig.setHeartBurst(true);
        this.callbacks.onPetClicked?.(false, agent.species, agent.label);
      }
    }
  }

  public openMysteryBox(boxId: string) {
    const entry = this.mysteryBoxes.find((b) => b.id === boxId);
    if (!entry || entry.respawnAt > 0) return;
    if (this.openingBoxes.some((ob) => ob.entry.id === boxId)) return;
    entry.respawnAt = performance.now() + 28_000;
    this.openingBoxes.push({ entry, startedAt: performance.now() });
    audioEngine.playChime();
  }

  private cleanupEvents = () => {};

  // Public API for React UI
  public setJoystick(x: number, y: number) {
    this.joystickInput.x = x;
    this.joystickInput.y = y;
  }

  public triggerJump() {
    const groundY = this.getGroundHeightAt(this.playerPos.x, this.playerPos.z);
    if (this.playerPos.y <= groundY + 0.18) {
      this.playerVelY = 7.4;
    }
  }

  public setWaypoint(x: number, z: number) {
    if (!this.waypointGroup) {
      const g = new THREE.Group();
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.65, 22, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#FACC15',
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.y = 11;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.1, 8, 24),
        new THREE.MeshStandardMaterial({
          color: '#F59E0B',
          emissive: '#FACC15',
          emissiveIntensity: 1.2,
          roughness: 0.2,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.35;
      g.add(beam, ring);
      this.scene.add(g);
      this.waypointGroup = g;
      this.waypointRing = ring;
    }
    this.waypointGroup.position.set(x, getTerrainHeight(x, z), z);
    this.waypointGroup.visible = true;
  }

  public clearWaypoint() {
    if (this.waypointGroup) {
      this.waypointGroup.visible = false;
    }
  }

  public setPassengerOf(driverUid: string | null) {
    this.passengerOfUid = driverUid;
    if (driverUid) {
      this.vehicleSpeed = 0;
    }
  }

  public getPassengerOf(): string | null {
    return this.passengerOfUid;
  }

  private getGroundHeightAt(x: number, z: number): number {
    let h = getTerrainHeight(x, z);
    for (let i = 0; i < this.bridgeSurfaces.length; i++) {
      const b = this.bridgeSurfaces[i];
      if (Math.abs(x - b.x) <= b.hw && Math.abs(z - b.z) <= b.hd) {
        h = Math.max(h, b.deckY);
      }
    }
    return h;
  }

  public updateAvatar(cfg: AvatarConfig) {
    this.playerRig.updateConfig(cfg);
  }

  public updateHome(design: HomeDesign) {
    this.homeDesignState = { ...design };
    if (typeof design.tvPower === 'boolean') this.tvPower = design.tvPower;
    if (typeof design.tvChannel === 'number') this.tvChannel = design.tvChannel;
    if (typeof design.tvVolume === 'number') this.tvVolume = design.tvVolume;
    if (typeof design.bathroomDoorOpen === 'boolean') this.bathroomDoorOpen = design.bathroomDoorOpen;
    this.buildPlayerHome(design);
  }

  public visitFriendHome(friendName: string, design: HomeDesign) {
    this.friendHomeAnchor.y = getTerrainHeight(this.friendHomeAnchor.x, this.friendHomeAnchor.z);
    if (this.friendHomeGroup) {
      this.scene.remove(this.friendHomeGroup);
      this.friendHomeGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      this.friendHomeGroup = null;
    }

    this.colliders = this.colliders.filter((c) => c.tag !== 'friend_home');
    const poolX = this.friendHomeAnchor.x - 5.2;
    const poolZ = this.friendHomeAnchor.z + 3.2;
    this.poolBounds = this.poolBounds.filter(
      (pb) => Math.abs(pb.x - poolX) > 0.05 || Math.abs(pb.z - poolZ) > 0.05
    );

    if (design.type === 'luxury_5star') {
      const villa = createLuxury5StarVilla(design, this.textures);
      villa.group.position.copy(this.friendHomeAnchor);
      this.friendHomeGroup = villa.group;
      this.scene.add(this.friendHomeGroup);
      this.poolBounds.push({
        x: poolX,
        z: poolZ,
        hw: 2.3,
        hd: 1.7,
        y: this.friendHomeAnchor.y + 0.15,
      });
      this.addBoxCollider(this.friendHomeAnchor.x, this.friendHomeAnchor.z - 4.4, 5.2, 0.5, 'friend_home');
    } else {
      const house = createKeralaHouse(design, this.textures);
      house.position.copy(this.friendHomeAnchor);
      this.friendHomeGroup = house;
      this.scene.add(this.friendHomeGroup);
      this.addBoxCollider(this.friendHomeAnchor.x, this.friendHomeAnchor.z - 2.6, 3.8, 0.5, 'friend_home');
      this.addBoxCollider(this.friendHomeAnchor.x - 3.6, this.friendHomeAnchor.z, 0.4, 2.5, 'friend_home');
      this.addBoxCollider(this.friendHomeAnchor.x + 3.6, this.friendHomeAnchor.z, 0.4, 2.5, 'friend_home');
    }

    this.interactables = this.interactables.filter((i) => i.id !== 'friend_home_visit');
    this.interactables.push({
      id: 'friend_home_visit',
      kind: 'friend_home',
      label: `${friendName}'s Kerala Home — Hang Out`,
      districtId: 'ernakulam',
      x: this.friendHomeAnchor.x,
      z: this.friendHomeAnchor.z + 5.2,
    });

    this.teleportTo(this.friendHomeAnchor.x, this.friendHomeAnchor.z + 6.8);
  }

  public setTvState(power: boolean, channel: number, volume: number) {
    this.tvPower = power;
    this.tvChannel = channel;
    this.tvVolume = volume;
    if (this.luxuryVillaRig) {
      this.drawLuxuryTvScreen(performance.now() * 0.001);
    }
  }

  public setBathroomDoorOpen(open: boolean) {
    this.bathroomDoorOpen = open;
    if (this.luxuryVillaRig) {
      this.luxuryVillaRig.bathroomDoor.rotation.y = open ? Math.PI * 0.46 : 0;
    }
    const houseDoor = this.homeGroup?.userData?.bathroomDoor as THREE.Group | undefined;
    if (houseDoor) {
      houseDoor.rotation.y = open ? Math.PI * 0.46 : 0;
    }
  }

  public setVehicle(vehicleId: string | undefined, colorOverride?: string) {
    if (vehicleId) this.passengerOfUid = null;
    this.activeVehicle = vehicleId;
    if (colorOverride !== undefined) this.activeVehicleColor = colorOverride;
    this.vehicleSpeed = 0;
    if (this.vehicleGroup) {
      this.scene.remove(this.vehicleGroup);
      this.vehicleGroup = null;
    }
    if (vehicleId) {
      this.vehicleGroup = createVehicleMesh(vehicleId, this.activeVehicleColor);
      this.scene.add(this.vehicleGroup);
    }
  }

  public setVehicleColor(color: string) {
    this.activeVehicleColor = color;
    if (this.activeVehicle) {
      this.setVehicle(this.activeVehicle, color);
    }
  }

  public setVehicleControls(patch: Partial<{ accelerate: boolean; brake: boolean; reverse: boolean }>) {
    this.vehicleControls = { ...this.vehicleControls, ...patch };
  }

  public setPet(petSpecies: AnimalSpecies | string | undefined, color?: string, name?: string) {
    this.activePet = petSpecies as AnimalSpecies | undefined;
    this.activePetName = name;
    this.activePetColor = color;
    if (this.petRig) {
      this.scene.remove(this.petRig.group);
      this.petRig.dispose();
      this.petRig = null;
    }
    if (petSpecies) {
      this.petRig = createAnimalRig(petSpecies, color, this.textures.contactShadow);
      this.petRig.group.userData = { animalKind: 'owned_pet', species: petSpecies, name };
      this.petPos.copy(this.playerPos).add(_v1.set(-1.5, 0, -1.5));
      this.petRoamTarget.copy(this.petPos);
      this.scene.add(this.petRig.group);
    }
  }

  public setPetFollowMode(follow: boolean) {
    this.petFollow = follow;
    if (!follow) {
      this.petRoamTarget.copy(this.petPos);
      this.petRoamWaitUntil = 0;
    }
  }

  public triggerPetInteract(durationMs = 2800) {
    if (!this.petRig) return;
    this.petAnim = 'interact';
    this.petInteractUntil = performance.now() + durationMs;
    this.petRig.setHeartBurst(true);
  }

  public playEmote(anim: AnimationState, durationMs = 3600) {
    this.forcedEmoteAnim = anim;
    this.forcedEmoteUntil = performance.now() + durationMs;
  }

  public teleportTo(x: number, z: number) {
    const y = getTerrainHeight(x, z);
    this.playerPos.set(x, y, z);
    this.playerVelY = 0;
    this.vehicleSpeed = 0;
    if (this.petRig) {
      this.petPos.set(x - 1.5, y, z - 1.5);
      this.petRoamTarget.copy(this.petPos);
    }
    const dist = getNearestDistrict(x, z);
    if (dist.id !== this.currentDistrict.id) {
      this.currentDistrict = dist;
      this.callbacks.onDistrictChange(dist);
    }
  }

  public setWeather(w: WeatherType, auto = false) {
    this.weather = w;
    this.autoWeather = auto;
    this.rainPoints.visible =
      w === 'rainy' || w === 'light_rain' || w === 'heavy_rain' || w === 'thunderstorm';
    if (w === 'sunset') {
      this.autoCycle = false;
      this.timeOfDay = 0.74;
    } else if (w === 'night') {
      this.autoCycle = false;
      this.timeOfDay = 0.94;
    } else if (w === 'misty_morning') {
      this.autoCycle = false;
      this.timeOfDay = 0.25;
    }
    audioEngine.setWeather(w);
    this.callbacks.onEnvironmentChange?.(this.computePeriod(this.timeOfDay), this.weather);
  }

  public setTimeOfDay(t: number, auto = false) {
    this.timeOfDay = ((t % 1) + 1) % 1;
    this.autoCycle = auto;
    this.callbacks.onEnvironmentChange?.(this.computePeriod(this.timeOfDay), this.weather);
  }

  public getEnvironmentState(): { period: TimeOfDayPeriod; weather: WeatherType } {
    return { period: this.computePeriod(this.timeOfDay), weather: this.weather };
  }

  private computePeriod(t: number): TimeOfDayPeriod {
    if (t >= 0.22 && t < 0.38) return 'morning';
    if (t >= 0.38 && t < 0.7) return 'afternoon';
    if (t >= 0.7 && t < 0.83) return 'sunset';
    return 'night';
  }

  public setGraphicsQuality(quality: 'low' | 'medium' | 'high') {
    const maxDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    if (quality === 'low') {
      this.renderer.setPixelRatio(Math.min(0.85, maxDpr));
      this.renderer.shadowMap.enabled = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(1.25, maxDpr));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    } else {
      this.renderer.setPixelRatio(maxDpr);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    }
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
  }

  public setCameraMotionEnabled(enabled: boolean) {
    if (!enabled) {
      this.cameraDist = 9.5;
      this.cameraPitch = 0.36;
    }
  }

  public setPhotoMode(enabled: boolean, selfie = false, withPet = false) {
    this.photoMode = enabled;
    this.selfieMode = selfie;
    this.photoWithPet = withPet;
    if (enabled && withPet && this.petRig) {
      this.triggerPetInteract(6000);
    }
    if (enabled && selfie) {
      this.forcedEmoteAnim = 'selfie';
      this.forcedEmoteUntil = performance.now() + 30000;
    } else if (!enabled && this.forcedEmoteAnim === 'selfie') {
      this.forcedEmoteAnim = null;
    }
  }

  public adjustPhotoZoom(delta: number) {
    this.cameraDist = THREE.MathUtils.clamp(this.cameraDist + delta, 2.2, 22);
  }

  public captureScreenshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public getPosition() {
    return { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, ry: this.playerRy };
  }

  // Remote Multiplayer Synchronization
  public syncRemoteSnapshot(players: RemotePlayerState[]) {
    const activeIds = new Set(players.map((p) => p.uid));
    for (const [uid, entry] of this.remotePlayers.entries()) {
      if (!activeIds.has(uid)) {
        this.scene.remove(entry.rig.group);
        if (entry.vehicleMesh) this.scene.remove(entry.vehicleMesh);
        if (entry.petRig) {
          this.scene.remove(entry.petRig.group);
          entry.petRig.dispose();
        }
        entry.rig.dispose();
        this.remotePlayers.delete(uid);
      }
    }
    players.forEach((p) => this.upsertRemotePlayer(p));
  }

  public upsertRemotePlayer(p: RemotePlayerState) {
    let entry = this.remotePlayers.get(p.uid);
    if (!entry) {
      const rig = createAvatarRig(p.avatar, this.textures.contactShadow);
      rig.group.position.set(p.x, p.y, p.z);
      this.scene.add(rig.group);
      entry = {
        state: p,
        rig,
        petPos: new THREE.Vector3(p.x - 1.4, p.y, p.z - 1.4),
        targetPos: new THREE.Vector3(p.x, p.y, p.z),
        targetRy: p.ry,
      };
      this.remotePlayers.set(p.uid, entry);
    } else {
      entry.state = { ...entry.state, ...p };
      entry.rig.updateConfig(p.avatar);
      entry.targetPos.set(p.x, p.y, p.z);
      entry.targetRy = p.ry;
    }

    if (p.activeVehicle && (entry.vehicleId !== p.activeVehicle || entry.vehicleColor !== p.vehicleColor)) {
      if (entry.vehicleMesh) this.scene.remove(entry.vehicleMesh);
      entry.vehicleMesh = createVehicleMesh(p.activeVehicle, p.vehicleColor);
      entry.vehicleId = p.activeVehicle;
      entry.vehicleColor = p.vehicleColor;
      this.scene.add(entry.vehicleMesh);
    } else if (!p.activeVehicle && entry.vehicleMesh) {
      this.scene.remove(entry.vehicleMesh);
      entry.vehicleMesh = undefined;
      entry.vehicleId = undefined;
      entry.vehicleColor = undefined;
    }

    if (p.activePet) {
      if (!entry.petRig || entry.petSpecies !== p.activePet || entry.petColor !== p.activePetColor) {
        if (entry.petRig) {
          this.scene.remove(entry.petRig.group);
          entry.petRig.dispose();
        }
        entry.petRig = createAnimalRig(p.activePet, p.activePetColor, this.textures.contactShadow);
        entry.petSpecies = p.activePet;
        entry.petColor = p.activePetColor;
        entry.petPos.set(p.x - 1.4, p.y, p.z - 1.4);
        this.scene.add(entry.petRig.group);
      }
    } else if (entry.petRig) {
      this.scene.remove(entry.petRig.group);
      entry.petRig.dispose();
      entry.petRig = undefined;
      entry.petSpecies = undefined;
      entry.petColor = undefined;
    }
  }

  public removeRemotePlayer(uid: string) {
    const entry = this.remotePlayers.get(uid);
    if (entry) {
      this.scene.remove(entry.rig.group);
      if (entry.vehicleMesh) this.scene.remove(entry.vehicleMesh);
      if (entry.petRig) {
        this.scene.remove(entry.petRig.group);
        entry.petRig.dispose();
      }
      entry.rig.dispose();
      this.remotePlayers.delete(uid);
    }
  }

  public setRemoteChatBubble(uid: string, text: string) {
    const entry = this.remotePlayers.get(uid);
    if (entry) {
      entry.state.chatBubble = text;
      entry.state.chatBubbleExpires = performance.now() + 5500;
    }
  }

  private resolveCollisions(radius: number, speedBefore: number) {
    let hit = false;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const closestX = THREE.MathUtils.clamp(this.playerPos.x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(this.playerPos.z, c.minZ, c.maxZ);
      const dx = this.playerPos.x - closestX;
      const dz = this.playerPos.z - closestZ;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        hit = true;
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          const push = radius - d;
          this.playerPos.x += (dx / d) * push;
          this.playerPos.z += (dz / d) * push;
        } else {
          // Center inside AABB — push along shallowest axis
          const penL = Math.abs(this.playerPos.x - c.minX);
          const penR = Math.abs(c.maxX - this.playerPos.x);
          const penT = Math.abs(this.playerPos.z - c.minZ);
          const penB = Math.abs(c.maxZ - this.playerPos.z);
          const m = Math.min(penL, penR, penT, penB);
          if (m === penL) this.playerPos.x = c.minX - radius;
          else if (m === penR) this.playerPos.x = c.maxX + radius;
          else if (m === penT) this.playerPos.z = c.minZ - radius;
          else this.playerPos.z = c.maxZ + radius;
        }
      }
    }
    if (hit && Math.abs(speedBefore) > 13 && performance.now() - this.lastCollisionHurtAt > 3000) {
      this.lastCollisionHurtAt = performance.now();
      this.vehicleSpeed *= 0.25;
      this.forcedEmoteAnim = 'hurt';
      this.forcedEmoteUntil = performance.now() + 1400;
      this.callbacks.onCollisionHurt?.(12);
    }
  }

  private drawLuxuryTvScreen(elapsed: number) {
    const rig = this.luxuryVillaRig;
    if (!rig) return;
    const { tvCtx, tvCanvas, tvTexture } = rig;
    const w = tvCanvas.width;
    const h = tvCanvas.height;

    if (!this.tvPower) {
      tvCtx.fillStyle = '#090D16';
      tvCtx.fillRect(0, 0, w, h);
      tvCtx.fillStyle = '#334155';
      tvCtx.font = 'bold 20px sans-serif';
      tvCtx.textAlign = 'center';
      tvCtx.fillText('TV OFF', w / 2, h / 2);
      tvTexture.needsUpdate = true;
      return;
    }

    const ch = ((this.tvChannel % 3) + 3) % 3;
    if (ch === 0) {
      // Channel 1: Kerala Backwaters Live Nature Cam
      const grad = tvCtx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0284C7');
      grad.addColorStop(0.58, '#38BDF8');
      grad.addColorStop(1, '#0F766E');
      tvCtx.fillStyle = grad;
      tvCtx.fillRect(0, 0, w, h);
      const boatX = ((elapsed * 26) % (w + 60)) - 30;
      tvCtx.fillStyle = '#78350F';
      tvCtx.fillRect(boatX, h * 0.62, 46, 14);
      tvCtx.fillStyle = '#FBBF24';
      tvCtx.fillRect(boatX + 8, h * 0.52, 28, 10);
      tvCtx.fillStyle = '#FFFFFF';
      tvCtx.font = 'bold 14px sans-serif';
      tvCtx.textAlign = 'left';
      tvCtx.fillText('CH 1 · KERALA LIVE', 12, 22);
    } else if (ch === 1) {
      // Channel 2: Music & Neon Dance Beats
      tvCtx.fillStyle = '#1E1B4B';
      tvCtx.fillRect(0, 0, w, h);
      for (let b = 0; b < 8; b++) {
        const bh = 24 + Math.abs(Math.sin(elapsed * 5 + b * 0.8)) * 80;
        tvCtx.fillStyle = b % 2 === 0 ? '#EC4899' : '#F59E0B';
        tvCtx.fillRect(20 + b * 28, h - 18 - bh, 18, bh);
      }
      tvCtx.fillStyle = '#FDE047';
      tvCtx.font = 'bold 14px sans-serif';
      tvCtx.textAlign = 'left';
      tvCtx.fillText('CH 2 · MALABAR BEATS', 12, 22);
    } else {
      // Channel 3: Kerala Sports & Boat Race
      tvCtx.fillStyle = '#064E3B';
      tvCtx.fillRect(0, 0, w, h);
      tvCtx.fillStyle = '#F59E0B';
      tvCtx.beginPath();
      tvCtx.arc(w * 0.5 + Math.sin(elapsed * 3.2) * 70, h * 0.55 + Math.cos(elapsed * 4.4) * 20, 12, 0, Math.PI * 2);
      tvCtx.fill();
      tvCtx.fillStyle = '#FFFFFF';
      tvCtx.font = 'bold 14px sans-serif';
      tvCtx.textAlign = 'left';
      tvCtx.fillText('CH 3 · KERALA SPORTS', 12, 22);
    }
    tvTexture.needsUpdate = true;
  }

  private updateAtmosphere(delta: number, elapsed: number) {
    this.waterUniforms.uTime.value = elapsed;
    const nowMs = performance.now();

    if (this.autoCycle) {
      this.timeOfDay = (this.timeOfDay + delta * 0.0028) % 1;
    }

    if (this.autoWeather && nowMs >= this.nextWeatherChangeAt) {
      this.nextWeatherChangeAt = nowMs + 75_000 + Math.random() * 40_000;
      const nextW = RANDOM_WEATHER_POOL[Math.floor(Math.random() * RANDOM_WEATHER_POOL.length)];
      this.setWeather(nextW, true);
    }

    const nextPeriod = this.computePeriod(this.timeOfDay);
    if (nextPeriod !== this.currentPeriod) {
      this.currentPeriod = nextPeriod;
      this.callbacks.onEnvironmentChange?.(nextPeriod, this.weather);
    }

    // Sun & Moon Arcs
    const sunAngle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.sin(sunAngle) * 75;
    const sunX = Math.cos(sunAngle) * 75;
    this.sunLight.position.set(this.playerPos.x + sunX, Math.max(8, sunY), this.playerPos.z + 25);
    this.sunLight.target.position.copy(this.playerPos);

    const isNight = nextPeriod === 'night';
    const isSunset = nextPeriod === 'sunset';
    const isMorning = nextPeriod === 'morning';

    this.moonMesh.visible = isNight;
    this.starsPoints.visible = isNight;
    if (isNight) {
      this.moonMesh.position.set(this.playerPos.x - 45, 72, this.playerPos.z - 80);
      this.starsPoints.position.set(this.playerPos.x, 0, this.playerPos.z);
      if (nowMs > this.nextNightSoundAt) {
        this.nextNightSoundAt = nowMs + 6500 + Math.random() * 4500;
        audioEngine.setNightAmbience(true);
      }
    }

    // Street lamp & house window night glow
    const lampGlow = isNight ? 1.65 : isSunset ? 0.75 : 0.12;
    for (let i = 0; i < this.streetLampBulbs.length; i++) {
      (this.streetLampBulbs[i].material as THREE.MeshStandardMaterial).emissiveIntensity = lampGlow;
    }
    const winGlow = isNight ? 1.35 : isSunset ? 0.75 : 0.08;
    for (let i = 0; i < this.houseWindowMats.length; i++) {
      this.houseWindowMats[i].emissiveIntensity = winGlow;
    }

    const isRainy =
      this.weather === 'rainy' ||
      this.weather === 'light_rain' ||
      this.weather === 'heavy_rain' ||
      this.weather === 'thunderstorm';
    const isStorm = this.weather === 'thunderstorm';

    // Wet road sheen during rain
    if (this.roadMat) {
      this.roadMat.roughness = isRainy ? 0.24 : 0.78;
    }

    // Lightning during thunderstorm
    if (isStorm) {
      if (nowMs >= this.nextLightningAt) {
        this.nextLightningAt = nowMs + 5000 + Math.random() * 9000;
        this.lightningFlash = 2.6;
        audioEngine.playThunder();
      }
      this.lightningFlash = Math.max(0, this.lightningFlash - delta * 6.5);
    } else {
      this.lightningFlash = 0;
    }

    if (isStorm || this.weather === 'heavy_rain') {
      _color.set('#334155');
      this.sunLight.intensity = 0.55 + this.lightningFlash;
      this.sunLight.color.set('#E2E8F0');
      this.hemiLight.intensity = 0.45 + this.lightningFlash * 0.4;
    } else if (isRainy || this.weather === 'cloudy') {
      _color.set('#64748B');
      this.sunLight.intensity = 0.78;
      this.sunLight.color.set('#CBD5E1');
      this.hemiLight.intensity = 0.55;
    } else if (isNight) {
      _color.set('#0B1120');
      this.sunLight.intensity = 0.34;
      this.sunLight.color.set('#93C5FD');
      this.hemiLight.intensity = 0.38;
    } else if (isSunset) {
      _color.set('#FB923C');
      this.sunLight.intensity = 1.25;
      this.sunLight.color.set('#FDBA74');
      this.hemiLight.intensity = 0.6;
    } else if (isMorning) {
      _color.set('#BAE6FD');
      this.sunLight.intensity = 1.38;
      this.sunLight.color.set('#FEF3C7');
      this.hemiLight.intensity = 0.7;
    } else {
      _color.set('#87CEEB');
      this.sunLight.intensity = 1.55;
      this.sunLight.color.set('#FFF7ED');
      this.hemiLight.intensity = 0.72;
    }

    (this.scene.background as THREE.Color).lerp(_color, 0.05);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.scene.background as THREE.Color);
      const targetDensity =
        this.weather === 'misty_morning' || this.weather === 'foggy'
          ? 0.017
          : this.weather === 'heavy_rain' || isStorm
          ? 0.011
          : isRainy
          ? 0.0085
          : 0.0045;
      this.scene.fog.density += (targetDensity - this.scene.fog.density) * 0.05;
    }

    // Rain particle drop
    if (this.rainPoints.visible) {
      const speedMult = this.weather === 'heavy_rain' || isStorm ? 32 : this.weather === 'light_rain' ? 18 : 24;
      this.rainPoints.position.set(this.playerPos.x, 0, this.playerPos.z);
      const arr = this.rainGeo.attributes.position.array as Float32Array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= delta * speedMult;
        if (arr[i] < 0) arr[i] = 26;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const delta = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.getElapsedTime();
    const nowMs = performance.now();

    // 1. Player Movement & Vehicle Driving Physics
    let moveX = this.joystickInput.x;
    let moveZ = this.joystickInput.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('Space')) this.triggerJump();

    const len = Math.hypot(moveX, moveZ);
    const isRunning = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || len > 0.85;
    const isCar = Boolean(this.activeVehicle && (this.activeVehicle.includes('car') || this.activeVehicle === 'veh_bus'));
    let maxVehicleSpeed = 12;
    if (this.activeVehicle) {
      if (this.activeVehicle === 'veh_car_luxury_sport') maxVehicleSpeed = 24;
      else if (this.activeVehicle.includes('car_luxury')) maxVehicleSpeed = 21;
      else if (this.activeVehicle === 'veh_bike_super') maxVehicleSpeed = 22;
      else if (this.activeVehicle === 'veh_bike_sport') maxVehicleSpeed = 19;
      else if (this.activeVehicle === 'veh_free_bike' || this.activeVehicle === 'veh_bicycle') maxVehicleSpeed = 12.5;
      else if (this.activeVehicle === 'veh_boat') maxVehicleSpeed = 15;
      else maxVehicleSpeed = 16.5;
    }

    if (this.passengerOfUid) {
      const driver = this.remotePlayers.get(this.passengerOfUid);
      if (driver) {
        const dPos = driver.rig.group.position;
        const dRy = driver.rig.group.rotation.y;
        this.playerPos.set(dPos.x + Math.cos(dRy) * 0.55, dPos.y + 0.25, dPos.z - Math.sin(dRy) * 0.55);
        this.playerRy = dRy;
        this.playerVelY = 0;
      } else {
        this.passengerOfUid = null;
      }
    } else if (this.activeVehicle && !this.photoMode) {
      // Smooth driving / riding controls with Accelerate, Brake & Reverse
      const accelInput = this.vehicleControls.accelerate || this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.joystickInput.y < -0.25;
      const revInput = this.vehicleControls.reverse || this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.joystickInput.y > 0.3;
      const brakeInput = this.vehicleControls.brake;
      let steer = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
      if (Math.abs(this.joystickInput.x) > 0.15) steer -= this.joystickInput.x;

      if (brakeInput) {
        this.vehicleSpeed *= Math.max(0, 1 - 9 * delta);
      } else if (accelInput) {
        this.vehicleSpeed = Math.min(maxVehicleSpeed, this.vehicleSpeed + 18 * delta);
      } else if (revInput) {
        this.vehicleSpeed = Math.max(-maxVehicleSpeed * 0.48, this.vehicleSpeed - 14 * delta);
      } else {
        this.vehicleSpeed *= Math.max(0, 1 - 3.6 * delta);
      }

      if (Math.abs(this.vehicleSpeed) > 0.4) {
        const turnDir = this.vehicleSpeed >= 0 ? 1 : -1;
        this.playerRy += steer * turnDir * 2.15 * delta;
      }

      const vx = Math.sin(this.playerRy) * this.vehicleSpeed;
      const vz = Math.cos(this.playerRy) * this.vehicleSpeed;
      this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x + vx * delta, -130, 155);
      this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z + vz * delta, -315, 240);
      this.resolveCollisions(isCar ? 1.15 : 0.72, this.vehicleSpeed);
    } else if (len > 0.05 && !this.photoMode) {
      this.forcedEmoteAnim = null;
      const speed = isRunning ? 10.5 : 6.2;
      const nx = moveX / Math.max(1, len);
      const nz = moveZ / Math.max(1, len);
      const sin = Math.sin(this.cameraYaw);
      const cos = Math.cos(this.cameraYaw);
      const wx = nx * cos + nz * sin;
      const wz = -nx * sin + nz * cos;

      this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x + wx * speed * delta, -130, 155);
      this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z + wz * speed * delta, -315, 240);
      this.resolveCollisions(0.45, 0);

      const targetAngle = Math.atan2(wx, wz);
      let diff = targetAngle - this.playerRy;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerRy += diff * (1 - Math.exp(-12 * delta));
    }

    // Soft collision separation against other players' driving vehicles
    if (!this.passengerOfUid) {
      for (const r of this.remotePlayers.values()) {
        if (!r.state.activeVehicle) continue;
        const rPos = r.rig.group.position;
        const dx = this.playerPos.x - rPos.x;
        const dz = this.playerPos.z - rPos.z;
        const distSq = dx * dx + dz * dz;
        const minSep = 2.05;
        if (distSq > 0.001 && distSq < minSep * minSep) {
          const distR = Math.sqrt(distSq);
          const push = minSep - distR;
          this.playerPos.x += (dx / distR) * push;
          this.playerPos.z += (dz / distR) * push;
        }
      }
    }

    // Ground, Bridges & Swimming check
    const terrainY = this.getGroundHeightAt(this.playerPos.x, this.playerPos.z);
    let inPool = false;
    for (const pb of this.poolBounds) {
      if (
        Math.abs(this.playerPos.x - pb.x) < pb.hw &&
        Math.abs(this.playerPos.z - pb.z) < pb.hd
      ) {
        inPool = true;
        break;
      }
    }
    const inSea = terrainY < -0.15;
    const isSwimming = (inSea || inPool) && this.activeVehicle !== 'veh_boat' && !this.passengerOfUid;

    if (!this.passengerOfUid) {
      const surfaceY = inSea ? -0.1 : terrainY;
      this.playerVelY -= 19.5 * delta;
      this.playerPos.y += this.playerVelY * delta;
      if (this.playerPos.y <= surfaceY) {
        this.playerPos.y = surfaceY;
        this.playerVelY = 0;
      }
    }

    if (isSwimming && !this.wasSwimming) {
      audioEngine.playSplash();
      for (let i = 0; i < this.splashDrops.length; i++) {
        const d = this.splashDrops[i];
        const ang = (i / this.splashDrops.length) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 1.6 + Math.random() * 1.8;
        d.mesh.position.set(this.playerPos.x, this.playerPos.y + 0.35, this.playerPos.z);
        d.vx = Math.cos(ang) * spd;
        d.vy = 2.8 + Math.random() * 1.9;
        d.vz = Math.sin(ang) * spd;
        d.life = 0.65;
        d.mesh.visible = true;
      }
    }
    this.wasSwimming = isSwimming;

    for (let i = 0; i < this.splashDrops.length; i++) {
      const d = this.splashDrops[i];
      if (!d.mesh.visible) continue;
      d.life -= delta;
      if (d.life <= 0) {
        d.mesh.visible = false;
      } else {
        d.vy -= 9.8 * delta;
        d.mesh.position.x += d.vx * delta;
        d.mesh.position.y += d.vy * delta;
        d.mesh.position.z += d.vz * delta;
        d.mesh.scale.setScalar(Math.max(0.2, d.life * 1.4));
      }
    }

    // Determine animation state
    const surfaceYCheck = inSea ? -0.1 : terrainY;
    if (this.passengerOfUid) {
      this.playerAnim = 'sit';
    } else if (this.forcedEmoteAnim && nowMs < this.forcedEmoteUntil) {
      this.playerAnim = this.forcedEmoteAnim;
    } else if (this.activeVehicle) {
      this.playerAnim = isCar ? 'drive' : 'ride';
    } else if (isSwimming) {
      this.playerAnim = 'swim';
    } else if (this.playerPos.y > surfaceYCheck + 0.25) {
      this.playerAnim = 'jump';
    } else if (len > 0.05 && !this.photoMode) {
      this.playerAnim = isRunning ? 'run' : 'walk';
    } else {
      this.playerAnim = 'idle';
    }

    audioEngine.updateEngineSound(Boolean(this.activeVehicle && !this.passengerOfUid), this.vehicleSpeed, this.activeVehicle);

    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.rotation.y = this.playerRy;
    this.playerRig.applyAnimation(this.playerAnim, elapsed, delta);

    if (this.vehicleGroup) {
      this.vehicleGroup.position.copy(this.playerPos);
      this.vehicleGroup.rotation.y = this.playerRy;
      this.playerRig.group.position.y += isCar ? 0.28 : 0.38;
      // Rotate wheels & night headlights
      const isNightNow = this.currentPeriod === 'night' || this.currentPeriod === 'sunset';
      this.vehicleGroup.traverse((child) => {
        if (child.userData?.isWheel) {
          child.rotation.x += this.vehicleSpeed * delta * 1.4;
        } else if (child.userData?.isHeadlight && child instanceof THREE.Mesh) {
          (child.material as THREE.MeshStandardMaterial).emissiveIntensity = isNightNow ? 2.1 : 0.4;
        }
      });
    }

    if (this.petRig && this.activePet) {
      const nowPetMs = performance.now();
      const petInteractive = nowPetMs < this.petInteractUntil;
      const isBirdPet = this.activePet === 'bird';
      this.petRig.setHeartBurst(petInteractive);

      if (this.photoMode && this.photoWithPet) {
        // Pose right beside player facing camera together (hovering at shoulder height if bird)
        _v1.set(
          this.playerPos.x + Math.cos(this.playerRy) * 1.15,
          this.playerPos.y,
          this.playerPos.z - Math.sin(this.playerRy) * 1.15
        );
        this.petPos.lerp(_v1, 1 - Math.exp(-8 * delta));
        this.petRy = this.playerRy;
        this.petAnim = petInteractive ? 'interact' : 'idle';
      } else if (this.petFollow) {
        if (isBirdPet) {
          // Flying pet bird orbits gracefully overhead when player pauses, or swoops beside shoulder when moving
          const idleOrbit = this.playerAnim === 'idle';
          const orbitAng = elapsed * 1.35;
          _v1.set(
            this.playerPos.x + (idleOrbit ? Math.cos(orbitAng) * 1.75 : -Math.cos(this.playerRy) * 1.5),
            this.playerPos.y,
            this.playerPos.z + (idleOrbit ? Math.sin(orbitAng) * 1.75 : Math.sin(this.playerRy) * 1.5)
          );
        } else {
          _v1.set(
            this.playerPos.x - Math.cos(this.playerRy) * 1.55,
            this.playerPos.y,
            this.playerPos.z + Math.sin(this.playerRy) * 1.55
          );
        }
        const distToGoal = Math.hypot(_v1.x - this.petPos.x, _v1.z - this.petPos.z);
        if (distToGoal > 20) {
          this.petPos.copy(_v1);
        } else if (distToGoal > 0.35) {
          const petSpeed = distToGoal > 4.5 ? (isBirdPet ? 12.5 : 10.5) : isBirdPet ? 6.8 : 5.8;
          const step = Math.min(distToGoal, petSpeed * delta);
          const dx = (_v1.x - this.petPos.x) / distToGoal;
          const dz = (_v1.z - this.petPos.z) / distToGoal;
          this.petPos.x += dx * step;
          this.petPos.z += dz * step;
          const tgtRy = Math.atan2(dx, dz);
          let diff = tgtRy - this.petRy;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.petRy += diff * (1 - Math.exp(-10 * delta));
          this.petAnim = petInteractive ? 'interact' : distToGoal > 4.5 ? 'run' : 'walk';
        } else {
          this.petAnim = petInteractive ? 'interact' : 'idle';
        }
      } else if (isBirdPet) {
        // Free-roaming Pet Bird continuously circles and soars across the sky around player
        const distToTarget = Math.hypot(this.petRoamTarget.x - this.petPos.x, this.petRoamTarget.z - this.petPos.z);
        if (distToTarget < 1.4) {
          const ang = Math.atan2(this.petPos.z - this.playerPos.z, this.petPos.x - this.playerPos.x) + 0.75 + Math.random() * 0.65;
          const rad = 4.2 + Math.random() * 5.8;
          this.petRoamTarget.set(
            this.playerPos.x + Math.cos(ang) * rad,
            this.playerPos.y,
            this.playerPos.z + Math.sin(ang) * rad
          );
        } else {
          const dx = (this.petRoamTarget.x - this.petPos.x) / distToTarget;
          const dz = (this.petRoamTarget.z - this.petPos.z) / distToTarget;
          const step = Math.min(distToTarget, 5.4 * delta);
          this.petPos.x += dx * step;
          this.petPos.z += dz * step;
          const tgtRy = Math.atan2(dx, dz);
          let diff = tgtRy - this.petRy;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.petRy += diff * (1 - Math.exp(-7 * delta));
        }
        this.petAnim = petInteractive ? 'interact' : Math.sin(elapsed * 0.7) > 0.5 ? 'run' : 'walk';
      } else {
        // Free-roaming AI around player's general zone
        const distToTarget = Math.hypot(this.petRoamTarget.x - this.petPos.x, this.petRoamTarget.z - this.petPos.z);
        if (distToTarget < 0.45) {
          if (this.petRoamWaitUntil === 0) {
            this.petRoamWaitUntil = nowPetMs + 1400 + Math.random() * 2000;
          } else if (nowPetMs > this.petRoamWaitUntil) {
            this.petRoamWaitUntil = 0;
            const ang = Math.random() * Math.PI * 2;
            const rad = 2 + Math.random() * 5.5;
            this.petRoamTarget.set(
              this.playerPos.x + Math.cos(ang) * rad,
              this.playerPos.y,
              this.playerPos.z + Math.sin(ang) * rad
            );
          }
          this.petAnim = petInteractive ? 'interact' : 'idle';
        } else {
          const dx = (this.petRoamTarget.x - this.petPos.x) / distToTarget;
          const dz = (this.petRoamTarget.z - this.petPos.z) / distToTarget;
          const step = Math.min(distToTarget, 3.2 * delta);
          this.petPos.x += dx * step;
          this.petPos.z += dz * step;
          const tgtRy = Math.atan2(dx, dz);
          let diff = tgtRy - this.petRy;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.petRy += diff * (1 - Math.exp(-8 * delta));
          this.petAnim = petInteractive ? 'interact' : 'walk';
        }
      }

      const py = this.activePet === 'fish'
        ? Math.min(-0.25, getTerrainHeight(this.petPos.x, this.petPos.z))
        : isBirdPet
        ? Math.max(this.playerPos.y, getTerrainHeight(this.petPos.x, this.petPos.z)) +
          (this.petFollow ? 2.15 + Math.sin(elapsed * 2.2) * 0.25 : 3.7 + Math.sin(elapsed * 1.6) * 0.65)
        : getTerrainHeight(this.petPos.x, this.petPos.z);
      this.petPos.y = py;
      this.petRig.group.position.copy(this.petPos);
      this.petRig.group.rotation.y = this.petRy;
      this.petRig.group.rotation.z = isBirdPet ? Math.sin(elapsed * 1.4) * 0.14 : 0;
      this.petRig.applyAnimation(this.petAnim, elapsed, delta);
    } else {
      this.petAnim = 'idle';
    }

    // 2. District & Interactable & Collectible & Mystery Box detection
    const dist = getNearestDistrict(this.playerPos.x, this.playerPos.z);
    if (dist.id !== this.currentDistrict.id) {
      this.currentDistrict = dist;
      this.callbacks.onDistrictChange(dist);
    }

    let nearestItem: NearbyInteractable | null = null;
    let bestD2 = 7.5 * 7.5;
    for (const item of this.interactables) {
      const dx = item.x - this.playerPos.x;
      const dz = item.z - this.playerPos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        nearestItem = item;
      }
    }

    // Check collectibles (Coconuts, Treasure, World Coins)
    for (const c of this.collectibles) {
      if (c.respawnAt > 0) {
        if (nowMs >= c.respawnAt) {
          c.respawnAt = 0;
          c.mesh.visible = true;
        } else {
          continue;
        }
      }
      c.mesh.rotation.y = elapsed * (c.kind === 'world_coin' ? 2.6 : 1.6);
      const dx = c.x - this.playerPos.x;
      const dz = c.z - this.playerPos.z;
      if (dx * dx + dz * dz < 2.2 * 2.2) {
        c.respawnAt = nowMs + 35_000;
        c.mesh.visible = false;
        this.callbacks.onCollectiblePicked(c.kind, c.id);
      }
    }

    // Animate & Respawn Mystery Diamond Boxes (including lid open + rising diamond)
    for (let i = this.openingBoxes.length - 1; i >= 0; i--) {
      const ob = this.openingBoxes[i];
      const t = Math.min(1, (nowMs - ob.startedAt) / 720);
      const lid = ob.entry.mesh.userData?.lidPivot as THREE.Group | undefined;
      const inner = ob.entry.mesh.userData?.innerDiamond as THREE.Mesh | undefined;
      if (lid) lid.rotation.x = -t * 1.65;
      if (inner) {
        inner.visible = true;
        inner.position.y = 0.65 + t * 2.1;
        inner.rotation.y = elapsed * 8;
      }
      if (t >= 1) {
        ob.entry.mesh.visible = false;
        if (lid) lid.rotation.x = 0;
        if (inner) {
          inner.visible = false;
          inner.position.y = 0.65;
        }
        this.openingBoxes.splice(i, 1);
        this.callbacks.onMysteryBoxActivated?.(ob.entry.id);
      }
    }

    for (const mb of this.mysteryBoxes) {
      if (mb.respawnAt > 0) {
        if (nowMs >= mb.respawnAt) {
          mb.respawnAt = 0;
          mb.mesh.visible = true;
        } else {
          continue;
        }
      }
      mb.mesh.rotation.y = elapsed * 1.1;
      mb.mesh.position.y = getTerrainHeight(mb.x, mb.z) + Math.sin(elapsed * 2.5) * 0.12;
    }

    this.callbacks.onNearbyChange(nearestItem);

    // 3. Remote Players & NPCs & Luxury Villa TV / Servant & AI Wildlife
    for (const entry of this.remotePlayers.values()) {
      const distBefore = entry.rig.group.position.distanceTo(entry.targetPos);
      entry.rig.group.position.lerp(entry.targetPos, 1 - Math.exp(-10 * delta));
      let dRy = entry.targetRy - entry.rig.group.rotation.y;
      while (dRy > Math.PI) dRy -= Math.PI * 2;
      while (dRy < -Math.PI) dRy += Math.PI * 2;
      entry.rig.group.rotation.y += dRy * (1 - Math.exp(-10 * delta));
      entry.rig.applyAnimation(entry.state.anim, elapsed, delta);
      if (entry.vehicleMesh) {
        entry.vehicleMesh.position.copy(entry.rig.group.position);
        entry.vehicleMesh.rotation.y = entry.rig.group.rotation.y;
      }
      if (entry.petRig) {
        _v1.set(
          entry.rig.group.position.x - Math.cos(entry.rig.group.rotation.y) * 1.5,
          entry.rig.group.position.y,
          entry.rig.group.position.z + Math.sin(entry.rig.group.rotation.y) * 1.5
        );
        const petDist = entry.petPos.distanceTo(_v1);
        entry.petPos.lerp(_v1, 1 - Math.exp(-7 * delta));
        entry.petPos.y =
          entry.petSpecies === 'bird'
            ? _v1.y + 2.15 + Math.sin(elapsed * 2.2 + entry.rig.group.position.x) * 0.25
            : _v1.y;
        entry.petRig.group.position.copy(entry.petPos);
        entry.petRig.group.rotation.y = entry.rig.group.rotation.y;
        entry.petRig.group.rotation.z =
          entry.petSpecies === 'bird' ? Math.sin(elapsed * 1.4 + entry.rig.group.position.z) * 0.14 : 0;
        const rPetAnim: AnimalAnimState =
          entry.state.activePetAnim || (petDist > 1.5 || distBefore > 0.15 ? 'walk' : 'idle');
        entry.petRig.setHeartBurst(rPetAnim === 'interact');
        entry.petRig.applyAnimation(rPetAnim, elapsed, delta);
      }
    }

    this.npcs.forEach((n) => {
      const t = elapsed * 0.45 + n.phase;
      const nx = n.homePos.x + Math.cos(t) * n.wanderRadius;
      const nz = n.homePos.z + Math.sin(t * 0.7) * n.wanderRadius;
      const ny = getTerrainHeight(nx, nz);
      n.rig.group.position.set(nx, ny, nz);
      n.rig.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t * 0.7));
      n.rig.applyAnimation('walk', elapsed, delta);
    });

    if (this.luxuryVillaRig) {
      if (nowMs - this.lastTvDrawAt > 120) {
        this.lastTvDrawAt = nowMs;
        this.drawLuxuryTvScreen(elapsed);
      }
      this.luxuryVillaRig.servantGroup.rotation.y = Math.sin(elapsed * 0.7) * 0.35;
      const distHome = this.playerPos.distanceTo(this.homeAnchor);
      const proximity = Math.max(0, 1 - distHome / 28);
      audioEngine.updateTvAudio(this.tvPower, this.tvChannel, this.tvVolume, proximity);
    } else {
      audioEngine.updateTvAudio(false, 0, 0, 0);
    }

    // 3D AI Waypoint Navigation for all 10 wild species (birds soar continuously across the sky)
    for (const w of this.wildlife) {
      if (nowMs < w.interactUntil) {
        w.rig.setHeartBurst(true);
        w.rig.applyAnimation('interact', elapsed + w.phase, delta);
        continue;
      }
      w.rig.setHeartBurst(false);

      if (w.isFlying) {
        const dTarget = Math.hypot(w.targetPos.x - w.pos.x, w.targetPos.z - w.pos.z);
        if (dTarget < 2.4) {
          // Pick next sweeping aerial waypoint without stopping mid-air
          const curAng = Math.atan2(w.pos.z - w.homePos.z, w.pos.x - w.homePos.x);
          const nextAng = curAng + 0.65 + Math.random() * 1.25;
          const r = (0.45 + Math.random() * 0.55) * w.radius;
          const tx = w.homePos.x + Math.cos(nextAng) * r;
          const tz = w.homePos.z + Math.sin(nextAng) * r;
          w.targetPos.set(tx, w.pos.y, tz);
          w.state = Math.sin(elapsed * 0.45 + w.phase) > 0.38 ? 'run' : 'walk';
        }

        const dx = w.targetPos.x - w.pos.x;
        const dz = w.targetPos.z - w.pos.z;
        const dist = Math.hypot(dx, dz) || 1;
        const spd = w.state === 'run' ? w.runSpeed : w.walkSpeed;
        const step = Math.min(dist, spd * delta);
        w.pos.x += (dx / dist) * step;
        w.pos.z += (dz / dist) * step;

        const tgtRy = Math.atan2(dx / dist, dz / dist);
        let diff = tgtRy - w.ry;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnDelta = diff * (1 - Math.exp(-3.4 * delta));
        w.ry += turnDelta;

        const targetBank = THREE.MathUtils.clamp(-diff * 0.42, -0.45, 0.45);
        w.bankAngle += (targetBank - w.bankAngle) * (1 - Math.exp(-6 * delta));

        const soarWave =
          Math.sin(elapsed * 0.68 + w.phase) * 2.1 +
          Math.cos(elapsed * 1.2 + w.phase) * 0.85;
        const targetFlyY = Math.max(1.2, getTerrainHeight(w.pos.x, w.pos.z)) + w.baseAltitude + soarWave;
        const climbVel = (targetFlyY - w.pos.y) / Math.max(0.016, delta);
        w.pos.y += (targetFlyY - w.pos.y) * (1 - Math.exp(-4.5 * delta));

        const targetPitch = THREE.MathUtils.clamp(-climbVel * 0.045, -0.28, 0.28);
        w.pitchAngle += (targetPitch - w.pitchAngle) * (1 - Math.exp(-5 * delta));

        w.rig.group.position.copy(w.pos);
        w.rig.group.rotation.set(w.pitchAngle, w.ry, w.bankAngle);
        w.rig.applyAnimation(w.state, elapsed + w.phase, delta);
        continue;
      }

      const dTarget = Math.hypot(w.targetPos.x - w.pos.x, w.targetPos.z - w.pos.z);
      if (dTarget < 0.55) {
        if (w.waitUntil === 0) {
          w.waitUntil = nowMs + 1200 + Math.random() * 2400;
          w.state = 'idle';
        } else if (nowMs >= w.waitUntil) {
          w.waitUntil = 0;
          for (let tries = 0; tries < 6; tries++) {
            const ang = Math.random() * Math.PI * 2;
            const r = (0.3 + Math.random() * 0.7) * w.radius;
            const tx = w.homePos.x + Math.cos(ang) * r;
            const tz = w.homePos.z + Math.sin(ang) * r;
            const ty = getTerrainHeight(tx, tz);
            if (w.isWater ? ty < -0.2 : ty > 0.05) {
              w.targetPos.set(tx, ty, tz);
              break;
            }
          }
          w.state = Math.random() > 0.72 ? 'run' : 'walk';
        }
      } else {
        const spd = w.state === 'run' ? w.runSpeed : w.walkSpeed;
        const step = Math.min(dTarget, spd * delta);
        const dx = (w.targetPos.x - w.pos.x) / dTarget;
        const dz = (w.targetPos.z - w.pos.z) / dTarget;
        w.pos.x += dx * step;
        w.pos.z += dz * step;
        const tgtRy = Math.atan2(dx, dz);
        let diff = tgtRy - w.ry;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        w.ry += diff * (1 - Math.exp(-7 * delta));
      }

      const groundY = w.isWater
        ? -0.35 + Math.sin(elapsed * 2 + w.homePos.z) * 0.1
        : getTerrainHeight(w.pos.x, w.pos.z);
      w.pos.y = groundY;
      w.rig.group.position.copy(w.pos);
      w.rig.group.rotation.set(0, w.ry, 0);
      w.rig.applyAnimation(w.state, elapsed + w.phase, delta);
    }

    // 4. Camera Damping (Third-person or Selfie)
    const effectiveDist = this.selfieMode ? 3.2 : this.cameraDist;
    const effectiveYaw = this.selfieMode ? this.playerRy + Math.PI : this.cameraYaw;
    const effectivePitch = this.selfieMode ? 0.14 : this.cameraPitch;

    const horizDist = Math.cos(effectivePitch) * effectiveDist;
    const vertDist = Math.sin(effectivePitch) * effectiveDist;
    _v2.set(
      this.playerPos.x + Math.sin(effectiveYaw) * horizDist,
      this.playerPos.y + 1.6 + vertDist,
      this.playerPos.z + Math.cos(effectiveYaw) * horizDist
    );
    _v3.set(this.playerPos.x, this.playerPos.y + 1.45, this.playerPos.z);

    const camAlpha = 1 - Math.exp(-9 * delta);
    this.camCurrentPos.lerp(_v2, camAlpha);
    this.camLookTarget.lerp(_v3, camAlpha);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camLookTarget);

    // Flicker party bonfires & cycle neon disco floor / lights
    for (let i = 0; i < this.bonfireFlames.length; i++) {
      const f = this.bonfireFlames[i];
      const s = 0.88 + Math.sin(elapsed * 9 + i * 1.7) * 0.16;
      f.scale.set(s, 0.9 + Math.cos(elapsed * 11 + i) * 0.22, s);
      f.rotation.y = elapsed * 1.5;
    }
    for (let i = 0; i < this.partyDiscos.length; i++) {
      const d = this.partyDiscos[i];
      const hue = (elapsed * 0.18 + i * 0.25) % 1;
      d.ringMat.color.setHSL(hue, 0.85, 0.56);
      d.ringMat.emissive.setHSL(hue, 0.9, 0.5);
      d.ringMat.emissiveIntensity = 0.75 + Math.sin(elapsed * 6) * 0.28;
      for (let b = 0; b < d.bulbs.length; b++) {
        const bMat = d.bulbs[b].material as THREE.MeshStandardMaterial;
        const bHue = (hue + b * 0.2) % 1;
        bMat.emissive.setHSL(bHue, 0.9, 0.55);
      }
    }
    if (this.waypointGroup?.visible && this.waypointRing) {
      this.waypointRing.rotation.z = elapsed * 2.2;
      this.waypointRing.position.y = 0.45 + Math.sin(elapsed * 3.5) * 0.18;
    }

    // Animate waterfall cascade shimmer
    for (let i = 0; i < this.waterfallSheets.length; i++) {
      const ws = this.waterfallSheets[i];
      const mat = ws.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.42 + Math.sin(elapsed * 8 + i * 1.3) * 0.14;
      ws.scale.x = 0.96 + Math.sin(elapsed * 6 + i) * 0.04;
    }

    // Animate Kerala Backwater Houseboats gliding smoothly & gentle surf wash
    for (let i = 0; i < this.backwaterBoats.length; i++) {
      const hb = this.backwaterBoats[i];
      const wave = elapsed * hb.speed + hb.phase;
      const offset = Math.sin(wave) * hb.range;
      const velDir = Math.cos(wave);
      if (hb.axis === 'x') {
        hb.mesh.position.x = hb.baseX + offset;
        hb.mesh.rotation.y = velDir >= 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        hb.mesh.position.z = hb.baseZ + offset;
        hb.mesh.rotation.y = velDir >= 0 ? 0 : Math.PI;
      }
      hb.mesh.rotation.z = Math.sin(elapsed * 1.6 + hb.phase) * 0.025;
      hb.mesh.rotation.x = Math.cos(elapsed * 1.3 + hb.phase) * 0.018;
    }
    if (this.coastalFoamLine) {
      this.coastalFoamLine.position.x = Math.sin(elapsed * 1.1) * 0.5;
      const fMat = this.coastalFoamLine.material as THREE.MeshStandardMaterial;
      fMat.opacity = 0.36 + Math.sin(elapsed * 1.1) * 0.12;
    }

    // 5. Atmosphere & Render
    this.updateAtmosphere(delta, elapsed);
    this.renderer.render(this.scene, this.camera);

    // 6. Throttled Multiplayer Broadcast & 2D Screen Labels
    if (nowMs - this.lastBroadcastAt > 100) {
      this.lastBroadcastAt = nowMs;
      const nearestLoc = getNearestLocation(this.playerPos.x, this.playerPos.z, this.customLocationsList);
      this.callbacks.onMoveBroadcast({
        x: Number(this.playerPos.x.toFixed(2)),
        y: Number(this.playerPos.y.toFixed(2)),
        z: Number(this.playerPos.z.toFixed(2)),
        ry: Number(this.playerRy.toFixed(2)),
        anim: this.playerAnim,
        district: this.currentDistrict.id,
        locationId: nearestLoc.id,
        locationName: nearestLoc.name,
        activePetAnim: this.petAnim,
      });
    }

    if (nowMs - this.lastLabelUpdateAt > 65) {
      this.lastLabelUpdateAt = nowMs;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const labels: ScreenLabel[] = [];

      const projectLabel = (
        worldPos: THREE.Vector3,
        id: string,
        label: string,
        sublabel?: string,
        chatBubble?: string,
        isNpc?: boolean,
        uid?: string,
        yOffset = 2.25
      ) => {
        if (worldPos.distanceToSquared(this.playerPos) > 48 * 48) return;
        _v1.copy(worldPos);
        _v1.y += yOffset;
        _v1.project(this.camera);
        if (_v1.z > 1) return;
        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        labels.push({ id, label, sublabel, chatBubble, x: sx, y: sy, isNpc, uid });
      };

      if (this.petRig && this.activePetName) {
        projectLabel(
          this.petRig.group.position,
          'local_pet',
          this.activePetName,
          this.petFollow ? 'Following' : 'Roaming',
          undefined,
          false,
          undefined,
          this.activePet === 'elephant' ? 3.2 : 1.5
        );
      }

      for (const n of this.npcs) {
        projectLabel(n.rig.group.position, n.id, n.name, `NPC · ${n.role}`, undefined, true);
      }
      for (const entry of this.remotePlayers.values()) {
        const bubble =
          entry.state.chatBubble && entry.state.chatBubbleExpires && nowMs < entry.state.chatBubbleExpires
            ? entry.state.chatBubble
            : undefined;
        const distObj = KERALA_DISTRICTS.find((d) => d.id === entry.state.district);
        const subText = `${distObj?.name || entry.state.district} · Lv ${entry.state.level}`;
        projectLabel(
          entry.rig.group.position,
          entry.state.uid,
          entry.state.username,
          subText,
          bubble,
          false,
          entry.state.uid
        );
        if (entry.petRig && entry.state.activePetName) {
          projectLabel(
            entry.petRig.group.position,
            `${entry.state.uid}_pet`,
            entry.state.activePetName,
            `${entry.state.username}'s pet`,
            undefined,
            false,
            undefined,
            entry.petSpecies === 'elephant' ? 3.2 : 1.5
          );
        }
      }
      this.callbacks.onLabelsUpdate(labels);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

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

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    audioEngine.updateEngineSound(false, 0);
    audioEngine.updateTvAudio(false, 0, 0, 0);
    this.cleanupEvents();
    this.playerRig.dispose();
    this.petRig?.dispose();
    if (this.friendHomeGroup) {
      this.friendHomeGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    }
    for (const r of this.remotePlayers.values()) {
      r.rig.dispose();
      r.petRig?.dispose();
    }
    for (const n of this.npcs) n.rig.dispose();
    for (const w of this.wildlife) w.rig.dispose();
    this.textures.dispose();
    this.rainGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
