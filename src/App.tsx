import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Award,
  Bike,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Coffee,
  Coins,
  Compass,
  Dumbbell,
  Flame,
  Gamepad2,
  Gem,
  Gift,
  Heart,
  Home,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Moon,
  Navigation,
  PawPrint,
  Settings,
  Shirt,
  ShoppingBag,
  Smile,
  Sparkles,
  Sun,
  Trophy,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signOut,
} from './lib/firebase';
import { audioEngine } from './lib/audio';
import { NearbyVoiceManager, type VoiceSignalPayload } from './lib/voiceChat';
import {
  KeralaWorldEngine,
  type NearbyInteractable,
  type ScreenLabel,
} from './engine/KeralaWorldEngine';
import {
  ANIMAL_SHOWROOM_CATALOG,
  DEFAULT_AVATAR,
  DEFAULT_HOME,
  EMOTES_CATALOG,
  INITIAL_INVENTORY,
  KERALA_DISTRICTS,
  QUESTS_CATALOG,
  SHOP_ITEMS,
  VEHICLE_COLOR_OPTIONS,
  WORLD_LOCATIONS,
  getNearestLocation,
} from './game/worldData';
import type {
  AnimalSpecies,
  AnimationState,
  AvatarConfig,
  ChatMessagePayload,
  CoinTransaction,
  DistrictInfo,
  GameMode,
  HomeDesign,
  InteractionPrompt,
  LandmarkStyle,
  MapLocation,
  MapLocationCategory,
  OutfitPreset,
  PetInstance,
  PlayerAccountData,
  PlayerPublicProfile,
  PrivacySettings,
  RemotePlayerState,
  ShopItem,
  SpinWheelSlice,
  TimeOfDayPeriod,
  WeatherType,
} from './game/types';
import { AuthGate } from './components/AuthGate';
import { CharacterCreator } from './components/CharacterCreator';
import { ChatPanel } from './components/ChatPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LittleKeralaLogo } from './components/LittleKeralaLogo';
import { HomeBuilderModal } from './components/HomeBuilderModal';
import { Kerala3DDashboard, type DashboardSection } from './components/Kerala3DDashboard';
import { MiniGameOverlay, type MiniGameId } from './components/MiniGameOverlay';
import { MysteryWheelModal } from './components/MysteryWheelModal';
import { PhotoModeBar } from './components/PhotoModeBar';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { QuestsAndEventsModal, type LeaderboardRow } from './components/QuestsAndEventsModal';
import { SettingsModal } from './components/SettingsModal';
import { ShopAndInventoryModal } from './components/ShopAndInventoryModal';
import { SocialPanel, type FriendshipRecord } from './components/SocialPanel';
import { WorldFacilitiesModal, type FacilityModalKind } from './components/WorldFacilitiesModal';
import { WorldMapModal } from './components/WorldMapModal';
import {
  applyThemeToDocument,
  loadPreferences,
  savePreferences,
  type GraphicsQuality,
  type ThemeMode,
} from './lib/preferences';

type ActiveModal =
  | null
  | 'map'
  | 'character'
  | 'profile'
  | 'social'
  | 'shop'
  | 'tea'
  | 'quests'
  | 'home'
  | 'settings'
  | 'emotes';

function getDefaultPrivacy(): PrivacySettings {
  return {
    allowInteractions: true,
    shareLocation: true,
    safeChatOnly: true,
    friendRequests: true,
    showNearby: true,
  };
}

function buildPublicPayload(
  profile: PlayerPublicProfile,
  online = true
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    uid: profile.uid,
    username: profile.username,
    title: profile.title,
    level: profile.level,
    xp: profile.xp,
    district: profile.district,
    shareLocation: profile.shareLocation,
    allowInteractions: profile.allowInteractions,
    online,
    lastX: profile.lastX,
    lastY: profile.lastY,
    lastZ: profile.lastZ,
    avatar: profile.avatar,
    homeDesign: profile.homeDesign,
    updatedAt: serverTimestamp(),
  };
  if (profile.locationId) payload.locationId = profile.locationId;
  if (profile.locationName) payload.locationName = profile.locationName;
  if (profile.activePet) payload.activePet = profile.activePet;
  if (profile.activeVehicle) payload.activeVehicle = profile.activeVehicle;
  if (profile.favoriteEmotes && profile.favoriteEmotes.length > 0) {
    payload.favoriteEmotes = profile.favoriteEmotes;
  }
  return payload;
}

function buildAccountPayload(account: PlayerAccountData): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    uid: account.uid,
    email: account.email,
    coins: Math.max(0, Math.floor(account.coins || 0)),
    diamonds: Math.max(0, Math.floor(account.diamonds ?? 0)),
    health: Math.max(0, Math.min(100, Math.floor(account.health ?? 100))),
    spinTokens: Math.max(0, Math.floor(account.spinTokens ?? 0)),
    xp: Math.max(0, Math.floor(account.xp || 0)),
    level: Math.max(1, Math.floor(account.level || 1)),
    dailyStreak: Math.max(0, Math.floor(account.dailyStreak || 0)),
    inventory: account.inventory,
    gymMemberships: account.gymMemberships || [],
    consumables: account.consumables || {},
    ownedLuxuryHome: Boolean(account.ownedLuxuryHome),
    vehicleColors: account.vehicleColors || {},
    savedOutfits: account.savedOutfits,
    completedQuests: account.completedQuests,
    achievements: account.achievements,
    blockedUids: account.blockedUids,
    mutedUids: account.mutedUids,
    pets: account.pets,
    homeItems: account.homeItems,
    privacy: {
      ...getDefaultPrivacy(),
      ...account.privacy,
      showNearby: account.privacy?.showNearby !== false,
    },
    updatedAt: serverTimestamp(),
  };
  if (account.lastDailyClaim) payload.lastDailyClaim = account.lastDailyClaim;
  return payload;
}

