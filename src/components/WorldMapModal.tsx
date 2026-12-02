import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  DistrictInfo,
  MapLocation,
  MapLocationCategory,
  PlayerPublicProfile,
  RemotePlayerState,
} from '../game/types';
import { KERALA_DISTRICTS, WORLD_LOCATIONS } from '../game/worldData';
import {
  ArrowLeft,
  BedDouble,
  BookmarkCheck,
  BookmarkPlus,
  Camera,
  Coffee,
  Compass,
  Flame,
  Globe,
  Landmark,
  Loader2,
  MapPin,
  Mountain,
  Navigation,
  Play,
  Search,
  Settings,
  Ship,
  ShoppingBag,
  Sparkles,
  Trees,
  Users,
  Utensils,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type MapFilterId =
  | 'all'
  | 'tea_shop'
  | 'restaurant'
  | 'lodge'
  | 'shop'
  | 'party'
  | 'attraction'
  | 'beach'
  | 'hill_station'
  | 'backwater'
  | 'park'
  | 'adventure_park'
  | 'masjid'
  | 'hospital'
  | 'supermarket'
  | 'gym'
  | 'car_showroom'
  | 'bike_showroom';

interface FilterDef {
  id: MapFilterId;
  label: string;
  icon: React.ReactNode;
}

const MAP_FILTERS: FilterDef[] = [
  { id: 'all', label: 'All Locations', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'tea_shop', label: 'Tea Shops', icon: <Coffee className="w-3.5 h-3.5" /> },
  { id: 'park', label: 'Parks', icon: <Trees className="w-3.5 h-3.5" /> },
  { id: 'adventure_park', label: 'Adventure & Pool', icon: <Waves className="w-3.5 h-3.5" /> },
  { id: 'party', label: 'Party Places', icon: <Flame className="w-3.5 h-3.5" /> },
  { id: 'masjid', label: 'Masjid', icon: <Landmark className="w-3.5 h-3.5" /> },
  { id: 'hospital', label: 'Hospital', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'supermarket', label: 'Supermarket', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
  { id: 'gym', label: 'Gyms', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'car_showroom', label: 'Car Showroom', icon: <Navigation className="w-3.5 h-3.5" /> },
  { id: 'bike_showroom', label: 'Bike Showroom', icon: <Navigation className="w-3.5 h-3.5" /> },
  { id: 'beach', label: 'Beaches', icon: <Waves className="w-3.5 h-3.5" /> },
  { id: 'hill_station', label: 'Hill Stations', icon: <Mountain className="w-3.5 h-3.5" /> },
  { id: 'backwater', label: 'Backwaters', icon: <Ship className="w-3.5 h-3.5" /> },
  { id: 'lodge', label: 'Lodges', icon: <BedDouble className="w-3.5 h-3.5" /> },
  { id: 'attraction', label: 'Attractions', icon: <Camera className="w-3.5 h-3.5" /> },
];

// Primary hub IDs that stay labeled even when zoomed all the way out
const OVERVIEW_LABEL_IDS = new Set([
  'ksd_bekal_fort',
  'knr_muzhappilangad',
  'wyd_chembra_peak',
  'kkd_beach',
  'mlp_nilambur',
  'pkd_malampuzha',
  'tsr_athirappilly',
  'ekm_fort_kochi',
  'idk_munnar',
  'ktm_kumarakom',
  'alp_backwaters',
  'pta_gavi',
  'klm_ashtamudi',
  'tvm_kovalam',
  'tvm_varkala',
]);

// Exact projection matching keralaLatLngToMapPct in worldData.ts inside an 800x1000 SVG
function toSvgX(lng: number): number {
  return (6 + ((lng - 74.6) / 3.1) * 88) * 8;
}
function toSvgY(lat: number): number {
  return (5 + ((12.85 - lat) / 4.7) * 90) * 10;
}
function polyPts(coords: Array<[number, number]>): string {
  return coords.map(([lat, lng]) => `${toSvgX(lng).toFixed(1)},${toSvgY(lat).toFixed(1)}`).join(' ');
}

interface DistrictGeoShape {
  id: string;
  fill: string;
  hoverFill: string;
  labelLat: number;
  labelLng: number;
  poly: Array<[number, number]>;
}

const DISTRICT_SHAPES: DistrictGeoShape[] = [
  {
    id: 'kasaragod',
    fill: '#5D9B52',
    hoverFill: '#74B468',
    labelLat: 12.50,
    labelLng: 75.08,
    poly: [
      [12.82, 74.88],
      [12.80, 75.16],
      [12.56, 75.35],
      [12.30, 75.32],
      [12.14, 75.12],
      [12.40, 74.98],
      [12.66, 74.90],
    ],
  },
  {
    id: 'kannur',
    fill: '#6AA75A',
    hoverFill: '#81BD70',
    labelLat: 11.98,
    labelLng: 75.50,
    poly: [
      [12.30, 75.32],
      [12.16, 75.66],
      [11.88, 75.86],
      [11.68, 75.68],
      [11.72, 75.47],
      [11.96, 75.31],
      [12.14, 75.12],
    ],
  },
  {
    id: 'wayanad',
    fill: '#468247',
    hoverFill: '#5B9B5C',
    labelLat: 11.69,
    labelLng: 76.10,
    poly: [
      [11.96, 75.86],
      [11.90, 76.30],
      [11.64, 76.42],
      [11.46, 76.22],
      [11.50, 75.86],
      [11.74, 75.78],
    ],
  },
  {
    id: 'kozhikode',
    fill: '#74AF5F',
    hoverFill: '#8AC575',
    labelLat: 11.42,
    labelLng: 75.78,
    poly: [
      [11.72, 75.47],
      [11.68, 75.68],
      [11.50, 75.86],
      [11.34, 76.02],
      [11.16, 75.94],
      [11.18, 75.80],
      [11.44, 75.66],
    ],
  },
  {
    id: 'malappuram',
    fill: '#65A456',
    hoverFill: '#7BBB6B',
    labelLat: 11.06,
    labelLng: 76.10,
    poly: [
      [11.34, 76.02],
      [11.42, 76.34],
      [11.16, 76.44],
      [10.88, 76.34],
      [10.74, 75.93],
      [11.02, 75.86],
      [11.18, 75.80],
    ],
  },
  {
    id: 'palakkad',
    fill: '#86B357',
    hoverFill: '#9BC86B',
    labelLat: 10.78,
    labelLng: 76.56,
    poly: [
      [11.16, 76.44],
      [11.12, 76.82],
      [10.78, 76.92],
      [10.48, 76.76],
      [10.58, 76.22],
      [10.88, 76.34],
    ],
  },
  {
    id: 'thrissur',
    fill: '#6FB05E',
    hoverFill: '#85C674',
    labelLat: 10.48,
    labelLng: 76.28,
    poly: [
      [10.88, 76.34],
      [10.58, 76.22],
      [10.48, 76.76],
      [10.22, 76.62],
      [10.20, 76.18],
      [10.54, 76.01],
      [10.74, 75.93],
    ],
  },
  {
    id: 'ernakulam',
    fill: '#5CA76B',
    hoverFill: '#72BE81',
    labelLat: 10.02,
    labelLng: 76.46,
    poly: [
      [10.22, 76.62],
      [10.20, 76.18],
      [9.94, 76.24],
      [9.78, 76.48],
      [9.96, 76.78],
      [10.16, 76.78],
    ],
  },
  {
    id: 'idukki',
    fill: '#3F7D49',
    hoverFill: '#54965F',
    labelLat: 9.84,
    labelLng: 77.04,
    poly: [
      [10.30, 76.78],
      [10.24, 77.26],
      [9.88, 77.32],
      [9.44, 77.24],
      [9.42, 76.84],
      [9.78, 76.76],
      [10.06, 76.76],
    ],
  },
  {
    id: 'kottayam',
    fill: '#6BAE66',
    hoverFill: '#81C47C',
    labelLat: 9.63,
    labelLng: 76.58,
    poly: [
      [9.94, 76.48],
      [9.78, 76.48],
      [9.78, 76.76],
      [9.48, 76.80],
      [9.42, 76.44],
      [9.64, 76.36],
    ],
  },
  {
    id: 'alappuzha',
    fill: '#58A87A',
    hoverFill: '#6EBE90',
    labelLat: 9.46,
    labelLng: 76.37,
    poly: [
      [9.88, 76.24],
      [9.64, 76.36],
      [9.42, 76.44],
      [9.14, 76.54],
      [9.14, 76.43],
      [9.48, 76.31],
    ],
  },
  {
    id: 'pathanamthitta',
    fill: '#4C8B50',
    hoverFill: '#62A366',
    labelLat: 9.28,
    labelLng: 76.88,
    poly: [
      [9.48, 76.80],
      [9.42, 77.24],
      [9.16, 77.20],
      [9.08, 76.74],
      [9.24, 76.58],
      [9.42, 76.56],
    ],
  },
  {
    id: 'kollam',
    fill: '#60A464',
    hoverFill: '#76BA7A',
    labelLat: 8.96,
    labelLng: 76.82,
    poly: [
      [9.14, 76.54],
      [9.08, 76.74],
      [9.16, 77.20],
      [8.82, 77.14],
      [8.78, 76.68],
      [8.88, 76.56],
    ],
  },
  {
    id: 'thiruvananthapuram',
    fill: '#6BB05F',
    hoverFill: '#81C675',
    labelLat: 8.54,
    labelLng: 76.96,
    poly: [
      [8.78, 76.68],
      [8.82, 77.14],
      [8.52, 77.24],
      [8.28, 77.14],
      [8.34, 76.97],
      [8.64, 76.73],
    ],
  },
];

function getCategoryIcon(category: MapLocationCategory) {
  switch (category) {
    case 'tea_shop':
      return <Coffee className="w-3.5 h-3.5" />;
    case 'restaurant':
      return <Utensils className="w-3.5 h-3.5" />;
    case 'lodge':
      return <BedDouble className="w-3.5 h-3.5" />;
    case 'shop':
    case 'supermarket':
      return <ShoppingBag className="w-3.5 h-3.5" />;
    case 'party':
      return <Flame className="w-3.5 h-3.5" />;
    case 'attraction':
    case 'masjid':
      return <Landmark className="w-3.5 h-3.5" />;
    case 'beach':
    case 'adventure_park':
      return <Waves className="w-3.5 h-3.5" />;
    case 'hill_station':
      return <Mountain className="w-3.5 h-3.5" />;
    case 'backwater':
      return <Ship className="w-3.5 h-3.5" />;
    case 'park':
      return <Trees className="w-3.5 h-3.5" />;
    case 'car_showroom':
    case 'bike_showroom':
      return <Navigation className="w-3.5 h-3.5" />;
    case 'hospital':
    case 'gym':
      return <Sparkles className="w-3.5 h-3.5" />;
    default:
      return <MapPin className="w-3.5 h-3.5" />;
  }
}

function getCategoryLabel(category: MapLocationCategory): string {
  switch (category) {
    case 'tea_shop':
      return 'Tea Shop & Cafe';
    case 'restaurant':
      return 'Local Restaurant';
    case 'lodge':
      return 'Lodge & Resort';
    case 'shop':
      return 'Local Shop & Market';
    case 'supermarket':
      return 'Supermarket';
    case 'party':
      return 'Party & Festival';
    case 'attraction':
      return 'Tourist Attraction';
    case 'beach':
      return 'Beach & Cliff';
    case 'hill_station':
      return 'Hill Station';
    case 'backwater':
      return 'Backwaters & Lake';
    case 'park':
      return 'Park & Sanctuary';
    case 'adventure_park':
      return 'Adventure Park & Pool';
    case 'masjid':
      return 'Masjid (Free Prayer Hall)';
    case 'hospital':
      return 'Care Hospital';
    case 'gym':
      return 'Fitness & Luxury Gym';
    case 'car_showroom':
      return 'Luxury Car Showroom';
    case 'bike_showroom':
      return 'Bike Showroom';
    default:
      return 'Town Hub';
  }
}

interface WorldStatsPlayer {
  uid: string;
  username: string;
  district: string;
  locationId?: string;
  locationName?: string;
  level: number;
}

interface WorldMapModalProps {
  currentDistrict?: DistrictInfo;
  playerPos?: { x: number; z: number };
  friendsSharingLocation?: PlayerPublicProfile[];
  onlinePlayers?: RemotePlayerState[];
  discoveredDistricts?: string[];
  customLocations?: MapLocation[];
  canSaveRealLocations?: boolean;
  isHomepagePreview?: boolean;
  onSaveRealLocation?: (location: MapLocation) => Promise<void>;
  onTravelToLocation: (location: MapLocation) => void;
  onSetWaypoint?: (location: MapLocation) => void;
  onFastTravelDistrict?: (district: DistrictInfo) => void;
  onJoinFriend?: (friend: PlayerPublicProfile) => void;
  onInviteFriendToLocation?: (friendUid: string, location: MapLocation) => void;
  onOpenSettings?: () => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  currentDistrict = KERALA_DISTRICTS[7],
  playerPos,
  friendsSharingLocation = [],
  onlinePlayers = [],
  discoveredDistricts = ['ernakulam'],
  customLocations = [],
  canSaveRealLocations = false,
  isHomepagePreview = false,
  onSaveRealLocation,
  onTravelToLocation,
  onSetWaypoint,
  onFastTravelDistrict,
  onJoinFriend,
  onInviteFriendToLocation,
  onOpenSettings,
  onClose,
}) => {
  const defaultLoc =
    WORLD_LOCATIONS.find((l) => l.districtId === currentDistrict.id) ||
    WORLD_LOCATIONS.find((l) => l.id === 'ekm_marine_drive') ||
    WORLD_LOCATIONS[0];

  const [filter, setFilter] = useState<MapFilterId>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredLocId, setHoveredLocId] = useState<string | null>(null);
  const [hoveredDistrictId, setHoveredDistrictId] = useState<string | null>(null);

  const [selectedLoc, setSelectedLoc] = useState<MapLocation>(defaultLoc);
  const [showDistrictDrawer, setShowDistrictDrawer] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);

  // OpenStreetMap live real Kerala places lookup
  const [osmResults, setOsmResults] = useState<MapLocation[]>([]);
  const [osmLoading, setOsmLoading] = useState(false);
  const [osmNotice, setOsmNotice] = useState<string | null>(null);
  const [savingPlace, setSavingPlace] = useState(false);

  // Live multiplayer stats
  const [statsPlayers, setStatsPlayers] = useState<WorldStatsPlayer[]>([]);

  // Pan & Zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    let active = true;
    const loadStats = async () => {
      try {
        const res = await fetch('/api/world/stats');
        if (!res.ok) return;
        const data = (await res.json()) as { players?: WorldStatsPlayer[] };
        if (active && Array.isArray(data.players)) {
          setStatsPlayers(data.players);
        }
      } catch {
        // Ignore transient polling errors
      }
    };
    void loadStats();
    const timer = window.setInterval(() => void loadStats(), 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Merge WORLD_LOCATIONS + saved Firestore realLocations + current OSM search results
  const allLocations = useMemo(() => {
    const byId = new Map<string, MapLocation>();
    for (const loc of WORLD_LOCATIONS) byId.set(loc.id, loc);
    for (const loc of customLocations) byId.set(loc.id, loc);
    for (const loc of osmResults) {
      if (!byId.has(loc.id)) byId.set(loc.id, loc);
    }
    return Array.from(byId.values());
  }, [customLocations, osmResults]);

  const savedIds = useMemo(() => new Set(customLocations.map((c) => c.id)), [customLocations]);

  // Merge WS onlinePlayers + /api/world/stats
  const mergedLivePlayers = useMemo(() => {
    const byUid = new Map<string, { uid: string; username: string; district: string; locationId?: string }>();
    for (const p of statsPlayers) {
      byUid.set(p.uid, {
        uid: p.uid,
        username: p.username,
        district: p.district,
        locationId: p.locationId,
      });
    }
    for (const p of onlinePlayers) {
      byUid.set(p.uid, {
        uid: p.uid,
        username: p.username,
        district: p.district,
        locationId: p.locationId,
      });
    }
    return Array.from(byUid.values());
  }, [statsPlayers, onlinePlayers]);

  const locationCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of mergedLivePlayers) {
      if (p.locationId) {
        map.set(p.locationId, (map.get(p.locationId) || 0) + 1);
      }
    }
    return map;
  }, [mergedLivePlayers]);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLocations.filter((loc) => {
      if (districtFilter !== 'all' && loc.districtId !== districtFilter) return false;
      if (filter !== 'all') {
        const matchesCat = loc.category === filter || Boolean(loc.tags?.includes(filter));
        if (!matchesCat) return false;
      }
      if (q) {
        const distName = KERALA_DISTRICTS.find((d) => d.id === loc.districtId)?.name.toLowerCase() || '';
        const matchesText =
          loc.name.toLowerCase().includes(q) ||
          loc.description.toLowerCase().includes(q) ||
          distName.includes(q) ||
          loc.activityLabel.toLowerCase().includes(q);
        if (!matchesText) return false;
      }
      return true;
    });
  }, [allLocations, districtFilter, filter, searchQuery]);

  const selectedDistrictObj = useMemo(
    () => KERALA_DISTRICTS.find((d) => d.id === selectedLoc.districtId) || KERALA_DISTRICTS[7],
    [selectedLoc.districtId]
  );

  // Nearest map coordinates for "YOU" pin
  const playerMapCoords = useMemo(() => {
    if (!playerPos) return null;
    let nearest = defaultLoc;
    let bestD2 = Infinity;
    for (const loc of allLocations) {
      const d2 = (loc.x - playerPos.x) ** 2 + (loc.z - playerPos.z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        nearest = loc;
      }
    }
    return { left: nearest.mapX, top: nearest.mapY };
  }, [playerPos, allLocations, defaultLoc]);

  const clampPan = (nx: number, ny: number, z: number) => {
    const maxOffset = Math.max(140, (z - 0.65) * 440);
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, nx)),
      y: Math.max(-maxOffset * 0.85, Math.min(maxOffset * 0.85, ny)),
    };
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(0.85, Math.min(2.8, Number((prev + delta).toFixed(2))));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDistrictFilter('all');
  };

  const focusOnLatLng = (mapX: number, mapY: number, targetZoom = 1.65) => {
    setZoom(targetZoom);
    const offsetX = (50 - mapX) * 4.2 * targetZoom;
    const offsetY = (50 - mapY) * 5.0 * targetZoom;
    setPan(clampPan(offsetX, offsetY, targetZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, select')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan(clampPan(dragRef.current.origX + dx, dragRef.current.origY + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const delta = e.deltaY < 0 ? 0.16 : -0.16;
    adjustZoom(delta);
  };

  const runOsmSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = searchQuery.trim();
    if (clean.length < 2) {
      setOsmNotice('Enter at least 2 characters to search real Kerala places.');
      return;
    }
    setOsmLoading(true);
    setOsmNotice(null);
    try {
      const qs = new URLSearchParams({ q: clean });
      if (districtFilter !== 'all') qs.set('district', districtFilter);
      const res = await fetch(`/api/places/search?${qs.toString()}`);
      const data = (await res.json()) as { places?: MapLocation[]; warning?: string };
      const places = Array.isArray(data.places) ? data.places : [];
      setOsmResults(places);
      if (places.length > 0) {
        setFilter('all');
        setSelectedLoc(places[0]);
        focusOnLatLng(places[0].mapX, places[0].mapY, 1.55);
        setOsmNotice(`Found ${places.length} real Kerala place(s) on OpenStreetMap.`);
      } else {
        setOsmNotice(data.warning || 'No additional OpenStreetMap matches inside Kerala.');
      }
    } catch {
      setOsmNotice('OpenStreetMap lookup unavailable right now.');
    } finally {
      setOsmLoading(false);
    }
  };

  const runOsmNearby = async () => {
    setOsmLoading(true);
    setOsmNotice(null);
    try {
      const qs = new URLSearchParams({
        lat: String(selectedLoc.lat),
        lng: String(selectedLoc.lng),
        kind: 'cafe tea restaurant hotel shop',
      });
      const res = await fetch(`/api/places/nearby?${qs.toString()}`);
      const data = (await res.json()) as { places?: MapLocation[]; warning?: string };
      const places = Array.isArray(data.places) ? data.places : [];
      setOsmResults(places);
      if (places.length > 0) {
        setFilter('all');
        setSearchQuery('');
        setDistrictFilter(selectedLoc.districtId);
        focusOnLatLng(selectedLoc.mapX, selectedLoc.mapY, 1.85);
        setOsmNotice(`Loaded ${places.length} real cafes, lodges & shops near ${selectedLoc.name}.`);
      } else {
        setOsmNotice(data.warning || `No extra OpenStreetMap places found right around ${selectedLoc.name}.`);
      }
    } catch {
      setOsmNotice('OpenStreetMap nearby lookup unavailable right now.');
    } finally {
      setOsmLoading(false);
    }
  };

  const friendsAtSelected = useMemo(() => {
    return friendsSharingLocation.filter(
      (f) => f.locationId === selectedLoc.id || f.district === selectedLoc.districtId
    );
  }, [friendsSharingLocation, selectedLoc]);

  const liveCountAtSelected = locationCounts.get(selectedLoc.id) || 0;
  const isSelectedSaved = savedIds.has(selectedLoc.id);
  const isSelectedGameHub = Boolean(
    selectedLoc.isGameHub ||
      (!selectedLoc.isVerifiedOsm &&
        [
          'adventure_park',
          'car_showroom',
          'bike_showroom',
          'gym',
          'party',
          'masjid',
          'hospital',
          'supermarket',
        ].includes(selectedLoc.category))
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#071D28] text-white flex flex-col overflow-hidden select-none">
      {/* Coastal Water Background Glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.2),_transparent_60%)]" />

      {/* Top Adventure Header + Real Kerala Search */}
      <header className="relative z-30 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 pt-2.5 pb-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#F5ECD7] text-[#3B2A1A] border-2 border-[#B9945E] shadow-lg hover:bg-amber-100 active:scale-95 transition-all font-bold text-xs cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{isHomepagePreview ? 'Home' : 'Back'}</span>
        </button>

        {/* Title Crest */}
        <div className="px-4 sm:px-8 py-1 rounded-xl bg-gradient-to-b from-[#3A4D63] via-[#27384B] to-[#1A2636] border-2 border-[#C8A66A] shadow-[0_8px_24px_rgba(0,0,0,0.5)] text-center">
          <div className="text-sm sm:text-xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#B45309]">
            KERALA ADVENTURE MAP
          </div>
          <div className="text-[10px] font-semibold tracking-wider text-amber-100/90 uppercase">
            14 Real Districts · {allLocations.length} Verified Places
          </div>
        </div>

        {/* Search + District Selector + Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <form onSubmit={runOsmSearch} className="flex items-center bg-[#142938] border border-[#C8A66A]/60 rounded-full px-2.5 py-1 shadow-inner">
            <Search className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Kerala places, cafes..."
              className="bg-transparent text-xs text-white placeholder-stone-400 px-2 py-0.5 w-32 sm:w-44 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setOsmResults([]);
                  setOsmNotice(null);
                }}
                className="text-stone-400 hover:text-white mr-1 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            <button
              type="submit"
              disabled={osmLoading}
              title="Search real places across Kerala on OpenStreetMap"
              className="px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-black hover:bg-amber-300 disabled:opacity-60 flex items-center gap-1 cursor-pointer"
            >
              {osmLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Globe className="w-3 h-3" />}
              <span className="hidden md:inline">Real Search</span>
            </button>
          </form>

          <button
            type="button"
            onClick={() => setShowDistrictDrawer((v) => !v)}
            className={`px-3 py-1.5 rounded-full border-2 text-xs font-bold shadow-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              showDistrictDrawer || districtFilter !== 'all'
                ? 'bg-amber-400 text-stone-950 border-amber-200'
                : 'bg-[#27384B] text-amber-100 border-[#C8A66A]/60 hover:bg-[#334860]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {districtFilter === 'all'
                ? `14 Districts (${discoveredDistricts.length}/14)`
                : KERALA_DISTRICTS.find((d) => d.id === districtFilter)?.name}
            </span>
          </button>

          {onOpenSettings ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-2 rounded-full bg-[#27384B] text-amber-100 border-2 border-[#C8A66A]/60 hover:bg-[#334860] shadow-lg cursor-pointer"
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-[#27384B] text-amber-100 border-2 border-[#C8A66A]/60 hover:bg-[#334860] shadow-lg cursor-pointer"
              title="Close Map"
              aria-label="Close Map"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {osmNotice && (
        <div className="relative z-30 mx-auto mb-1 px-3 py-1 rounded-full bg-emerald-900/90 border border-amber-300/40 text-[11px] font-semibold text-amber-100 flex items-center gap-2">
          <Globe className="w-3 h-3 text-amber-300" />
          <span>{osmNotice}</span>
          <button type="button" onClick={() => setOsmNotice(null)} className="hover:text-white cursor-pointer">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Main Map Stage + Inspector */}
      <div className="relative flex-1 flex flex-col lg:flex-row overflow-hidden px-3 sm:px-5 pb-2 gap-3">
        {/* Interactive Pan & Zoom Map Frame */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          className="relative flex-1 rounded-2xl border-[3px] border-[#C8A66A]/80 bg-[#0E4B68] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
        >
          {/* Zoom & Pan Transform Layer */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
            className="relative h-full w-full flex items-center justify-center transition-transform duration-75 ease-out"
          >
            {/* Geographically Accurate Kerala Map Canvas (4:5 portrait matching real Kerala geometry) */}
            <div className="relative h-[94%] max-h-[840px] aspect-[4/5] rounded-xl overflow-hidden shadow-2xl border-2 border-[#E6CFA0]/60 bg-[#1B6B8F]">
              <svg
                viewBox="0 0 800 1000"
                className="w-full h-full block"
                role="img"
                aria-label="Geographically accurate interactive map of Kerala's 14 districts"
              >
                <defs>
                  <linearGradient id="arabianSea" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#1A6E94" />
                    <stop offset="55%" stopColor="#14587A" />
                    <stop offset="100%" stopColor="#0E3E5C" />
                  </linearGradient>
                  <linearGradient id="eastHills" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#264734" />
                    <stop offset="100%" stopColor="#193327" />
                  </linearGradient>
                  <linearGradient id="ghatsRidge" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#2C5E36" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#1D4428" stopOpacity="0.7" />
                  </linearGradient>
                  <filter id="landShadow" x="-10%" y="-10%" width="120%" height="120%">
                    <feDropShadow dx="4" dy="6" stdDeviation="6" floodColor="#041926" floodOpacity="0.55" />
                  </filter>
                </defs>

                {/* Arabian Sea & Eastern Neighboring Highlands Backdrop */}
                <rect x="0" y="0" width="800" height="1000" fill="url(#arabianSea)" />
                <path
                  d="M 220,0 L 800,0 L 800,1000 L 660,1000 C 610,750 560,520 430,280 C 330,140 280,60 220,0 Z"
                  fill="url(#eastHills)"
                  opacity="0.45"
                />

                {/* Subtle Sea Wave Accents */}
                <g stroke="#7DD3FC" strokeOpacity="0.22" strokeWidth="2" fill="none" strokeLinecap="round">
                  <path d="M 45,180 Q 85,172 125,180" />
                  <path d="M 70,340 Q 110,332 150,340" />
                  <path d="M 110,520 Q 155,512 200,520" />
                  <path d="M 160,720 Q 210,712 260,720" />
                  <path d="M 260,890 Q 315,882 370,890" />
                </g>
                <text
                  x="110"
                  y="620"
                  fill="#BAE6FD"
                  fillOpacity="0.55"
                  fontSize="18"
                  fontWeight="700"
                  letterSpacing="6"
                  transform="rotate(64 110 620)"
                >
                  ARABIAN SEA
                </text>

                {/* Sandy Coastline Glow Under Kerala */}
                <g filter="url(#landShadow)">
                  {DISTRICT_SHAPES.map((shape) => {
                    const isActive =
                      districtFilter === shape.id ||
                      selectedLoc.districtId === shape.id ||
                      hoveredDistrictId === shape.id;
                    return (
                      <polygon
                        key={shape.id}
                        points={polyPts(shape.poly)}
                        fill={isActive ? shape.hoverFill : shape.fill}
                        stroke="#F7E6BC"
                        strokeWidth={isActive ? 3.2 : 1.7}
                        strokeLinejoin="round"
                        className="transition-colors duration-150 cursor-pointer"
                        onMouseEnter={() => setHoveredDistrictId(shape.id)}
                        onMouseLeave={() => setHoveredDistrictId((prev) => (prev === shape.id ? null : prev))}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDistrictFilter((curr) => (curr === shape.id ? 'all' : shape.id));
                          const distLoc = allLocations.find((l) => l.districtId === shape.id);
                          if (distLoc) setSelectedLoc(distLoc);
                        }}
                      />
                    );
                  })}
                </g>

                {/* Western Ghats Mountain Shading on Eastern Border */}
                <path
                  d={`M ${toSvgX(75.55)},${toSvgY(12.25)} Q ${toSvgX(76.35)},${toSvgY(11.65)} ${toSvgX(76.75)},${toSvgY(10.85)} T ${toSvgX(77.25)},${toSvgY(9.85)} T ${toSvgX(77.18)},${toSvgY(8.45)}`}
                  fill="none"
                  stroke="url(#ghatsRidge)"
                  strokeWidth="28"
                  strokeLinecap="round"
                  pointerEvents="none"
                />

                {/* Vembanad Backwater Lake & Ashtamudi Lake */}
                <path
                  d={`M ${toSvgX(76.26)},${toSvgY(9.96)} Q ${toSvgX(76.34)},${toSvgY(9.72)} ${toSvgX(76.41)},${toSvgY(9.50)} Q ${toSvgX(76.43)},${toSvgY(9.64)} ${toSvgX(76.37)},${toSvgY(9.82)} Z`}
                  fill="#22A6C9"
                  stroke="#BAE6FD"
                  strokeWidth="1.2"
                  pointerEvents="none"
                />
                <ellipse
                  cx={toSvgX(76.59)}
                  cy={toSvgY(8.91)}
                  rx="13"
                  ry="8"
                  fill="#22A6C9"
                  stroke="#BAE6FD"
                  strokeWidth="1"
                  pointerEvents="none"
                />

                {/* Periyar & Bharathapuzha Rivers */}
                <path
                  d={`M ${toSvgX(77.12)},${toSvgY(9.62)} Q ${toSvgX(76.70)},${toSvgY(10.06)} ${toSvgX(76.22)},${toSvgY(10.18)}`}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                  strokeOpacity="0.75"
                  pointerEvents="none"
                />
                <path
                  d={`M ${toSvgX(76.80)},${toSvgY(10.76)} Q ${toSvgX(76.35)},${toSvgY(10.80)} ${toSvgX(75.92)},${toSvgY(10.78)}`}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                  strokeOpacity="0.75"
                  pointerEvents="none"
                />

                {/* NH-66 Coastal Highway Line */}
                <path
                  d={`M ${toSvgX(74.99)},${toSvgY(12.50)} L ${toSvgX(75.37)},${toSvgY(11.87)} L ${toSvgX(75.77)},${toSvgY(11.26)} L ${toSvgX(76.00)},${toSvgY(10.60)} L ${toSvgX(76.26)},${toSvgY(9.98)} L ${toSvgX(76.33)},${toSvgY(9.49)} L ${toSvgX(76.58)},${toSvgY(8.89)} L ${toSvgX(76.94)},${toSvgY(8.49)}`}
                  fill="none"
                  stroke="#FDE68A"
                  strokeWidth="2.2"
                  strokeDasharray="6 6"
                  strokeOpacity="0.8"
                  pointerEvents="none"
                />

                {/* District Name Watermarks */}
                {DISTRICT_SHAPES.map((shape) => {
                  const dObj = KERALA_DISTRICTS.find((d) => d.id === shape.id);
                  if (!dObj) return null;
                  const cx = toSvgX(shape.labelLng);
                  const cy = toSvgY(shape.labelLat);
                  return (
                    <g key={`lbl_${shape.id}`} pointerEvents="none">
                      <text
                        x={cx}
                        y={cy}
                        textAnchor="middle"
                        fill="#112A17"
                        fillOpacity="0.88"
                        stroke="#F8EFE0"
                        strokeWidth="2.6"
                        paintOrder="stroke"
                        fontSize="11.5"
                        fontWeight="900"
                        letterSpacing="0.5"
                      >
                        {dObj.name.toUpperCase()}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Interactive Location Markers Aligned 1:1 with Lat/Lng Percentages */}
              {filteredLocations.map((loc) => {
                const isSelected = selectedLoc.id === loc.id;
                const isHovered = hoveredLocId === loc.id;
                const count = locationCounts.get(loc.id) || 0;
                const showLabel =
                  isSelected ||
                  isHovered ||
                  zoom >= 1.35 ||
                  districtFilter !== 'all' ||
                  filter !== 'all' ||
                  searchQuery.trim().length > 0 ||
                  Boolean(loc.isVerifiedOsm) ||
                  savedIds.has(loc.id) ||
                  OVERVIEW_LABEL_IDS.has(loc.id);

                return (
                  <button
                    key={loc.id}
                    type="button"
                    onMouseEnter={() => setHoveredLocId(loc.id)}
                    onMouseLeave={() => setHoveredLocId((curr) => (curr === loc.id ? null : curr))}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedLoc(loc);
                      setInviteOpen(false);
                      setInviteStatus(null);
                    }}
                    style={{ left: `${loc.mapX}%`, top: `${loc.mapY}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center transition-transform duration-150 cursor-pointer ${
                      isSelected ? 'z-30 scale-125' : isHovered ? 'z-25 scale-115' : 'z-10 hover:z-20'
                    }`}
                    title={loc.name}
                  >
                    <div
                      style={{
                        backgroundColor: isSelected ? '#F59E0B' : loc.accentColor,
                      }}
                      className={`relative flex items-center justify-center rounded-full border-2 shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-all ${
                        OVERVIEW_LABEL_IDS.has(loc.id) || isSelected || loc.isVerifiedOsm
                          ? 'w-7 h-7 sm:w-8 sm:h-8'
                          : 'w-5 h-5 sm:w-6 sm:h-6'
                      } ${
                        isSelected
                          ? 'border-white ring-4 ring-amber-300/75 text-stone-950'
                          : loc.isVerifiedOsm
                          ? 'border-emerald-200 text-white'
                          : 'border-[#FFF8E7] text-white'
                      }`}
                    >
                      {getCategoryIcon(loc.category)}
                      {count > 0 && (
                        <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-emerald-500 border border-white text-[9px] font-black text-white flex items-center justify-center shadow">
                          {count}
                        </span>
                      )}
                    </div>
                    {showLabel && (
                      <span
                        className={`mt-0.5 px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold whitespace-nowrap shadow border transition-colors ${
                          isSelected
                            ? 'bg-amber-400 text-stone-950 border-white'
                            : loc.isVerifiedOsm
                            ? 'bg-emerald-950/95 text-emerald-100 border-emerald-400/70'
                            : 'bg-[#FAF2E2]/95 text-[#2C1E11] border-[#B9945E]'
                        }`}
                      >
                        {loc.name}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Friends Sharing Location Pins */}
              {friendsSharingLocation.map((friend) => {
                const loc =
                  allLocations.find((l) => l.id === friend.locationId) ||
                  allLocations.find((l) => l.districtId === friend.district);
                if (!loc) return null;
                return (
                  <button
                    key={friend.uid}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onJoinFriend) onJoinFriend(friend);
                      else setSelectedLoc(loc);
                    }}
                    style={{ left: `${Math.min(94, loc.mapX + 2.5)}%`, top: `${Math.max(6, loc.mapY - 3)}%` }}
                    title={`Friend ${friend.username} is at ${loc.name}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white border-2 border-white text-[9px] font-bold shadow-lg hover:bg-emerald-500 cursor-pointer"
                  >
                    <Users className="w-2.5 h-2.5" />
                    <span>{friend.username}</span>
                  </button>
                );
              })}

              {/* Live Player Pin */}
              {playerMapCoords && (
                <div
                  style={{ left: `${playerMapCoords.left}%`, top: `${Math.max(4, playerMapCoords.top - 3.2)}%` }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center"
                >
                  <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black border border-white shadow">
                    YOU
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Active District Filter Pill Overlay */}
          {districtFilter !== 'all' && (
            <div className="absolute top-3 left-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FAF4E6] text-[#2C1E11] border-2 border-[#B9945E] shadow-lg text-xs font-bold">
              <span>
                Showing {KERALA_DISTRICTS.find((d) => d.id === districtFilter)?.name} ({filteredLocations.length})
              </span>
              <button
                type="button"
                onClick={() => setDistrictFilter('all')}
                className="px-1.5 py-0.5 rounded-full bg-amber-300 hover:bg-amber-400 text-[10px] font-black cursor-pointer"
              >
                Show All
              </button>
            </div>
          )}

          {/* Bottom-Left Zoom Controls */}
          <div className="absolute bottom-3 left-3 z-20 flex flex-col items-center gap-1 bg-[#F5ECD7] text-[#3B2A1A] border-2 border-[#B9945E] rounded-xl p-1.5 shadow-xl">
            <span className="text-[9px] font-extrabold uppercase tracking-wider px-1">Zoom</span>
            <button
              type="button"
              onClick={() => adjustZoom(0.28)}
              className="w-7 h-7 rounded-lg bg-[#E6D6B8] hover:bg-amber-300 flex items-center justify-center font-bold transition-colors cursor-pointer"
              aria-label="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <div className="text-[10px] font-bold font-mono-num">{Math.round(zoom * 100)}%</div>
            <button
              type="button"
              onClick={() => adjustZoom(-0.28)}
              className="w-7 h-7 rounded-lg bg-[#E6D6B8] hover:bg-amber-300 flex items-center justify-center font-bold transition-colors cursor-pointer"
              aria-label="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom-Right Interactive Compass (Reset View) */}
          <button
            type="button"
            onClick={resetView}
            title="Reset Map Center & Zoom"
            className="absolute bottom-3 right-3 z-20 w-12 h-12 rounded-full bg-gradient-to-b from-[#F9F0DC] to-[#D4B483] border-2 border-[#8C6434] shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            aria-label="Reset Map Compass"
          >
            <svg viewBox="0 0 64 64" className="w-10 h-10">
              <circle cx="32" cy="32" r="28" fill="#FAF3E3" stroke="#8C6434" strokeWidth="2" />
              <polygon points="32,8 37,32 32,28 27,32" fill="#DC2626" />
              <polygon points="32,56 37,32 32,36 27,32" fill="#334155" />
              <polygon points="8,32 32,27 28,32 32,37" fill="#94A3B8" />
              <polygon points="56,32 32,27 36,32 32,37" fill="#94A3B8" />
              <circle cx="32" cy="32" r="3.5" fill="#D97706" />
              <text x="32" y="15" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#7C2D12">
                N
              </text>
            </svg>
          </button>

          {/* 14-District Quick Drawer */}
          {showDistrictDrawer && (
            <div className="absolute top-3 right-3 z-30 w-68 max-h-[78%] overflow-y-auto bg-[#FAF4E6]/96 text-[#2C1E11] border-2 border-[#B9945E] rounded-xl p-3 shadow-2xl space-y-1.5">
              <div className="flex items-center justify-between pb-1 border-b border-[#D8C4A0]">
                <span className="text-xs font-black uppercase tracking-wide">All 14 Real Districts</span>
                <button
                  type="button"
                  onClick={() => setShowDistrictDrawer(false)}
                  className="p-1 rounded hover:bg-amber-200/60 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDistrictFilter('all');
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                  setShowDistrictDrawer(false);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-100 hover:bg-amber-200 border border-amber-400 text-left cursor-pointer"
              >
                Show All 14 Districts ({allLocations.length} places)
              </button>
              {KERALA_DISTRICTS.map((d) => {
                const distLoc = allLocations.find((l) => l.districtId === d.id);
                const countInDist = allLocations.filter((l) => l.districtId === d.id).length;
                const isDisc = discoveredDistricts.includes(d.id);
                const isCurr = districtFilter === d.id || selectedLoc.districtId === d.id;
                return (
                  <div
                    key={d.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs border ${
                      isCurr
                        ? 'bg-amber-200/80 border-amber-500 font-bold'
                        : 'bg-white/85 border-[#E2D2B5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setDistrictFilter(d.id);
                        if (distLoc) {
                          setSelectedLoc(distLoc);
                          focusOnLatLng(distLoc.mapX, distLoc.mapY, 1.55);
                        }
                        setShowDistrictDrawer(false);
                      }}
                      className="text-left flex-1 truncate cursor-pointer"
                    >
                      <span>{d.name}</span>
                      <span className="ml-1 text-[10px] text-stone-500">({countInDist})</span>
                      {isDisc && <span className="ml-1 text-[10px] text-emerald-700">✓</span>}
                    </button>
                    {onFastTravelDistrict && (
                      <button
                        type="button"
                        onClick={() => {
                          onFastTravelDistrict(d);
                          onClose();
                        }}
                        className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold hover:bg-emerald-800 cursor-pointer"
                      >
                        Go
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Location Inspector & GO THERE Panel */}
        <aside className="w-full lg:w-[345px] shrink-0 bg-[#FAF4E6] text-[#231910] rounded-2xl border-[3px] border-[#C8A66A] shadow-2xl overflow-hidden flex flex-col max-h-[38vh] lg:max-h-none">
          {/* Preview Banner */}
          <div className={`relative h-28 sm:h-32 bg-gradient-to-br ${selectedLoc.previewGradient} p-4 flex flex-col justify-between text-white shrink-0`}>
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-950/60 text-[11px] font-bold border border-white/20">
                {getCategoryIcon(selectedLoc.category)}
                <span>{getCategoryLabel(selectedLoc.category)}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-extrabold border ${
                    isSelectedGameHub
                      ? 'bg-fuchsia-950/75 text-amber-200 border-amber-300/40'
                      : 'bg-emerald-950/75 text-emerald-200 border-emerald-300/40'
                  }`}
                >
                  {isSelectedGameHub ? '3D Game Hub' : 'Real Kerala Place'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-950/60 text-[11px] font-bold border border-white/20">
                  <Users className="w-3 h-3 text-emerald-300" />
                  <span>{liveCountAtSelected} here</span>
                </span>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-amber-200 uppercase tracking-wider flex items-center justify-between gap-2">
                <span>
                  {selectedDistrictObj.name} ({selectedDistrictObj.malayalam})
                </span>
                <span className="text-[10px] font-mono-num text-white/80">
                  {selectedLoc.lat.toFixed(2)}°N, {selectedLoc.lng.toFixed(2)}°E
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black leading-tight drop-shadow truncate">
                {selectedLoc.name}
              </h2>
            </div>
          </div>

          {/* Details & Highlights */}
          <div className="p-3.5 flex-1 overflow-y-auto custom-scroll space-y-3">
            <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
              {selectedLoc.description}
            </p>

            {/* Real Local Places Nearby (OpenStreetMap) + Save Community Place */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={osmLoading}
                onClick={runOsmNearby}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {osmLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5 text-amber-300" />}
                <span>Find Real Cafes & Shops Here</span>
              </button>

              {selectedLoc.isVerifiedOsm && canSaveRealLocations && onSaveRealLocation && (
                <button
                  type="button"
                  disabled={savingPlace || isSelectedSaved}
                  onClick={async () => {
                    setSavingPlace(true);
                    try {
                      await onSaveRealLocation(selectedLoc);
                    } finally {
                      setSavingPlace(false);
                    }
                  }}
                  className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border cursor-pointer ${
                    isSelectedSaved
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                      : 'bg-amber-200 hover:bg-amber-300 text-stone-950 border-amber-500'
                  }`}
                >
                  {isSelectedSaved ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>{savingPlace ? 'Saving...' : 'Save to Map'}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1.5">
                What Awaits You in 3D
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {selectedLoc.highlights.map((hl) => (
                  <div
                    key={hl}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2D2B5] text-xs font-semibold text-stone-800"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{hl}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Friends nearby */}
            {friendsAtSelected.length > 0 && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                <div className="text-[11px] font-bold text-emerald-900">Friends Visiting Nearby</div>
                <div className="flex flex-wrap gap-1.5">
                  {friendsAtSelected.map((f) => (
                    <button
                      key={f.uid}
                      type="button"
                      onClick={() => onJoinFriend?.(f)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                    >
                      Join {f.username}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Invite Player */}
            {!isHomepagePreview && onInviteFriendToLocation && onlinePlayers.length > 0 && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setInviteOpen((v) => !v)}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-[#C8A66A] text-xs font-bold text-stone-800 hover:bg-amber-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Invite Player to Meet Here</span>
                </button>
                {inviteOpen && (
                  <div className="p-2 rounded-xl bg-white border border-[#E2D2B5] space-y-1 max-h-28 overflow-y-auto">
                    {onlinePlayers.map((op) => (
                      <button
                        key={op.uid}
                        type="button"
                        onClick={() => {
                          onInviteFriendToLocation(op.uid, selectedLoc);
                          setInviteStatus(`Travel invite sent to ${op.username}!`);
                          setInviteOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-amber-100 text-xs font-semibold flex items-center justify-between cursor-pointer"
                      >
                        <span>{op.username}</span>
                        <span className="text-[10px] text-emerald-700">Invite ▶</span>
                      </button>
                    ))}
                  </div>
                )}
                {inviteStatus && (
                  <div className="text-[11px] font-semibold text-emerald-700 text-center">
                    {inviteStatus}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary GO THERE CTA */}
          <div className="p-3 border-t border-[#E2D2B5] bg-[#F3E9D2] space-y-1.5 shrink-0">
            <div className="flex gap-2">
              {!isHomepagePreview && onSetWaypoint && (
                <button
                  type="button"
                  onClick={() => {
                    onSetWaypoint(selectedLoc);
                    onClose();
                  }}
                  className="px-3 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-extrabold text-xs border-b-4 border-emerald-950 shadow-lg active:translate-y-0.5 active:border-b-2 transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  title="Place a 3D golden beacon and follow compass distance"
                >
                  <MapPin className="w-4 h-4 text-amber-300" />
                  <span>Waypoint</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onTravelToLocation(selectedLoc)}
                className="flex-1 py-2.5 px-5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-stone-950 font-black text-base tracking-wide border-b-4 border-amber-700 shadow-lg hover:brightness-105 active:translate-y-0.5 active:border-b-2 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Navigation className="w-4 h-4" />
                <span>GO THERE</span>
                <Play className="w-4 h-4 fill-stone-950" />
              </button>
            </div>
            <div className="text-[10px] font-semibold text-stone-600 text-center">
              {isHomepagePreview
                ? 'Choose destination to sign in & spawn right there'
                : `Teleports you straight to ${selectedLoc.name} in 3D`}
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Filter Bar */}
      <footer className="relative z-30 px-3 sm:px-6 pb-2.5 pt-1 flex justify-center shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full bg-[#F5ECD7] text-[#3B2A1A] border-2 border-[#B9945E] rounded-2xl px-3 py-1.5 shadow-2xl">
          <span className="text-[11px] font-black whitespace-nowrap pr-1 hidden sm:inline">
            Filter:
          </span>
          {MAP_FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-stone-950 border border-amber-700 shadow'
                    : 'bg-[#EADBC0] text-[#4A3520] hover:bg-amber-200/80 border border-transparent'
                }`}
              >
                {f.icon}
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
};
