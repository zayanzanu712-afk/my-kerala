import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  Camera,
  Check,
  Coins,
  Compass,
  Gem,
  Heart,
  MapPin,
  MessageCircle,
  PawPrint,
  Play,
  Search,
  Sparkles,
  UserPlus,
  Users,
  Utensils,
} from 'lucide-react';
import type {
  AnimalAnimState,
  AnimalSpecies,
  AnimationState,
  AvatarConfig,
  DistrictInfo,
  OutfitPreset,
  PetInstance,
  PlayerAccountData,
  PlayerPublicProfile,
  RemotePlayerState,
  ShopItem,
} from '../game/types';
import {
  ANIMAL_SHOWROOM_CATALOG,
  CHARACTER_SHOWROOM_PRESETS,
  EMOTES_CATALOG,
  FEMALE_CHARACTER_STYLES,
  KERALA_DISTRICTS,
  MALE_CHARACTER_STYLES,
  SHOP_ITEMS,
  getTerrainHeight,
} from '../game/worldData';
import { createAnimalRig, type AnimalRig } from '../engine/animalRig';
import {
  createAvatarRig,
  createDistrictLandmark,
  createKeralaHouse,
  createTeaShop,
  createVehicleMesh,
  type AvatarRig,
} from '../engine/models';
import { createProceduralTextures, type ProceduralTextures } from '../engine/textures';
import { LittleKeralaLogo } from './LittleKeralaLogo';
import type { FriendshipRecord } from './SocialPanel';

export type DashboardSection =
  | 'home'
  | 'characters'
  | 'animals'
  | 'pets'
  | 'shop'
  | 'inventory'
  | 'friends'
  | 'map';

interface Kerala3DDashboardProps {
  initialSection?: DashboardSection;
  profile: PlayerPublicProfile;
  account: PlayerAccountData;
  friendships: FriendshipRecord[];
  onlinePlayers: RemotePlayerState[];
  onEnterWorld: (district?: DistrictInfo) => void;
  onSaveAvatar: (
    username: string,
    avatar: AvatarConfig,
    savedOutfits: OutfitPreset[]
  ) => Promise<void>;
  onBuyItem: (itemId: string) => Promise<void>;
  onAdoptAndSpawnAnimal: (species: AnimalSpecies, customName: string, color: string) => Promise<void>;
  onSelectPet: (petId: string | undefined) => void;
  onRenamePet: (petId: string, newName: string) => void;
  onCarePet: (petId: string, action: 'feed' | 'pet' | 'play') => void;
  onTogglePetFollow: (follow: boolean) => void;
  petFollowMode: boolean;
  onPhotoWithPet: () => void;
  onEquipClothing: (item: ShopItem) => void;
  onSelectVehicle: (vehId: string | undefined) => void;
  onSearchPlayers: (q: string) => Promise<{ uid: string; username: string; title: string; level: number }[]>;
  onSendFriendRequest: (targetUid: string) => Promise<void>;
  onRespondFriendRequest: (friendshipId: string, accept: boolean) => Promise<void>;
  onJoinFriend: (uid: string) => void;
  onStartDm: (uid: string, username: string) => void;
  onOpenFullMap?: () => void;
  onOpenCharacterShowroom?: () => void;
  onOpenProfile?: () => void;
  onOpenSettings?: () => void;
}

function makeNameplateSprite(text: string, subtext: string, color = '#10B981'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(12, 20, 17, 0.88)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 368, 96, 20);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text.slice(0, 18), 192, 46);

  ctx.fillStyle = '#FCD34D';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(subtext.slice(0, 26), 192, 80);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.4, 0.7, 1);
  return sp;
}

const ANIMAL_COLORS = ['#F3EFE0', '#EA580C', '#7C3F1D', '#D6B88D', '#0EA5E9', '#57534E', '#06B6D4', '#1C1917'];
const SKIN_TONES = ['#F3D0B1', '#E0B088', '#C68B59', '#9E6B43', '#6E4226'];
const HAIR_COLORS = ['#1E1B18', '#4A2C1D', '#78350F', '#9CA3AF', '#991B1B'];
const DASHBOARD_EMOTES: AnimationState[] = ['idle', 'wave', 'dance', 'celebrate', 'laugh', 'tea', 'selfie', 'sport'];

