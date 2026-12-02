export type GameMode = 'free_roam' | 'quest_adventure';

export type WeatherType =
  | 'sunny'
  | 'cloudy'
  | 'light_rain'
  | 'heavy_rain'
  | 'thunderstorm'
  | 'misty_morning'
  | 'rainy'
  | 'foggy'
  | 'windy'
  | 'sunset'
  | 'night';

export type TimeOfDayPeriod = 'morning' | 'afternoon' | 'sunset' | 'night';

export type AnimationState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'sit'
  | 'stand'
  | 'dance'
  | 'swim'
  | 'climb'
  | 'wave'
  | 'laugh'
  | 'cry'
  | 'sleep'
  | 'tea'
  | 'eat'
  | 'selfie'
  | 'sport'
  | 'ride'
  | 'hug'
  | 'kiss'
  | 'celebrate'
  | 'pray'
  | 'workout'
  | 'swing'
  | 'slide'
  | 'hurt'
  | 'drive'
  | 'tv_watch'
  | 'bathroom';

export type CharacterGender = 'female' | 'male';

export type BodyBuildType = 'slim' | 'average' | 'athletic' | 'curvy';

export type HairStyleId =
  | 'short'
  | 'curly'
  | 'long'
  | 'bun'
  | 'parted'
  | 'braids'
  | 'undercut'
  | 'spiky'
  | 'pompadour'
  | 'side_part'
  | 'ponytail'
  | 'bob'
  | 'wavy_long'
  | 'twin_buns';

export interface AvatarConfig {
  gender?: CharacterGender;
  stylePreset?: string;
  heightScale?: number;
  bodyBuild?: BodyBuildType;
  face: 'warm' | 'cheerful' | 'calm' | 'bold';
  skinTone: string;
  eyeColor: string;
  hairStyle: HairStyleId;
  hairColor: string;
  shirt: string;
  trousers: string;
  dress?: string;
  shoes: string;
  hat?: string;
  glasses?: string;
  bag?: string;
  accessory?: string;
}

export interface CharacterStylePreset {
  id: string;
  name: string;
  gender: CharacterGender;
  description: string;
  avatar: AvatarConfig;
}

export interface OutfitPreset {
  id: string;
  name: string;
  avatar: AvatarConfig;
}

export interface HomeDesign {
  type:
    | 'traditional_nalukettu'
    | 'modern_villa'
    | 'apartment'
    | 'village_cottage'
    | 'beach_house'
    | 'luxury_mansion'
    | 'luxury_5star';
  wallColor: string;
  roofColor: string;
  gardenItems?: string[];
  furniture?: string[];
  tvPower?: boolean;
  tvChannel?: number;
  tvVolume?: number;
  bathroomDoorOpen?: boolean;
}

export interface PrivacySettings {
  allowInteractions: boolean;
  shareLocation: boolean;
  safeChatOnly: boolean;
  friendRequests: boolean;
  showNearby?: boolean;
}

export type AnimalSpecies =
  | 'dog'
  | 'cat'
  | 'rabbit'
  | 'horse'
  | 'cow'
  | 'goat'
  | 'bird'
  | 'deer'
  | 'elephant'
  | 'fish';

export type AnimalAnimState = 'idle' | 'walk' | 'run' | 'interact';

export interface PetInstance {
  id: string;
  species: AnimalSpecies;
  name: string;
  color: string;
  accessory?: string;
  hunger: number;
  happiness: number;
  level: number;
}

export interface PlayerPublicProfile {
  uid: string;
  username: string;
  title: string;
  level: number;
  xp: number;
  district: string;
  locationId?: string;
  locationName?: string;
  shareLocation: boolean;
  allowInteractions: boolean;
  online: boolean;
  lastX: number;
  lastY: number;
  lastZ: number;
  avatar: AvatarConfig;
  homeDesign: HomeDesign;
  activePet?: string;
  activeVehicle?: string;
  favoriteEmotes?: string[];
}

export interface PlayerAccountData {
  uid: string;
  email: string;
  coins: number;
  diamonds?: number;
  health?: number;
  spinTokens?: number;
  xp: number;
  level: number;
  dailyStreak: number;
  lastDailyClaim?: string;
  inventory: string[];
  gymMemberships?: string[];
  consumables?: Record<string, number>;
  ownedLuxuryHome?: boolean;
  vehicleColors?: Record<string, string>;
  savedOutfits: OutfitPreset[];
  completedQuests: string[];
  achievements: string[];
  blockedUids: string[];
  mutedUids: string[];
  pets: PetInstance[];
  homeItems: { id: string; itemId: string; room: string }[];
  privacy: PrivacySettings;
}

export interface CoinTransaction {
  id: string;
  uid: string;
  type: 'earn' | 'spend';
  amount: number;
  reason: string;
  category: string;
  balanceAfter: number;
  createdAt?: unknown;
}

