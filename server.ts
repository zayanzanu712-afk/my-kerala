import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_AVATAR,
  EMOTES_CATALOG,
  INITIAL_INVENTORY,
  KERALA_DISTRICTS,
  MYSTERY_QUESTIONS,
  QUESTS_CATALOG,
  SHOP_ITEMS,
  SPIN_WHEEL_SLICES,
  getNearestLocation,
  inferDistrictFromLatLng,
  keralaLatLngToMapPct,
  keralaLatLngToWorld,
} from './src/game/worldData';
import type {
  AnimationState,
  AvatarConfig,
  ChatMessagePayload,
  InteractionPrompt,
  LandmarkStyle,
  MapLocation,
  MapLocationCategory,
  RemotePlayerState,
} from './src/game/types';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEDGER_FILE = path.join(DATA_DIR, 'economy-ledger.json');

interface FirebaseConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId?: string;
}

const firebaseConfig: FirebaseConfig = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')
);

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  expiresAt: number;
}

const tokenCache = new Map<string, VerifiedUser>();

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser | null> {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 4096) return null;
  const cached = tokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const u = data.users?.[0];
    if (!u || !u.localId) return null;
    const verified: VerifiedUser = {
      uid: u.localId,
      email: u.email || '',
      emailVerified: Boolean(u.emailVerified),
      displayName: u.displayName || 'Traveler',
      expiresAt: Date.now() + 10 * 60 * 1000,
    };
    tokenCache.set(idToken, verified);
    return verified;
  } catch {
    return null;
  }
}

interface WalletState {
  uid: string;
  username: string;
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
  collectiblesCount: number;
  playtimeSeconds: number;
  districtsVisited: string[];
  cooldowns: Record<string, number>;
}

const ledger = new Map<string, WalletState>();
let saveTimer: NodeJS.Timeout | null = null;
const VALID_DISTRICT_IDS = new Set(KERALA_DISTRICTS.map((d) => d.id));

function normalizeWallet(raw: Partial<WalletState> & { uid: string }): WalletState {
  const invSet = new Set([...(Array.isArray(raw.inventory) ? raw.inventory : INITIAL_INVENTORY), 'veh_free_bike']);
  const visitedSet = new Set(
    (Array.isArray(raw.districtsVisited) ? raw.districtsVisited : ['ernakulam']).filter(
      (id): id is string => typeof id === 'string' && VALID_DISTRICT_IDS.has(id)
    )
  );
  if (visitedSet.size === 0) visitedSet.add('ernakulam');
  return {
    uid: raw.uid,
    username: typeof raw.username === 'string' && raw.username.trim() ? raw.username.trim().slice(0, 24) : 'Traveler',
    coins: typeof raw.coins === 'number' && Number.isFinite(raw.coins) ? Math.max(0, raw.coins) : 250,
    diamonds: typeof raw.diamonds === 'number' && Number.isFinite(raw.diamonds) ? Math.max(0, raw.diamonds) : 0,
    health: typeof raw.health === 'number' && Number.isFinite(raw.health) ? Math.max(10, Math.min(100, raw.health)) : 100,
    spinTokens: typeof raw.spinTokens === 'number' && Number.isFinite(raw.spinTokens) ? Math.max(0, raw.spinTokens) : 0,
    xp: typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? Math.max(0, raw.xp) : 0,
    level: typeof raw.level === 'number' && Number.isFinite(raw.level) ? Math.max(1, raw.level) : 1,
    dailyStreak: typeof raw.dailyStreak === 'number' ? raw.dailyStreak : 0,
    lastDailyClaim: typeof raw.lastDailyClaim === 'string' ? raw.lastDailyClaim : null,
    inventory: Array.from(invSet).slice(0, 200),
    gymMemberships: Array.isArray(raw.gymMemberships) ? raw.gymMemberships : [],
    consumables: raw.consumables && typeof raw.consumables === 'object' ? raw.consumables : {},
    ownedLuxuryHome: Boolean(raw.ownedLuxuryHome),
    vehicleColors: raw.vehicleColors && typeof raw.vehicleColors === 'object' ? raw.vehicleColors : {},
    completedQuests: Array.isArray(raw.completedQuests) ? raw.completedQuests : [],
    collectiblesCount:
      typeof raw.collectiblesCount === 'number' && Number.isFinite(raw.collectiblesCount)
        ? Math.max(0, Math.floor(raw.collectiblesCount))
        : 0,
    playtimeSeconds:
      typeof raw.playtimeSeconds === 'number' && Number.isFinite(raw.playtimeSeconds)
        ? Math.max(0, Math.floor(raw.playtimeSeconds))
        : 0,
    districtsVisited: Array.from(visitedSet).slice(0, 20),
    cooldowns: raw.cooldowns && typeof raw.cooldowns === 'object' ? raw.cooldowns : {},
  };
}