export const Kerala3DDashboard: React.FC<Kerala3DDashboardProps> = ({
  initialSection = 'home',
  profile,
  account,
  friendships,
  onlinePlayers,
  onEnterWorld,
  onSaveAvatar,
  onBuyItem,
  onAdoptAndSpawnAnimal,
  onSelectPet,
  onRenamePet,
  onCarePet,
  onTogglePetFollow,
  petFollowMode,
  onPhotoWithPet,
  onEquipClothing,
  onSelectVehicle,
  onSearchPlayers,
  onSendFriendRequest,
  onRespondFriendRequest,
  onJoinFriend,
  onStartDm,
  onOpenFullMap,
  onOpenCharacterShowroom,
  onOpenProfile,
  onOpenSettings,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [section, setSection] = useState<DashboardSection>(initialSection);

  // Character showroom draft
  const [draftName, setDraftName] = useState(profile.username);
  const [draftAvatar, setDraftAvatar] = useState<AvatarConfig>({ ...profile.avatar });
  const [charEmote, setCharEmote] = useState<AnimationState>('wave');
  const [savingAvatar, setSavingAvatar] = useState(false);

  useEffect(() => {
    setDraftName(profile.username);
    setDraftAvatar({ ...profile.avatar });
  }, [profile.username, profile.avatar]);

  // Animal showroom draft
  const [selectedSpecies, setSelectedSpecies] = useState<AnimalSpecies>('dog');
  const [animalAnim, setAnimalAnim] = useState<AnimalAnimState>('idle');
  const [animalColor, setAnimalColor] = useState('#F3EFE0');
  const [animalCustomName, setAnimalCustomName] = useState('Rajapalayam');
  const [adoptingAnimal, setAdoptingAnimal] = useState(false);

  // Pet collection state
  const [selectedPetId, setSelectedPetId] = useState<string | undefined>(
    profile.activePet || account.pets[0]?.id
  );
  const [petAnimPreview, setPetAnimPreview] = useState<AnimalAnimState>('idle');
  const [petHeartPreview, setPetHeartPreview] = useState(false);
  const [renamingValue, setRenamingValue] = useState('');

  // Shop / Inventory showroom state
  const [shopCategory, setShopCategory] = useState<'all' | 'pet' | 'vehicle' | 'clothing' | 'accessory' | 'home'>('all');
  const [selectedShopItemId, setSelectedShopItemId] = useState<string>('veh_scooter');
  const [buyingId, setBuyingId] = useState<string | null>(null);

  // Friends 3D plaza state
  const [selectedFriendUid, setSelectedFriendUid] = useState<string | null>(null);
  const [friendSearch, setFriendSearch] = useState('');
  const [searchResults, setSearchResults] = useState<{ uid: string; username: string; title: string; level: number }[]>([]);

  // 3D Map district selection
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictInfo>(
    KERALA_DISTRICTS.find((d) => d.id === profile.district) || KERALA_DISTRICTS[7]
  );

  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const showBanner = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner((c) => (c === msg ? null : c)), 2800);
  };

  // Sync pet rename box when switching selected pet
  useEffect(() => {
    const p = account.pets.find((x) => x.id === selectedPetId) || account.pets[0];
    if (p) {
      if (p.id !== selectedPetId) setSelectedPetId(p.id);
      setRenamingValue(p.name);
    }
  }, [account.pets, selectedPetId]);

  const activeCatalogAnimal = useMemo(
    () => ANIMAL_SHOWROOM_CATALOG.find((a) => a.species === selectedSpecies) || ANIMAL_SHOWROOM_CATALOG[0],
    [selectedSpecies]
  );

  const shopShowcaseItems = useMemo(() => {
    const base = SHOP_ITEMS.filter((i) => i.category !== 'tea' && i.category !== 'furniture');
    if (section === 'inventory') {
      return base.filter((i) => account.inventory.includes(i.id));
    }
    if (shopCategory === 'all') return base;
    return base.filter((i) => i.category === shopCategory);
  }, [section, shopCategory, account.inventory]);

  const selectedShopItem = useMemo(
    () => SHOP_ITEMS.find((i) => i.id === selectedShopItemId) || shopShowcaseItems[0] || SHOP_ITEMS[0],
    [selectedShopItemId, shopShowcaseItems]
  );

  const acceptedFriends = useMemo(
    () =>
      friendships
        .filter((f) => f.status === 'accepted')
        .map((f) => {
          const otherUid = f.userA === profile.uid ? f.userB : f.userA;
          const online = onlinePlayers.find((p) => p.uid === otherUid);
          return {
            uid: otherUid,
            username: online?.username || f.otherProfile?.username || 'Traveler',
            level: online?.level || f.otherProfile?.level || 1,
            title: f.otherProfile?.title || 'Explorer',
            district: online?.district || 'Offline',
            online: Boolean(online),
            avatar: online?.avatar || CHARACTER_SHOWROOM_PRESETS[0].avatar,
          };
        }),
    [friendships, onlinePlayers, profile.uid]
  );

  const pendingIncoming = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterId !== profile.uid),
    [friendships, profile.uid]
  );

  // Refs synced to Three.js loop without destroying WebGL context
  const stateRef = useRef({
    section,
    draftAvatar,
    charEmote,
    selectedSpecies,
    animalAnim,
    animalColor,
    selectedPetId,
    petAnimPreview,
    petHeartPreview,
    selectedShopItem,
    acceptedFriends,
    selectedDistrict,
    pets: account.pets,
    activePetId: profile.activePet,
    activeVehicle: profile.activeVehicle,
    vehicleColors: account.vehicleColors || {},
    homeDesign: profile.homeDesign,
    onEnterWorld,
  });
  stateRef.current = {
    section,
    draftAvatar,
    charEmote,
    selectedSpecies,
    animalAnim,
    animalColor,
    selectedPetId,
    petAnimPreview,
    petHeartPreview,
    selectedShopItem,
    acceptedFriends,
    selectedDistrict,
    pets: account.pets,
    activePetId: profile.activePet,
    activeVehicle: profile.activeVehicle,
    vehicleColors: account.vehicleColors || {},
    homeDesign: profile.homeDesign,
    onEnterWorld,
  };

  const setSectionRef = useRef(setSection);
  const setSelectedSpeciesRef = useRef(setSelectedSpecies);
  const setAnimalColorRef = useRef(setAnimalColor);
  const setAnimalCustomNameRef = useRef(setAnimalCustomName);
  const setSelectedPetIdRef = useRef(setSelectedPetId);
  const setSelectedDistrictRef = useRef(setSelectedDistrict);
  const setSelectedFriendUidRef = useRef(setSelectedFriendUid);
  const setSelectedShopItemIdRef = useRef(setSelectedShopItemId);
  const onOpenCharacterShowroomRef = useRef(onOpenCharacterShowroom);
  onOpenCharacterShowroomRef.current = onOpenCharacterShowroom;

  // Main Interactive Three.js Hub & Showroom Engine
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0E3B3E');
    scene.fog = new THREE.FogExp2('#134E4A', 0.014);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      48,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      260
    );
    camera.position.set(0, 3.1, 8.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 1.35, 0);
    controls.minDistance = 2.6;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.49;

    const textures: ProceduralTextures = createProceduralTextures(renderer);

    // Studio & Kerala Golden Hour Lighting
    const hemi = new THREE.HemisphereLight('#FDE68A', '#064E3B', 0.85);
    scene.add(hemi);
    const keySun = new THREE.DirectionalLight('#FFF7ED', 1.65);
    keySun.position.set(8, 14, 10);
    keySun.castShadow = !isSoftwareGl;
    keySun.shadow.mapSize.set(1024, 1024);
    scene.add(keySun);
    const rimLight = new THREE.DirectionalLight('#38BDF8', 0.55);
    rimLight.position.set(-10, 6, -8);
    scene.add(rimLight);

    // 1. Live Animated Kerala Backdrop (always alive behind all sections)
    const backdropGroup = new THREE.Group();
    scene.add(backdropGroup);

    const waterUniforms = { uTime: { value: 0 } };
    const waterGeo = new THREE.PlaneGeometry(160, 160, 40, 40);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#0E7490',
      roughness: 0.14,
      metalness: 0.14,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.9,
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterUniforms.uTime;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(position.x * 0.35 + uTime * 1.9) * 0.09 + cos(position.z * 0.3 + uTime * 1.5) * 0.09;`
      );
    };
    const lagoon = new THREE.Mesh(waterGeo, waterMat);
    lagoon.position.y = -0.38;
    lagoon.receiveShadow = true;
    backdropGroup.add(lagoon);

    // Scenic Lush Kerala Village Shores & Courtyard (Replaces old circular hub disc)
    const shoreGround = new THREE.Mesh(
      new THREE.BoxGeometry(36, 1.2, 24),
      new THREE.MeshStandardMaterial({ map: textures.grass, color: '#3F8642', roughness: 0.92 })
    );
    shoreGround.position.set(0, -0.58, -1.5);
    shoreGround.receiveShadow = true;
    backdropGroup.add(shoreGround);

    // Golden Sandy Shoreline Strip & Village Laterite Pathway
    const sandShore = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.28, 3.8),
      new THREE.MeshStandardMaterial({ color: '#E8CFA2', roughness: 0.9 })
    );
    sandShore.position.set(0, -0.18, -12.6);
    sandShore.receiveShadow = true;
    backdropGroup.add(sandShore);

    const courtyardPath = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.14, 12.5),
      new THREE.MeshStandardMaterial({ color: '#DFD2B8', roughness: 0.86 })
    );
    courtyardPath.position.set(0, 0.01, -2.5);
    courtyardPath.receiveShadow = true;
    backdropGroup.add(courtyardPath);

    // Floral Onam Pookalam welcome mat on the village courtyard
    const pookalamCenter = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 32),
      new THREE.MeshStandardMaterial({ map: textures.pookalam, transparent: true, roughness: 0.85 })
    );
    pookalamCenter.rotation.x = -Math.PI / 2;
    pookalamCenter.position.set(0, 0.088, 0.25);
    backdropGroup.add(pookalamCenter);

    // Rolling Western Ghats Emerald Hills in Distant Horizon
    const hillMat = new THREE.MeshStandardMaterial({ color: '#1E5B3A', roughness: 0.95 });
    [
      [-28, 3.8, -44, 18],
      [-4, 5.2, -52, 22],
      [26, 4.4, -46, 19],
    ].forEach(([hx, hr, hz, hw]) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(hw, hr * 2.2, 16), hillMat);
      hill.position.set(hx, hr * 0.4, hz);
      backdropGroup.add(hill);
    });

    // Wooden Jetty extending out to the Backwaters
    const jettyMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.78 });
    const jettyDeck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 7.6), jettyMat);
    jettyDeck.position.set(-7.5, 0.08, -14.2);
    jettyDeck.castShadow = true;
    backdropGroup.add(jettyDeck);

    // Swaying Coconut Palms framing the Kerala Village
    const palmGroups: Array<{ g: THREE.Group; phase: number }> = [];
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78553A', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.68 });
    [
      [-11, -10],
      [-6.5, -11.5],
      [7, -11],
      [11.5, -8],
      [-13.5, -2],
      [13.5, -3],
      [-9.5, 4],
      [9.5, 4.5],
    ].forEach(([px, pz], idx) => {
      const pg = new THREE.Group();
      pg.position.set(px, -0.05, pz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 5.6, 8), trunkMat);
      trunk.position.y = 2.8;
      trunk.rotation.z = idx % 2 === 0 ? 0.08 : -0.08;
      pg.add(trunk);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 2.35), leafMat);
        const ang = (f / 6) * Math.PI * 2;
        frond.position.set(Math.sin(ang) * 1.1, 5.5, Math.cos(ang) * 1.1);
        frond.rotation.y = ang;
        frond.rotation.x = 0.38;
        pg.add(frond);
      }
      backdropGroup.add(pg);
      palmGroups.push({ g: pg, phase: idx * 1.1 });
    });

    // Drifting Backwater Kettuvallam Houseboat on the sparkling canal
    const bgBoat = createVehicleMesh('veh_boat');
    bgBoat.scale.setScalar(1.05);
    bgBoat.position.set(-14, -0.22, -20);
    backdropGroup.add(bgBoat);

    // Glowing Nilavilakku brass lamps on courtyard entrance
    const lampMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.22, metalness: 0.88 });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#FDE047',
      emissive: '#F59E0B',
      emissiveIntensity: 1.5,
    });
    [-2.4, 2.4].forEach((lx) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.95, 10), lampMat);
      stand.position.set(lx, 0.48, -1.6);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), flameMat);
      flame.position.set(lx, 1.04, -1.6);
      backdropGroup.add(stand, flame);
    });

    // Two Flying Animated Birds Soaring Across the Game-Start Sky
    const skyBird1 = createAnimalRig('bird', '#0EA5E9', textures.contactShadow);
    skyBird1.group.scale.setScalar(0.85);
    const skyBird2 = createAnimalRig('bird', '#F59E0B', textures.contactShadow);
    skyBird2.group.scale.setScalar(0.75);
    backdropGroup.add(skyBird1.group, skyBird2.group);

    // 2. Section Stage Groups
    const homeGroup = new THREE.Group();
    const charGroup = new THREE.Group();
    const animalGroup = new THREE.Group();
    const petGroup = new THREE.Group();
    const shopGroup = new THREE.Group();
    const friendsGroup = new THREE.Group();
    const mapGroup = new THREE.Group();
    scene.add(homeGroup, charGroup, animalGroup, petGroup, shopGroup, friendsGroup, mapGroup);

    // --- GAME-START KERALA VILLAGE SCENE: Kerala Home + Tea Shop + Hero Avatar + Pet + Parked Vehicle ---
    const villageHouse = createKeralaHouse(stateRef.current.homeDesign, textures);
    villageHouse.scale.setScalar(0.68);
    villageHouse.position.set(-5.2, 0.02, -6.4);
    villageHouse.rotation.y = 0.28;
    homeGroup.add(villageHouse);

    const villageTeaShop = createTeaShop(textures);
    villageTeaShop.scale.setScalar(0.72);
    villageTeaShop.position.set(5.4, 0.02, -6.0);
    villageTeaShop.rotation.y = -0.34;
    homeGroup.add(villageTeaShop);

    const heroRig: AvatarRig = createAvatarRig(stateRef.current.draftAvatar, textures.contactShadow);
    heroRig.group.position.set(0, 0.08, 0.25);
    heroRig.group.scale.setScalar(1.06);
    homeGroup.add(heroRig.group);

    let homePetRig: AnimalRig | null = null;
    let homePetKey = '';
    let homeVehicleGroup: THREE.Group | null = null;
    let homeVehicleKey = '';

    // --- CHARACTERS SHOWROOM STAGE ---
    const charRig: AvatarRig = createAvatarRig(stateRef.current.draftAvatar, textures.contactShadow);
    charRig.group.position.set(0, 0.02, 0);
    charRig.group.scale.setScalar(1.25);
    charGroup.add(charRig.group);

    // --- ANIMALS SELECTION SHOWROOM (Center Featured + Ring of all 10 Animated 3D Species) ---
    let featuredAnimalRig: AnimalRig = createAnimalRig('dog', '#F3EFE0', textures.contactShadow);
    featuredAnimalRig.group.scale.setScalar(1.15);
    animalGroup.add(featuredAnimalRig.group);
    let featuredAnimalKey = 'dog:#F3EFE0';

    const ringAnimalRigs: Array<{ species: AnimalSpecies; rig: AnimalRig; ped: THREE.Group }> = [];
    ANIMAL_SHOWROOM_CATALOG.forEach((entry, idx) => {
      const ang = (idx / ANIMAL_SHOWROOM_CATALOG.length) * Math.PI * 2;
      const rad = 4.15;
      const ped = new THREE.Group();
      ped.position.set(Math.sin(ang) * rad, 0.02, Math.cos(ang) * rad);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.74, 0.16, 16),
        new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45, metalness: 0.4 })
      );
      disc.position.y = 0.08;
      ped.add(disc);
      const rig = createAnimalRig(entry.species, entry.defaultColor, textures.contactShadow);
      const sc = entry.species === 'elephant' ? 0.36 : entry.species === 'horse' || entry.species === 'cow' ? 0.5 : 0.72;
      rig.group.scale.setScalar(sc);
      rig.group.position.y = 0.16;
      ped.add(rig.group);
      const sp = makeNameplateSprite(entry.species.toUpperCase(), `${entry.price} Coins`, '#FB923C');
      sp.position.y = 1.65;
      sp.scale.set(1.35, 0.42, 1);
      ped.add(sp);
      ped.userData = { showroomSpecies: entry.species, defaultColor: entry.defaultColor, label: entry.label.split(' ')[0] };
      animalGroup.add(ped);
      ringAnimalRigs.push({ species: entry.species, rig, ped });
    });

    // --- PET COLLECTION STAGE ---
    let collectionPetRig: AnimalRig | null = null;
    let collectionPetKey = '';

    // --- SHOP / INVENTORY 3D STAGE ---
    let shopPreviewGroup = new THREE.Group();
    shopGroup.add(shopPreviewGroup);
    let shopPreviewRig: AvatarRig | AnimalRig | null = null;
    let shopPreviewKey = '';

    // --- FRIENDS 3D PLAZA ---
    let friendPlazas: Array<{ uid: string; rig: AvatarRig; group: THREE.Group }> = [];
    let friendsSignature = '';

    // --- 3D KERALA RELIEF MAP (All 14 Districts Clickable in 3D) ---
    const mapMeshGroup = new THREE.Group();
    const mapGeo = new THREE.PlaneGeometry(8.6, 11.2, 46, 62);
    mapGeo.rotateX(-Math.PI / 2);
    const mPos = mapGeo.attributes.position;
    const mCol = new Float32Array(mPos.count * 3);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < mPos.count; i++) {
      const mx = mPos.getX(i);
      const mz = mPos.getZ(i);
      const wx = mx * 24;
      const wz = mz * 48;
      const h = getTerrainHeight(wx, wz);
      mPos.setY(i, Math.max(-0.08, h * 0.14));
      if (h < -0.1) tmpCol.set('#0284C7');
      else if (wx < -44) tmpCol.set('#E6CFA0');
      else if (wx > 40) tmpCol.set('#14532D');
      else tmpCol.set('#22C55E');
      mCol[i * 3] = tmpCol.r;
      mCol[i * 3 + 1] = tmpCol.g;
      mCol[i * 3 + 2] = tmpCol.b;
    }
    mapGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
    mapGeo.computeVertexNormals();
    const mapRelief = new THREE.Mesh(
      mapGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
    );
    mapRelief.position.y = 0.2;
    mapRelief.receiveShadow = true;
    mapMeshGroup.add(mapRelief);

    const districtPins: Array<{ district: DistrictInfo; group: THREE.Group; ring: THREE.Mesh }> = [];
    KERALA_DISTRICTS.forEach((d) => {
      const px = d.x / 24;
      const pz = d.z / 48;
      const py = Math.max(0.24, getTerrainHeight(d.x, d.z) * 0.14 + 0.25);
      const pg = new THREE.Group();
      pg.position.set(px, py, pz);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.16, 0.45, 10),
        new THREE.MeshStandardMaterial({ color: d.accentColor, emissive: d.accentColor, emissiveIntensity: 0.4 })
      );
      beacon.position.y = 0.22;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.03, 8, 20),
        new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#F59E0B', emissiveIntensity: 0.7 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.05;
      const label = makeNameplateSprite(d.name, d.malayalam, d.accentColor);
      label.position.y = 0.78;
      label.scale.set(1.2, 0.36, 1);
      pg.add(beacon, ring, label);
      pg.userData = { districtId: d.id };
      mapMeshGroup.add(pg);
      districtPins.push({ district: d, group: pg, ring });
    });
    mapGroup.add(mapMeshGroup);

    // Raycasting for 3D Animals, Friends, and Map Pins
    const raycaster = new THREE.Raycaster();
    const pointerDown = { x: 0, y: 0 };

    const getNdc = (cx: number, cy: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      return new THREE.Vector2(
        ((cx - rect.left) / rect.width) * 2 - 1,
        -((cy - rect.top) / rect.height) * 2 + 1
      );
    };

    const onPointerMove = () => {
      renderer.domElement.style.cursor = 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDown.x = e.clientX;
      pointerDown.y = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
      if (dist > 6) return;
      const ndc = getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(ndc, camera);
      const curSec = stateRef.current.section;

      if (curSec === 'animals') {
        const hits = raycaster.intersectObjects(
          ringAnimalRigs.map((r) => r.ped),
          true
        );
        if (hits.length > 0) {
          let obj: THREE.Object3D | null = hits[0].object;
          while (obj && !obj.userData?.showroomSpecies) obj = obj.parent;
          if (obj?.userData?.showroomSpecies) {
            setSelectedSpeciesRef.current(obj.userData.showroomSpecies as AnimalSpecies);
            setAnimalColorRef.current(obj.userData.defaultColor as string);
            setAnimalCustomNameRef.current(obj.userData.label as string);
          }
        }
      } else if (curSec === 'map') {
        const hits = raycaster.intersectObjects(
          districtPins.map((p) => p.group),
          true
        );
        if (hits.length > 0) {
          let obj: THREE.Object3D | null = hits[0].object;
          while (obj && !obj.userData?.districtId) obj = obj.parent;
          const found = KERALA_DISTRICTS.find((d) => d.id === obj?.userData?.districtId);
          if (found) setSelectedDistrictRef.current(found);
        }
      } else if (curSec === 'friends') {
        const hits = raycaster.intersectObjects(
          friendPlazas.map((f) => f.group),
          true
        );
        if (hits.length > 0) {
          let obj: THREE.Object3D | null = hits[0].object;
          while (obj && !obj.userData?.friendUid) obj = obj.parent;
          if (obj?.userData?.friendUid) {
            setSelectedFriendUidRef.current(obj.userData.friendUid as string);
          }
        }
      } else if (curSec === 'pets') {
        if (collectionPetRig) {
          const hits = raycaster.intersectObject(collectionPetRig.group, true);
          if (hits.length > 0) {
            setPetAnimPreview('interact');
            setPetHeartPreview(true);
            window.setTimeout(() => {
              setPetHeartPreview(false);
              setPetAnimPreview('idle');
            }, 2200);
          }
        }
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Camera transition helper when changing sections
    let lastCameraSection: DashboardSection | null = null;
    const desiredCamPos = new THREE.Vector3(0, 3.1, 8.8);
    const desiredTarget = new THREE.Vector3(0, 1.35, 0);
    let camAnimating = false;

    const clock = new THREE.Clock();

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();
      const s = stateRef.current;

      // Visibility per section
      homeGroup.visible = s.section === 'home';
      charGroup.visible = s.section === 'characters';
      animalGroup.visible = s.section === 'animals';
      petGroup.visible = s.section === 'pets';
      shopGroup.visible = s.section === 'shop' || s.section === 'inventory';
      friendsGroup.visible = s.section === 'friends';
      mapGroup.visible = s.section === 'map';

      // Smoothly move camera preset once on section change
      if (lastCameraSection !== s.section) {
        lastCameraSection = s.section;
        camAnimating = true;
        if (s.section === 'home') {
          desiredCamPos.set(0.8, 2.75, 7.8);
          desiredTarget.set(0, 1.35, -1.6);
        } else if (s.section === 'characters') {
          desiredCamPos.set(0, 2.0, 4.4);
          desiredTarget.set(0, 1.25, 0);
        } else if (s.section === 'animals') {
          desiredCamPos.set(0, 3.6, 8.4);
          desiredTarget.set(0, 1.0, 0);
        } else if (s.section === 'pets') {
          desiredCamPos.set(0, 2.0, 4.6);
          desiredTarget.set(0, 0.85, 0);
        } else if (s.section === 'shop' || s.section === 'inventory') {
          desiredCamPos.set(0, 2.5, 5.4);
          desiredTarget.set(0, 1.0, 0);
        } else if (s.section === 'friends') {
          desiredCamPos.set(0, 4.2, 8.8);
          desiredTarget.set(0, 1.0, 0);
        } else if (s.section === 'map') {
          desiredCamPos.set(0, 8.4, 8.2);
          desiredTarget.set(0, 0.3, 0);
        }
      }

      if (camAnimating) {
        camera.position.lerp(desiredCamPos, 1 - Math.exp(-7 * delta));
        controls.target.lerp(desiredTarget, 1 - Math.exp(-7 * delta));
        if (camera.position.distanceTo(desiredCamPos) < 0.08) camAnimating = false;
      }

      // Live Animated Backdrop
      waterUniforms.uTime.value = elapsed;
      palmGroups.forEach((p) => {
        p.g.rotation.z = Math.sin(elapsed * 1.1 + p.phase) * 0.035;
      });
      bgBoat.position.x = -14 + Math.sin(elapsed * 0.14) * 11;
      bgBoat.rotation.y = Math.cos(elapsed * 0.14) > 0 ? Math.PI / 2 : -Math.PI / 2;

      // Sky-soaring animated birds across Game Start sky
      const b1Ang = elapsed * 0.45;
      skyBird1.group.position.set(Math.cos(b1Ang) * 9.5, 5.6 + Math.sin(elapsed * 1.6) * 0.45, -14 + Math.sin(b1Ang) * 4.5);
      skyBird1.group.rotation.y = Math.atan2(-Math.sin(b1Ang) * 9.5, Math.cos(b1Ang) * 4.5);
      skyBird1.applyAnimation('walk', elapsed, delta);

      const b2Ang = -elapsed * 0.38 + 2.2;
      skyBird2.group.position.set(Math.cos(b2Ang) * 11.5, 6.4 + Math.cos(elapsed * 1.4) * 0.4, -18 + Math.sin(b2Ang) * 5.0);
      skyBird2.group.rotation.y = Math.atan2(Math.sin(b2Ang) * 11.5, -Math.cos(b2Ang) * 5.0);
      skyBird2.applyAnimation('walk', elapsed, delta);

      // Update Cinematic Game-Start Kerala Village Stage
      if (homeGroup.visible) {
        heroRig.updateConfig(s.draftAvatar);
        heroRig.applyAnimation(Math.sin(elapsed * 0.65) > 0.4 ? 'wave' : 'idle', elapsed, delta);

        const activePetObj = s.pets.find((p) => p.id === s.activePetId) || s.pets[0];
        const nextHomePetKey = activePetObj ? `${activePetObj.species}:${activePetObj.color}` : '';
        if (nextHomePetKey !== homePetKey) {
          homePetKey = nextHomePetKey;
          if (homePetRig) {
            homeGroup.remove(homePetRig.group);
            homePetRig.dispose();
            homePetRig = null;
          }
          if (activePetObj) {
            homePetRig = createAnimalRig(activePetObj.species, activePetObj.color, textures.contactShadow);
            homePetRig.group.position.set(1.35, 0.08, 0.55);
            homePetRig.group.rotation.y = -0.35;
            homeGroup.add(homePetRig.group);
          }
        }
        if (homePetRig) {
          if (homePetRig.species === 'bird') {
            const ang = elapsed * 0.85;
            homePetRig.group.position.set(
              Math.cos(ang) * 1.75,
              1.45 + Math.sin(elapsed * 1.9) * 0.26,
              Math.sin(ang) * 1.15
            );
            homePetRig.group.rotation.y = Math.atan2(-Math.sin(ang) * 1.75, Math.cos(ang) * 1.15);
            homePetRig.group.rotation.z = 0.18;
            homePetRig.applyAnimation('walk', elapsed, delta);
          } else {
            homePetRig.group.position.set(1.35, 0.08, 0.55);
            homePetRig.group.rotation.set(0, -0.35, 0);
            homePetRig.applyAnimation('idle', elapsed, delta);
          }
        }

        const vehId = s.activeVehicle || 'veh_free_bike';
        const vehColor = s.vehicleColors[vehId];
        const nextVehKey = `${vehId}:${vehColor || ''}`;
        if (nextVehKey !== homeVehicleKey) {
          homeVehicleKey = nextVehKey;
          if (homeVehicleGroup) {
            homeGroup.remove(homeVehicleGroup);
            homeVehicleGroup = null;
          }
          const v = createVehicleMesh(vehId, vehColor);
          v.position.set(-2.5, 0.08, 0.65);
          v.rotation.y = 0.72;
          v.scale.setScalar(0.82);
          homeGroup.add(v);
          homeVehicleGroup = v;
        }
      }

      // Update Character Showroom
      if (charGroup.visible) {
        charRig.updateConfig(s.draftAvatar);
        charRig.applyAnimation(s.charEmote, elapsed, delta);
      }

      // Update Animal Selection Showroom
      if (animalGroup.visible) {
        const key = `${s.selectedSpecies}:${s.animalColor}`;
        if (key !== featuredAnimalKey) {
          featuredAnimalKey = key;
          animalGroup.remove(featuredAnimalRig.group);
          featuredAnimalRig.dispose();
          featuredAnimalRig = createAnimalRig(s.selectedSpecies, s.animalColor, textures.contactShadow);
          const sc = s.selectedSpecies === 'elephant' ? 0.85 : s.selectedSpecies === 'horse' ? 1.05 : 1.25;
          featuredAnimalRig.group.scale.setScalar(sc);
          featuredAnimalRig.group.position.set(0, 0.04, 0);
          animalGroup.add(featuredAnimalRig.group);
        }
        featuredAnimalRig.setHeartBurst(s.animalAnim === 'interact');
        if (s.selectedSpecies === 'bird') {
          featuredAnimalRig.group.position.y = 0.58 + Math.sin(elapsed * 2.3) * 0.16;
          featuredAnimalRig.applyAnimation(s.animalAnim === 'idle' ? 'walk' : s.animalAnim, elapsed, delta);
          featuredAnimalRig.group.rotation.z = Math.sin(elapsed * 0.9) * 0.14;
        } else {
          featuredAnimalRig.group.position.y = 0.04;
          featuredAnimalRig.group.rotation.z = 0;
          featuredAnimalRig.applyAnimation(s.animalAnim, elapsed, delta);
        }
        featuredAnimalRig.group.rotation.y = Math.sin(elapsed * 0.45) * 0.45;

        ringAnimalRigs.forEach((item) => {
          const isSelected = item.species === s.selectedSpecies;
          if (item.species === 'bird') {
            item.rig.group.position.y = 0.48 + Math.sin(elapsed * 2.6) * 0.14;
            item.rig.applyAnimation(isSelected ? 'interact' : 'walk', elapsed, delta);
          } else {
            item.rig.applyAnimation(isSelected ? 'interact' : 'idle', elapsed, delta);
          }
          item.ped.position.y = isSelected ? 0.25 + Math.sin(elapsed * 4) * 0.06 : 0.02;
        });
      }

      // Update Pet Collection Stage
      if (petGroup.visible) {
        const petObj = s.pets.find((p) => p.id === s.selectedPetId) || s.pets[0];
        const key = petObj ? `${petObj.id}:${petObj.species}:${petObj.color}` : '';
        if (key !== collectionPetKey) {
          collectionPetKey = key;
          if (collectionPetRig) {
            petGroup.remove(collectionPetRig.group);
            collectionPetRig.dispose();
            collectionPetRig = null;
          }
          if (petObj) {
            collectionPetRig = createAnimalRig(petObj.species, petObj.color, textures.contactShadow);
            const sc = petObj.species === 'elephant' ? 0.85 : 1.25;
            collectionPetRig.group.scale.setScalar(sc);
            petGroup.add(collectionPetRig.group);
          }
        }
        if (collectionPetRig) {
          collectionPetRig.setHeartBurst(s.petHeartPreview || s.petAnimPreview === 'interact');
          if (collectionPetRig.species === 'bird') {
            collectionPetRig.group.position.y = 0.58 + Math.sin(elapsed * 2.3) * 0.16;
            collectionPetRig.applyAnimation(s.petAnimPreview === 'idle' ? 'walk' : s.petAnimPreview, elapsed, delta);
          } else {
            collectionPetRig.group.position.y = 0;
            collectionPetRig.applyAnimation(s.petAnimPreview, elapsed, delta);
          }
        }
      }

      // Update Shop / Inventory 3D Stage
      if (shopGroup.visible && s.selectedShopItem) {
        const item = s.selectedShopItem;
        if (item.id !== shopPreviewKey) {
          shopPreviewKey = item.id;
          shopPreviewGroup.clear();
          if (shopPreviewRig) {
            shopPreviewRig.dispose();
            shopPreviewRig = null;
          }
          if (item.category === 'pet') {
            const rig = createAnimalRig(item.value, item.previewColor, textures.contactShadow);
            rig.group.scale.setScalar(item.value === 'elephant' ? 0.85 : 1.25);
            shopPreviewGroup.add(rig.group);
            shopPreviewRig = rig;
          } else if (item.category === 'vehicle') {
            const veh = createVehicleMesh(item.id);
            veh.scale.setScalar(0.95);
            shopPreviewGroup.add(veh);
          } else if (item.category === 'home') {
            const house = createKeralaHouse(
              {
                type: item.value as PlayerPublicProfile['homeDesign']['type'],
                wallColor: '#F5EFE6',
                roofColor: '#B45309',
              },
              textures
            );
            house.scale.setScalar(0.35);
            shopPreviewGroup.add(house);
          } else {
            const previewAvatar: AvatarConfig = { ...s.draftAvatar };
            if (item.category === 'clothing') {
              if (item.id.startsWith('dress_')) previewAvatar.dress = item.id;
              else {
                previewAvatar.shirt = item.id;
                delete previewAvatar.dress;
              }
            } else if (item.category === 'hair') {
              previewAvatar.hairStyle = item.value as AvatarConfig['hairStyle'];
            } else if (item.category === 'accessory') {
              if (item.id.startsWith('hat_')) previewAvatar.hat = item.id;
              else if (item.id.startsWith('glasses_')) previewAvatar.glasses = item.id;
              else if (item.id.startsWith('bag_')) previewAvatar.bag = item.id;
              else previewAvatar.accessory = item.id;
            }
            const rig = createAvatarRig(previewAvatar, textures.contactShadow);
            rig.group.scale.setScalar(1.2);
            shopPreviewGroup.add(rig.group);
            shopPreviewRig = rig;
          }
        }
        shopPreviewGroup.rotation.y = elapsed * 0.55;
        if (shopPreviewRig) {
          if ('species' in shopPreviewRig && shopPreviewRig.species === 'bird') {
            shopPreviewRig.group.position.y = 0.55 + Math.sin(elapsed * 2.2) * 0.14;
            shopPreviewRig.applyAnimation('walk', elapsed, delta);
          } else if ('applyAnimation' in shopPreviewRig) {
            (shopPreviewRig as AvatarRig).applyAnimation('idle' as never, elapsed, delta);
          }
        }
      }

      // Update Friends 3D Plazas
      if (friendsGroup.visible) {
        const sig = s.acceptedFriends.map((f) => `${f.uid}:${f.online}`).join('|');
        if (sig !== friendsSignature) {
          friendsSignature = sig;
          for (const fp of friendPlazas) {
            friendsGroup.remove(fp.group);
            fp.rig.dispose();
          }
          friendPlazas = [];
          const list = s.acceptedFriends.slice(0, 8);
          list.forEach((f, idx) => {
            const ang = (idx / Math.max(1, list.length)) * Math.PI * 2;
            const rad = list.length === 1 ? 0 : 3.4;
            const fg = new THREE.Group();
            fg.position.set(Math.sin(ang) * rad, 0.02, Math.cos(ang) * rad);
            const rig = createAvatarRig(f.avatar, textures.contactShadow);
            fg.add(rig.group);
            const sp = makeNameplateSprite(
              f.username,
              f.online ? `Online · ${f.district}` : 'Offline',
              f.online ? '#10B981' : '#94A3B8'
            );
            sp.position.y = 2.35;
            fg.add(sp);
            fg.userData = { friendUid: f.uid };
            friendsGroup.add(fg);
            friendPlazas.push({ uid: f.uid, rig, group: fg });
          });
        }
        friendPlazas.forEach((fp, idx) => {
          fp.rig.applyAnimation(idx % 2 === 0 ? 'wave' : 'idle', elapsed, delta);
        });
      }

      // Update 3D District Map Pins
      if (mapGroup.visible) {
        districtPins.forEach((pin) => {
          const isSel = pin.district.id === s.selectedDistrict.id;
          pin.ring.scale.setScalar(isSel ? 1.55 + Math.sin(elapsed * 5) * 0.15 : 0.9);
        });
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
          else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(tick, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      heroRig.dispose();
      charRig.dispose();
      homePetRig?.dispose();
      skyBird1.dispose();
      skyBird2.dispose();
      featuredAnimalRig.dispose();
      ringAnimalRigs.forEach((r) => r.rig.dispose());
      collectionPetRig?.dispose();
      shopPreviewRig?.dispose();
      friendPlazas.forEach((f) => f.rig.dispose());
      envRT.dispose();
      textures.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, []);

  const activePet = account.pets.find((p) => p.id === selectedPetId) || account.pets[0];
  const selectedFriendObj = acceptedFriends.find((f) => f.uid === selectedFriendUid) || acceptedFriends[0];

  const xpIntoLevel = profile.xp % 250;
  const xpPct = Math.min(100, Math.round((xpIntoLevel / 250) * 100));

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0E3B3E] text-white select-none">
      {/* Dedicated Isolated 3D WebGL Showroom Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Main Lobby Navbar: MY KERALA Brand, Profile, Coins, Diamonds & Enter World CTA */}
      <div className="pointer-events-none fixed top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 bg-stone-950/90 border border-amber-400/30 rounded-xl px-3.5 py-2 shadow-xl">
          {section !== 'home' ? (
            <button
              onClick={() => setSection('home')}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-emerald-700 text-white cursor-pointer"
              title="Back to Main Lobby"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div className="pr-2 border-r border-white/15 hidden sm:block">
              <LittleKeralaLogo variant="compact" />
            </div>
          )}
          <button
            type="button"
            onClick={() => (onOpenProfile ? onOpenProfile() : setSection('characters'))}
            className="text-left hover:opacity-90 cursor-pointer"
            title="View Player Profile"
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <span>{profile.username}</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-800 text-emerald-100 text-[10px] font-mono-num">
                Lv {profile.level}
              </span>
              <span className="text-amber-300 font-mono-num flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" /> {account.coins.toLocaleString()}
              </span>
              <span className="text-sky-300 font-mono-num flex items-center gap-1">
                <Gem className="w-3.5 h-3.5" /> {account.diamonds ?? 0}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="w-28 h-1.5 bg-stone-800 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${xpPct}%` }} />
              </div>
              <span className="text-[10px] text-stone-300 font-mono-num">{profile.xp} XP · Profile</span>
            </div>
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hidden lg:flex items-center gap-1 bg-stone-950/85 border border-white/15 rounded-xl p-1">
            {(
              [
                ['home', 'Lobby'],
                ['characters', 'Characters'],
                ['animals', 'Animals'],
                ['pets', 'My Pets'],
                ['shop', 'Shop'],
                ['inventory', 'Inventory'],
                ['friends', 'Friends'],
                ['map', 'Kerala Map'],
              ] as Array<[DashboardSection, string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => {
                  if (id === 'characters' && onOpenCharacterShowroom) {
                    onOpenCharacterShowroom();
                  } else {
                    setSection(id);
                  }
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  section === id ? 'bg-emerald-700 text-white' : 'text-stone-300 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-2.5 bg-stone-950/85 hover:bg-stone-800 text-stone-200 border border-white/15 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Settings
            </button>
          )}

          <button
            onClick={() => onEnterWorld(selectedDistrict)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xl flex items-center gap-1.5 border border-emerald-300/40 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Enter {selectedDistrict.name}
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 bg-emerald-900 border border-amber-300/50 rounded-xl text-xs font-semibold shadow-2xl">
          {statusBanner}
        </div>
      )}

      {/* Cinematic Game-Start Bar: Character Quick Pick + Starting District Picker + Enter World */}
      {section === 'home' && (
        <div className="pointer-events-none fixed bottom-4 inset-x-3 z-20 flex flex-col items-center gap-2.5">
          <div className="pointer-events-auto w-full max-w-4xl bg-stone-950/92 border border-white/15 rounded-2xl p-3.5 shadow-2xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-white">
                    Choose Where to Start in MY KERALA (നമ്മുടെ കേരളം)
                  </div>
                  <div className="text-[11px] text-amber-200">
                    Starting District: <strong>{selectedDistrict.name} ({selectedDistrict.malayalam})</strong> · {selectedDistrict.tagline}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenCharacterShowroom ? onOpenCharacterShowroom() : setSection('characters')
                  }
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  Customize Character
                </button>
                <button
                  type="button"
                  onClick={() => onEnterWorld(selectedDistrict)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-stone-950 text-xs font-extrabold border-b-2 border-amber-700 hover:brightness-105 flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <Play className="w-3.5 h-3.5 fill-stone-950" />
                  Enter 3D World
                </button>
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {KERALA_DISTRICTS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDistrict(d)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
                    selectedDistrict.id === d.id
                      ? 'bg-emerald-700 border-amber-400 text-white'
                      : 'bg-stone-900 border-white/10 text-stone-300 hover:text-white'
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          </div>

          <div className="pointer-events-auto flex lg:hidden items-center gap-1.5 overflow-x-auto max-w-full bg-stone-950/90 border border-white/15 rounded-xl p-1.5">
            {(
              [
                ['characters', 'Characters'],
                ['animals', 'Animals'],
                ['pets', 'Pets'],
                ['shop', 'Shop'],
                ['inventory', 'Inventory'],
                ['friends', 'Friends'],
                ['map', 'Kerala Map'],
              ] as Array<[DashboardSection, string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => {
                  if (id === 'characters' && onOpenCharacterShowroom) {
                    onOpenCharacterShowroom();
                  } else {
                    setSection(id);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 text-xs font-semibold whitespace-nowrap"
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3D CHARACTER SELECTION SHOWROOM CONTROLS */}
      {section === 'characters' && (
        <div className="fixed bottom-3 inset-x-3 md:inset-x-auto md:left-4 md:w-[440px] z-20 bg-stone-950/92 border border-white/15 rounded-2xl p-4 shadow-2xl space-y-3 max-h-[54vh] overflow-y-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" /> 3D Character Showroom
            </h2>
            <button
              disabled={savingAvatar}
              onClick={async () => {
                setSavingAvatar(true);
                try {
                  await onSaveAvatar(draftName.trim() || profile.username, draftAvatar, account.savedOutfits);
                  showBanner('3D Character saved!');
                } finally {
                  setSavingAvatar(false);
                }
              }}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" /> {savingAvatar ? 'Saving...' : 'Save Character'}
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={draftName}
              maxLength={24}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Character name"
              className="flex-1 px-2.5 py-1.5 bg-stone-900 border border-white/15 rounded-lg text-xs text-white"
            />
          </div>

          <div>
            <div className="text-[11px] font-semibold text-stone-400 mb-1">Female Styles (10) &amp; Male Styles (5)</div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {[...FEMALE_CHARACTER_STYLES, ...MALE_CHARACTER_STYLES].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setDraftAvatar({ ...p.avatar })}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                    draftAvatar.stylePreset === p.id ? 'bg-amber-500 text-stone-950' : 'bg-stone-800 hover:bg-emerald-800 text-white'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-[11px] text-stone-400 mb-1">Skin Tone</div>
              <div className="flex gap-1.5">
                {SKIN_TONES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setDraftAvatar({ ...draftAvatar, skinTone: c })}
                    className={`w-6 h-6 rounded-full border-2 ${draftAvatar.skinTone === c ? 'border-amber-400' : 'border-white/20'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-stone-400 mb-1">Hair Color</div>
              <div className="flex gap-1.5">
                {HAIR_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setDraftAvatar({ ...draftAvatar, hairColor: c })}
                    className={`w-6 h-6 rounded-full border-2 ${draftAvatar.hairColor === c ? 'border-amber-400' : 'border-white/20'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-stone-400 mb-1">Hair & Face</div>
            <div className="flex flex-wrap gap-1">
              {(['short', 'curly', 'long', 'bun', 'parted', 'braids'] as AvatarConfig['hairStyle'][]).map((h) => (
                <button
                  key={h}
                  onClick={() => setDraftAvatar({ ...draftAvatar, hairStyle: h })}
                  className={`px-2 py-1 rounded text-[11px] capitalize ${draftAvatar.hairStyle === h ? 'bg-amber-600 text-white' : 'bg-stone-800 text-stone-300'}`}
                >
                  {h}
                </button>
              ))}
              {(['cheerful', 'warm', 'calm', 'bold'] as AvatarConfig['face'][]).map((f) => (
                <button
                  key={f}
                  onClick={() => setDraftAvatar({ ...draftAvatar, face: f })}
                  className={`px-2 py-1 rounded text-[11px] capitalize ${draftAvatar.face === f ? 'bg-emerald-700 text-white' : 'bg-stone-800 text-stone-300'}`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-stone-400 mb-1">Outfits & Accessories</div>
            <div className="flex flex-wrap gap-1">
              {SHOP_ITEMS.filter((i) => ['clothing', 'accessory'].includes(i.category)).map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.category === 'clothing') {
                      if (item.id.startsWith('dress_')) setDraftAvatar({ ...draftAvatar, dress: item.id });
                      else {
                        const next = { ...draftAvatar, shirt: item.id };
                        delete next.dress;
                        setDraftAvatar(next);
                      }
                    } else {
                      if (item.id.startsWith('hat_')) setDraftAvatar({ ...draftAvatar, hat: draftAvatar.hat === item.id ? 'none' : item.id });
                      else if (item.id.startsWith('glasses_')) setDraftAvatar({ ...draftAvatar, glasses: draftAvatar.glasses === item.id ? 'none' : item.id });
                      else if (item.id.startsWith('bag_')) setDraftAvatar({ ...draftAvatar, bag: draftAvatar.bag === item.id ? 'none' : item.id });
                      else setDraftAvatar({ ...draftAvatar, accessory: draftAvatar.accessory === item.id ? 'none' : item.id });
                    }
                  }}
                  className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-[11px]"
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-stone-400 mb-1">Emote Previews</div>
            <div className="flex flex-wrap gap-1">
              {DASHBOARD_EMOTES.map((em) => (
                <button
                  key={em}
                  onClick={() => setCharEmote(em)}
                  className={`px-2.5 py-1 rounded text-[11px] capitalize font-semibold ${
                    charEmote === em ? 'bg-amber-600 text-white' : 'bg-stone-800 text-stone-300'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3D ANIMAL SELECTION SHOWROOM (ALL 10 SPECIES) */}
      {section === 'animals' && (
        <div className="fixed bottom-3 inset-x-3 z-20 flex flex-col items-center gap-2">
          <div className="w-full max-w-4xl bg-stone-950/92 border border-white/15 rounded-2xl p-3.5 shadow-2xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-amber-300">{activeCatalogAnimal.label}</div>
                <div className="text-[11px] text-stone-300">
                  {activeCatalogAnimal.description} · Habitat: {activeCatalogAnimal.habitat}
                </div>
              </div>
              <div className="flex items-center gap-1">
                {(['idle', 'walk', 'run', 'interact'] as AnimalAnimState[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => setAnimalAnim(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase ${
                      animalAnim === st ? 'bg-amber-500 text-stone-950' : 'bg-stone-800 text-stone-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {ANIMAL_SHOWROOM_CATALOG.map((a) => (
                <button
                  key={a.species}
                  onClick={() => {
                    setSelectedSpecies(a.species);
                    setAnimalColor(a.defaultColor);
                    setAnimalCustomName(a.label.split(' ')[0]);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize whitespace-nowrap shrink-0 border ${
                    selectedSpecies === a.species
                      ? 'bg-emerald-700 border-amber-300 text-white'
                      : 'bg-stone-900 border-white/10 text-stone-300'
                  }`}
                >
                  {a.species} · {a.price}c
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={animalCustomName}
                  maxLength={20}
                  onChange={(e) => setAnimalCustomName(e.target.value)}
                  placeholder="Give a name..."
                  className="px-2.5 py-1.5 bg-stone-900 border border-white/15 rounded-lg text-xs w-36"
                />
                <div className="flex gap-1">
                  {ANIMAL_COLORS.slice(0, 6).map((c) => (
                    <button
                      key={c}
                      onClick={() => setAnimalColor(c)}
                      className={`w-5 h-5 rounded-full border-2 ${animalColor === c ? 'border-amber-400' : 'border-white/20'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <button
                disabled={adoptingAnimal || account.coins < activeCatalogAnimal.price}
                onClick={async () => {
                  setAdoptingAnimal(true);
                  try {
                    await onAdoptAndSpawnAnimal(
                      selectedSpecies,
                      animalCustomName.trim() || activeCatalogAnimal.label.split(' ')[0],
                      animalColor
                    );
                    showBanner(`Adopted & spawned ${animalCustomName || selectedSpecies} in 3D World!`);
                  } catch (err) {
                    showBanner(err instanceof Error ? err.message : 'Adoption failed');
                  } finally {
                    setAdoptingAnimal(false);
                  }
                }}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs rounded-xl disabled:opacity-50"
              >
                {adoptingAnimal
                  ? 'Spawning...'
                  : `Adopt & Spawn (${activeCatalogAnimal.price} Coins)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3D PET COLLECTION */}
      {section === 'pets' && (
        <div className="fixed bottom-3 inset-x-3 z-20 flex justify-center">
          <div className="w-full max-w-3xl bg-stone-950/92 border border-white/15 rounded-2xl p-4 shadow-2xl space-y-3">
            {account.pets.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-stone-300">
                  No pets adopted yet. Browse all 10 animated 3D animals in the Animal Showroom!
                </span>
                <button
                  onClick={() => setSection('animals')}
                  className="px-3.5 py-2 bg-amber-500 text-stone-950 font-bold text-xs rounded-lg"
                >
                  Open 3D Animal Showroom
                </button>
              </div>
            ) : (
              <>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {account.pets.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPetId(p.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 border ${
                        activePet?.id === p.id
                          ? 'bg-emerald-700 border-amber-300 text-white'
                          : 'bg-stone-900 border-white/10 text-stone-300'
                      }`}
                    >
                      {p.name} ({p.species})
                    </button>
                  ))}
                </div>
                {activePet && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={renamingValue}
                        maxLength={20}
                        onChange={(e) => setRenamingValue(e.target.value)}
                        className="px-2.5 py-1 bg-stone-900 border border-white/15 rounded-lg text-xs w-32"
                      />
                      <button
                        onClick={() => {
                          if (renamingValue.trim()) {
                            onRenamePet(activePet.id, renamingValue.trim());
                            showBanner(`Renamed to ${renamingValue.trim()}`);
                          }
                        }}
                        className="px-2.5 py-1 bg-stone-800 hover:bg-stone-700 rounded-lg text-xs font-semibold"
                      >
                        Rename
                      </button>
                      <span className="text-[11px] text-stone-400">
                        Joy {activePet.happiness}% · Food {activePet.hunger}%
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => {
                          onCarePet(activePet.id, 'feed');
                          setPetAnimPreview('interact');
                          setPetHeartPreview(true);
                          window.setTimeout(() => { setPetAnimPreview('idle'); setPetHeartPreview(false); }, 2000);
                        }}
                        className="px-2.5 py-1.5 bg-amber-600 rounded-lg text-xs font-bold flex items-center gap-1"
                      >
                        <Utensils className="w-3 h-3" /> Feed
                      </button>
                      <button
                        onClick={() => {
                          onCarePet(activePet.id, 'pet');
                          setPetAnimPreview('interact');
                          setPetHeartPreview(true);
                          window.setTimeout(() => { setPetAnimPreview('idle'); setPetHeartPreview(false); }, 2000);
                        }}
                        className="px-2.5 py-1.5 bg-rose-600 rounded-lg text-xs font-bold flex items-center gap-1"
                      >
                        <Heart className="w-3 h-3" /> Pet
                      </button>
                      <button
                        onClick={() => {
                          onCarePet(activePet.id, 'play');
                          setPetAnimPreview('run');
                          window.setTimeout(() => setPetAnimPreview('idle'), 2000);
                        }}
                        className="px-2.5 py-1.5 bg-sky-600 rounded-lg text-xs font-bold flex items-center gap-1"
                      >
                        <PawPrint className="w-3 h-3" /> Play
                      </button>
                      <button
                        onClick={() => onTogglePetFollow(!petFollowMode)}
                        className="px-2.5 py-1.5 bg-stone-800 rounded-lg text-xs font-semibold"
                      >
                        {petFollowMode ? 'Mode: Follow' : 'Mode: Roam'}
                      </button>
                      <button
                        onClick={() =>
                          onSelectPet(profile.activePet === activePet.id ? undefined : activePet.id)
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                          profile.activePet === activePet.id ? 'bg-stone-700' : 'bg-emerald-600'
                        }`}
                      >
                        {profile.activePet === activePet.id ? 'Dismiss' : 'Spawn in World'}
                      </button>
                      <button
                        onClick={onPhotoWithPet}
                        className="px-2.5 py-1.5 bg-indigo-600 rounded-lg text-xs font-bold flex items-center gap-1"
                      >
                        <Camera className="w-3 h-3" /> Photo Together
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 3D SHOP & 3D INVENTORY */}
      {(section === 'shop' || section === 'inventory') && (
        <div className="fixed bottom-3 inset-x-3 z-20 flex justify-center">
          <div className="w-full max-w-4xl bg-stone-950/92 border border-white/15 rounded-2xl p-3.5 shadow-2xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 overflow-x-auto">
                {section === 'shop' &&
                  (['all', 'pet', 'vehicle', 'clothing', 'accessory', 'home'] as const).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setShopCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize ${
                        shopCategory === cat ? 'bg-emerald-700 text-white' : 'bg-stone-900 text-stone-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                {section === 'inventory' && (
                  <span className="text-xs font-bold text-amber-300">
                    3D Owned Inventory ({shopShowcaseItems.length} items)
                  </span>
                )}
              </div>

              {selectedShopItem && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold">{selectedShopItem.name}</span>
                  {account.inventory.includes(selectedShopItem.id) && selectedShopItem.category !== 'pet' ? (
                    selectedShopItem.category === 'vehicle' ? (
                      <button
                        onClick={() => {
                          onSelectVehicle(
                            profile.activeVehicle === selectedShopItem.id ? undefined : selectedShopItem.id
                          );
                          showBanner('Updated vehicle!');
                        }}
                        className="px-3 py-1.5 bg-emerald-600 rounded-lg text-xs font-bold"
                      >
                        {profile.activeVehicle === selectedShopItem.id ? 'Park Vehicle' : 'Ride in 3D World'}
                      </button>
                    ) : ['clothing', 'hair', 'accessory'].includes(selectedShopItem.category) ? (
                      <button
                        onClick={() => {
                          onEquipClothing(selectedShopItem);
                          setDraftAvatar((prev) => ({ ...prev }));
                          showBanner(`Equipped ${selectedShopItem.name}`);
                        }}
                        className="px-3 py-1.5 bg-emerald-600 rounded-lg text-xs font-bold"
                      >
                        Equip
                      </button>
                    ) : (
                      <span className="text-xs text-emerald-400 font-bold">Owned</span>
                    )
                  ) : (
                    <button
                      disabled={
                        buyingId === selectedShopItem.id ||
                        (selectedShopItem.currency === 'diamonds'
                          ? (account.diamonds ?? 0) < selectedShopItem.price
                          : account.coins < selectedShopItem.price)
                      }
                      onClick={async () => {
                        setBuyingId(selectedShopItem.id);
                        try {
                          await onBuyItem(selectedShopItem.id);
                          showBanner(`Purchased ${selectedShopItem.name}!`);
                        } catch (err) {
                          showBanner(err instanceof Error ? err.message : 'Purchase failed');
                        } finally {
                          setBuyingId(null);
                        }
                      }}
                      className="px-3.5 py-1.5 bg-amber-500 text-stone-950 rounded-lg text-xs font-bold disabled:opacity-50"
                    >
                      {buyingId === selectedShopItem.id
                        ? 'Buying...'
                        : `Buy (${selectedShopItem.price}${selectedShopItem.currency === 'diamonds' ? '💎' : 'c'})`}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {shopShowcaseItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSelectedShopItemId(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border ${
                    selectedShopItem?.id === item.id
                      ? 'bg-amber-600 border-amber-300 text-white'
                      : 'bg-stone-900 border-white/10 text-stone-300'
                  }`}
                >
                  {item.name} · {item.price === 0 ? 'Free' : `${item.price}${item.currency === 'diamonds' ? '💎' : 'c'}`}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3D FRIENDS LIST PLAZA */}
      {section === 'friends' && (
        <div className="fixed bottom-3 inset-x-3 z-20 flex justify-center">
          <div className="w-full max-w-4xl bg-stone-950/92 border border-white/15 rounded-2xl p-3.5 shadow-2xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold">
                  3D Friends ({acceptedFriends.length}) · Click a 3D avatar or pick below
                </span>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await onSearchPlayers(friendSearch);
                  setSearchResults(res.filter((r) => r.uid !== profile.uid));
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="Find player..."
                  className="px-2.5 py-1 bg-stone-900 border border-white/15 rounded-lg text-xs"
                />
                <button type="submit" className="px-2.5 py-1 bg-emerald-700 rounded-lg text-xs font-bold flex items-center gap-1">
                  <Search className="w-3 h-3" /> Search
                </button>
              </form>
            </div>

            {pendingIncoming.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pendingIncoming.map((req) => (
                  <div key={req.id} className="px-2.5 py-1 bg-amber-950/80 border border-amber-400/40 rounded-lg flex items-center gap-2 text-xs">
                    <span>{req.otherProfile?.username || 'Player'} invited you</span>
                    <button onClick={() => void onRespondFriendRequest(req.id, true)} className="px-2 py-0.5 bg-emerald-600 rounded text-[11px] font-bold">Accept</button>
                    <button onClick={() => void onRespondFriendRequest(req.id, false)} className="px-2 py-0.5 bg-stone-700 rounded text-[11px]">Decline</button>
                  </div>
                ))}
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {searchResults.map((r) => (
                  <button
                    key={r.uid}
                    onClick={async () => {
                      await onSendFriendRequest(r.uid);
                      showBanner(`Friend request sent to ${r.username}!`);
                    }}
                    className="px-2.5 py-1 bg-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-1"
                  >
                    <UserPlus className="w-3 h-3" /> Add {r.username} (Lv {r.level})
                  </button>
                ))}
              </div>
            )}

            {selectedFriendObj ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                <div className="text-xs">
                  <span className="font-bold">{selectedFriendObj.username}</span>{' '}
                  <span className={selectedFriendObj.online ? 'text-emerald-400' : 'text-stone-400'}>
                    ({selectedFriendObj.online ? `Online in ${selectedFriendObj.district}` : 'Offline'})
                  </span>
                </div>
                <div className="flex gap-1.5">
                  {selectedFriendObj.online && (
                    <button
                      onClick={() => onJoinFriend(selectedFriendObj.uid)}
                      className="px-3 py-1.5 bg-emerald-600 rounded-lg text-xs font-bold"
                    >
                      Join in 3D World
                    </button>
                  )}
                  <button
                    onClick={() => onStartDm(selectedFriendObj.uid, selectedFriendObj.username)}
                    className="px-3 py-1.5 bg-stone-800 rounded-lg text-xs font-bold flex items-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3" /> Whisper
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-stone-400">
                Search for verified Kerala players above to add friends to your 3D plaza!
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3D WORLD MAP (ALL 14 DISTRICTS) */}
      {section === 'map' && (
        <div className="fixed bottom-3 inset-x-3 z-20 flex justify-center">
          <div className="w-full max-w-4xl bg-stone-950/92 border border-white/15 rounded-2xl p-3.5 shadow-2xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  {selectedDistrict.name} ({selectedDistrict.malayalam})
                </div>
                <div className="text-[11px] text-stone-300">
                  {selectedDistrict.tagline} · {selectedDistrict.landmarks.slice(0, 2).join(' · ')}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onOpenFullMap && (
                  <button
                    onClick={onOpenFullMap}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs rounded-xl flex items-center gap-1.5"
                  >
                    <MapPin className="w-3.5 h-3.5" /> Adventure Map
                  </button>
                )}
                <button
                  onClick={() => onEnterWorld(selectedDistrict)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
                >
                  <Compass className="w-3.5 h-3.5" /> Travel & Enter {selectedDistrict.name}
                </button>
              </div>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {KERALA_DISTRICTS.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setSelectedDistrict(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border ${
                    selectedDistrict.id === d.id
                      ? 'bg-amber-600 border-amber-300 text-white'
                      : 'bg-stone-900 border-white/10 text-stone-300'
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