export interface DistrictInfo {
  id: string;
  name: string;
  malayalam: string;
  region: 'North' | 'Central' | 'South';
  tagline: string;
  x: number;
  z: number;
  radius: number;
  biome: 'coast' | 'backwater' | 'city' | 'forest' | 'hills';
  accentColor: string;
  landmarks: string[];
  hasTeaShop: boolean;
  hasPark: boolean;
  hasPool: boolean;
  hasStation: 'bus' | 'rail' | 'boat';
}

export type MapLocationCategory =
  | 'tea_shop'
  | 'lodge'
  | 'party'
  | 'attraction'
  | 'beach'
  | 'hill_station'
  | 'backwater'
  | 'town'
  | 'park'
  | 'adventure_park'
  | 'restaurant'
  | 'shop'
  | 'masjid'
  | 'hospital'
  | 'supermarket'
  | 'gym'
  | 'car_showroom'
  | 'bike_showroom';

export type LandmarkStyle =
  | 'tea_shop'
  | 'lodge'
  | 'party'
  | 'beach'
  | 'hill_station'
  | 'backwater'
  | 'park'
  | 'adventure_park'
  | 'waterfall'
  | 'fort'
  | 'temple_palace'
  | 'dam'
  | 'tea_estate'
  | 'city_street'
  | 'wildlife'
  | 'lighthouse'
  | 'masjid'
  | 'hospital'
  | 'supermarket'
  | 'gym_normal'
  | 'gym_luxury'
  | 'car_showroom'
  | 'bike_showroom'
  | 'luxury_home'
  | 'attraction';

export interface MapLocation {
  id: string;
  name: string;
  districtId: string;
  category: MapLocationCategory;
  tags?: MapLocationCategory[];
  landmarkStyle?: LandmarkStyle;
  description: string;
  highlights: string[];
  lat: number;
  lng: number;
  x: number;
  z: number;
  /** Percentage position (0..100) on the geographically accurate Kerala map */
  mapX: number;
  mapY: number;
  accentColor: string;
  previewGradient: string;
  activityLabel: string;
  osmId?: string;
  addedByUid?: string;
  isVerifiedOsm?: boolean;
  isGameHub?: boolean;
}

export interface ShopItem {
  id: string;
  name: string;
  category:
    | 'clothing'
    | 'hair'
    | 'emote'
    | 'accessory'
    | 'furniture'
    | 'pet'
    | 'vehicle'
    | 'home'
    | 'tea'
    | 'supermarket'
    | 'gym';
  price: number;
  currency?: 'coins' | 'diamonds';
  description: string;
  previewColor?: string;
  value: string;
  levelRequired?: number;
  festivalOnly?: string;
  healthBoost?: number;
}

export interface SpinWheelSlice {
  id: string;
  label: string;
  rewardType: 'coins' | 'diamonds';
  amount: number;
  color: string;
}

export interface TriviaQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export interface QuestDef {
  id: string;
  title: string;
  district: string;
  type: 'daily' | 'weekly' | 'story' | 'exploration';
  description: string;
  objectiveType: 'visit' | 'collect' | 'tea' | 'minigame' | 'photo' | 'social';
  targetCount: number;
  rewardCoins: number;
  rewardXp: number;
  badge?: string;
}

export interface EmoteDef {
  id: string;
  name: string;
  anim: AnimationState;
  price: number;
  premium: boolean;
  interactive?: boolean;
  description: string;
}

export interface RemotePlayerState {
  uid: string;
  username: string;
  level: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  anim: AnimationState;
  district: string;
  locationId?: string;
  locationName?: string;
  avatar: AvatarConfig;
  activeVehicle?: string;
  vehicleColor?: string;
  activePet?: string;
  activePetName?: string;
  activePetColor?: string;
  activePetAnim?: AnimalAnimState;
  allowInteractions: boolean;
  shareLocation: boolean;
  showNearby?: boolean;
  chatBubble?: string;
  chatBubbleExpires?: number;
  passengerOfUid?: string;
}

export interface ChatMessagePayload {
  id: string;
  channel: 'nearby' | 'district' | 'world' | 'party' | 'dm';
  district?: string;
  roomId?: string;
  senderUid: string;
  senderName: string;
  recipientUid?: string;
  text: string;
  emoji?: string;
  timestamp: number;
}

export interface InteractionPrompt {
  id: string;
  fromUid: string;
  fromName: string;
  type:
    | 'hug'
    | 'kiss'
    | 'highfive'
    | 'dance'
    | 'party_invite'
    | 'home_invite'
    | 'travel_invite'
    | 'play_invite'
    | 'ride_invite'
    | 'gift';
  locationId?: string;
  locationName?: string;
  itemId?: string;
  itemName?: string;
  x?: number;
  z?: number;
}