function LittleKeralaGame() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<PlayerPublicProfile | null>(null);
  const [account, setAccount] = useState<PlayerAccountData | null>(null);
  const [needsInitialCreator, setNeedsInitialCreator] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // World & Engine state
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<KeralaWorldEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const voiceRef = useRef<NearbyVoiceManager | null>(null);

  const [currentDistrict, setCurrentDistrict] = useState<DistrictInfo>(KERALA_DISTRICTS[7]);
  const [discoveredDistricts, setDiscoveredDistricts] = useState<string[]>(['ernakulam']);
  const [nearbyItem, setNearbyItem] = useState<NearbyInteractable | null>(null);
  const [screenLabels, setScreenLabels] = useState<ScreenLabel[]>([]);
  const [playerCoords, setPlayerCoords] = useState({ x: -22, z: 8 });
  const [waypoint, setWaypoint] = useState<{ x: number; z: number; name: string } | null>(null);
  const [passengerOfUid, setPassengerOfUid] = useState<string | null>(null);

  // Multiplayer, Voice & Social state
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerState[]>([]);
  const [messages, setMessages] = useState<ChatMessagePayload[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatFocusTick, setChatFocusTick] = useState(0);
  const [chatError, setChatError] = useState<string | null>(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voicePeerCount, setVoicePeerCount] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [dmTarget, setDmTarget] = useState<{ uid: string; username: string } | null>(null);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [friendsSharingLocation, setFriendsSharingLocation] = useState<PlayerPublicProfile[]>([]);
  const [interactionPrompt, setInteractionPrompt] = useState<InteractionPrompt | null>(null);

  // Economy & Progression
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [questProgress, setQuestProgress] = useState<Record<string, number>>({
    quest_all_14_explorer: 1,
  });

  // UI, 3D Dashboard Hub, Environment, Audio, Photo Mode
  const [viewMode, setViewMode] = useState<'dashboard' | 'world'>('dashboard');
  const [dashboardSection, setDashboardSection] = useState<DashboardSection>('home');
  const [pendingTravelDistrict, setPendingTravelDistrict] = useState<DistrictInfo | null>(null);
  const [pendingTravelLocation, setPendingTravelLocation] = useState<MapLocation | null>(() => {
    try {
      const raw = window.sessionStorage.getItem('littleKeralaPendingLocation');
      return raw ? (JSON.parse(raw) as MapLocation) : null;
    } catch {
      return null;
    }
  });
  const [travelingTo, setTravelingTo] = useState<MapLocation | null>(null);
  const [arrivedBanner, setArrivedBanner] = useState<{
    name: string;
    district: string;
    category: string;
  } | null>(null);
  const [currentLocationName, setCurrentLocationName] = useState<string>(
    () => getNearestLocation(-22, 8).name
  );
  const [petFollowMode, setPetFollowMode] = useState(true);
  const [renamingPetOpen, setRenamingPetOpen] = useState(false);
  const [renamingPetText, setRenamingPetText] = useState('');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [facilityModal, setFacilityModal] = useState<FacilityModalKind | null>(null);
  const [mysteryModal, setMysteryModal] = useState<{ open: boolean; fromBox: boolean }>({
    open: false,
    fromBox: false,
  });
  const [activeMiniGame, setActiveMiniGame] = useState<MiniGameId | null>(null);
  const [gameMode, setGameMode] = useState<GameMode>('free_roam');
  const [weather, setWeather] = useState<WeatherType>('sunny');
  const [envPeriod, setEnvPeriod] = useState<TimeOfDayPeriod>('afternoon');
  const [reverseActive, setReverseActive] = useState(false);
  const [muted, setMuted] = useState(() => audioEngine.isMuted());
  const [volume, setVolume] = useState(() => audioEngine.getVolume());
  const [prefs, setPrefs] = useState(() => {
    const loaded = loadPreferences();
    applyThemeToDocument(loaded.theme);
    return loaded;
  });
  const [hudHidden, setHudHidden] = useState(false);

  const updatePreferences = useCallback(
    (patch: Partial<{ theme: ThemeMode; graphicsQuality: GraphicsQuality; cameraMotion: boolean }>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        savePreferences(next);
        if (patch.theme) applyThemeToDocument(patch.theme);
        if (patch.graphicsQuality) engineRef.current?.setGraphicsQuality(patch.graphicsQuality);
        if (typeof patch.cameraMotion === 'boolean') {
          engineRef.current?.setCameraMotionEnabled(patch.cameraMotion);
        }
        return next;
      });
    },
    []
  );
  const [toast, setToast] = useState<string | null>(null);
  const [customLocations, setCustomLocations] = useState<MapLocation[]>([]);
  const customLocationsRef = useRef<MapLocation[]>([]);
  customLocationsRef.current = customLocations;
  const addedDynamicLocIdsRef = useRef<Set<string>>(new Set());

  // Photo mode
  const [photoMode, setPhotoMode] = useState(false);
  const [selfieMode, setSelfieMode] = useState(false);
  const [photoFilter, setPhotoFilter] = useState('none');
  const [photoHideUi, setPhotoHideUi] = useState(false);

  // Touch joystick
  const [showTouchPad, setShowTouchPad] = useState(
    () => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const joyStartRef = useRef<{ x: number; y: number } | null>(null);

  // Refs for stable callbacks inside engine & WS
  const profileRef = useRef<PlayerPublicProfile | null>(null);
  const accountRef = useRef<PlayerAccountData | null>(null);
  const discoveredRef = useRef<string[]>(['ernakulam']);
  const pendingTravelLocRef = useRef<MapLocation | null>(null);
  const pendingFriendHomeRef = useRef<{ name: string; design: HomeDesign } | null>(null);
  const remotePlayersRef = useRef<RemotePlayerState[]>([]);
  const waypointRef = useRef<{ x: number; z: number; name: string } | null>(null);
  const passengerOfRef = useRef<string | null>(null);
  const currentDistrictRef = useRef<DistrictInfo>(KERALA_DISTRICTS[7]);
  const lastVehicleRef = useRef<string>('veh_free_bike');
  profileRef.current = profile;
  accountRef.current = account;
  discoveredRef.current = discoveredDistricts;
  pendingTravelLocRef.current = pendingTravelLocation;
  remotePlayersRef.current = remotePlayers;
  waypointRef.current = waypoint;
  passengerOfRef.current = passengerOfUid;
  currentDistrictRef.current = currentDistrict;
  if (profile?.activeVehicle) {
    lastVehicleRef.current = profile.activeVehicle;
  }

  const handleSelectPendingLocation = useCallback((loc: MapLocation | null) => {
    setPendingTravelLocation(loc);
    pendingTravelLocRef.current = loc;
    try {
      if (loc) {
        window.sessionStorage.setItem('littleKeralaPendingLocation', JSON.stringify(loc));
      } else {
        window.sessionStorage.removeItem('littleKeralaPendingLocation');
      }
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  const handleTravelToLocation = useCallback(
    (loc: MapLocation) => {
      audioEngine.unlock();
      audioEngine.playChime();
      setActiveModal(null);
      setTravelingTo(loc);

      const dist = KERALA_DISTRICTS.find((d) => d.id === loc.districtId);

      window.setTimeout(() => {
        if (dist) {
          setCurrentDistrict(dist);
          setDiscoveredDistricts((prev) =>
            prev.includes(dist.id) ? prev : [...prev, dist.id]
          );
        }
        setCurrentLocationName(loc.name);

        if (engineRef.current && viewMode === 'world') {
          if (!addedDynamicLocIdsRef.current.has(loc.id)) {
            engineRef.current.addDynamicLocation(loc);
            addedDynamicLocIdsRef.current.add(loc.id);
          }
          engineRef.current.teleportTo(loc.x, loc.z);
        } else {
          handleSelectPendingLocation(loc);
          setViewMode('world');
        }

        const p = profileRef.current;
        if (p) {
          const updatedProf: PlayerPublicProfile = {
            ...p,
            district: loc.districtId,
            locationId: loc.id,
            locationName: loc.name,
            lastX: loc.x,
            lastY: 0.4,
            lastZ: loc.z,
          };
          setProfile(updatedProf);
          void updateDoc(doc(db, 'players', p.uid), {
            district: loc.districtId,
            locationId: loc.id,
            locationName: loc.name,
            lastX: loc.x,
            lastY: 0.4,
            lastZ: loc.z,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        setTravelingTo(null);
        setArrivedBanner({
          name: loc.name,
          district: dist?.name || loc.districtId,
          category: loc.activityLabel || loc.category.replace('_', ' '),
        });
        window.setTimeout(() => {
          setArrivedBanner((curr) => (curr?.name === loc.name ? null : curr));
        }, 4800);
      }, 950);
    },
    [viewMode, handleSelectPendingLocation]
  );

  const authFetch = useCallback(async <T,>(url: string, body?: unknown): Promise<T> => {
    const user = auth.currentUser;
    if (!user) throw new Error('Not authenticated');
    const token = await user.getIdToken();
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Request failed');
    }
    return data as T;
  }, []);

  const persistProfile = useCallback(async (nextProfile: PlayerPublicProfile, online = true) => {
    setProfile(nextProfile);
    try {
      await setDoc(doc(db, 'players', nextProfile.uid), buildPublicPayload(nextProfile, online));
      await setDoc(doc(db, 'playerDirectory', nextProfile.uid), {
        uid: nextProfile.uid,
        username: nextProfile.username,
        usernameLower: nextProfile.username.toLowerCase(),
        title: nextProfile.title,
        level: nextProfile.level,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `players/${nextProfile.uid}`);
    }
  }, []);

  const persistAccount = useCallback(async (nextAccount: PlayerAccountData) => {
    setAccount(nextAccount);
    try {
      await setDoc(doc(db, 'playerAccounts', nextAccount.uid), buildAccountPayload(nextAccount));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `playerAccounts/${nextAccount.uid}`);
    }
  }, []);

  const recordTransaction = useCallback(
    async (
      uid: string,
      type: 'earn' | 'spend',
      amount: number,
      reason: string,
      category: string,
      balanceAfter: number
    ) => {
      if (amount <= 0) return;
      try {
        await addDoc(collection(db, 'transactions'), {
          uid,
          type,
          amount,
          reason: reason.slice(0, 120),
          category: category.slice(0, 40),
          balanceAfter,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Transaction log skipped:', err);
      }
    },
    []
  );

  // Sync wallet totals returned by server back into React + Firestore
  const applyServerWalletUpdate = useCallback(
    async (
      updates: {
        coins: number;
        diamonds?: number;
        health?: number;
        spinTokens?: number;
        xp: number;
        level: number;
        dailyStreak?: number;
        lastDailyClaim?: string | null;
        inventory?: string[];
        gymMemberships?: string[];
        consumables?: Record<string, number>;
        ownedLuxuryHome?: boolean;
        vehicleColors?: Record<string, string>;
        completedQuests?: string[];
      },
      txMeta?: { type: 'earn' | 'spend'; amount: number; reason: string; category: string }
    ) => {
      const currAcc = accountRef.current;
      const currProf = profileRef.current;
      if (!currAcc || !currProf) return;

      const nextAcc: PlayerAccountData = {
        ...currAcc,
        coins: updates.coins,
        diamonds: updates.diamonds ?? currAcc.diamonds ?? 0,
        health: updates.health ?? currAcc.health ?? 100,
        spinTokens: updates.spinTokens ?? currAcc.spinTokens ?? 0,
        xp: updates.xp,
        level: updates.level,
        dailyStreak: updates.dailyStreak ?? currAcc.dailyStreak,
        lastDailyClaim: updates.lastDailyClaim ?? currAcc.lastDailyClaim,
        inventory: updates.inventory ?? currAcc.inventory,
        gymMemberships: updates.gymMemberships ?? currAcc.gymMemberships ?? [],
        consumables: updates.consumables ?? currAcc.consumables ?? {},
        ownedLuxuryHome: updates.ownedLuxuryHome ?? currAcc.ownedLuxuryHome ?? false,
        vehicleColors: updates.vehicleColors ?? currAcc.vehicleColors ?? {},
        completedQuests: updates.completedQuests ?? currAcc.completedQuests,
      };
      const nextProf: PlayerPublicProfile = {
        ...currProf,
        xp: updates.xp,
        level: updates.level,
      };

      setAccount(nextAcc);
      setProfile(nextProf);

      await Promise.all([
        setDoc(doc(db, 'playerAccounts', nextAcc.uid), buildAccountPayload(nextAcc)).catch(() => {}),
        setDoc(doc(db, 'players', nextProf.uid), buildPublicPayload(nextProf, true)).catch(() => {}),
        setDoc(doc(db, 'playerDirectory', nextProf.uid), {
          uid: nextProf.uid,
          username: nextProf.username,
          usernameLower: nextProf.username.toLowerCase(),
          title: nextProf.title,
          level: nextProf.level,
          updatedAt: serverTimestamp(),
        }).catch(() => {}),
      ]);

      if (txMeta && txMeta.amount > 0) {
        await recordTransaction(
          nextAcc.uid,
          txMeta.type,
          txMeta.amount,
          txMeta.reason,
          txMeta.category,
          nextAcc.coins
        );
      }
    },
    [recordTransaction]
  );

  // Load or bootstrap verified player's Firestore data + Server Economy Session
  const loadPlayerSession = useCallback(
    async (user: User) => {
      if (!user.emailVerified) return;
      setLoadingProfile(true);
      try {
        const playerRef = doc(db, 'players', user.uid);
        const accRef = doc(db, 'playerAccounts', user.uid);
        const [playerSnap, accSnap] = await Promise.all([getDoc(playerRef), getDoc(accRef)]);

        const fallbackName = (user.displayName || user.email?.split('@')[0] || 'Traveler').slice(0, 24);
        let loadedProfile: PlayerPublicProfile;
        let loadedAccount: PlayerAccountData;
        let isNew = false;

        if (!playerSnap.exists() || !accSnap.exists()) {
          isNew = true;
          loadedProfile = {
            uid: user.uid,
            username: fallbackName,
            title: 'Kerala Explorer',
            level: 1,
            xp: 0,
            district: 'ernakulam',
            shareLocation: true,
            allowInteractions: true,
            online: true,
            lastX: -22,
            lastY: 0.4,
            lastZ: 8,
            avatar: { ...DEFAULT_AVATAR },
            homeDesign: { ...DEFAULT_HOME },
          };
          loadedAccount = {
            uid: user.uid,
            email: user.email || `${user.uid}@mykerala.local`,
            coins: 250,
            diamonds: 10,
            health: 100,
            spinTokens: 1,
            xp: 0,
            level: 1,
            dailyStreak: 0,
            inventory: [...INITIAL_INVENTORY],
            gymMemberships: [],
            consumables: {},
            ownedLuxuryHome: false,
            vehicleColors: {},
            savedOutfits: [],
            completedQuests: [],
            achievements: [],
            blockedUids: [],
            mutedUids: [],
            pets: [],
            homeItems: [],
            privacy: getDefaultPrivacy(),
          };
          await Promise.all([
            setDoc(playerRef, buildPublicPayload(loadedProfile, true)),
            setDoc(doc(db, 'playerDirectory', user.uid), {
              uid: loadedProfile.uid,
              username: loadedProfile.username,
              usernameLower: loadedProfile.username.toLowerCase(),
              title: loadedProfile.title,
              level: loadedProfile.level,
              updatedAt: serverTimestamp(),
            }),
            setDoc(accRef, buildAccountPayload(loadedAccount)),
          ]);
        } else {
          loadedProfile = playerSnap.data() as PlayerPublicProfile;
          const rawAcc = accSnap.data() as PlayerAccountData;
          loadedAccount = {
            ...rawAcc,
            diamonds: rawAcc.diamonds ?? 10,
            health: rawAcc.health ?? 100,
            spinTokens: rawAcc.spinTokens ?? 0,
            gymMemberships: rawAcc.gymMemberships ?? [],
            consumables: rawAcc.consumables ?? {},
            ownedLuxuryHome: rawAcc.ownedLuxuryHome ?? false,
            vehicleColors: rawAcc.vehicleColors ?? {},
            inventory: Array.from(new Set([...(rawAcc.inventory || []), 'veh_free_bike'])),
            privacy: { ...getDefaultPrivacy(), ...(rawAcc.privacy || {}) },
          };
          // Mark online
          await updateDoc(playerRef, {
            online: true,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        // Sync with server economy ledger
        try {
          const wallet = await authFetch<{
            coins: number;
            diamonds: number;
            health: number;
            spinTokens: number;
            xp: number;
            level: number;
            dailyStreak: number;
            lastDailyClaim: string | null;
            inventory: string[];
            gymMemberships: string[];
            consumables: Record<string, number>;
            ownedLuxuryHome: boolean;
            vehicleColors: Record<string, string>;
            completedQuests: string[];
          }>('/api/economy/session', {
            username: loadedProfile.username,
            coins: loadedAccount.coins,
            diamonds: loadedAccount.diamonds ?? 10,
            health: loadedAccount.health ?? 100,
            spinTokens: loadedAccount.spinTokens ?? 0,
            xp: loadedAccount.xp,
            dailyStreak: loadedAccount.dailyStreak,
            lastDailyClaim: loadedAccount.lastDailyClaim || null,
            inventory: loadedAccount.inventory,
            gymMemberships: loadedAccount.gymMemberships || [],
            consumables: loadedAccount.consumables || {},
            ownedLuxuryHome: Boolean(loadedAccount.ownedLuxuryHome),
            vehicleColors: loadedAccount.vehicleColors || {},
            completedQuests: loadedAccount.completedQuests,
          });
          loadedAccount = {
            ...loadedAccount,
            coins: wallet.coins,
            diamonds: wallet.diamonds,
            health: wallet.health,
            spinTokens: wallet.spinTokens,
            xp: wallet.xp,
            level: wallet.level,
            dailyStreak: wallet.dailyStreak,
            lastDailyClaim: wallet.lastDailyClaim || loadedAccount.lastDailyClaim,
            inventory: wallet.inventory,
            gymMemberships: wallet.gymMemberships,
            consumables: wallet.consumables,
            ownedLuxuryHome: wallet.ownedLuxuryHome,
            vehicleColors: wallet.vehicleColors,
            completedQuests: wallet.completedQuests,
          };
          loadedProfile = {
            ...loadedProfile,
            xp: wallet.xp,
            level: wallet.level,
          };
        } catch {
          // Keep Firestore state if economy endpoint unreachable briefly
        }

        const chosenLoc = pendingTravelLocRef.current;
        if (chosenLoc) {
          loadedProfile = {
            ...loadedProfile,
            district: chosenLoc.districtId,
            locationId: chosenLoc.id,
            locationName: chosenLoc.name,
            lastX: chosenLoc.x,
            lastY: 0.4,
            lastZ: chosenLoc.z,
          };
          void updateDoc(playerRef, {
            district: chosenLoc.districtId,
            locationId: chosenLoc.id,
            locationName: chosenLoc.name,
            lastX: chosenLoc.x,
            lastY: 0.4,
            lastZ: chosenLoc.z,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        setProfile(loadedProfile);
        setAccount(loadedAccount);
        setNeedsInitialCreator(isNew);

        const initialDist =
          KERALA_DISTRICTS.find((d) => d.id === loadedProfile.district) || KERALA_DISTRICTS[7];
        setCurrentDistrict(initialDist);
        setCurrentLocationName(
          loadedProfile.locationName ||
            getNearestLocation(loadedProfile.lastX || -22, loadedProfile.lastZ || 8, customLocationsRef.current).name
        );
        setDiscoveredDistricts((prev) =>
          prev.includes(initialDist.id) ? prev : [...prev, initialDist.id]
        );
        if (!isNew && chosenLoc) {
          setViewMode('world');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load player profile.');
      } finally {
        setLoadingProfile(false);
      }
    },
    [authFetch, showToast]
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setAuthUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setAccount(null);
        wsRef.current?.close();
        wsRef.current = null;
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (authReady && authUser && authUser.emailVerified && !profile && !loadingProfile) {
      void loadPlayerSession(authUser);
    }
  }, [authReady, authUser, profile, loadingProfile, loadPlayerSession]);

  // Firestore real-time listeners: Transactions, Friendships, Leaderboards
  useEffect(() => {
    if (!authUser?.emailVerified || !profile) return;

    const txQ = query(
      collection(db, 'transactions'),
      where('uid', '==', authUser.uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const unsubTx = onSnapshot(
      txQ,
      (snap) => {
        setTransactions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CoinTransaction, 'id'>) }))
        );
      },
      (err) => console.warn('Transactions listener:', err.message)
    );

    const fQ1 = query(collection(db, 'friendships'), where('userA', '==', authUser.uid));
    const fQ2 = query(collection(db, 'friendships'), where('userB', '==', authUser.uid));
    let docsA: FriendshipRecord[] = [];
    let docsB: FriendshipRecord[] = [];

    const hydrateFriendships = async () => {
      const merged = [...docsA, ...docsB];
      const enriched = await Promise.all(
        merged.map(async (f) => {
          const otherUid = f.userA === authUser.uid ? f.userB : f.userA;
          try {
            const dSnap = await getDoc(doc(db, 'playerDirectory', otherUid));
            if (dSnap.exists()) {
              const d = dSnap.data() as {
                uid: string;
                username: string;
                title: string;
                level: number;
              };
              return { ...f, otherProfile: d };
            }
          } catch {
            // ignore
          }
          return f;
        })
      );
      setFriendships(enriched);
    };

    const unsubFA = onSnapshot(fQ1, (snap) => {
      docsA = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendshipRecord, 'id'>) }));
      void hydrateFriendships();
    });
    const unsubFB = onSnapshot(fQ2, (snap) => {
      docsB = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendshipRecord, 'id'>) }));
      void hydrateFriendships();
    });

    const lbQ = query(collection(db, 'leaderboards'), orderBy('score', 'desc'), limit(15));
    const unsubLb = onSnapshot(
      lbQ,
      (snap) => {
        setLeaderboard(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaderboardRow, 'id'>) }))
        );
      },
      (err) => console.warn('Leaderboard listener:', err.message)
    );

    const realLocQ = query(
      collection(db, 'realLocations'),
      where('lat', '>=', 8.0),
      where('lat', '<=', 13.0),
      limit(150)
    );
    const unsubRealLocs = onSnapshot(
      realLocQ,
      (snap) => {
        const STYLE_DEFAULTS: Record<
          string,
          { accent: string; gradient: string; activity: string; style: LandmarkStyle }
        > = {
          tea_shop: { accent: '#D97706', gradient: 'from-amber-700 to-orange-900', activity: 'Tea & Snacks', style: 'tea_shop' },
          restaurant: { accent: '#EA580C', gradient: 'from-orange-700 to-rose-900', activity: 'Local Cuisine', style: 'city_street' },
          lodge: { accent: '#0D9488', gradient: 'from-teal-700 to-emerald-900', activity: 'Stay & Resort', style: 'lodge' },
          shop: { accent: '#B45309', gradient: 'from-amber-800 to-stone-900', activity: 'Local Shop & Market', style: 'city_street' },
          party: { accent: '#E11D48', gradient: 'from-rose-700 to-amber-800', activity: 'Event & Celebration', style: 'party' },
          beach: { accent: '#0284C7', gradient: 'from-sky-600 to-cyan-900', activity: 'Coastal Beach', style: 'beach' },
          park: { accent: '#16A34A', gradient: 'from-emerald-700 to-green-950', activity: 'Park & Reserve', style: 'park' },
          hill_station: { accent: '#15803D', gradient: 'from-emerald-800 to-slate-900', activity: 'Hill Viewpoint', style: 'hill_station' },
          backwater: { accent: '#0E7490', gradient: 'from-cyan-700 to-teal-950', activity: 'Backwater Spot', style: 'backwater' },
          town: { accent: '#6366F1', gradient: 'from-indigo-700 to-slate-900', activity: 'Kerala Town', style: 'city_street' },
          attraction: { accent: '#7C3AED', gradient: 'from-violet-700 to-indigo-950', activity: 'Kerala Landmark', style: 'attraction' },
        };
        const loaded: MapLocation[] = snap.docs.map((d) => {
          const data = d.data() as {
            id: string;
            name: string;
            districtId: string;
            category: MapLocationCategory;
            description: string;
            lat: number;
            lng: number;
            x: number;
            z: number;
            mapX: number;
            mapY: number;
            osmId?: string;
            addedByUid?: string;
          };
          const vis = STYLE_DEFAULTS[data.category] || STYLE_DEFAULTS.attraction;
          const distName = KERALA_DISTRICTS.find((x) => x.id === data.districtId)?.name || data.districtId;
          return {
            id: data.id || d.id,
            name: data.name,
            districtId: data.districtId,
            category: data.category,
            tags: [data.category],
            landmarkStyle: vis.style,
            description: data.description,
            highlights: [
              `Verified Kerala coordinates: ${Number(data.lat).toFixed(4)}°N, ${Number(data.lng).toFixed(4)}°E`,
              `${distName} District`,
              'Community-Saved Real Kerala Place',
            ],
            lat: data.lat,
            lng: data.lng,
            x: data.x,
            z: data.z,
            mapX: data.mapX,
            mapY: data.mapY,
            accentColor: vis.accent,
            previewGradient: vis.gradient,
            activityLabel: vis.activity,
            osmId: data.osmId,
            addedByUid: data.addedByUid,
            isVerifiedOsm: true,
          };
        });
        setCustomLocations(loaded);
      },
      (err) => console.warn('RealLocations listener:', err.message)
    );

    return () => {
      unsubTx();
      unsubFA();
      unsubFB();
      unsubLb();
      unsubRealLocs();
    };
  }, [authUser, profile?.uid]);

  // Refresh friends sharing location for the World Map
  useEffect(() => {
    if (activeModal !== 'map' || !authUser) return;
    const acceptedFriendUids = friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => (f.userA === authUser.uid ? f.userB : f.userA));
    if (acceptedFriendUids.length === 0) {
      setFriendsSharingLocation([]);
      return;
    }
    Promise.all(
      acceptedFriendUids.slice(0, 20).map(async (fUid) => {
        try {
          const snap = await getDoc(doc(db, 'players', fUid));
          if (!snap.exists()) return null;
          const p = snap.data() as PlayerPublicProfile;
          return p.shareLocation ? p : null;
        } catch {
          return null;
        }
      })
    ).then((res) => {
      setFriendsSharingLocation(res.filter((x): x is PlayerPublicProfile => x !== null));
    });
  }, [activeModal, friendships, authUser]);

  // Helper to update quest progress locally
  const bumpQuestProgress = useCallback(
    (objectiveType: string, districtId?: string, amount = 1) => {
      setQuestProgress((prev) => {
        const next = { ...prev };
        for (const q of QUESTS_CATALOG) {
          if (q.objectiveType !== objectiveType) continue;
          if (q.id === 'quest_all_14_explorer') continue;
          if (districtId && q.district !== districtId && q.type !== 'daily' && q.type !== 'weekly') {
            continue;
          }
          next[q.id] = Math.min(q.targetCount, (next[q.id] || 0) + amount);
        }
        return next;
      });
    },
    []
  );

  // Initialize Three.js World Engine + Multiplayer WebSocket when in 'world' mode
  useEffect(() => {
    if (!profile || !account || !mountRef.current || needsInitialCreator || viewMode !== 'world') return;

    const container = mountRef.current;
    const engine = new KeralaWorldEngine(container, profile.avatar, profile.homeDesign, {
      onDistrictChange: (dist) => {
        setCurrentDistrict(dist);
        bumpQuestProgress('visit', dist.id, 1);

        if (!discoveredRef.current.includes(dist.id)) {
          const updatedDisc = [...discoveredRef.current, dist.id];
          setDiscoveredDistricts(updatedDisc);
          setQuestProgress((qp) => ({
            ...qp,
            quest_all_14_explorer: updatedDisc.length,
          }));

          authFetch<{
            coinsGained: number;
            xpGained: number;
            reason: string;
            coins: number;
            xp: number;
            level: number;
          }>('/api/economy/reward', { action: 'district_discover', districtId: dist.id })
            .then((res) => {
              audioEngine.playChime();
              showToast(`Discovered ${dist.name} (${dist.malayalam})! +${res.coinsGained} Coins`);
              void applyServerWalletUpdate(
                { coins: res.coins, xp: res.xp, level: res.level },
                {
                  type: 'earn',
                  amount: res.coinsGained,
                  reason: `Discovered ${dist.name}`,
                  category: 'exploration',
                }
              );
            })
            .catch(() => {});
        }

        const p = profileRef.current;
        if (p) {
          void updateDoc(doc(db, 'players', p.uid), {
            district: dist.id,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      },
      onNearbyChange: (item) => {
        setNearbyItem((prev) => (prev?.id === item?.id ? prev : item));
      },
      onMoveBroadcast: (state) => {
        setPlayerCoords({ x: state.x, z: state.z });
        setCurrentLocationName(state.locationName);
        const wp = waypointRef.current;
        if (wp && Math.hypot(state.x - wp.x, state.z - wp.z) < 8) {
          engineRef.current?.clearWaypoint();
          setWaypoint(null);
          audioEngine.playChime();
          showToast(`Reached waypoint: ${wp.name}!`);
        }
        const ws = wsRef.current;
        const prof = profileRef.current;
        const acc = accountRef.current;
        if (acc) {
          voiceRef.current?.syncNearbyPeers(state.x, state.z, remotePlayersRef.current, acc.blockedUids);
        }
        if (ws && ws.readyState === WebSocket.OPEN && prof && acc) {
          const activePet = acc.pets.find((pt) => pt.id === prof.activePet);
          ws.send(
            JSON.stringify({
              type: 'move',
              ...state,
              avatar: prof.avatar,
              activeVehicle: prof.activeVehicle,
              vehicleColor: prof.activeVehicle ? acc.vehicleColors?.[prof.activeVehicle] : undefined,
              passengerOfUid: passengerOfRef.current ?? null,
              activePet: activePet?.species,
              activePetName: activePet?.name,
              activePetColor: activePet?.color,
              activePetAnim: state.activePetAnim,
              allowInteractions: acc.privacy.allowInteractions,
              shareLocation: acc.privacy.shareLocation,
              showNearby: acc.privacy.showNearby !== false,
            })
          );
        }
      },
      onLabelsUpdate: (labels) => {
        setScreenLabels(labels);
      },
      onCollectiblePicked: (kind) => {
        bumpQuestProgress('collect', undefined, 1);
        authFetch<{
          coinsGained: number;
          diamondsGained?: number;
          xpGained: number;
          reason: string;
          coins: number;
          diamonds?: number;
          xp: number;
          level: number;
        }>('/api/economy/reward', { action: kind })
          .then((res) => {
            if (res.diamondsGained && res.diamondsGained > 0) {
              audioEngine.playDiamondWin();
              showToast(`${res.reason}: +${res.diamondsGained} Diamond & +${res.xpGained} XP!`);
            } else {
              audioEngine.playCoin();
              showToast(`${res.reason}: +${res.coinsGained} Kerala Coins & +${res.xpGained} XP`);
            }
            void applyServerWalletUpdate(
              { coins: res.coins, diamonds: res.diamonds, xp: res.xp, level: res.level },
              {
                type: 'earn',
                amount: res.coinsGained > 0 ? res.coinsGained : (res.diamondsGained || 0),
                reason: res.reason,
                category: 'collectible',
              }
            );
          })
          .catch(() => {});
      },
      onMysteryBoxActivated: () => {
        audioEngine.playDiamondWin();
        setMysteryModal({ open: true, fromBox: true });
      },
      onEnvironmentChange: (period, nextW) => {
        setEnvPeriod(period);
        setWeather(nextW);
      },
      onCollisionHurt: (damage) => {
        void authFetch<{ health: number }>('/api/economy/health-update', { delta: -damage })
          .then((res) => {
            setAccount((prev) => (prev ? { ...prev, health: res.health } : prev));
            showToast(`Bump! -${damage} HP. Slow down or heal at Hospital!`);
          })
          .catch(() => {});
      },
      onPetClicked: (isOwned, species, petLabel) => {
        audioEngine.playChime();
        if (isOwned) {
          showToast(`${petLabel || species} is happy you petted them!`);
        } else {
          showToast(`You greeted the wild ${petLabel || species}!`);
        }
      },
    });

    engineRef.current = engine;
    engine.setGraphicsQuality(prefs.graphicsQuality);
    engine.setCameraMotionEnabled(prefs.cameraMotion);
    setEnvPeriod(engine.getEnvironmentState().period);
    addedDynamicLocIdsRef.current.clear();
    for (const loc of customLocationsRef.current) {
      engine.addDynamicLocation(loc);
      addedDynamicLocIdsRef.current.add(loc.id);
    }
    const startLoc = pendingTravelLocRef.current;
    if (startLoc) {
      if (!addedDynamicLocIdsRef.current.has(startLoc.id)) {
        engine.addDynamicLocation(startLoc);
        addedDynamicLocIdsRef.current.add(startLoc.id);
      }
      engine.teleportTo(startLoc.x, startLoc.z);
      setCurrentLocationName(startLoc.name);
      const startDist = KERALA_DISTRICTS.find((d) => d.id === startLoc.districtId);
      if (startDist) setCurrentDistrict(startDist);
      setArrivedBanner({
        name: startLoc.name,
        district: startDist?.name || startLoc.districtId,
        category: startLoc.activityLabel || startLoc.category.replace('_', ' '),
      });
      window.setTimeout(() => {
        setArrivedBanner((curr) => (curr?.name === startLoc.name ? null : curr));
      }, 4800);
      handleSelectPendingLocation(null);
    } else if (pendingTravelDistrict) {
      engine.teleportTo(pendingTravelDistrict.x, pendingTravelDistrict.z);
      setCurrentLocationName(
        getNearestLocation(pendingTravelDistrict.x, pendingTravelDistrict.z, customLocationsRef.current).name
      );
      setPendingTravelDistrict(null);
    } else {
      const sx = profile.lastX || -22;
      const sz = profile.lastZ || 8;
      engine.teleportTo(sx, sz);
      setCurrentLocationName(
        profile.locationName || getNearestLocation(sx, sz, customLocationsRef.current).name
      );
    }
    if (profile.activeVehicle) {
      engine.setVehicle(profile.activeVehicle, account.vehicleColors?.[profile.activeVehicle]);
    }
    if (profile.activePet) {
      const petObj = account.pets.find((p) => p.id === profile.activePet);
      if (petObj) {
        engine.setPet(petObj.species, petObj.color, petObj.name);
        engine.setPetFollowMode(petFollowMode);
      }
    }
    if (waypointRef.current) {
      engine.setWaypoint(waypointRef.current.x, waypointRef.current.z);
    }
    if (pendingFriendHomeRef.current) {
      engine.visitFriendHome(pendingFriendHomeRef.current.name, pendingFriendHomeRef.current.design);
      pendingFriendHomeRef.current = null;
    }

    const voiceMgr = new NearbyVoiceManager(
      profile.uid,
      (toUid, signal) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'rtc:signal', toUid, signal }));
        }
      },
      (active, peerCount) => {
        setVoiceActive(active);
        setVoicePeerCount(peerCount);
      }
    );
    voiceMgr.setMutedUids(account.mutedUids);
    voiceRef.current = voiceMgr;

    // Connect authenticated WebSocket multiplayer
    let cancelled = false;
    const connectWs = async () => {
      const user = auth.currentUser;
      if (!user) return;
      const token = await user.getIdToken();
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        const prof = profileRef.current;
        const acc = accountRef.current;
        if (!prof || !acc) return;
        const activePet = acc.pets.find((pt) => pt.id === prof.activePet);
        const loc = getNearestLocation(prof.lastX || -22, prof.lastZ || 8, customLocationsRef.current);
        ws.send(
          JSON.stringify({
            type: 'auth',
            token,
            username: prof.username,
            x: prof.lastX,
            y: prof.lastY,
            z: prof.lastZ,
            ry: Math.PI,
            anim: 'idle',
            district: prof.district,
            locationId: prof.locationId || loc.id,
            locationName: prof.locationName || loc.name,
            avatar: prof.avatar,
            activeVehicle: prof.activeVehicle,
            vehicleColor: prof.activeVehicle ? acc.vehicleColors?.[prof.activeVehicle] : undefined,
            passengerOfUid: passengerOfRef.current ?? undefined,
            activePet: activePet?.species,
            activePetName: activePet?.name,
            activePetColor: activePet?.color,
            activePetAnim: 'idle',
            allowInteractions: acc.privacy.allowInteractions,
            shareLocation: acc.privacy.shareLocation,
            showNearby: acc.privacy.showNearby !== false,
            blockedUids: acc.blockedUids,
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data as string);
          if (msg.type === 'world:snapshot') {
            const list = (msg.players || []) as RemotePlayerState[];
            setRemotePlayers(list);
            engine.syncRemoteSnapshot(list);
          } else if (msg.type === 'player:joined') {
            const pl = msg.player as RemotePlayerState;
            setRemotePlayers((prev) => (prev.some((x) => x.uid === pl.uid) ? prev : [...prev, pl]));
            engine.upsertRemotePlayer(pl);
          } else if (msg.type === 'player:left') {
            setRemotePlayers((prev) => prev.filter((x) => x.uid !== msg.uid));
            engine.removeRemotePlayer(msg.uid);
            if (passengerOfRef.current === msg.uid) {
              engine.setPassengerOf(null);
              setPassengerOfUid(null);
            }
          } else if (msg.type === 'player:moved') {
            const pl = msg as RemotePlayerState;
            setRemotePlayers((prev) => {
              const exists = prev.some((x) => x.uid === pl.uid);
              return exists ? prev.map((x) => (x.uid === pl.uid ? { ...x, ...pl } : x)) : [...prev, pl];
            });
            engine.upsertRemotePlayer(pl);
          } else if (msg.type === 'player:emote') {
            setRemotePlayers((prev) =>
              prev.map((x) => (x.uid === msg.uid ? { ...x, anim: msg.anim } : x))
            );
          } else if (msg.type === 'chat:message') {
            const chatMsg = msg as ChatMessagePayload;
            setMessages((prev) => [...prev.slice(-99), chatMsg]);
            engine.setRemoteChatBubble(chatMsg.senderUid, chatMsg.text);
          } else if (msg.type === 'chat:error') {
            setChatError(msg.error);
            showToast(msg.error);
          } else if (msg.type === 'rtc:signal' && msg.fromUid && msg.signal) {
            void voiceRef.current?.handleSignal(
              String(msg.fromUid),
              msg.signal as VoiceSignalPayload,
              accountRef.current?.blockedUids || []
            );
          } else if (msg.type === 'gift:received') {
            audioEngine.playChime();
            showToast(`${msg.fromName} sent you a gift: ${msg.itemName}!`);
            if (msg.itemId) {
              void authFetch<{ health: number; consumables: Record<string, number> }>(
                '/api/economy/health-update',
                { delta: msg.healthBoost || 10 }
              )
                .then((res) => {
                  setAccount((prev) => (prev ? { ...prev, health: res.health } : prev));
                })
                .catch(() => {});
            }
          } else if (msg.type === 'interact:request') {
            setInteractionPrompt({
              id: msg.id,
              fromUid: msg.fromUid,
              fromName: msg.fromName,
              type: msg.interactType,
              locationId: msg.locationId,
              locationName: msg.locationName,
              x: msg.x,
              z: msg.z,
            });
          } else if (msg.type === 'interact:result') {
            if (msg.accepted) {
              if (msg.interactType === 'ride_invite') {
                const remoteDriver = remotePlayersRef.current.find((r) => r.uid === msg.fromUid);
                if (remoteDriver?.activeVehicle && !profileRef.current?.activeVehicle) {
                  engine.setPassengerOf(msg.fromUid);
                  setPassengerOfUid(msg.fromUid);
                  showToast(`Boarded ${msg.fromName}'s vehicle! Press F anytime to exit.`);
                } else {
                  audioEngine.playChime();
                  showToast(`${msg.fromName} joined your ride!`);
                }
              } else {
                const anim: AnimationState =
                  msg.interactType === 'hug'
                    ? 'hug'
                    : msg.interactType === 'kiss'
                    ? 'kiss'
                    : msg.interactType === 'dance'
                    ? 'dance'
                    : 'celebrate';
                engine.playEmote(anim, 3500);
                audioEngine.playChime();
                const label =
                  msg.interactType === 'travel_invite'
                    ? 'travel invite'
                    : msg.interactType.replace('_', ' ');
                showToast(`${msg.fromName} accepted your ${label}!`);
              }
            } else {
              showToast(`${msg.fromName} declined the interaction.`);
            }
          }
        } catch {
          // ignore malformed WS frame
        }
      };
    };

    void connectWs();

    // Save last location periodically
    const posSaveTimer = window.setInterval(() => {
      const p = profileRef.current;
      if (!p || !engineRef.current) return;
      const pos = engineRef.current.getPosition();
      const nearestLoc = getNearestLocation(pos.x, pos.z, customLocationsRef.current);
      void updateDoc(doc(db, 'players', p.uid), {
        lastX: Number(pos.x.toFixed(2)),
        lastY: Number(pos.y.toFixed(2)),
        lastZ: Number(pos.z.toFixed(2)),
        locationId: nearestLoc.id,
        locationName: nearestLoc.name,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }, 15000);

    // Track real world playtime & district visits on leaderboard ledger
    const heartbeatTimer = window.setInterval(() => {
      const p = profileRef.current;
      if (!p) return;
      void authFetch('/api/economy/heartbeat', {
        deltaSeconds: 30,
        district: currentDistrictRef.current.id,
        username: p.username,
      }).catch(() => {});
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(posSaveTimer);
      window.clearInterval(heartbeatTimer);
      voiceMgr.dispose();
      voiceRef.current = null;
      setVoiceActive(false);
      setVoicePeerCount(0);
      setPassengerOfUid(null);
      wsRef.current?.close();
      wsRef.current = null;
      addedDynamicLocIdsRef.current.clear();
      engine.dispose();
      engineRef.current = null;
    };
  }, [Boolean(profile && account), needsInitialCreator, viewMode]);

  useEffect(() => {
    if (account?.mutedUids) {
      voiceRef.current?.setMutedUids(account.mutedUids);
    }
  }, [account?.mutedUids]);

  // Dynamically inject newly loaded community/saved real locations into active 3D world
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || viewMode !== 'world') return;
    for (const loc of customLocations) {
      if (!addedDynamicLocIdsRef.current.has(loc.id)) {
        engine.addDynamicLocation(loc);
        addedDynamicLocIdsRef.current.add(loc.id);
      }
    }
  }, [customLocations, viewMode]);

  const handleSaveRealLocation = useCallback(
    async (loc: MapLocation) => {
      const prof = profileRef.current;
      if (!prof) return;
      const safeId = loc.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      if (!safeId) return;

      const docPayload: Record<string, unknown> = {
        id: safeId,
        name: loc.name.trim().slice(0, 80),
        districtId: loc.districtId.slice(0, 32),
        category: loc.category.slice(0, 32),
        description: loc.description.trim().slice(0, 220),
        lat: loc.lat,
        lng: loc.lng,
        x: loc.x,
        z: loc.z,
        mapX: loc.mapX,
        mapY: loc.mapY,
        addedByUid: prof.uid,
        createdAt: serverTimestamp(),
      };
      if (loc.osmId) {
        docPayload.osmId = String(loc.osmId).slice(0, 64);
      }

      try {
        await setDoc(doc(db, 'realLocations', safeId), docPayload);
        if (engineRef.current && !addedDynamicLocIdsRef.current.has(safeId)) {
          engineRef.current.addDynamicLocation({ ...loc, id: safeId, addedByUid: prof.uid });
          addedDynamicLocIdsRef.current.add(safeId);
        }
        audioEngine.playChime();
        showToast(`Saved "${loc.name}" to the shared Kerala World Map!`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save location right now.');
      }
    },
    [showToast]
  );

  const triggerNearbyInteraction = useCallback(
    (item: NearbyInteractable) => {
      audioEngine.unlock();
      if (item.kind === 'world_coin') {
        return;
      } else if (item.kind === 'mystery_box') {
        engineRef.current?.openMysteryBox(item.id);
      } else if (item.kind === 'tea_shop' || item.kind === 'restaurant') {
        setFacilityModal('tea_shop');
      } else if (item.kind === 'supermarket') {
        setFacilityModal('supermarket');
      } else if (item.kind === 'car_showroom') {
        setFacilityModal('car_showroom');
      } else if (item.kind === 'bike_showroom') {
        setFacilityModal('bike_showroom');
      } else if (item.kind === 'hospital') {
        setFacilityModal('hospital');
      } else if (item.kind === 'gym_normal') {
        setFacilityModal('gym_normal');
      } else if (item.kind === 'gym_luxury') {
        setFacilityModal('gym_luxury');
      } else if (item.kind === 'masjid') {
        setFacilityModal('masjid');
      } else if (item.kind === 'luxury_home') {
        setFacilityModal('luxury_home');
      } else if (item.kind === 'adventure_park') {
        setFacilityModal('adventure_park');
      } else if (item.kind === 'shop') {
        setActiveModal('shop');
      } else if (item.kind === 'lodge') {
        engineRef.current?.playEmote('sit', 4000);
        audioEngine.playChime();
        showToast(`Resting & soaking in the view at ${item.label}`);
      } else if (item.kind === 'party') {
        setFacilityModal('party');
      } else if (item.kind === 'beach') {
        audioEngine.playSplash();
        engineRef.current?.playEmote('swim', 4200);
        showToast(`Enjoying the coastal breeze & waves at ${item.label}!`);
      } else if (item.kind === 'hill_station' || item.kind === 'tea_estate') {
        engineRef.current?.playEmote('selfie', 4200);
        audioEngine.playChime();
        showToast(`Admiring the misty peaks & tea gardens at ${item.label}!`);
      } else if (item.kind === 'waterfall' || item.kind === 'dam') {
        audioEngine.playSplash();
        engineRef.current?.playEmote('selfie', 4200);
        showToast(`Feeling the refreshing mist at ${item.label}!`);
      } else if (item.kind === 'fort' || item.kind === 'temple_palace' || item.kind === 'city_street') {
        engineRef.current?.playEmote('selfie', 4200);
        audioEngine.playChime();
        showToast(`Exploring historic ${item.label}!`);
      } else if (item.kind === 'wildlife') {
        engineRef.current?.playEmote('wave', 4000);
        audioEngine.playChime();
        showToast(`Spotted forest wildlife around ${item.label}!`);
      } else if (item.kind === 'backwater') {
        setActiveMiniGame('boat_race');
      } else if (item.kind === 'attraction') {
        engineRef.current?.playEmote('selfie', 4200);
        audioEngine.playChime();
        showToast(`Sightseeing at ${item.label}!`);
      } else if (item.kind === 'pool') {
        audioEngine.playSplash();
        engineRef.current?.playEmote('swim', 4200);
        showToast('Splashed into the pool!');
      } else if (item.kind === 'park') {
        setFacilityModal('park');
      } else if (item.kind === 'station') {
        setActiveModal('map');
      } else if (item.kind === 'home') {
        setActiveModal('home');
      } else if (item.kind === 'friend_home') {
        engineRef.current?.playEmote('wave', 3600);
        audioEngine.playChime();
        showToast(`Hanging out at ${item.label}!`);
      } else if (item.kind === 'minigame') {
        setActiveMiniGame('boat_race');
      }
    },
    [showToast]
  );

  const handleVisitFriendHome = useCallback(
    async (friendUid: string, friendName: string) => {
      setActiveModal(null);
      let design: HomeDesign = { ...DEFAULT_HOME };
      try {
        const snap = await getDoc(doc(db, 'players', friendUid));
        if (snap.exists()) {
          const data = snap.data() as Partial<PlayerPublicProfile>;
          if (data.homeDesign) {
            design = { ...DEFAULT_HOME, ...data.homeDesign };
          }
        }
      } catch {
        // Use default home layout if profile read is restricted
      }
      if (viewMode === 'world' && engineRef.current) {
        engineRef.current.visitFriendHome(friendName, design);
        showToast(`Visiting ${friendName}'s Kerala Home!`);
      } else {
        pendingFriendHomeRef.current = { name: friendName, design };
        setViewMode('world');
        showToast(`Traveling to ${friendName}'s Kerala Home...`);
      }
    },
    [viewMode, showToast]
  );

  const handleToggleVoice = useCallback(async () => {
    const vm = voiceRef.current;
    if (!vm) return;
    setVoiceError(null);
    if (vm.isEnabled()) {
      vm.disable();
      showToast('Nearby voice chat turned off.');
      return;
    }
    const res = await vm.enable();
    if (!res.ok) {
      setVoiceError(res.error || 'Could not start microphone.');
      showToast(res.error || 'Could not start microphone.');
      return;
    }
    if (engineRef.current && accountRef.current) {
      const pos = engineRef.current.getPosition();
      vm.syncNearbyPeers(pos.x, pos.z, remotePlayersRef.current, accountRef.current.blockedUids);
    }
    showToast('Nearby voice chat enabled! Hearing players within 55m.');
  }, [showToast]);

  const handleSetWaypoint = useCallback(
    (loc: MapLocation) => {
      setWaypoint({ x: loc.x, z: loc.z, name: loc.name });
      engineRef.current?.setWaypoint(loc.x, loc.z);
      audioEngine.playChime();
      showToast(`3D Waypoint set to ${loc.name}!`);
    },
    [showToast]
  );

  // Keyboard shortcuts ('E' interact, 'F' mount/dismount or exit ride, 'T'/'Enter' chat, 'H' hide HUD)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyH') setHudHidden((v) => !v);
      if (e.code === 'KeyE' && nearbyItem) {
        triggerNearbyInteraction(nearbyItem);
      }
      if (e.code === 'KeyF' && viewMode === 'world' && !activeModal && !facilityModal && !activeMiniGame) {
        if (passengerOfRef.current) {
          engineRef.current?.setPassengerOf(null);
          setPassengerOfUid(null);
          showToast('Stepped out of ride.');
        } else {
          const prof = profileRef.current;
          const acc = accountRef.current;
          if (!prof || !acc) return;
          if (prof.activeVehicle) {
            lastVehicleRef.current = prof.activeVehicle;
            engineRef.current?.setVehicle(undefined);
            const nextProf = { ...prof };
            delete nextProf.activeVehicle;
            void persistProfile(nextProf);
            showToast('Parked vehicle.');
          } else {
            const candidate = acc.inventory.includes(lastVehicleRef.current)
              ? lastVehicleRef.current
              : 'veh_free_bike';
            const color = acc.vehicleColors?.[candidate];
            engineRef.current?.setVehicle(candidate, color);
            void persistProfile({ ...prof, activeVehicle: candidate });
            showToast('Mounted vehicle! Press F again to park.');
          }
        }
      }
      if (
        (e.code === 'KeyT' || e.code === 'Enter') &&
        viewMode === 'world' &&
        !activeModal &&
        !facilityModal &&
        !activeMiniGame &&
        !mysteryModal.open &&
        !photoMode
      ) {
        e.preventDefault();
        setChatOpen(true);
        setChatFocusTick((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nearbyItem, triggerNearbyInteraction, viewMode, activeModal, facilityModal, activeMiniGame, mysteryModal.open, photoMode, persistProfile, showToast]);

  const canClaimDaily = useMemo(() => {
    if (!account) return false;
    const today = new Date().toISOString().slice(0, 10);
    return account.lastDailyClaim !== today;
  }, [account]);

  // Handlers
  const handleBuyItem = async (itemId: string, vehicleColor?: string) => {
    const res = await authFetch<{
      itemId: string;
      itemName: string;
      category: string;
      price: number;
      currency?: 'coins' | 'diamonds';
      coins: number;
      diamonds: number;
      health: number;
      spinTokens: number;
      xp: number;
      level: number;
      inventory: string[];
      gymMemberships: string[];
      consumables: Record<string, number>;
      ownedLuxuryHome: boolean;
      vehicleColors: Record<string, string>;
    }>('/api/economy/purchase', { itemId, ...(vehicleColor ? { vehicleColor } : {}) });

    audioEngine.playCoin();

    let nextPets = account?.pets || [];
    let nextActivePet = profile?.activePet;
    if (res.category === 'pet' && account && profile) {
      const shopDef = SHOP_ITEMS.find((i) => i.id === itemId);
      const species = (shopDef?.value as PetInstance['species']) || 'dog';
      const newPet: PetInstance = {
        id: `pet_${Date.now()}`,
        species,
        name: res.itemName,
        color: shopDef?.previewColor || '#EA580C',
        accessory: 'collar',
        hunger: 100,
        happiness: 100,
        level: 1,
      };
      nextPets = [...nextPets, newPet];
      nextActivePet = newPet.id;
      engineRef.current?.setPet(newPet.species, newPet.color, newPet.name);
    }

    if (res.category === 'tea') {
      engineRef.current?.playEmote('tea', 3500);
      bumpQuestProgress('tea', undefined, 1);
    } else if (res.category === 'supermarket') {
      engineRef.current?.playEmote('eat', 2600);
    }

    let nextHomeDesign = profile?.homeDesign;
    if (itemId === 'home_luxury_5star' && nextHomeDesign) {
      nextHomeDesign = { ...nextHomeDesign, type: 'luxury_5star' };
      engineRef.current?.updateHome(nextHomeDesign);
    }

    if (account && profile) {
      const updatedAcc: PlayerAccountData = {
        ...account,
        coins: res.coins,
        diamonds: res.diamonds,
        health: res.health,
        spinTokens: res.spinTokens,
        xp: res.xp,
        level: res.level,
        inventory: res.inventory,
        gymMemberships: res.gymMemberships,
        consumables: res.consumables,
        ownedLuxuryHome: res.ownedLuxuryHome,
        vehicleColors: res.vehicleColors,
        pets: nextPets,
      };
      const updatedProf: PlayerPublicProfile = {
        ...profile,
        xp: res.xp,
        level: res.level,
        ...(nextHomeDesign ? { homeDesign: nextHomeDesign } : {}),
        ...(nextActivePet ? { activePet: nextActivePet } : {}),
      };
      await persistAccount(updatedAcc);
      await persistProfile(updatedProf);
      await recordTransaction(
        account.uid,
        'spend',
        res.price,
        `${res.itemName}${res.currency === 'diamonds' ? ' (Diamonds)' : ''}`,
        res.category,
        res.coins
      );
    }
    showToast(`Purchased ${res.itemName}!`);
  };

  const handleUseConsumable = async (itemId: string) => {
    const def = SHOP_ITEMS.find((s) => s.id === itemId);
    const res = await authFetch<{ health: number; consumables: Record<string, number> }>(
      '/api/economy/health-update',
      { consumeItemId: itemId }
    );
    audioEngine.playChime();
    engineRef.current?.playEmote('eat', 2500);
    if (account) {
      await persistAccount({ ...account, health: res.health, consumables: res.consumables });
    }
    showToast(`Used ${def?.name || 'item'}! Health: ${res.health}/100`);
  };

  const handleSetVehicleColor = async (vehicleId: string, color: string) => {
    const res = await authFetch<{ vehicleColors: Record<string, string> }>(
      '/api/economy/vehicle-color',
      { vehicleId, color }
    );
    if (profile?.activeVehicle === vehicleId) {
      engineRef.current?.setVehicleColor(color);
    }
    if (account) {
      await persistAccount({ ...account, vehicleColors: res.vehicleColors });
    }
  };

  const handleGiftFriend = async (targetUid: string, itemId: string) => {
    const res = await authFetch<{
      itemId: string;
      itemName: string;
      price: number;
      coins: number;
      diamonds: number;
      xp: number;
      level: number;
    }>('/api/economy/gift', { targetUid, itemId });
    audioEngine.playChime();
    await applyServerWalletUpdate(
      { coins: res.coins, diamonds: res.diamonds, xp: res.xp, level: res.level },
      { type: 'spend', amount: res.price, reason: `Gifted ${res.itemName}`, category: 'gift' }
    );
  };

  const handleHeal = async () => {
    const res = await authFetch<{ health: number; xp: number; level: number }>('/api/economy/heal', {});
    audioEngine.playChime();
    if (account && profile) {
      await persistAccount({ ...account, health: res.health, xp: res.xp, level: res.level });
      await persistProfile({ ...profile, xp: res.xp, level: res.level });
    }
  };

  const handleWorkout = async (isLuxury: boolean) => {
    engineRef.current?.playEmote('workout', 4200);
    const res = await authFetch<{
      coinsGained: number;
      xpGained: number;
      reason: string;
      coins: number;
      xp: number;
      level: number;
    }>('/api/economy/reward', { action: 'workout_complete', score: isLuxury ? 45 : 25 });
    audioEngine.playChime();
    await applyServerWalletUpdate(
      { coins: res.coins, xp: res.xp, level: res.level },
      { type: 'earn', amount: res.coinsGained, reason: res.reason, category: 'gym' }
    );
    showToast(`Workout complete! +${res.coinsGained} Coins & +${res.xpGained} XP`);
  };

  const handleInvitePlay = (
    targetUid: string,
    kind: 'play_invite' | 'party_invite' | 'home_invite',
    placeName?: string
  ) => {
    const loc = getNearestLocation(playerCoords.x, playerCoords.z, customLocationsRef.current);
    const targetX = kind === 'party_invite' ? 14 : kind === 'home_invite' ? -8 : playerCoords.x;
    const targetZ = kind === 'party_invite' ? 30 : kind === 'home_invite' ? 26 : playerCoords.z;
    const label =
      placeName ||
      (kind === 'party_invite'
        ? 'MY KERALA Party Place'
        : kind === 'home_invite'
        ? '5-Star Luxury Kerala Villa'
        : loc.name);
    wsRef.current?.send(
      JSON.stringify({
        type: 'interact:request',
        targetUid,
        interactType: kind,
        locationId: loc.id,
        locationName: label,
        x: targetX,
        z: targetZ,
      })
    );
  };

  const handleCycleTimeOfDay = () => {
    const order: TimeOfDayPeriod[] = ['morning', 'afternoon', 'sunset', 'night'];
    const next = order[(order.indexOf(envPeriod) + 1) % order.length];
    const presetMap: Record<TimeOfDayPeriod, number> = {
      morning: 0.27,
      afternoon: 0.5,
      sunset: 0.74,
      night: 0.94,
    };
    setEnvPeriod(next);
    engineRef.current?.setTimeOfDay(presetMap[next], false);
    showToast(`Time of day: ${next.charAt(0).toUpperCase() + next.slice(1)}`);
  };

  const handleAdoptAndSpawnAnimal = async (
    species: AnimalSpecies,
    customName: string,
    color: string
  ) => {
    const entry = ANIMAL_SHOWROOM_CATALOG.find((a) => a.species === species);
    if (!entry || !account || !profile) return;
    const res = await authFetch<{
      itemId: string;
      itemName: string;
      category: string;
      price: number;
      coins: number;
      xp: number;
      level: number;
      inventory: string[];
    }>('/api/economy/purchase', { itemId: entry.shopItemId });

    audioEngine.playChime();
    const newPet: PetInstance = {
      id: `pet_${Date.now()}`,
      species,
      name: customName.slice(0, 20) || entry.label.split(' ')[0],
      color,
      accessory: 'collar',
      hunger: 100,
      happiness: 100,
      level: 1,
    };
    const updatedAcc: PlayerAccountData = {
      ...account,
      coins: res.coins,
      xp: res.xp,
      level: res.level,
      inventory: res.inventory,
      pets: [...account.pets, newPet],
    };
    const updatedProf: PlayerPublicProfile = {
      ...profile,
      xp: res.xp,
      level: res.level,
      activePet: newPet.id,
    };
    await persistAccount(updatedAcc);
    await persistProfile(updatedProf);
    await recordTransaction(account.uid, 'spend', res.price, `${newPet.name} (${species})`, 'pet', res.coins);
    engineRef.current?.setPet(newPet.species, newPet.color, newPet.name);
    showToast(`Adopted & spawned ${newPet.name}!`);
  };

  const handleRenamePet = (petId: string, newName: string) => {
    if (!account || !profile) return;
    const clean = newName.trim().slice(0, 20);
    if (!clean) return;
    const nextPets = account.pets.map((p) => (p.id === petId ? { ...p, name: clean } : p));
    void persistAccount({ ...account, pets: nextPets });
    const target = nextPets.find((p) => p.id === petId);
    if (target && profile.activePet === petId) {
      engineRef.current?.setPet(target.species, target.color, target.name);
    }
    showToast(`Renamed companion to ${clean}!`);
  };

  const handleCarePet = (petId: string, action: 'feed' | 'pet' | 'play') => {
    if (!account) return;
    const nextPets = account.pets.map((p) =>
      p.id !== petId
        ? p
        : {
            ...p,
            hunger: action === 'feed' ? 100 : Math.max(20, p.hunger - 4),
            happiness: Math.min(100, p.happiness + (action === 'play' ? 18 : 12)),
          }
    );
    void persistAccount({ ...account, pets: nextPets });
    engineRef.current?.triggerPetInteract(3000);
    audioEngine.playChime();
    showToast(`Your companion loved the ${action}!`);
  };

  const handleEquipClothing = (item: ShopItem) => {
    if (!profile) return;
    const nextAvatar: AvatarConfig = { ...profile.avatar };
    if (item.category === 'clothing') {
      if (item.id.startsWith('dress_')) {
        nextAvatar.dress = item.id;
      } else {
        nextAvatar.shirt = item.id;
        delete nextAvatar.dress;
      }
    } else if (item.category === 'hair') {
      nextAvatar.hairStyle = item.value as AvatarConfig['hairStyle'];
    } else if (item.category === 'accessory') {
      if (item.id.startsWith('hat_')) nextAvatar.hat = item.id;
      else if (item.id.startsWith('glasses_')) nextAvatar.glasses = item.id;
      else if (item.id.startsWith('bag_')) nextAvatar.bag = item.id;
      else nextAvatar.accessory = item.id;
    }
    engineRef.current?.updateAvatar(nextAvatar);
    void persistProfile({ ...profile, avatar: nextAvatar });
    showToast(`Equipped ${item.name}`);
  };

  const handleTriggerEmote = (anim: AnimationState) => {
    audioEngine.unlock();
    engineRef.current?.playEmote(anim, 3600);
    wsRef.current?.send(JSON.stringify({ type: 'emote', anim }));
  };

  const handleInteractButton = () => {
    if (!nearbyItem) return;
    triggerNearbyInteraction(nearbyItem);
  };

  // Auth / Loading Screens
  if (!authReady) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0B3B49] via-[#0F5257] to-[#064E3B] text-white flex flex-col items-center justify-center gap-3">
        <LittleKeralaLogo variant="hero" />
        <div className="text-sm font-medium text-amber-100">Connecting to MY KERALA...</div>
      </div>
    );
  }

  if (!authUser || !authUser.emailVerified) {
    return (
      <AuthGate
        currentUser={authUser}
        pendingLocation={pendingTravelLocation}
        onSelectPendingLocation={handleSelectPendingLocation}
        onVerifiedUser={(u) => {
          setAuthUser(u);
          void loadPlayerSession(u);
        }}
      />
    );
  }

  if (!profile || !account) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0B3B49] via-[#0F5257] to-[#064E3B] text-white flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <LittleKeralaLogo variant="hero" className="justify-center" />
          <Compass className="w-7 h-7 text-amber-300 mx-auto animate-spin" />
          <div className="text-base font-semibold">Entering MY KERALA Multiplayer World...</div>
        </div>
      </div>
    );
  }

  if (needsInitialCreator) {
    return (
      <CharacterCreator
        isInitialSetup
        username={profile.username}
        avatar={profile.avatar}
        inventory={account.inventory}
        savedOutfits={account.savedOutfits}
        initialDistrictId={pendingTravelLocation?.districtId || profile.district}
        onSave={async (newName, newAvatar, newOutfits, selectedDistrict) => {
          const nextProf = {
            ...profile,
            username: newName,
            avatar: newAvatar,
            ...(selectedDistrict && !pendingTravelLocation
              ? {
                  district: selectedDistrict.id,
                  lastX: selectedDistrict.x,
                  lastZ: selectedDistrict.z,
                }
              : {}),
          };
          const nextAcc = { ...account, savedOutfits: newOutfits };
          await persistProfile(nextProf);
          await persistAccount(nextAcc);
          if (selectedDistrict && !pendingTravelLocation) {
            setPendingTravelDistrict(selectedDistrict);
          }
          setViewMode('world');
          setNeedsInitialCreator(false);
          audioEngine.unlock();
          audioEngine.playChime();
          showToast(
            selectedDistrict && !pendingTravelLocation
              ? `Welcome to ${selectedDistrict.name}, ${newName}!`
              : `Welcome to MY KERALA, ${newName}!`
          );
        }}
      />
    );
  }

  if (viewMode === 'dashboard') {
    return (
      <>
        <Kerala3DDashboard
          initialSection={dashboardSection}
          profile={profile}
          account={account}
          friendships={friendships}
          onlinePlayers={remotePlayers}
          onEnterWorld={(district) => {
            audioEngine.unlock();
            if (district) setPendingTravelDistrict(district);
            setViewMode('world');
          }}
          onOpenFullMap={() => setActiveModal('map')}
          onOpenCharacterShowroom={() => setActiveModal('character')}
          onOpenProfile={() => setActiveModal('profile')}
          onOpenSettings={() => setActiveModal('settings')}
          onSaveAvatar={async (newName, newAvatar, newOutfits) => {
            await persistProfile({ ...profile, username: newName, avatar: newAvatar });
            await persistAccount({ ...account, savedOutfits: newOutfits });
          }}
          onBuyItem={handleBuyItem}
          onAdoptAndSpawnAnimal={handleAdoptAndSpawnAnimal}
          onSelectPet={(petId) => {
            const nextProf = { ...profile };
            if (petId) nextProf.activePet = petId;
            else delete nextProf.activePet;
            void persistProfile(nextProf);
          }}
          onRenamePet={handleRenamePet}
          onCarePet={handleCarePet}
          onTogglePetFollow={(follow) => {
            setPetFollowMode(follow);
            engineRef.current?.setPetFollowMode(follow);
          }}
          petFollowMode={petFollowMode}
          onPhotoWithPet={() => {
            setViewMode('world');
            setPhotoMode(true);
            setSelfieMode(true);
            window.setTimeout(() => {
              engineRef.current?.setPhotoMode(true, true, true);
            }, 400);
          }}
          onEquipClothing={handleEquipClothing}
          onSelectVehicle={(vehId) => {
            const nextProf = { ...profile };
            if (vehId) nextProf.activeVehicle = vehId;
            else delete nextProf.activeVehicle;
            void persistProfile(nextProf);
          }}
          onSearchPlayers={async (q) => {
            const clean = q.trim().toLowerCase();
            if (!clean) return [];
            const snap = await getDocs(
              query(
                collection(db, 'playerDirectory'),
                where('usernameLower', '>=', clean),
                where('usernameLower', '<=', clean + '\uf8ff'),
                limit(12)
              )
            );
            return snap.docs.map(
              (d) => d.data() as { uid: string; username: string; title: string; level: number }
            );
          }}
          onSendFriendRequest={async (targetUid) => {
            const pairId = [profile.uid, targetUid].sort().join('_');
            await setDoc(doc(db, 'friendships', pairId), {
              userA: [profile.uid, targetUid].sort()[0],
              userB: [profile.uid, targetUid].sort()[1],
              requesterId: profile.uid,
              status: 'pending',
              favoriteBy: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }}
          onRespondFriendRequest={async (friendshipId, accept) => {
            await updateDoc(doc(db, 'friendships', friendshipId), {
              status: accept ? 'accepted' : 'declined',
              updatedAt: serverTimestamp(),
            });
          }}
          onJoinFriend={(uid) => {
            const online = remotePlayers.find((r) => r.uid === uid);
            if (online) {
              const d = KERALA_DISTRICTS.find((x) => x.id === online.district) || null;
              if (d) setPendingTravelDistrict(d);
              setViewMode('world');
              window.setTimeout(() => engineRef.current?.teleportTo(online.x + 2, online.z + 2), 350);
            }
          }}
          onStartDm={(uid, username) => {
            setDmTarget({ uid, username });
            setViewMode('world');
            setChatOpen(true);
          }}
        />
        {activeModal === 'map' && (
          <WorldMapModal
            currentDistrict={currentDistrict}
            playerPos={playerCoords}
            friendsSharingLocation={friendsSharingLocation}
            onlinePlayers={remotePlayers}
            discoveredDistricts={discoveredDistricts}
            customLocations={customLocations}
            canSaveRealLocations
            onSaveRealLocation={handleSaveRealLocation}
            onTravelToLocation={handleTravelToLocation}
            onSetWaypoint={(loc) => {
              handleSetWaypoint(loc);
              setViewMode('world');
            }}
            onFastTravelDistrict={(d) => {
              setPendingTravelDistrict(d);
              setActiveModal(null);
              setViewMode('world');
            }}
            onJoinFriend={(f) => {
              setActiveModal(null);
              const d = KERALA_DISTRICTS.find((x) => x.id === f.district) || null;
              if (d) setPendingTravelDistrict(d);
              setViewMode('world');
              window.setTimeout(() => engineRef.current?.teleportTo(f.lastX + 2, f.lastZ + 2), 350);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}
        {activeModal === 'character' && (
          <CharacterCreator
            username={profile.username}
            avatar={profile.avatar}
            inventory={account.inventory}
            savedOutfits={account.savedOutfits}
            onSave={async (newName, newAvatar, newOutfits: OutfitPreset[]) => {
              await persistProfile({ ...profile, username: newName, avatar: newAvatar });
              await persistAccount({ ...account, savedOutfits: newOutfits });
              setActiveModal(null);
              showToast('Character updated!');
            }}
            onClose={() => setActiveModal(null)}
          />
        )}
        {activeModal === 'profile' && (
          <PlayerProfileModal
            profile={profile}
            account={account}
            discoveredDistricts={discoveredDistricts}
            friendCount={friendships.filter((f) => f.status === 'accepted').length}
            currentLocationName={currentLocationName}
            onOpenCharacter={() => setActiveModal('character')}
            onOpenHome={() => {
              setViewMode('world');
              setActiveModal('home');
            }}
            onOpenFriends={() => {
              setDashboardSection('friends');
              setActiveModal(null);
            }}
            onOpenSettings={() => setActiveModal('settings')}
            onClose={() => setActiveModal(null)}
          />
        )}
        {activeModal === 'settings' && (
          <SettingsModal
            email={account.email}
            privacy={account.privacy}
            weather={weather}
            muted={muted}
            volume={volume}
            theme={prefs.theme}
            graphicsQuality={prefs.graphicsQuality}
            cameraMotion={prefs.cameraMotion}
            onUpdatePrivacy={(nextPrivacy) => {
              void persistAccount({ ...account, privacy: nextPrivacy });
              void persistProfile({
                ...profile,
                shareLocation: nextPrivacy.shareLocation,
                allowInteractions: nextPrivacy.allowInteractions,
              });
            }}
            onChangeWeather={(w) => {
              setWeather(w);
              audioEngine.setWeather(w);
            }}
            onChangeTimePreset={() => {}}
            onToggleMute={() => {
              const next = !muted;
              setMuted(next);
              audioEngine.setMuted(next);
            }}
            onChangeVolume={(v) => {
              setVolume(v);
              audioEngine.setVolume(v);
            }}
            onChangeTheme={(t) => updatePreferences({ theme: t })}
            onChangeGraphicsQuality={(q) => updatePreferences({ graphicsQuality: q })}
            onChangeCameraMotion={(enabled) => updatePreferences({ cameraMotion: enabled })}
            onSignOut={() => {
              void updateDoc(doc(db, 'players', profile.uid), {
                online: false,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
              void signOut(auth);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}
      </>
    );
  }

  const activePetObj = account.pets.find((p) => p.id === profile.activePet);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#0F241D] select-none"
      onPointerDown={() => audioEngine.unlock()}
    >
      {/* 3D WebGL Viewport */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        style={{ filter: photoMode && photoFilter !== 'none' ? photoFilter : undefined }}
      />

      {/* Projected 3D Player & NPC Overhead Labels + Chat Bubbles */}
      {!photoHideUi && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
          {screenLabels.map((lbl) => (
            <div
              key={lbl.id}
              style={{
                left: `${lbl.x}px`,
                top: `${lbl.y}px`,
                transform: 'translate(-50%, -100%)',
              }}
              className="absolute flex flex-col items-center"
            >
              {lbl.chatBubble && (
                <div className="mb-1 max-w-[180px] rounded-lg bg-white text-stone-900 px-2.5 py-1 text-[11px] font-medium shadow-md border border-stone-200 break-words">
                  {lbl.chatBubble}
                </div>
              )}
              <div
                className={`px-2 py-0.5 rounded text-[11px] font-semibold shadow whitespace-nowrap ${
                  lbl.isNpc
                    ? 'bg-amber-900/85 text-amber-100 border border-amber-400/30'
                    : 'bg-stone-900/80 text-white border border-white/15'
                }`}
              >
                {lbl.label}
                {lbl.sublabel && (
                  <span className="ml-1.5 text-[10px] opacity-80">{lbl.sublabel}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Top HUD */}
      {!photoMode && !hudHidden && (
        <div className="pointer-events-none fixed top-3 inset-x-3 z-20 flex items-start justify-between gap-2">
          {/* Navbar Brand + Player Badge + Coins, Diamonds & Health Bar */}
          <div className="pointer-events-auto flex items-center gap-3 bg-stone-950/85 text-white border border-white/15 rounded-xl px-3.5 py-2 shadow-lg max-w-[68vw] overflow-x-auto">
            <div className="hidden md:block pr-2.5 border-r border-white/15 shrink-0">
              <LittleKeralaLogo variant="compact" />
            </div>
            <button
              onClick={() => setActiveModal('character')}
              className="w-9 h-9 rounded-lg bg-emerald-700 hover:bg-emerald-600 flex items-center justify-center font-bold text-sm shrink-0"
              title="Customize Character"
            >
              {profile.username.charAt(0).toUpperCase()}
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveModal('profile')}
                  className="truncate max-w-[110px] hover:text-amber-300 cursor-pointer text-left"
                  title="Open Player Profile"
                >
                  {profile.username}
                </button>
                <span className="text-emerald-300 font-mono-num">Lv {profile.level}</span>
                <span className="flex items-center gap-1 text-rose-300 font-mono-num">
                  <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                  <span className="w-12 h-1.5 bg-stone-800 rounded-full overflow-hidden inline-block align-middle">
                    <span
                      className={`block h-full ${(account.health ?? 100) < 45 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                      style={{ width: `${account.health ?? 100}%` }}
                    />
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-stone-300 whitespace-nowrap">
                <span className="text-amber-300 font-bold font-mono-num flex items-center gap-1">
                  <Coins className="w-3 h-3" /> {account.coins}
                </span>
                <span className="text-sky-300 font-bold font-mono-num flex items-center gap-0.5">
                  <Gem className="w-3 h-3" /> {account.diamonds ?? 0}
                </span>
                <span>·</span>
                <span className="truncate max-w-[130px] text-amber-200 font-semibold">
                  {currentLocationName || currentDistrict.name}
                </span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline text-emerald-200 font-mono-num">
                  {remotePlayers.length} online
                </span>
              </div>
            </div>
          </div>

          {/* Right Quick Status Controls */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleCycleTimeOfDay}
              className="px-2.5 py-2 bg-stone-950/85 hover:bg-stone-900 text-white border border-white/15 rounded-xl text-[11px] font-semibold flex items-center gap-1 shadow-lg capitalize"
              title="Cycle Day/Night & Weather"
            >
              {envPeriod === 'night' ? (
                <Moon className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span className="hidden sm:inline">
                {envPeriod} · {weather.replace(/_/g, ' ')}
              </span>
            </button>
            <button
              onClick={() => setMysteryModal({ open: true, fromBox: false })}
              className={`px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1 shadow-lg border ${
                (account.spinTokens ?? 0) > 0
                  ? 'bg-gradient-to-r from-amber-500 to-fuchsia-600 text-white border-amber-300 animate-pulse'
                  : 'bg-stone-950/85 text-amber-200 border-white/15 hover:bg-stone-900'
              }`}
              title="Reward Spin Wheel"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Spin</span>
              {(account.spinTokens ?? 0) > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-stone-950/60 text-[10px]">
                  {account.spinTokens}
                </span>
              )}
            </button>
            <button
              onClick={() => {
                setDashboardSection('home');
                setViewMode('dashboard');
              }}
              className="px-3 py-2 bg-emerald-800/90 hover:bg-emerald-700 text-white border border-emerald-400/40 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden md:inline">Main Lobby</span>
            </button>
            <button
              onClick={() => setActiveModal('map')}
              className="px-3 py-2 bg-stone-950/80 hover:bg-stone-900 text-white border border-white/15 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-lg"
            >
              <MapIcon className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Map</span>
            </button>
            <button
              onClick={() => void handleToggleVoice()}
              className={`p-2 rounded-xl border shadow-lg ${
                voiceActive
                  ? 'bg-emerald-700 hover:bg-emerald-600 text-white border-emerald-400/50'
                  : 'bg-stone-950/80 hover:bg-stone-900 text-white border-white/15'
              }`}
              title={voiceActive ? `Nearby Voice On (${voicePeerCount} peers)` : 'Enable Nearby Voice Chat'}
              aria-label={voiceActive ? 'Disable Voice Chat' : 'Enable Voice Chat'}
            >
              {voiceActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                const next = !muted;
                setMuted(next);
                audioEngine.unlock();
                audioEngine.setMuted(next);
              }}
              className="p-2 bg-stone-950/80 hover:bg-stone-900 text-white border border-white/15 rounded-xl shadow-lg"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setActiveModal('settings')}
              className="p-2 bg-stone-950/80 hover:bg-stone-900 text-white border border-white/15 rounded-xl shadow-lg"
              aria-label="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Active 3D Waypoint & Co-Ride Status Pills */}
      {!photoMode && !hudHidden && (waypoint || passengerOfUid) && (
        <div className="pointer-events-none fixed top-16 inset-x-3 z-20 flex flex-wrap items-center justify-center gap-2">
          {waypoint && (
            <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stone-950/90 text-amber-200 border border-amber-400/50 text-xs font-bold shadow-lg">
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                {Math.round(Math.hypot(waypoint.x - playerCoords.x, waypoint.z - playerCoords.z))}m → {waypoint.name}
              </span>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.clearWaypoint();
                  setWaypoint(null);
                }}
                className="p-0.5 rounded-full hover:bg-white/15 text-stone-300 hover:text-white cursor-pointer"
                aria-label="Clear waypoint"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {passengerOfUid && (
            <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-950/90 text-sky-100 border border-sky-400/50 text-xs font-bold shadow-lg">
              <Car className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>
                Riding with {remotePlayers.find((r) => r.uid === passengerOfUid)?.username || 'Driver'}
              </span>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setPassengerOf(null);
                  setPassengerOfUid(null);
                }}
                className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-[10px] font-extrabold text-white cursor-pointer"
              >
                Exit [F]
              </button>
            </div>
          )}
        </div>
      )}

      {/* Vehicle Driving HUD Bar */}
      {!photoMode && !hudHidden && profile.activeVehicle && (
        <div className="fixed bottom-28 right-4 z-20 bg-stone-950/90 border border-amber-400/35 rounded-2xl p-2.5 shadow-2xl flex flex-col gap-2 text-white">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
            <span className="text-amber-300 flex items-center gap-1">
              {profile.activeVehicle.includes('car') ? (
                <Car className="w-3.5 h-3.5" />
              ) : (
                <Bike className="w-3.5 h-3.5" />
              )}
              {SHOP_ITEMS.find((i) => i.id === profile.activeVehicle)?.name || 'Vehicle'}
            </span>
            <button
              type="button"
              onClick={() => {
                engineRef.current?.setVehicle(undefined);
                const nextProf = { ...profile };
                delete nextProf.activeVehicle;
                void persistProfile(nextProf);
              }}
              className="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-600 text-[10px] font-bold"
            >
              Park
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setVehicleControls({ accelerate: true })}
              onPointerUp={() => engineRef.current?.setVehicleControls({ accelerate: false })}
              onPointerLeave={() => engineRef.current?.setVehicleControls({ accelerate: false })}
              className="px-3 py-2 rounded-lg bg-emerald-600 active:bg-emerald-500 text-xs font-extrabold select-none"
            >
              Gas
            </button>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setVehicleControls({ brake: true })}
              onPointerUp={() => engineRef.current?.setVehicleControls({ brake: false })}
              onPointerLeave={() => engineRef.current?.setVehicleControls({ brake: false })}
              className="px-3 py-2 rounded-lg bg-amber-600 active:bg-amber-500 text-xs font-extrabold select-none"
            >
              Brake
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !reverseActive;
                setReverseActive(next);
                engineRef.current?.setVehicleControls({ reverse: next });
              }}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold ${
                reverseActive ? 'bg-sky-600 text-white' : 'bg-white/10 text-stone-200'
              }`}
            >
              Rev
            </button>
          </div>
          <div className="flex items-center gap-1 pt-0.5">
            {VEHICLE_COLOR_OPTIONS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.name}
                onClick={() => void handleSetVehicleColor(profile.activeVehicle!, c.hex)}
                style={{ backgroundColor: c.hex }}
                className="w-4 h-4 rounded-full border border-white/40 cursor-pointer"
              />
            ))}
          </div>
        </div>
      )}

      {/* Destination Arrival Banner */}
      {arrivedBanner && !travelingTo && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-40 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0F2A22] via-[#134E4A] to-[#0F2A22] border border-amber-300/60 shadow-2xl flex items-center gap-3 text-white">
          <MapPin className="w-4 h-4 text-amber-300 shrink-0" />
          <div>
            <div className="text-[10px] uppercase tracking-widest text-amber-300 font-bold">
              Arrived at Destination · {arrivedBanner.district}
            </div>
            <div className="text-sm font-black tracking-tight">{arrivedBanner.name}</div>
          </div>
        </div>
      )}

      {/* Cinematic Fast-Travel Curtain */}
      {travelingTo && (
        <div className="fixed inset-0 z-50 bg-gradient-to-br from-[#071D1A] via-[#0F3D37] to-[#102E4A] flex flex-col items-center justify-center p-6 text-white">
          <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center mb-4">
            <Navigation className="w-8 h-8 text-amber-300 animate-spin" />
          </div>
          <div className="text-xs uppercase tracking-[0.25em] text-amber-300 font-bold mb-1">
            Traveling Across Kerala
          </div>
          <div className="text-2xl sm:text-3xl font-black text-center">{travelingTo.name}</div>
          <p className="text-xs sm:text-sm text-emerald-100/85 mt-1 max-w-md text-center">
            {travelingTo.description}
          </p>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-emerald-900 text-white border border-amber-300/40 rounded-xl text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}

      {/* Consent-Based Social Interaction Prompt */}
      {interactionPrompt && (
        <div className="fixed top-20 right-4 z-40 w-72 bg-white text-stone-900 border border-amber-400 rounded-xl p-4 shadow-2xl space-y-2.5">
          <div className="text-xs font-bold text-emerald-900">
            {interactionPrompt.type === 'travel_invite' ||
            interactionPrompt.type === 'party_invite' ||
            interactionPrompt.type === 'home_invite' ||
            interactionPrompt.type === 'play_invite'
              ? 'World Meetup Invite'
              : interactionPrompt.type === 'ride_invite'
              ? 'Vehicle Co-Ride Invite'
              : 'Social Interaction Invite'}
          </div>
          {interactionPrompt.type === 'travel_invite' ||
          interactionPrompt.type === 'party_invite' ||
          interactionPrompt.type === 'home_invite' ||
          interactionPrompt.type === 'play_invite' ? (
            <p className="text-xs text-stone-700">
              <strong>{interactionPrompt.fromName}</strong> invites you to join at{' '}
              <strong>{interactionPrompt.locationName || 'a Kerala spot'}</strong>!
            </p>
          ) : interactionPrompt.type === 'ride_invite' ? (
            <p className="text-xs text-stone-700">
              <strong>{interactionPrompt.fromName}</strong> wants to ride together in Kerala!
            </p>
          ) : (
            <p className="text-xs text-stone-700">
              <strong>{interactionPrompt.fromName}</strong> wants to share a{' '}
              <strong className="capitalize">{interactionPrompt.type}</strong> with you.
            </p>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => {
                wsRef.current?.send(
                  JSON.stringify({
                    type: 'interact:response',
                    toUid: interactionPrompt.fromUid,
                    accepted: true,
                    interactType: interactionPrompt.type,
                    locationId: interactionPrompt.locationId,
                    locationName: interactionPrompt.locationName,
                    x: interactionPrompt.x,
                    z: interactionPrompt.z,
                  })
                );
                if (interactionPrompt.type === 'ride_invite') {
                  const sender = remotePlayersRef.current.find((r) => r.uid === interactionPrompt.fromUid);
                  if (sender?.activeVehicle) {
                    if (profile.activeVehicle) {
                      engineRef.current?.setVehicle(undefined);
                      const nextProf = { ...profile };
                      delete nextProf.activeVehicle;
                      void persistProfile(nextProf);
                    }
                    engineRef.current?.setPassengerOf(interactionPrompt.fromUid);
                    setPassengerOfUid(interactionPrompt.fromUid);
                    showToast(`Riding with ${interactionPrompt.fromName}! Press F to exit.`);
                  } else if (profile.activeVehicle) {
                    showToast(`Accepted ride! ${interactionPrompt.fromName} can hop in now.`);
                  }
                } else if (
                  interactionPrompt.type === 'travel_invite' ||
                  interactionPrompt.type === 'party_invite' ||
                  interactionPrompt.type === 'home_invite' ||
                  interactionPrompt.type === 'play_invite'
                ) {
                  const foundLoc =
                    WORLD_LOCATIONS.find((l) => l.id === interactionPrompt.locationId) ||
                    customLocations.find((l) => l.id === interactionPrompt.locationId) ||
                    ({
                      id: interactionPrompt.locationId || 'custom_invite',
                      name: interactionPrompt.locationName || 'Invited Destination',
                      districtId: currentDistrict.id,
                      category: 'town',
                      description: `Meeting ${interactionPrompt.fromName}`,
                      highlights: [],
                      lat: 9.97,
                      lng: 76.28,
                      x: interactionPrompt.x ?? playerCoords.x,
                      z: interactionPrompt.z ?? playerCoords.z,
                      mapX: 50,
                      mapY: 50,
                      accentColor: '#F59E0B',
                      previewGradient: 'from-amber-700 to-emerald-800',
                      activityLabel: 'Meetup',
                    } satisfies MapLocation);
                  handleTravelToLocation(foundLoc);
                } else {
                  const anim: AnimationState =
                    interactionPrompt.type === 'hug'
                      ? 'hug'
                      : interactionPrompt.type === 'kiss'
                      ? 'kiss'
                      : interactionPrompt.type === 'dance'
                      ? 'dance'
                      : 'celebrate';
                  engineRef.current?.playEmote(anim, 3500);
                }
                setInteractionPrompt(null);
              }}
              className="flex-1 py-1.5 bg-emerald-800 text-white text-xs font-semibold rounded-lg"
            >
              {interactionPrompt.type === 'ride_invite'
                ? 'Join Ride'
                : interactionPrompt.type.endsWith('_invite')
                ? 'Join There'
                : 'Accept'}
            </button>
            <button
              onClick={() => {
                wsRef.current?.send(
                  JSON.stringify({
                    type: 'interact:response',
                    toUid: interactionPrompt.fromUid,
                    accepted: false,
                    interactType: interactionPrompt.type,
                  })
                );
                setInteractionPrompt(null);
              }}
              className="flex-1 py-1.5 bg-stone-200 text-stone-800 text-xs font-semibold rounded-lg"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Touch Controls for Mobile/Tablet */}
      {!photoMode && showTouchPad && (
        <>
          <div
            onPointerDown={(e) => {
              joyStartRef.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              if (!joyStartRef.current) return;
              const dx = Math.max(-1, Math.min(1, (e.clientX - joyStartRef.current.x) / 36));
              const dy = Math.max(-1, Math.min(1, (e.clientY - joyStartRef.current.y) / 36));
              setJoyOffset({ x: dx, y: dy });
              engineRef.current?.setJoystick(dx, dy);
            }}
            onPointerUp={() => {
              joyStartRef.current = null;
              setJoyOffset({ x: 0, y: 0 });
              engineRef.current?.setJoystick(0, 0);
            }}
            className="fixed bottom-24 left-4 z-20 w-24 h-24 rounded-full bg-stone-950/65 border border-white/25 flex items-center justify-center touch-none"
          >
            <div
              className="w-10 h-10 rounded-full bg-amber-500"
              style={{ transform: `translate(${joyOffset.x * 22}px, ${joyOffset.y * 22}px)` }}
            />
          </div>
          <button
            onClick={() => engineRef.current?.triggerJump()}
            className="fixed bottom-28 right-4 z-20 w-14 h-14 rounded-full bg-emerald-700/90 border border-white/25 text-white text-xs font-bold shadow-lg"
          >
            Jump
          </button>
        </>
      )}

      {/* Nearby Contextual Prompt */}
      {!photoMode && nearbyItem && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20">
          <button
            onClick={handleInteractButton}
            className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-xl whitespace-nowrap"
          >
            [E] {nearbyItem.label}
          </button>
        </div>
      )}

      {/* Live Companion Animal Quick Bar when spawned in world */}
      {!photoMode && !hudHidden && activePetObj && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-stone-950/88 text-white border border-amber-400/35 rounded-xl px-3 py-1.5 shadow-xl max-w-[95vw] overflow-x-auto">
          <span className="text-xs font-bold text-amber-300 whitespace-nowrap">
            {activePetObj.name} ({activePetObj.species})
          </span>
          <button
            onClick={() => {
              const next = !petFollowMode;
              setPetFollowMode(next);
              engineRef.current?.setPetFollowMode(next);
            }}
            className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold whitespace-nowrap"
          >
            {petFollowMode ? 'Following' : 'Roaming'}
          </button>
          <button
            onClick={() => handleCarePet(activePetObj.id, 'feed')}
            className="px-2 py-1 rounded bg-amber-600/90 hover:bg-amber-500 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Utensils className="w-3 h-3" /> Feed
          </button>
          <button
            onClick={() => handleCarePet(activePetObj.id, 'pet')}
            className="px-2 py-1 rounded bg-rose-600/90 hover:bg-rose-500 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Heart className="w-3 h-3" /> Pet
          </button>
          <button
            onClick={() => handleCarePet(activePetObj.id, 'play')}
            className="px-2 py-1 rounded bg-sky-600/90 hover:bg-sky-500 text-[11px] font-semibold whitespace-nowrap"
          >
            Play
          </button>
          <button
            onClick={() => {
              setPhotoMode(true);
              setSelfieMode(true);
              engineRef.current?.setPhotoMode(true, true, true);
            }}
            className="px-2 py-1 rounded bg-indigo-600/90 hover:bg-indigo-500 text-[11px] font-semibold whitespace-nowrap"
          >
            Photo w/ Pet
          </button>
          {renamingPetOpen ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRenamePet(activePetObj.id, renamingPetText);
                setRenamingPetOpen(false);
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                value={renamingPetText}
                maxLength={20}
                onChange={(e) => setRenamingPetText(e.target.value)}
                className="px-1.5 py-0.5 rounded bg-stone-900 border border-white/20 text-[11px] w-24"
              />
              <button type="submit" className="px-2 py-0.5 bg-emerald-600 rounded text-[11px] font-bold">
                OK
              </button>
            </form>
          ) : (
            <button
              onClick={() => {
                setRenamingPetText(activePetObj.name);
                setRenamingPetOpen(true);
              }}
              className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] whitespace-nowrap"
            >
              Rename
            </button>
          )}
        </div>
      )}

      {/* Bottom Dock */}
      {!photoMode && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]">
          <button
            onClick={() => setHudHidden((v) => !v)}
            className="mb-1 px-3 py-0.5 rounded-t-lg bg-stone-950/80 border border-b-0 border-white/15 text-[10px] font-semibold text-stone-300 flex items-center gap-1"
          >
            {hudHidden ? (
              <>
                <ChevronUp className="w-3 h-3" /> Show Bar (H)
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" /> Hide (H)
              </>
            )}
          </button>

          {!hudHidden && (
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-[95vw] bg-stone-950/85 border border-white/15 rounded-xl p-1.5 shadow-2xl">
              <DockBtn icon={<MapIcon className="w-3.5 h-3.5" />} label="Map" onClick={() => setActiveModal('map')} />
              <DockBtn icon={<Car className="w-3.5 h-3.5 text-amber-300" />} label="Showroom" onClick={() => setFacilityModal('car_showroom')} />
              <DockBtn icon={<Bike className="w-3.5 h-3.5 text-emerald-300" />} label="Bikes" onClick={() => setFacilityModal('bike_showroom')} />
              <DockBtn icon={<ShoppingBag className="w-3.5 h-3.5 text-amber-200" />} label="Market" onClick={() => setFacilityModal('supermarket')} />
              <DockBtn icon={<Heart className="w-3.5 h-3.5 text-rose-400" />} label="Hospital" onClick={() => setFacilityModal('hospital')} />
              <DockBtn icon={<Dumbbell className="w-3.5 h-3.5 text-sky-300" />} label="Gym" onClick={() => setFacilityModal('gym_normal')} />
              <DockBtn icon={<Sparkles className="w-3.5 h-3.5 text-emerald-300" />} label="Masjid" onClick={() => setFacilityModal('masjid')} />
              <DockBtn icon={<Flame className="w-3.5 h-3.5 text-fuchsia-300" />} label="Party" onClick={() => setFacilityModal('party')} />
              <DockBtn icon={<Gift className="w-3.5 h-3.5 text-amber-300" />} label="Wheel" onClick={() => setMysteryModal({ open: true, fromBox: false })} />
              <DockBtn
                icon={<PawPrint className="w-3.5 h-3.5 text-amber-300" />}
                label="Animals"
                onClick={() => {
                  setDashboardSection('animals');
                  setViewMode('dashboard');
                }}
              />
              <DockBtn icon={<MessageCircle className="w-3.5 h-3.5" />} label="Chat" onClick={() => setChatOpen((v) => !v)} />
              <DockBtn icon={<Users className="w-3.5 h-3.5" />} label="Friends" onClick={() => setActiveModal('social')} />
              <DockBtn icon={<Award className="w-3.5 h-3.5 text-amber-300" />} label="Profile" onClick={() => setActiveModal('profile')} />
              <DockBtn icon={<Shirt className="w-3.5 h-3.5" />} label="Avatar" onClick={() => setActiveModal('character')} />
              <DockBtn icon={<ShoppingBag className="w-3.5 h-3.5" />} label="Shop" onClick={() => setActiveModal('shop')} />
              <DockBtn icon={<Coffee className="w-3.5 h-3.5" />} label="Chaya" onClick={() => setFacilityModal('tea_shop')} />
              <DockBtn icon={<Trophy className="w-3.5 h-3.5" />} label="Quests" onClick={() => setActiveModal('quests')} />
              <DockBtn icon={<Home className="w-3.5 h-3.5" />} label="Villa" onClick={() => setFacilityModal('luxury_home')} />
              <DockBtn icon={<Smile className="w-3.5 h-3.5" />} label="Emotes" onClick={() => setActiveModal('emotes')} />
              <DockBtn
                icon={<Gamepad2 className="w-3.5 h-3.5" />}
                label="Games"
                onClick={() => setActiveMiniGame('boat_race')}
              />
              <DockBtn
                icon={<Camera className="w-3.5 h-3.5" />}
                label="Photo"
                onClick={() => {
                  setPhotoMode(true);
                  engineRef.current?.setPhotoMode(true, selfieMode, Boolean(activePetObj));
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Chat Drawer */}
      {chatOpen && !photoMode && (
        <ChatPanel
          messages={messages}
          currentDistrict={currentDistrict.name}
          dmTarget={dmTarget}
          mutedUids={account.mutedUids}
          blockedUids={account.blockedUids}
          chatError={chatError}
          autoFocusTick={chatFocusTick}
          voiceActive={voiceActive}
          voiceError={voiceError}
          nearbyVoiceCount={voicePeerCount}
          onToggleVoice={() => void handleToggleVoice()}
          onSendMessage={(channel, text, recipientUid) => {
            setChatError(null);
            wsRef.current?.send(
              JSON.stringify({ type: 'chat', channel, text, recipientUid })
            );
            if (channel !== 'nearby') {
              void addDoc(collection(db, 'chatMessages'), {
                channel,
                district: currentDistrict.id,
                senderUid: profile.uid,
                senderName: profile.username,
                ...(recipientUid ? { recipientUid } : {}),
                text: text.slice(0, 240),
                createdAt: serverTimestamp(),
              }).catch(() => {});
            }
          }}
          onClose={() => setChatOpen(false)}
        />
      )}

      {/* Photo Mode Controls */}
      {photoMode && (
        <PhotoModeBar
          selfieMode={selfieMode}
          filter={photoFilter}
          hideUi={photoHideUi}
          onToggleSelfie={() => {
            const next = !selfieMode;
            setSelfieMode(next);
            engineRef.current?.setPhotoMode(true, next);
          }}
          onChangeFilter={setPhotoFilter}
          onZoom={(delta) => engineRef.current?.adjustPhotoZoom(delta)}
          onToggleHideUi={() => setPhotoHideUi((v) => !v)}
          onPose={() => engineRef.current?.playEmote('selfie', 6000)}
          onSnap={() => {
            audioEngine.playShutter();
            const url = engineRef.current?.captureScreenshot();
            if (url) {
              const a = document.createElement('a');
              a.href = url;
              a.download = `my-kerala-${Date.now()}.png`;
              a.click();
              bumpQuestProgress('photo', undefined, 1);
              authFetch<{ coinsGained: number; coins: number; xp: number; level: number }>(
                '/api/economy/reward',
                { action: 'photo_snap' }
              )
                .then((res) => {
                  showToast(`Photo saved! +${res.coinsGained} Kerala Coins`);
                  void applyServerWalletUpdate(
                    { coins: res.coins, xp: res.xp, level: res.level },
                    {
                      type: 'earn',
                      amount: res.coinsGained,
                      reason: 'Scenic Photo Taken',
                      category: 'photo',
                    }
                  );
                })
                .catch(() => showToast('Photo saved to downloads!'));
            }
          }}
          onExit={() => {
            setPhotoMode(false);
            setPhotoHideUi(false);
            engineRef.current?.setPhotoMode(false, false);
          }}
        />
      )}

      {/* Modals */}
      {activeModal === 'map' && (
        <WorldMapModal
          currentDistrict={currentDistrict}
          playerPos={playerCoords}
          friendsSharingLocation={friendsSharingLocation}
          onlinePlayers={remotePlayers}
          discoveredDistricts={discoveredDistricts}
          customLocations={customLocations}
          canSaveRealLocations
          onSaveRealLocation={handleSaveRealLocation}
          onTravelToLocation={handleTravelToLocation}
          onSetWaypoint={handleSetWaypoint}
          onFastTravelDistrict={(d) => {
            setActiveModal(null);
            engineRef.current?.teleportTo(d.x, d.z);
            setCurrentLocationName(getNearestLocation(d.x, d.z, customLocationsRef.current).name);
            showToast(`Arrived in ${d.name} (${d.malayalam})`);
          }}
          onJoinFriend={(f) => {
            setActiveModal(null);
            engineRef.current?.teleportTo(f.lastX + 2, f.lastZ + 2);
            showToast(`Joined ${f.username} in ${f.locationName || f.district}!`);
          }}
          onInviteFriendToLocation={(uid, loc) => {
            wsRef.current?.send(
              JSON.stringify({
                type: 'interact:request',
                targetUid: uid,
                interactType: 'travel_invite',
                locationId: loc.id,
                locationName: loc.name,
                x: loc.x,
                z: loc.z,
              })
            );
            showToast(`Sent meetup invite to ${loc.name}!`);
          }}
          onOpenSettings={() => setActiveModal('settings')}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'character' && (
        <CharacterCreator
          username={profile.username}
          avatar={profile.avatar}
          inventory={account.inventory}
          savedOutfits={account.savedOutfits}
          onSave={async (newName, newAvatar, newOutfits: OutfitPreset[]) => {
            engineRef.current?.updateAvatar(newAvatar);
            await persistProfile({ ...profile, username: newName, avatar: newAvatar });
            await persistAccount({ ...account, savedOutfits: newOutfits });
            setActiveModal(null);
            showToast('Appearance updated!');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'social' && (
        <SocialPanel
          currentUid={profile.uid}
          currentLocationName={currentLocationName}
          playerPos={playerCoords}
          showNearby={account.privacy.showNearby !== false}
          friendships={friendships}
          onlinePlayers={remotePlayers}
          blockedUids={account.blockedUids}
          mutedUids={account.mutedUids}
          onToggleShowNearby={(visible) => {
            const nextPrivacy = { ...account.privacy, showNearby: visible };
            void persistAccount({ ...account, privacy: nextPrivacy });
          }}
          onInviteToLocation={(uid) => {
            const loc = getNearestLocation(playerCoords.x, playerCoords.z, customLocationsRef.current);
            wsRef.current?.send(
              JSON.stringify({
                type: 'interact:request',
                targetUid: uid,
                interactType: 'travel_invite',
                locationId: loc.id,
                locationName: loc.name,
                x: loc.x,
                z: loc.z,
              })
            );
            showToast(`Invited friend to ${loc.name}!`);
          }}
          onInvitePlay={(uid, kind) => {
            handleInvitePlay(uid, kind);
            showToast(`Sent invite!`);
          }}
          hasActiveVehicle={Boolean(profile.activeVehicle)}
          onInviteRide={(uid) => {
            wsRef.current?.send(
              JSON.stringify({ type: 'interact:request', targetUid: uid, interactType: 'ride_invite' })
            );
            showToast('Sent vehicle co-ride invite!');
          }}
          onGiftFriend={handleGiftFriend}
          onSearchPlayers={async (q) => {
            const clean = q.trim().toLowerCase();
            if (!clean) return [];
            const snap = await getDocs(
              query(
                collection(db, 'playerDirectory'),
                where('usernameLower', '>=', clean),
                where('usernameLower', '<=', clean + '\uf8ff'),
                limit(12)
              )
            );
            return snap.docs.map(
              (d) => d.data() as { uid: string; username: string; title: string; level: number }
            );
          }}
          onSendFriendRequest={async (targetUid) => {
            const pairId = [profile.uid, targetUid].sort().join('_');
            await setDoc(doc(db, 'friendships', pairId), {
              userA: [profile.uid, targetUid].sort()[0],
              userB: [profile.uid, targetUid].sort()[1],
              requesterId: profile.uid,
              status: 'pending',
              favoriteBy: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }}
          onRespondFriendRequest={async (friendshipId, accept) => {
            await updateDoc(doc(db, 'friendships', friendshipId), {
              status: accept ? 'accepted' : 'declined',
              updatedAt: serverTimestamp(),
            });
          }}
          onRemoveFriend={async (friendshipId) => {
            await deleteDoc(doc(db, 'friendships', friendshipId));
          }}
          onToggleFavoriteFriend={async (friendshipId) => {
            const rec = friendships.find((f) => f.id === friendshipId);
            if (!rec) return;
            const nextFav = rec.favoriteBy.includes(profile.uid)
              ? rec.favoriteBy.filter((id) => id !== profile.uid)
              : [...rec.favoriteBy, profile.uid];
            await updateDoc(doc(db, 'friendships', friendshipId), {
              favoriteBy: nextFav,
              updatedAt: serverTimestamp(),
            });
          }}
          onJoinFriend={(uid) => {
            const online = remotePlayers.find((r) => r.uid === uid);
            if (online) {
              engineRef.current?.teleportTo(online.x + 2, online.z + 2);
              showToast(`Joined ${online.username}!`);
            }
          }}
          onStartDm={(uid, username) => {
            setDmTarget({ uid, username });
            setActiveModal(null);
            setChatOpen(true);
          }}
          onInteractRequest={(uid, interactType) => {
            wsRef.current?.send(
              JSON.stringify({ type: 'interact:request', targetUid: uid, interactType })
            );
            showToast(`Sent ${interactType} request!`);
          }}
          onToggleBlock={(uid) => {
            const next = account.blockedUids.includes(uid)
              ? account.blockedUids.filter((x) => x !== uid)
              : [...account.blockedUids, uid];
            void persistAccount({ ...account, blockedUids: next });
            wsRef.current?.send(JSON.stringify({ type: 'safety:sync', blockedUids: next }));
          }}
          onToggleMute={(uid) => {
            const next = account.mutedUids.includes(uid)
              ? account.mutedUids.filter((x) => x !== uid)
              : [...account.mutedUids, uid];
            void persistAccount({ ...account, mutedUids: next });
          }}
          onReportPlayer={async (reportedUid, reason) => {
            await addDoc(collection(db, 'reports'), {
              reporterUid: profile.uid,
              reportedUid,
              reason: reason.slice(0, 64),
              status: 'open',
              createdAt: serverTimestamp(),
            });
          }}
          onVisitFriendHome={(uid, username) => {
            void handleVisitFriendHome(uid, username);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {(activeModal === 'shop' || activeModal === 'tea') && (
        <ShopAndInventoryModal
          initialTab={activeModal === 'tea' ? 'tea' : 'shop'}
          coins={account.coins}
          diamonds={account.diamonds ?? 0}
          dailyStreak={account.dailyStreak}
          canClaimDaily={canClaimDaily}
          inventory={account.inventory}
          consumables={account.consumables}
          vehicleColors={account.vehicleColors}
          pets={account.pets}
          activePetId={profile.activePet}
          activeVehicle={profile.activeVehicle}
          transactions={transactions}
          onClaimDaily={async () => {
            const res = await authFetch<{
              reward: number;
              xpGained: number;
              coins: number;
              xp: number;
              level: number;
              dailyStreak: number;
              lastDailyClaim: string;
            }>('/api/economy/daily', {});
            audioEngine.playChime();
            await applyServerWalletUpdate(
              {
                coins: res.coins,
                xp: res.xp,
                level: res.level,
                dailyStreak: res.dailyStreak,
                lastDailyClaim: res.lastDailyClaim,
              },
              {
                type: 'earn',
                amount: res.reward,
                reason: `Daily Streak Day ${res.dailyStreak}`,
                category: 'daily',
              }
            );
            showToast(`Claimed +${res.reward} Kerala Coins!`);
          }}
          onBuyItem={handleBuyItem}
          onUseConsumable={handleUseConsumable}
          onEquipClothing={handleEquipClothing}
          onSelectPet={(petId) => {
            const pet = account.pets.find((p) => p.id === petId);
            engineRef.current?.setPet(pet?.species, pet?.color, pet?.name);
            const nextProf = { ...profile };
            if (petId) nextProf.activePet = petId;
            else delete nextProf.activePet;
            void persistProfile(nextProf);
          }}
          onCarePet={(petId, action) => handleCarePet(petId, action)}
          onSelectVehicle={(vehId, colorOverride) => {
            const color = colorOverride || (vehId ? account.vehicleColors?.[vehId] : undefined);
            if (vehId) setPassengerOfUid(null);
            engineRef.current?.setVehicle(vehId, color);
            const nextProf = { ...profile };
            if (vehId) nextProf.activeVehicle = vehId;
            else delete nextProf.activeVehicle;
            void persistProfile(nextProf);
          }}
          onSetVehicleColor={handleSetVehicleColor}
          onUseEmote={(anim) => handleTriggerEmote(anim as AnimationState)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'quests' && (
        <QuestsAndEventsModal
          gameMode={gameMode}
          onChangeGameMode={setGameMode}
          completedQuests={account.completedQuests}
          achievements={account.achievements}
          questProgress={questProgress}
          leaderboard={leaderboard}
          onClaimQuest={async (questId) => {
            const res = await authFetch<{
              coinsGained: number;
              xpGained: number;
              reason: string;
              coins: number;
              xp: number;
              level: number;
              completedQuests: string[];
            }>('/api/economy/reward', { action: 'quest', questId });

            const qDef = QUESTS_CATALOG.find((q) => q.id === questId);
            const nextAchievements =
              qDef?.badge && !account.achievements.includes(qDef.badge)
                ? [...account.achievements, qDef.badge]
                : account.achievements;

            audioEngine.playChime();
            const updatedAcc: PlayerAccountData = {
              ...account,
              coins: res.coins,
              xp: res.xp,
              level: res.level,
              completedQuests: res.completedQuests,
              achievements: nextAchievements,
            };
            await persistAccount(updatedAcc);
            await persistProfile({ ...profile, xp: res.xp, level: res.level });
            await recordTransaction(
              account.uid,
              'earn',
              res.coinsGained,
              res.reason,
              'quest',
              res.coins
            );
            showToast(`Quest Completed! +${res.coinsGained} Coins`);
          }}
          onTravelToDistrict={(districtId) => {
            const d = KERALA_DISTRICTS.find((x) => x.id === districtId);
            if (d) {
              engineRef.current?.teleportTo(d.x, d.z);
              showToast(`Traveled to ${d.name}`);
            }
          }}
          onLaunchMiniGame={(gameId) => setActiveMiniGame(gameId)}
          onClaimFestivalBonus={async () => {
            const res = await authFetch<{
              coinsGained: number;
              xpGained: number;
              reason: string;
              coins: number;
              xp: number;
              level: number;
            }>('/api/economy/reward', { action: 'festival_bonus' });
            audioEngine.playChime();
            await applyServerWalletUpdate(
              { coins: res.coins, xp: res.xp, level: res.level },
              {
                type: 'earn',
                amount: res.coinsGained,
                reason: res.reason,
                category: 'festival',
              }
            );
            showToast(`Festival Bonus: +${res.coinsGained} Coins!`);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'home' && (
        <HomeBuilderModal
          homeDesign={profile.homeDesign}
          inventory={account.inventory}
          onSaveHome={(design: HomeDesign) => {
            engineRef.current?.updateHome(design);
            engineRef.current?.setTvState(Boolean(design.tvPower), design.tvChannel ?? 0, design.tvVolume ?? 0.6);
            engineRef.current?.setBathroomDoorOpen(Boolean(design.bathroomDoorOpen));
            void persistProfile({ ...profile, homeDesign: design });
            showToast('Kerala Home saved!');
          }}
          onTeleportHome={() => {
            engineRef.current?.teleportTo(-8, 26);
            showToast('Arrived at your Kerala Home!');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {mysteryModal.open && (
        <MysteryWheelModal
          openedFromBox={mysteryModal.fromBox}
          spinTokens={account.spinTokens ?? 0}
          coins={account.coins}
          diamonds={account.diamonds ?? 0}
          onAnswerQuestion={async (questionId, answerIndex) => {
            const res = await authFetch<{
              correct: boolean;
              spinTokens?: number;
              correctIndex?: number;
              correctOption?: string;
              cooldownMs?: number;
              xp?: number;
              level?: number;
            }>('/api/economy/mystery-answer', { questionId, answerIndex });
            if (res.correct) {
              await applyServerWalletUpdate({
                coins: account.coins,
                diamonds: account.diamonds ?? 0,
                spinTokens: res.spinTokens ?? (account.spinTokens ?? 0) + 1,
                xp: res.xp ?? account.xp,
                level: res.level ?? account.level,
              });
            }
            return res;
          }}
          onSpinWheel={async () => {
            const res = await authFetch<{
              sliceIndex: number;
              slice: SpinWheelSlice;
              coins: number;
              diamonds: number;
              spinTokens: number;
              xp: number;
              level: number;
            }>('/api/economy/spin', {});
            await applyServerWalletUpdate(
              {
                coins: res.coins,
                diamonds: res.diamonds,
                spinTokens: res.spinTokens,
                xp: res.xp,
                level: res.level,
              },
              res.slice.rewardType === 'coins'
                ? { type: 'earn', amount: res.slice.amount, reason: `Spin Wheel: ${res.slice.label}`, category: 'spin' }
                : undefined
            );
            return res;
          }}
          onClose={() => setMysteryModal({ open: false, fromBox: false })}
        />
      )}

      {facilityModal && (
        <WorldFacilitiesModal
          facility={facilityModal}
          coins={account.coins}
          diamonds={account.diamonds ?? 0}
          health={account.health ?? 100}
          inventory={account.inventory}
          gymMemberships={account.gymMemberships || []}
          consumables={account.consumables || {}}
          ownedLuxuryHome={Boolean(account.ownedLuxuryHome)}
          activeVehicle={profile.activeVehicle}
          vehicleColors={account.vehicleColors || {}}
          homeDesign={profile.homeDesign}
          avatarBag={profile.avatar.bag}
          friends={friendships
            .filter((f) => f.status === 'accepted')
            .map((f) => {
              const otherUid = f.userA === profile.uid ? f.userB : f.userA;
              const onl = remotePlayers.find((r) => r.uid === otherUid);
              return {
                uid: otherUid,
                username: onl?.username || f.otherProfile?.username || otherUid.slice(0, 8),
                online: Boolean(onl),
              };
            })}
          onBuyItem={handleBuyItem}
          onGiftFriend={handleGiftFriend}
          onSelectVehicle={(vehId, colorOverride) => {
            const color = colorOverride || (vehId ? account.vehicleColors?.[vehId] : undefined);
            if (vehId) setPassengerOfUid(null);
            engineRef.current?.setVehicle(vehId, color);
            const nextProf = { ...profile };
            if (vehId) nextProf.activeVehicle = vehId;
            else delete nextProf.activeVehicle;
            void persistProfile(nextProf);
          }}
          onSetVehicleColor={handleSetVehicleColor}
          onHeal={handleHeal}
          onWorkout={handleWorkout}
          onPray={() => {
            engineRef.current?.playEmote('pray', 5000);
            audioEngine.playChime();
            showToast('Peaceful prayer at Palarivattom Grand Masjid.');
          }}
          onPlayParkAction={(action) => {
            if (action === 'swim') audioEngine.playSplash();
            else audioEngine.playChime();
            engineRef.current?.playEmote(action, 4500);
            if (action === 'sit') {
              showToast('Relaxing on the Chaya bench with fresh tea!');
            } else if (action === 'dance') {
              showToast('Dancing on the Neon Party floor!');
            }
          }}
          onToggleLuxuryTv={(power, channel, tvVol) => {
            engineRef.current?.setTvState(power, channel, tvVol);
            const nextHome: HomeDesign = {
              ...profile.homeDesign,
              tvPower: power,
              tvChannel: channel,
              tvVolume: tvVol,
            };
            void persistProfile({ ...profile, homeDesign: nextHome });
          }}
          onToggleBathroomDoor={(open) => {
            engineRef.current?.setBathroomDoorOpen(open);
            const nextHome: HomeDesign = { ...profile.homeDesign, bathroomDoorOpen: open };
            void persistProfile({ ...profile, homeDesign: nextHome });
          }}
          onInviteFriendsToPlace={(targetUid, placeName, kind) => {
            handleInvitePlay(targetUid, kind, placeName);
          }}
          onToggleBag={(equip) => {
            const nextAvatar = { ...profile.avatar, bag: equip ? 'bag_shopping' : 'none' };
            engineRef.current?.updateAvatar(nextAvatar);
            void persistProfile({ ...profile, avatar: nextAvatar });
          }}
          onClose={() => setFacilityModal(null)}
        />
      )}

      {activeModal === 'emotes' && (
        <div className="fixed inset-0 z-40 bg-stone-900/55 flex items-center justify-center p-4">
          <div className="bg-[#FAF8F2] text-[#1C1917] w-full max-w-lg rounded-xl border border-stone-300 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-600" />
                <h2 className="text-lg font-bold">Emotes & Expressions</h2>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="text-xs font-semibold text-stone-600 hover:text-stone-900"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto">
              {EMOTES_CATALOG.map((em) => {
                const unlocked = !em.premium || account.inventory.includes(em.id);
                return (
                  <button
                    key={em.id}
                    disabled={!unlocked}
                    onClick={() => {
                      handleTriggerEmote(em.anim);
                      setActiveModal(null);
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      unlocked
                        ? 'bg-white border-stone-200 hover:border-emerald-700'
                        : 'bg-stone-100 border-stone-200 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div className="text-xs font-bold">{em.name}</div>
                    <div className="text-[10px] text-stone-500">
                      {unlocked ? 'Tap to Play' : `${em.price} Coins (Shop)`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          email={account.email}
          privacy={account.privacy}
          weather={weather}
          muted={muted}
          volume={volume}
          theme={prefs.theme}
          graphicsQuality={prefs.graphicsQuality}
          cameraMotion={prefs.cameraMotion}
          onUpdatePrivacy={(nextPrivacy) => {
            void persistAccount({ ...account, privacy: nextPrivacy });
            void persistProfile({
              ...profile,
              shareLocation: nextPrivacy.shareLocation,
              allowInteractions: nextPrivacy.allowInteractions,
            });
          }}
          onChangeWeather={(w) => {
            setWeather(w);
            engineRef.current?.setWeather(w);
            audioEngine.setWeather(w);
          }}
          onChangeTimePreset={(t, auto) => engineRef.current?.setTimeOfDay(t, auto)}
          onToggleMute={() => {
            const next = !muted;
            setMuted(next);
            audioEngine.setMuted(next);
          }}
          onChangeVolume={(v) => {
            setVolume(v);
            audioEngine.setVolume(v);
          }}
          onChangeTheme={(t) => updatePreferences({ theme: t })}
          onChangeGraphicsQuality={(q) => updatePreferences({ graphicsQuality: q })}
          onChangeCameraMotion={(enabled) => updatePreferences({ cameraMotion: enabled })}
          onSignOut={() => {
            void updateDoc(doc(db, 'players', profile.uid), {
              online: false,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
            void signOut(auth);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'profile' && (
        <PlayerProfileModal
          profile={profile}
          account={account}
          discoveredDistricts={discoveredDistricts}
          friendCount={friendships.filter((f) => f.status === 'accepted').length}
          currentLocationName={currentLocationName}
          onOpenCharacter={() => setActiveModal('character')}
          onOpenHome={() => setActiveModal('home')}
          onOpenFriends={() => setActiveModal('social')}
          onOpenSettings={() => setActiveModal('settings')}
          onReturnLobby={() => {
            setDashboardSection('home');
            setViewMode('dashboard');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeMiniGame && (
        <MiniGameOverlay
          gameId={activeMiniGame}
          onComplete={async (gameId, score, won) => {
            setActiveMiniGame(null);
            bumpQuestProgress('minigame', undefined, 1);
            try {
              const res = await authFetch<{
                coinsGained: number;
                xpGained: number;
                reason: string;
                coins: number;
                xp: number;
                level: number;
              }>('/api/economy/reward', {
                action: won ? 'minigame_win' : 'minigame_play',
                score,
              });
              audioEngine.playChime();
              await applyServerWalletUpdate(
                { coins: res.coins, xp: res.xp, level: res.level },
                {
                  type: 'earn',
                  amount: res.coinsGained,
                  reason: `${gameId.replace('_', ' ')} (${score} pts)`,
                  category: 'minigame',
                }
              );
              await setDoc(doc(db, 'leaderboards', `${profile.uid}_${gameId}`), {
                uid: profile.uid,
                username: profile.username,
                game: gameId,
                score,
                level: res.level,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
              showToast(`+${res.coinsGained} Kerala Coins & +${res.xpGained} XP!`);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Score recorded');
            }
          }}
          onClose={() => setActiveMiniGame(null)}
        />
      )}

      {/* Touchpad toggle helper in bottom corner on desktop if wanted */}
      {!photoMode && !hudHidden && (
        <button
          onClick={() => setShowTouchPad((v) => !v)}
          className="hidden md:block fixed bottom-3 right-3 z-20 px-2.5 py-1 bg-stone-950/75 text-[10px] text-stone-300 border border-white/10 rounded-lg hover:text-white"
        >
          {showTouchPad ? 'Hide Touch Pad' : 'Touch Pad'}
        </button>
      )}
    </div>
  );
}

function DockBtn({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LittleKeralaGame />
    </ErrorBoundary>
  );
}