function loadLedgerFromDisk() {
  try {
    if (!fs.existsSync(LEDGER_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8')) as Record<string, WalletState>;
    for (const [uid, st] of Object.entries(parsed)) {
      ledger.set(uid, normalizeWallet({ ...st, uid }));
    }
  } catch {
    // Start fresh if file unreadable
  }
}

function scheduleSaveLedger() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const obj: Record<string, WalletState> = {};
      for (const [k, v] of ledger.entries()) obj[k] = v;
      const tmp = `${LEDGER_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
      fs.renameSync(tmp, LEDGER_FILE);
    } catch {
      // Ignore disk write failure on ephemeral environments
    }
  }, 300);
}

loadLedgerFromDisk();

function getOrCreateWallet(uid: string): WalletState {
  let w = ledger.get(uid);
  if (!w) {
    w = normalizeWallet({
      uid,
      coins: 250,
      diamonds: 0,
      health: 100,
      spinTokens: 0,
      xp: 0,
      level: 1,
      dailyStreak: 0,
      lastDailyClaim: null,
      inventory: [...INITIAL_INVENTORY],
      gymMemberships: [],
      consumables: {},
      ownedLuxuryHome: false,
      vehicleColors: {},
      completedQuests: [],
      cooldowns: {},
    });
    ledger.set(uid, w);
    scheduleSaveLedger();
  }
  return w;
}

function applyXp(wallet: WalletState, gained: number) {
  wallet.xp = Math.max(0, wallet.xp + Math.max(0, Math.floor(gained)));
  wallet.level = Math.max(1, Math.floor(wallet.xp / 250) + 1);
}

// Moderate chat: block PII (emails, phone numbers, URLs) and inappropriate language
const BANNED_WORDS = ['damn', 'hell', 'idiot', 'stupid', 'hate'];
function moderateChatMessage(rawText: string): { clean: string; error?: string } {
  let text = String(rawText || '').trim().slice(0, 240);
  if (!text) return { clean: '', error: 'Empty message.' };
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text);
  const hasPhone = /(\+?\d[\d\s\-().]{7,}\d)/.test(text);
  const hasUrl = /(https?:\/\/|www\.)\S+/i.test(text);
  if (hasEmail || hasPhone || hasUrl) {
    return {
      clean: '',
      error: 'For your safety, sharing emails, phone numbers, or links is not allowed.',
    };
  }
  for (const w of BANNED_WORDS) {
    const reg = new RegExp(`\\b${w}\\b`, 'gi');
    text = text.replace(reg, '***');
  }
  return { clean: text };
}

interface ConnectedClient {
  ws: WebSocket;
  uid: string;
  blockedUids: string[];
  player: RemotePlayerState;
  lastMoveAt: number;
  lastChatAt: number;
}

const clients = new Map<string, ConnectedClient>();

function broadcastAll(payload: unknown, excludeUid?: string) {
  const data = JSON.stringify(payload);
  for (const [uid, client] of clients.entries()) {
    if (uid === excludeUid) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

async function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!user.emailVerified) {
    res.status(403).json({ error: 'Please verify your email before playing.' });
    return;
  }
  (req as express.Request & { authUser: VerifiedUser }).authUser = user;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlinePlayers: clients.size });
  });

  app.get('/api/world/stats', (_req, res) => {
    const online = Array.from(clients.values()).map((c) => ({
      uid: c.uid,
      username: c.player.username,
      district: c.player.district,
      locationId: c.player.locationId,
      locationName: c.player.locationName,
      level: c.player.level,
    }));
    res.json({ onlineCount: online.length, players: online });
  });

  app.get('/api/leaderboards', (_req, res) => {
    const rows = Array.from(ledger.values());
    const buildTop = (selector: (w: WalletState) => number) =>
      rows
        .map((w) => ({
          uid: w.uid,
          username: w.username || 'Traveler',
          level: w.level,
          value: selector(w),
        }))
        .sort((a, b) => b.value - a.value || b.level - a.level)
        .slice(0, 15);

    res.json({
      coins: buildTop((w) => w.coins),
      diamonds: buildTop((w) => w.diamonds),
      level: buildTop((w) => w.level),
      districtActivity: buildTop((w) => w.districtsVisited.length),
      collectibles: buildTop((w) => w.collectiblesCount),
      playtime: buildTop((w) => Math.max(1, Math.floor(w.playtimeSeconds / 60))),
      updatedAt: Date.now(),
    });
  });

  // Real Kerala Places Proxy (OpenStreetMap Nominatim, strictly bounded to Kerala)
  interface OsmRawItem {
    osm_type?: string;
    osm_id?: number | string;
    lat?: string;
    lon?: string;
    name?: string;
    display_name?: string;
    category?: string;
    class?: string;
    type?: string;
    address?: Record<string, string>;
  }

  const osmCache = new Map<string, { expiresAt: number; places: MapLocation[] }>();

  const OSM_CATEGORY_STYLE: Record<
    MapLocationCategory,
    { accent: string; gradient: string; activity: string; style: LandmarkStyle }
  > = {
    tea_shop: { accent: '#D97706', gradient: 'from-amber-700 to-orange-900', activity: 'Tea & Snacks', style: 'tea_shop' },
    restaurant: { accent: '#EA580C', gradient: 'from-orange-700 to-rose-900', activity: 'Local Cuisine', style: 'city_street' },
    lodge: { accent: '#0D9488', gradient: 'from-teal-700 to-emerald-900', activity: 'Stay & Resort', style: 'lodge' },
    shop: { accent: '#B45309', gradient: 'from-amber-800 to-stone-900', activity: 'Local Shop & Market', style: 'city_street' },
    party: { accent: '#E11D48', gradient: 'from-rose-700 to-amber-800', activity: 'Event & Celebration', style: 'party' },
    beach: { accent: '#0284C7', gradient: 'from-sky-600 to-cyan-900', activity: 'Coastal Beach', style: 'beach' },
    park: { accent: '#16A34A', gradient: 'from-emerald-700 to-green-950', activity: 'Park & Reserve', style: 'park' },
    adventure_park: { accent: '#0EA5E9', gradient: 'from-cyan-700 to-emerald-900', activity: 'Adventure Park & Pool', style: 'adventure_park' },
    hill_station: { accent: '#15803D', gradient: 'from-emerald-800 to-slate-900', activity: 'Hill Viewpoint', style: 'hill_station' },
    backwater: { accent: '#0E7490', gradient: 'from-cyan-700 to-teal-950', activity: 'Backwater Spot', style: 'backwater' },
    town: { accent: '#6366F1', gradient: 'from-indigo-700 to-slate-900', activity: 'Kerala Town', style: 'city_street' },
    attraction: { accent: '#7C3AED', gradient: 'from-violet-700 to-indigo-950', activity: 'Kerala Landmark', style: 'attraction' },
    masjid: { accent: '#047857', gradient: 'from-emerald-800 to-teal-950', activity: 'Masjid & Prayer', style: 'masjid' },
    hospital: { accent: '#DC2626', gradient: 'from-rose-700 to-teal-900', activity: 'Hospital & Care', style: 'hospital' },
    supermarket: { accent: '#EA580C', gradient: 'from-amber-700 to-emerald-900', activity: 'Supermarket', style: 'supermarket' },
    gym: { accent: '#2563EB', gradient: 'from-blue-700 to-slate-900', activity: 'Fitness Gym', style: 'gym_normal' },
    car_showroom: { accent: '#B91C1C', gradient: 'from-red-700 to-stone-900', activity: 'Luxury Car Showroom', style: 'car_showroom' },
    bike_showroom: { accent: '#0F766E', gradient: 'from-teal-700 to-emerald-900', activity: 'Bike Showroom', style: 'bike_showroom' },
  };

  function classifyOsmPlace(raw: OsmRawItem): MapLocationCategory {
    const cls = (raw.category || raw.class || '').toLowerCase();
    const typ = (raw.type || '').toLowerCase();
    const nm = (raw.name || raw.display_name || '').toLowerCase();

    if (typ === 'cafe' || typ === 'tea' || /\b(tea|chai|chaya|coffee|bakery)\b/.test(nm)) {
      return 'tea_shop';
    }
    if (typ === 'restaurant' || typ === 'fast_food' || typ === 'food_court' || /\b(restaurant|hotel|meals|biryani|kitchen)\b/.test(nm)) {
      return typ === 'hotel' ? 'lodge' : 'restaurant';
    }
    if (
      cls === 'tourism' && ['hotel', 'resort', 'guest_house', 'hostel', 'motel', 'homestay'].includes(typ) ||
      /\b(resort|lodge|homestay|residency|inn)\b/.test(nm)
    ) {
      return 'lodge';
    }
    if (cls === 'shop' || ['supermarket', 'mall', 'marketplace', 'bakery', 'department_store', 'convenience'].includes(typ)) {
      return 'shop';
    }
    if (typ === 'beach' || /\bbeach\b/.test(nm)) return 'beach';
    if (typ === 'peak' || typ === 'viewpoint' || /\b(hill|peak|hills|viewpoint)\b/.test(nm)) return 'hill_station';
    if (['park', 'nature_reserve', 'national_park', 'garden', 'forest'].includes(typ)) return 'park';
    if (['lake', 'river', 'canal', 'water'].includes(typ) || /\b(backwater|lake|kayal)\b/.test(nm)) return 'backwater';
    if (cls === 'place' && ['city', 'town', 'village', 'suburb'].includes(typ)) return 'town';
    return 'attraction';
  }

  function normalizeOsmPlace(raw: OsmRawItem): MapLocation | null {
    const lat = Number(raw.lat);
    const lng = Number(raw.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < 8.15 || lat > 12.88 || lng < 74.80 || lng > 77.65) return null;

    const addr = raw.address || {};
    const state = (addr.state || '').toLowerCase();
    if (state && !state.includes('kerala') && !state.includes('puducherry')) return null;

    const rawName = (raw.name || raw.display_name?.split(',')[0] || '').trim();
    if (rawName.length < 2) return null;
    const cleanName = rawName.slice(0, 76);

    const category = classifyOsmPlace(raw);
    const visual = OSM_CATEGORY_STYLE[category];
    const dist = inferDistrictFromLatLng(lat, lng);
    const { x, z } = keralaLatLngToWorld(lat, lng);
    const { mapX, mapY } = keralaLatLngToMapPct(lat, lng);

    const osmType = (raw.osm_type || 'node').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'node';
    const osmNum = String(raw.osm_id || Math.round(lat * 10000 + lng * 100)).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
    const id = `osm_${osmType}_${osmNum}`.slice(0, 64);

    const localityParts = [
      addr.suburb || addr.village || addr.town || addr.city,
      addr.state_district || dist.name,
    ].filter(Boolean);
    const descBase = localityParts.length > 0 ? localityParts.join(', ') : `${dist.name} District, Kerala`;
    const description = `Real verified ${visual.activity.toLowerCase()} in ${descBase} (OpenStreetMap).`.slice(0, 210);

    return {
      id,
      name: cleanName,
      districtId: dist.id,
      category,
      tags: [category],
      landmarkStyle: visual.style,
      description,
      highlights: [
        `Real coordinates: ${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E`,
        `${dist.name} (${dist.malayalam}) District`,
        `Verified via OpenStreetMap`,
      ],
      lat,
      lng,
      x,
      z,
      mapX,
      mapY,
      accentColor: visual.accent,
      previewGradient: visual.gradient,
      activityLabel: visual.activity,
      osmId: `${osmType}/${osmNum}`,
      isVerifiedOsm: true,
    };
  }

  function cacheOsmPlaces(key: string, places: MapLocation[]) {
    if (osmCache.size > 250) {
      const firstKey = osmCache.keys().next().value;
      if (firstKey) osmCache.delete(firstKey);
    }
    osmCache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, places });
  }

  app.get('/api/places/search', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const districtQ = typeof req.query.district === 'string' ? req.query.district.trim().slice(0, 40) : '';
    if (rawQ.length < 2) {
      res.status(400).json({ error: 'Search query must be at least 2 characters.', places: [] });
      return;
    }

    const districtObj = districtQ
      ? KERALA_DISTRICTS.find((d) => d.id === districtQ || d.name.toLowerCase() === districtQ.toLowerCase())
      : undefined;

    const fullQuery = districtObj ? `${rawQ} ${districtObj.name}` : rawQ;
    const cacheKey = `search:${fullQuery.toLowerCase()}`;
    const cached = osmCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ places: cached.places, source: 'openstreetmap', cached: true });
      return;
    }

    const runQuery = async (qStr: string): Promise<OsmRawItem[]> => {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in&bounded=1&viewbox=74.80,12.88,77.65,8.15&limit=18&q=${encodeURIComponent(qStr)}`;
      const osmRes = await fetch(url, {
        headers: {
          'User-Agent': 'MyKerala3D/1.0 (https://mykerala.app)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6500),
      });
      if (!osmRes.ok) return [];
      const parsed = (await osmRes.json()) as OsmRawItem[];
      return Array.isArray(parsed) ? parsed : [];
    };

    try {
      let data = await runQuery(fullQuery);
      if (data.length === 0 && !fullQuery.toLowerCase().includes('kerala')) {
        data = await runQuery(`${rawQ} Kerala`);
      }
      const seenIds = new Set<string>();
      const places: MapLocation[] = [];
      for (const item of data) {
        const norm = normalizeOsmPlace(item);
        if (norm && !seenIds.has(norm.id)) {
          seenIds.add(norm.id);
          places.push(norm);
        }
      }
      cacheOsmPlaces(cacheKey, places);
      res.json({ places, source: 'openstreetmap' });
    } catch {
      res.json({ places: [], source: 'openstreetmap', warning: 'Could not reach OpenStreetMap right now.' });
    }
  });

  app.get('/api/places/nearby', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 8.15 || lat > 12.88 || lng < 74.80 || lng > 77.65) {
      res.status(400).json({ error: 'Coordinates must be inside Kerala, India.', places: [] });
      return;
    }

    const cacheKey = `nearby:${lat.toFixed(2)}:${lng.toFixed(2)}`;
    const cached = osmCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ places: cached.places, source: 'openstreetmap', cached: true });
      return;
    }

    const minLng = Math.max(74.80, lng - 0.14).toFixed(4);
    const maxLng = Math.min(77.65, lng + 0.14).toFixed(4);
    const minLat = Math.max(8.15, lat - 0.14).toFixed(4);
    const maxLat = Math.min(12.88, lat + 0.14).toFixed(4);

    try {
      const terms = ['cafe', 'restaurant', 'hotel', 'bakery'];
      const results = await Promise.all(
        terms.map(async (term) => {
          try {
            const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in&bounded=1&viewbox=${minLng},${maxLat},${maxLng},${minLat}&limit=5&q=${encodeURIComponent(term)}`;
            const osmRes = await fetch(url, {
              headers: {
                'User-Agent': 'MyKerala3D/1.0 (https://mykerala.app)',
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(6500),
            });
            if (!osmRes.ok) return [] as OsmRawItem[];
            const data = (await osmRes.json()) as OsmRawItem[];
            return Array.isArray(data) ? data : [];
          } catch {
            return [] as OsmRawItem[];
          }
        })
      );

      const seenIds = new Set<string>();
      const places: MapLocation[] = [];
      for (const batch of results) {
        for (const item of batch) {
          const norm = normalizeOsmPlace(item);
          if (norm && !seenIds.has(norm.id)) {
            seenIds.add(norm.id);
            places.push(norm);
          }
        }
      }
      cacheOsmPlaces(cacheKey, places);
      res.json({ places, source: 'openstreetmap' });
    } catch {
      res.json({ places: [], source: 'openstreetmap', warning: 'Could not reach OpenStreetMap right now.' });
    }
  });

  // Sync verified player wallet session from persisted Firestore snapshot if ledger is fresh
  app.post('/api/economy/session', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const existed = ledger.has(user.uid);
    const wallet = getOrCreateWallet(user.uid);

    if (req.body && typeof req.body === 'object') {
      const b = req.body as Partial<WalletState>;
      if (typeof b.username === 'string' && b.username.trim()) {
        wallet.username = b.username.trim().slice(0, 24);
      } else if (wallet.username === 'Traveler' && user.displayName) {
        wallet.username = user.displayName.slice(0, 24);
      }
      if (!existed) {
        if (typeof b.coins === 'number' && Number.isFinite(b.coins)) {
          wallet.coins = Math.max(0, Math.min(100_000, Math.floor(b.coins)));
        }
        if (typeof b.diamonds === 'number' && Number.isFinite(b.diamonds)) {
          wallet.diamonds = Math.max(0, Math.min(100_000, Math.floor(b.diamonds)));
        }
        if (typeof b.health === 'number' && Number.isFinite(b.health)) {
          wallet.health = Math.max(10, Math.min(100, Math.floor(b.health)));
        }
        if (typeof b.spinTokens === 'number' && Number.isFinite(b.spinTokens)) {
          wallet.spinTokens = Math.max(0, Math.min(500, Math.floor(b.spinTokens)));
        }
        if (typeof b.xp === 'number' && Number.isFinite(b.xp)) {
          wallet.xp = Math.max(0, Math.min(1_000_000, Math.floor(b.xp)));
          wallet.level = Math.max(1, Math.floor(wallet.xp / 250) + 1);
        }
        if (typeof b.dailyStreak === 'number' && Number.isFinite(b.dailyStreak)) {
          wallet.dailyStreak = Math.max(0, Math.min(3650, Math.floor(b.dailyStreak)));
        }
        if (typeof b.lastDailyClaim === 'string') {
          wallet.lastDailyClaim = b.lastDailyClaim.slice(0, 20);
        }
        if (Array.isArray(b.inventory)) {
          const merged = new Set([...INITIAL_INVENTORY, 'veh_free_bike', ...b.inventory.filter((x) => typeof x === 'string')]);
          wallet.inventory = Array.from(merged).slice(0, 200);
        }
        if (Array.isArray(b.gymMemberships)) {
          wallet.gymMemberships = b.gymMemberships.filter((x) => typeof x === 'string').slice(0, 10);
        }
        if (b.consumables && typeof b.consumables === 'object') {
          wallet.consumables = b.consumables;
        }
        if (typeof b.ownedLuxuryHome === 'boolean') {
          wallet.ownedLuxuryHome = b.ownedLuxuryHome;
        }
        if (b.vehicleColors && typeof b.vehicleColors === 'object') {
          wallet.vehicleColors = b.vehicleColors;
        }
        if (Array.isArray(b.completedQuests)) {
          wallet.completedQuests = b.completedQuests.filter((x) => typeof x === 'string').slice(0, 100);
        }
      }
      scheduleSaveLedger();
    }

    res.json({
      coins: wallet.coins,
      diamonds: wallet.diamonds,
      health: wallet.health,
      spinTokens: wallet.spinTokens,
      xp: wallet.xp,
      level: wallet.level,
      dailyStreak: wallet.dailyStreak,
      lastDailyClaim: wallet.lastDailyClaim,
      inventory: wallet.inventory,
      gymMemberships: wallet.gymMemberships,
      consumables: wallet.consumables,
      ownedLuxuryHome: wallet.ownedLuxuryHome,
      vehicleColors: wallet.vehicleColors,
      completedQuests: wallet.completedQuests,
      collectiblesCount: wallet.collectiblesCount,
      playtimeSeconds: wallet.playtimeSeconds,
      districtsVisited: wallet.districtsVisited,
    });
  });

  // Periodic playtime & visited district heartbeat for leaderboards
  app.post('/api/economy/heartbeat', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    const rawDelta = typeof req.body?.deltaSeconds === 'number' && Number.isFinite(req.body.deltaSeconds)
      ? Math.floor(req.body.deltaSeconds)
      : 0;
    const delta = Math.max(0, Math.min(60, rawDelta));
    if (delta > 0) {
      wallet.playtimeSeconds += delta;
    }
    const districtId = typeof req.body?.district === 'string' ? req.body.district.slice(0, 32) : '';
    if (VALID_DISTRICT_IDS.has(districtId) && !wallet.districtsVisited.includes(districtId)) {
      wallet.districtsVisited.push(districtId);
    }
    const uname = typeof req.body?.username === 'string' ? req.body.username.trim().slice(0, 24) : '';
    if (uname) {
      wallet.username = uname;
    }
    scheduleSaveLedger();
    res.json({
      playtimeSeconds: wallet.playtimeSeconds,
      districtsVisited: wallet.districtsVisited,
    });
  });

  // Claim Daily Reward
  app.post('/api/economy/daily', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    const today = new Date().toISOString().slice(0, 10);
    if (wallet.lastDailyClaim === today) {
      res.status(400).json({ error: 'Daily bonus already claimed today.' });
      return;
    }
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    wallet.dailyStreak = wallet.lastDailyClaim === yesterday ? wallet.dailyStreak + 1 : 1;
    wallet.lastDailyClaim = today;
    const reward = wallet.dailyStreak % 7 === 0 ? 250 : 60 + Math.min(wallet.dailyStreak, 6) * 15;
    const xpGained = 50;
    wallet.coins += reward;
    applyXp(wallet, xpGained);
    scheduleSaveLedger();

    res.json({
      reward,
      xpGained,
      coins: wallet.coins,
      diamonds: wallet.diamonds,
      health: wallet.health,
      spinTokens: wallet.spinTokens,
      xp: wallet.xp,
      level: wallet.level,
      dailyStreak: wallet.dailyStreak,
      lastDailyClaim: wallet.lastDailyClaim,
    });
  });

  // Authoritative Catalog Purchase (Coins or Diamonds)
  app.post('/api/economy/purchase', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const vehicleColor = typeof req.body?.vehicleColor === 'string' ? req.body.vehicleColor.slice(0, 24) : '';

    const shopItem = SHOP_ITEMS.find((i) => i.id === itemId);
    const emoteItem = EMOTES_CATALOG.find((e) => e.id === itemId);

    if (!shopItem && !emoteItem) {
      res.status(404).json({ error: 'Catalog item not found.' });
      return;
    }

    const price = shopItem ? shopItem.price : emoteItem!.price;
    const currency = shopItem?.currency || 'coins';
    const itemName = shopItem ? shopItem.name : emoteItem!.name;
    const category = shopItem ? shopItem.category : 'emote';
    const repeatable = category === 'tea' || category === 'pet' || category === 'furniture' || category === 'supermarket';

    if (!repeatable && wallet.inventory.includes(itemId)) {
      res.status(400).json({ error: 'You already own this item.' });
      return;
    }
    if (currency === 'diamonds') {
      if (wallet.diamonds < price) {
        res.status(400).json({ error: `Not enough Diamonds. Need ${price} Diamonds.` });
        return;
      }
      wallet.diamonds -= price;
    } else {
      if (wallet.coins < price) {
        res.status(400).json({ error: `Not enough Kerala Coins. Need ${price} Coins.` });
        return;
      }
      wallet.coins -= price;
    }

    if (!wallet.inventory.includes(itemId)) {
      wallet.inventory.push(itemId);
    }
    if (category === 'supermarket' || category === 'tea') {
      wallet.consumables[itemId] = (wallet.consumables[itemId] || 0) + 1;
      if (shopItem?.healthBoost) {
        wallet.health = Math.min(100, wallet.health + shopItem.healthBoost);
      }
    }
    if (category === 'gym' && !wallet.gymMemberships.includes(itemId)) {
      wallet.gymMemberships.push(itemId);
    }
    if (itemId === 'home_luxury_5star') {
      wallet.ownedLuxuryHome = true;
    }
    if (category === 'vehicle' && vehicleColor) {
      wallet.vehicleColors[itemId] = vehicleColor;
    }

    const xpGained = category === 'tea' || category === 'supermarket' ? 15 : 25;
    applyXp(wallet, xpGained);
    scheduleSaveLedger();

    res.json({
      itemId,
      itemName,
      category,
      price,
      currency,
      coins: wallet.coins,
      diamonds: wallet.diamonds,
      health: wallet.health,
      spinTokens: wallet.spinTokens,
      xp: wallet.xp,
      level: wallet.level,
      inventory: wallet.inventory,
      gymMemberships: wallet.gymMemberships,
      consumables: wallet.consumables,
      ownedLuxuryHome: wallet.ownedLuxuryHome,
      vehicleColors: wallet.vehicleColors,
    });
  });

  // Set custom paint color on an owned vehicle
  app.post('/api/economy/vehicle-color', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    const vehicleId = typeof req.body?.vehicleId === 'string' ? req.body.vehicleId.slice(0, 48) : '';
    const color = typeof req.body?.color === 'string' ? req.body.color.slice(0, 24) : '';
    if (!vehicleId || !/^#[0-9a-fA-F]{6}$/.test(color)) {
      res.status(400).json({ error: 'Valid vehicleId and hex color required.' });
      return;
    }
    if (!wallet.inventory.includes(vehicleId)) {
      res.status(403).json({ error: 'Vehicle not owned.' });
      return;
    }
    wallet.vehicleColors[vehicleId] = color;
    scheduleSaveLedger();
    res.json({ vehicleColors: wallet.vehicleColors });
  });

  // Mystery Box Question Validation -> Unlocks Spin Wheel Token
  app.post('/api/economy/mystery-answer', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId : '';
    const answerIndex = typeof req.body?.answerIndex === 'number' ? Math.floor(req.body.answerIndex) : -1;

    const now = Date.now();
    const cooldownUntil = wallet.cooldowns.mystery_wrong_until || 0;
    if (now < cooldownUntil) {
      res.status(429).json({
        error: `Please wait ${Math.ceil((cooldownUntil - now) / 1000)}s before trying another Mystery Box.`,
        retryAfterMs: cooldownUntil - now,
      });
      return;
    }

    const q = MYSTERY_QUESTIONS.find((item) => item.id === questionId);
    if (!q) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    if (answerIndex === q.correctIndex) {
      wallet.spinTokens = Math.min(20, wallet.spinTokens + 1);
      applyXp(wallet, 20);
      scheduleSaveLedger();
      res.json({
        correct: true,
        spinTokens: wallet.spinTokens,
        xp: wallet.xp,
        level: wallet.level,
      });
      return;
    }

    wallet.cooldowns.mystery_wrong_until = now + 8000;
    scheduleSaveLedger();
    res.json({
      correct: false,
      correctIndex: q.correctIndex,
      correctOption: q.options[q.correctIndex],
      cooldownMs: 8000,
    });
  });

  // Spin Reward Wheel (Server-authoritative cryptographic RNG over 5 exact slices)
  app.post('/api/economy/spin', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    if (wallet.spinTokens < 1) {
      res.status(400).json({ error: 'Open a Mystery Box and answer correctly to earn a Spin Wheel turn!' });
      return;
    }

    wallet.spinTokens -= 1;
    const sliceIndex = crypto.randomInt(0, SPIN_WHEEL_SLICES.length);
    const slice = SPIN_WHEEL_SLICES[sliceIndex];
    if (slice.rewardType === 'diamonds') {
      wallet.diamonds += slice.amount;
    } else {
      wallet.coins += slice.amount;
    }
    applyXp(wallet, 25);
    scheduleSaveLedger();

    res.json({
      sliceIndex,
      slice,
      coins: wallet.coins,
      diamonds: wallet.diamonds,
      spinTokens: wallet.spinTokens,
      xp: wallet.xp,
      level: wallet.level,
    });
  });

  // Gift Tea / Samosa / Supermarket item to a friend (deducts sender coins)
  app.post('/api/economy/gift', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid : '';
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    if (!targetUid || targetUid === user.uid) {
      res.status(400).json({ error: 'Valid friend recipient required.' });
      return;
    }
    const shopItem = SHOP_ITEMS.find((i) => i.id === itemId && (i.category === 'tea' || i.category === 'supermarket'));
    if (!shopItem) {
      res.status(404).json({ error: 'Giftable menu item not found.' });
      return;
    }
    if (wallet.coins < shopItem.price) {
      res.status(400).json({ error: `Not enough coins to gift ${shopItem.name} (${shopItem.price} coins).` });
      return;
    }

    wallet.coins -= shopItem.price;
    applyXp(wallet, 20);
    scheduleSaveLedger();

    const targetClient = clients.get(targetUid);
    const senderName = clients.get(user.uid)?.player.username || user.displayName || 'Friend';
    if (targetClient && !targetClient.blockedUids.includes(user.uid) && targetClient.ws.readyState === WebSocket.OPEN) {
      targetClient.ws.send(
        JSON.stringify({
          type: 'gift:received',
          fromUid: user.uid,
          fromName: senderName,
          itemId: shopItem.id,
          itemName: shopItem.name,
          healthBoost: shopItem.healthBoost || 10,
        })
      );
    }

    res.json({
      itemId: shopItem.id,
      itemName: shopItem.name,
      price: shopItem.price,
      coins: wallet.coins,
      diamonds: wallet.diamonds,
      xp: wallet.xp,
      level: wallet.level,
      deliveredOnline: Boolean(targetClient),
    });
  });

  // Hospital Healing & Health Updates (consume snack or playful injury damage/heal)
  app.post('/api/economy/heal', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    wallet.health = 100;
    applyXp(wallet, 10);
    scheduleSaveLedger();
    res.json({ health: wallet.health, xp: wallet.xp, level: wallet.level });
  });

  app.post('/api/economy/health-update', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    const delta = typeof req.body?.delta === 'number' && Number.isFinite(req.body.delta)
      ? Math.max(-35, Math.min(50, Math.floor(req.body.delta)))
      : 0;
    const itemId = typeof req.body?.consumeItemId === 'string' ? req.body.consumeItemId : '';
    if (itemId) {
      const count = wallet.consumables[itemId] || 0;
      if (count <= 0) {
        res.status(400).json({ error: 'Item not in your bag.' });
        return;
      }
      wallet.consumables[itemId] = count - 1;
      const item = SHOP_ITEMS.find((i) => i.id === itemId);
      wallet.health = Math.min(100, wallet.health + (item?.healthBoost || 15));
    } else {
      wallet.health = Math.max(15, Math.min(100, wallet.health + delta));
    }
    scheduleSaveLedger();
    res.json({ health: wallet.health, consumables: wallet.consumables });
  });

  // Authoritative Activity / Quest / Mini-game Reward
  app.post('/api/economy/reward', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: VerifiedUser }).authUser;
    const wallet = getOrCreateWallet(user.uid);
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const questId = typeof req.body?.questId === 'string' ? req.body.questId : '';
    const score = typeof req.body?.score === 'number' && Number.isFinite(req.body.score)
      ? Math.max(0, Math.min(10000, Math.floor(req.body.score)))
      : 0;

    const now = Date.now();
    const last = wallet.cooldowns[action] || 0;
    const minCooldown =
      action === 'world_coin' || action === 'flower' || action === 'fruit' || action === 'diamond'
        ? 650
        : action === 'district_discover'
        ? 1500
        : action === 'quest'
        ? 500
        : 2500;
    if (now - last < minCooldown) {
      res.status(429).json({ error: 'Action cooldown active.' });
      return;
    }
    wallet.cooldowns[action] = now;

    let coinsGained = 0;
    let diamondsGained = 0;
    let xpGained = 0;
    let reason = 'Kerala Activity';

    if (action === 'world_coin') {
      coinsGained = 10;
      xpGained = 8;
      wallet.collectiblesCount += 1;
      reason = 'World Coin Collected';
    } else if (action === 'coconut') {
      coinsGained = 15;
      xpGained = 20;
      wallet.collectiblesCount += 1;
      reason = 'Coconut Harvest';
    } else if (action === 'treasure') {
      coinsGained = 35;
      xpGained = 30;
      wallet.collectiblesCount += 1;
      reason = 'Hidden Coin Treasure';
    } else if (action === 'diamond') {
      diamondsGained = 1;
      xpGained = 25;
      wallet.collectiblesCount += 1;
      reason = 'World Diamond Collected';
    } else if (action === 'flower') {
      coinsGained = 12;
      xpGained = 14;
      wallet.collectiblesCount += 1;
      reason = 'Kerala Flower Picked';
    } else if (action === 'fruit') {
      coinsGained = 15;
      xpGained = 16;
      wallet.collectiblesCount += 1;
      reason = 'Malabar Fruit Harvested';
    } else if (action === 'district_discover') {
      coinsGained = 30;
      xpGained = 45;
      const distId = typeof req.body?.districtId === 'string' ? req.body.districtId.slice(0, 32) : '';
      if (VALID_DISTRICT_IDS.has(distId) && !wallet.districtsVisited.includes(distId)) {
        wallet.districtsVisited.push(distId);
      }
      reason = 'District Discovered';
    } else if (action === 'photo_snap') {
      coinsGained = 20;
      xpGained = 25;
      reason = 'Scenic Photo Taken';
    } else if (action === 'workout_complete') {
      coinsGained = 20;
      xpGained = 35;
      reason = 'Gym Workout Completed';
    } else if (action === 'festival_bonus') {
      coinsGained = 80;
      xpGained = 60;
      reason = 'Kerala Festival Celebration';
    } else if (action === 'minigame_win' || action === 'minigame_play') {
      const won = action === 'minigame_win';
      coinsGained = won ? Math.min(120, 45 + Math.floor(score * 0.25)) : 20;
      xpGained = won ? 80 : 30;
      reason = won ? 'Mini-Game Victory' : 'Mini-Game Participation';
    } else if (action === 'quest') {
      const q = QUESTS_CATALOG.find((x) => x.id === questId);
      if (!q) {
        res.status(404).json({ error: 'Quest not found.' });
        return;
      }
      if (wallet.completedQuests.includes(q.id)) {
        res.status(400).json({ error: 'Quest already claimed.' });
        return;
      }
      wallet.completedQuests.push(q.id);
      coinsGained = q.rewardCoins;
      xpGained = q.rewardXp;
      reason = q.title;
    } else {
      res.status(400).json({ error: 'Unsupported reward action.' });
      return;
    }

    wallet.coins += coinsGained;
    wallet.diamonds += diamondsGained;
    applyXp(wallet, xpGained);
    scheduleSaveLedger();

    res.json({
      coinsGained,
      diamondsGained,
      xpGained,
      reason,
      coins: wallet.coins,
      diamonds: wallet.diamonds,
      health: wallet.health,
      spinTokens: wallet.spinTokens,
      xp: wallet.xp,
      level: wallet.level,
      completedQuests: wallet.completedQuests,
      collectiblesCount: wallet.collectiblesCount,
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let authedUid: string | null = null;

    ws.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'auth') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        const verified = await verifyFirebaseIdToken(token);
        if (!verified || !verified.emailVerified) {
          ws.send(JSON.stringify({ type: 'chat:error', error: 'Verified account required.' }));
          ws.close();
          return;
        }
        authedUid = verified.uid;
        const wallet = getOrCreateWallet(authedUid);
        const VALID_PET_ANIMS = new Set(['idle', 'walk', 'run', 'interact']);
        const spawnX = typeof msg.x === 'number' ? msg.x : -22;
        const spawnZ = typeof msg.z === 'number' ? msg.z : 8;
        const fallbackLoc = getNearestLocation(spawnX, spawnZ);
        const playerName = String(msg.username || verified.displayName || 'Traveler').slice(0, 24);
        wallet.username = playerName;
        if (VALID_DISTRICT_IDS.has(typeof msg.district === 'string' ? msg.district : '') && !wallet.districtsVisited.includes(String(msg.district))) {
          wallet.districtsVisited.push(String(msg.district));
        }
        scheduleSaveLedger();
        const player: RemotePlayerState = {
          uid: authedUid,
          username: playerName,
          level: wallet.level,
          x: spawnX,
          y: typeof msg.y === 'number' ? msg.y : 0.4,
          z: spawnZ,
          ry: typeof msg.ry === 'number' ? msg.ry : Math.PI,
          anim: (typeof msg.anim === 'string' ? msg.anim : 'idle') as AnimationState,
          district: typeof msg.district === 'string' ? msg.district : 'ernakulam',
          locationId: typeof msg.locationId === 'string' && msg.locationId ? msg.locationId.slice(0, 64) : fallbackLoc.id,
          locationName: typeof msg.locationName === 'string' && msg.locationName ? msg.locationName.slice(0, 80) : fallbackLoc.name,
          avatar: (msg.avatar as AvatarConfig) || DEFAULT_AVATAR,
          ...(typeof msg.activeVehicle === 'string' && msg.activeVehicle ? { activeVehicle: msg.activeVehicle.slice(0, 40) } : {}),
          ...(typeof msg.vehicleColor === 'string' && msg.vehicleColor ? { vehicleColor: msg.vehicleColor.slice(0, 24) } : {}),
          ...(typeof msg.passengerOfUid === 'string' && msg.passengerOfUid ? { passengerOfUid: msg.passengerOfUid.slice(0, 64) } : {}),
          ...(typeof msg.activePet === 'string' && msg.activePet ? { activePet: msg.activePet.slice(0, 32) } : {}),
          ...(typeof msg.activePetName === 'string' && msg.activePetName ? { activePetName: msg.activePetName.slice(0, 24) } : {}),
          ...(typeof msg.activePetColor === 'string' && msg.activePetColor ? { activePetColor: msg.activePetColor.slice(0, 16) } : {}),
          activePetAnim:
            typeof msg.activePetAnim === 'string' && VALID_PET_ANIMS.has(msg.activePetAnim)
              ? (msg.activePetAnim as RemotePlayerState['activePetAnim'])
              : 'idle',
          allowInteractions: msg.allowInteractions !== false,
          shareLocation: msg.shareLocation !== false,
          showNearby: msg.showNearby !== false,
        };
        const blockedUids = Array.isArray(msg.blockedUids)
          ? msg.blockedUids.filter((u): u is string => typeof u === 'string')
          : [];

        clients.set(authedUid, {
          ws,
          uid: authedUid,
          blockedUids,
          player,
          lastMoveAt: 0,
          lastChatAt: 0,
        });

        ws.send(
          JSON.stringify({
            type: 'world:snapshot',
            players: Array.from(clients.values())
              .filter((c) => c.uid !== authedUid)
              .map((c) => c.player),
          })
        );

        broadcastAll({ type: 'player:joined', player }, authedUid);
        return;
      }

      if (!authedUid) return;
      const client = clients.get(authedUid);
      if (!client) return;

      if (msg.type === 'move') {
        const now = Date.now();
        if (now - client.lastMoveAt < 35) return;
        client.lastMoveAt = now;
        if (typeof msg.x === 'number') client.player.x = Math.max(-160, Math.min(180, msg.x));
        if (typeof msg.y === 'number') client.player.y = Math.max(-10, Math.min(80, msg.y));
        if (typeof msg.z === 'number') client.player.z = Math.max(-330, Math.min(250, msg.z));
        if (typeof msg.ry === 'number') client.player.ry = msg.ry;
        if (typeof msg.anim === 'string') client.player.anim = msg.anim as AnimationState;
        if (typeof msg.district === 'string') client.player.district = msg.district;
        if (typeof msg.locationId === 'string' && msg.locationId) {
          client.player.locationId = msg.locationId.slice(0, 64);
        } else {
          client.player.locationId = getNearestLocation(client.player.x, client.player.z).id;
        }
        if (typeof msg.locationName === 'string' && msg.locationName) {
          client.player.locationName = msg.locationName.slice(0, 80);
        } else {
          client.player.locationName = getNearestLocation(client.player.x, client.player.z).name;
        }
        if (msg.avatar && typeof msg.avatar === 'object') client.player.avatar = msg.avatar as AvatarConfig;
        if (typeof msg.activeVehicle === 'string' && msg.activeVehicle) {
          client.player.activeVehicle = msg.activeVehicle.slice(0, 40);
        } else if (msg.activeVehicle === null || msg.activeVehicle === undefined) {
          client.player.activeVehicle = undefined;
        }
        if (typeof msg.passengerOfUid === 'string' && msg.passengerOfUid) {
          client.player.passengerOfUid = msg.passengerOfUid.slice(0, 64);
        } else if (msg.passengerOfUid === null) {
          client.player.passengerOfUid = undefined;
        }
        if (typeof msg.vehicleColor === 'string' && msg.vehicleColor) {
          client.player.vehicleColor = msg.vehicleColor.slice(0, 24);
        }
        if (typeof msg.activePet === 'string' && msg.activePet) {
          client.player.activePet = msg.activePet.slice(0, 32);
        } else if (msg.activePet === null || msg.activePet === undefined) {
          client.player.activePet = undefined;
        }
        if (typeof msg.activePetName === 'string' && msg.activePetName) {
          client.player.activePetName = msg.activePetName.slice(0, 24);
        } else if (msg.activePetName === null || msg.activePetName === undefined) {
          client.player.activePetName = undefined;
        }
        if (typeof msg.activePetColor === 'string' && msg.activePetColor) {
          client.player.activePetColor = msg.activePetColor.slice(0, 16);
        } else if (msg.activePetColor === null || msg.activePetColor === undefined) {
          client.player.activePetColor = undefined;
        }
        if (typeof msg.activePetAnim === 'string' && ['idle', 'walk', 'run', 'interact'].includes(msg.activePetAnim)) {
          client.player.activePetAnim = msg.activePetAnim as RemotePlayerState['activePetAnim'];
        }
        if (typeof msg.allowInteractions === 'boolean') {
          client.player.allowInteractions = msg.allowInteractions;
        }
        if (typeof msg.shareLocation === 'boolean') {
          client.player.shareLocation = msg.shareLocation;
        }
        if (typeof msg.showNearby === 'boolean') {
          client.player.showNearby = msg.showNearby;
        }

        broadcastAll(
          {
            type: 'player:moved',
            ...client.player,
          },
          authedUid
        );
        return;
      }

      if (msg.type === 'emote') {
        const anim = (typeof msg.anim === 'string' ? msg.anim : 'wave') as AnimationState;
        client.player.anim = anim;
        broadcastAll({ type: 'player:emote', uid: authedUid, anim }, authedUid);
        return;
      }

      if (msg.type === 'safety:sync') {
        if (Array.isArray(msg.blockedUids)) {
          client.blockedUids = msg.blockedUids.filter((u): u is string => typeof u === 'string');
        }
        return;
      }

      if (msg.type === 'chat') {
        const now = Date.now();
        if (now - client.lastChatAt < 700) {
          ws.send(JSON.stringify({ type: 'chat:error', error: 'Slow down a moment before chatting again.' }));
          return;
        }
        const { clean, error } = moderateChatMessage(String(msg.text || ''));
        if (error) {
          ws.send(JSON.stringify({ type: 'chat:error', error }));
          return;
        }
        client.lastChatAt = now;
        const channel = (typeof msg.channel === 'string' ? msg.channel : 'nearby') as ChatMessagePayload['channel'];
        const recipientUid = typeof msg.recipientUid === 'string' ? msg.recipientUid : undefined;

        const payload: ChatMessagePayload = {
          id: crypto.randomUUID(),
          channel,
          district: client.player.district,
          senderUid: authedUid,
          senderName: client.player.username,
          ...(recipientUid ? { recipientUid } : {}),
          text: clean,
          timestamp: now,
        };

        if (channel === 'dm' && recipientUid) {
          const target = clients.get(recipientUid);
          ws.send(JSON.stringify({ type: 'chat:message', ...payload }));
          if (target && !target.blockedUids.includes(authedUid) && target.ws.readyState === WebSocket.OPEN) {
            target.ws.send(JSON.stringify({ type: 'chat:message', ...payload }));
          }
          return;
        }

        const serialized = JSON.stringify({ type: 'chat:message', ...payload });
        for (const [, other] of clients.entries()) {
          if (other.blockedUids.includes(authedUid)) continue;
          if (channel === 'district' && other.player.district !== client.player.district) continue;
          if (channel === 'nearby') {
            const dx = other.player.x - client.player.x;
            const dz = other.player.z - client.player.z;
            if (dx * dx + dz * dz > 55 * 55) continue;
          }
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(serialized);
          }
        }
        return;
      }

      if (msg.type === 'interact:request') {
        const targetUid = typeof msg.targetUid === 'string' ? msg.targetUid : '';
        const interactType = (typeof msg.interactType === 'string' ? msg.interactType : 'highfive') as InteractionPrompt['type'];
        const target = clients.get(targetUid);
        if (!target || target.blockedUids.includes(authedUid)) return;
        if (!target.player.allowInteractions) {
          ws.send(
            JSON.stringify({
              type: 'chat:error',
              error: `${target.player.username} has social interaction requests disabled.`,
            })
          );
          return;
        }
        if (target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(
            JSON.stringify({
              type: 'interact:request',
              id: crypto.randomUUID(),
              fromUid: authedUid,
              fromName: client.player.username,
              interactType,
              ...(typeof msg.locationId === 'string' ? { locationId: msg.locationId.slice(0, 48) } : {}),
              ...(typeof msg.locationName === 'string' ? { locationName: msg.locationName.slice(0, 64) } : {}),
              ...(typeof msg.x === 'number' ? { x: msg.x } : {}),
              ...(typeof msg.z === 'number' ? { z: msg.z } : {}),
            })
          );
        }
        return;
      }

      if (msg.type === 'interact:response') {
        const toUid = typeof msg.toUid === 'string' ? msg.toUid : '';
        const accepted = Boolean(msg.accepted);
        const interactType = String(msg.interactType || 'highfive');
        const requester = clients.get(toUid);
        if (requester && requester.ws.readyState === WebSocket.OPEN) {
          requester.ws.send(
            JSON.stringify({
              type: 'interact:result',
              fromUid: authedUid,
              fromName: client.player.username,
              accepted,
              interactType,
              ...(typeof msg.locationName === 'string' ? { locationName: msg.locationName.slice(0, 64) } : {}),
            })
          );
        }
        return;
      }

      if (msg.type === 'rtc:signal') {
        const toUid = typeof msg.toUid === 'string' ? msg.toUid.slice(0, 64) : '';
        if (!toUid || toUid === authedUid || !msg.signal || typeof msg.signal !== 'object') return;
        const target = clients.get(toUid);
        if (!target || target.blockedUids.includes(authedUid)) return;
        if (target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(
            JSON.stringify({
              type: 'rtc:signal',
              fromUid: authedUid,
              fromName: client.player.username,
              signal: msg.signal,
            })
          );
        }
      }
    });

    ws.on('close', () => {
      if (authedUid) {
        clients.delete(authedUid);
        broadcastAll({ type: 'player:left', uid: authedUid });
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MY KERALA 3D server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MY KERALA 3D server:', err);
  process.exit(1);
});
