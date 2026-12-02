import React from 'react';
import {
  Award,
  Car,
  Coins,
  Compass,
  Gem,
  Heart,
  Home,
  LayoutGrid,
  MapPin,
  PawPrint,
  Settings,
  Shirt,
  Users,
  X,
} from 'lucide-react';
import type { PlayerAccountData, PlayerPublicProfile } from '../game/types';
import {
  FEMALE_CHARACTER_STYLES,
  KERALA_DISTRICTS,
  MALE_CHARACTER_STYLES,
  SHOP_ITEMS,
} from '../game/worldData';

interface PlayerProfileModalProps {
  profile: PlayerPublicProfile;
  account: PlayerAccountData;
  discoveredDistricts: string[];
  friendCount: number;
  currentLocationName?: string;
  onOpenCharacter: () => void;
  onOpenHome: () => void;
  onOpenFriends: () => void;
  onOpenSettings: () => void;
  onReturnLobby?: () => void;
  onClose: () => void;
}

const ALL_STYLES = [...FEMALE_CHARACTER_STYLES, ...MALE_CHARACTER_STYLES];

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  profile,
  account,
  discoveredDistricts,
  friendCount,
  currentLocationName,
  onOpenCharacter,
  onOpenHome,
  onOpenFriends,
  onOpenSettings,
  onReturnLobby,
  onClose,
}) => {
  const districtObj = KERALA_DISTRICTS.find((d) => d.id === profile.district) || KERALA_DISTRICTS[7];
  const stylePresetObj = ALL_STYLES.find((s) => s.id === profile.avatar.stylePreset);
  const activePet = account.pets.find((p) => p.id === profile.activePet);
  const activeVehItem = SHOP_ITEMS.find((i) => i.id === profile.activeVehicle);
  const ownedVehicles = SHOP_ITEMS.filter(
    (i) => i.category === 'vehicle' && account.inventory.includes(i.id)
  );
  const xpIntoLevel = profile.xp % 250;
  const xpPct = Math.min(100, Math.round((xpIntoLevel / 250) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/75 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#FAF8F2] text-stone-900 border border-stone-300 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-[#0B3B49] via-[#0F5257] to-[#064E3B] text-white px-6 py-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bg-amber-400 text-stone-950 font-black text-2xl flex items-center justify-center border-2 border-amber-200 shadow-lg shrink-0">
              {profile.username.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold truncate">{profile.username}</h2>
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-stone-950 text-[11px] font-extrabold">
                  Level {profile.level}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/15 text-emerald-100 text-[11px] font-semibold">
                  {stylePresetObj ? stylePresetObj.name : 'Custom Traveler'}
                </span>
              </div>
              <div className="text-xs text-amber-200 mt-0.5 flex flex-wrap items-center gap-2">
                <span>{profile.title}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {currentLocationName || `${districtObj.name} (${districtObj.malayalam})`}
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <div className="w-40 h-2 bg-stone-900/60 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${xpPct}%` }} />
                </div>
                <span className="text-[11px] font-mono-num text-emerald-100">
                  {profile.xp} XP ({250 - xpIntoLevel} to Lv {profile.level + 1})
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Close Profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto custom-scroll space-y-4">
          {/* Core Vitals & Wallet Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-white border border-stone-200">
              <div className="text-[11px] text-stone-500 font-semibold flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-amber-500" /> Coins
              </div>
              <div className="text-lg font-extrabold font-mono-num mt-0.5">
                {account.coins.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-stone-200">
              <div className="text-[11px] text-stone-500 font-semibold flex items-center gap-1">
                <Gem className="w-3.5 h-3.5 text-sky-500" /> Diamonds
              </div>
              <div className="text-lg font-extrabold font-mono-num mt-0.5">
                {account.diamonds ?? 0}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-stone-200">
              <div className="text-[11px] text-stone-500 font-semibold flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-rose-500" /> Health
              </div>
              <div className="text-lg font-extrabold font-mono-num mt-0.5">
                {account.health ?? 100}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-stone-200">
              <div className="text-[11px] text-stone-500 font-semibold flex items-center gap-1">
                <Compass className="w-3.5 h-3.5 text-emerald-600" /> Districts
              </div>
              <div className="text-lg font-extrabold font-mono-num mt-0.5">
                {discoveredDistricts.length} / 14
              </div>
            </div>
          </div>

          {/* World Assets Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-white border border-stone-200 space-y-1.5">
              <div className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                <Home className="w-4 h-4 text-amber-600" /> Residence &amp; Garage
              </div>
              <div className="text-xs text-stone-600">
                Home:{' '}
                <strong className="text-stone-900 capitalize">
                  {profile.homeDesign.type.replace(/_/g, ' ')}
                </strong>
              </div>
              <div className="text-xs text-stone-600 flex items-center gap-1">
                <Car className="w-3.5 h-3.5 text-stone-500" />
                Active Vehicle:{' '}
                <strong className="text-stone-900">
                  {activeVehItem ? activeVehItem.name : `None (${ownedVehicles.length} owned)`}
                </strong>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white border border-stone-200 space-y-1.5">
              <div className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                <PawPrint className="w-4 h-4 text-emerald-700" /> Companions &amp; Community
              </div>
              <div className="text-xs text-stone-600">
                Active Pet:{' '}
                <strong className="text-stone-900">
                  {activePet ? `${activePet.name} (${activePet.species})` : `${account.pets.length} adopted`}
                </strong>
              </div>
              <div className="text-xs text-stone-600 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-stone-500" />
                Friends: <strong className="text-stone-900">{friendCount} connected</strong> · Daily Streak:{' '}
                <strong className="text-amber-700">{account.dailyStreak}d</strong>
              </div>
            </div>
          </div>

          {/* Badges / Achievements */}
          <div className="p-3.5 rounded-xl bg-white border border-stone-200">
            <div className="text-xs font-bold text-stone-700 flex items-center gap-1.5 mb-2">
              <Award className="w-4 h-4 text-amber-500" /> Badges &amp; Achievements ({account.achievements.length})
            </div>
            {account.achievements.length === 0 ? (
              <p className="text-xs text-stone-500">
                Explore districts, complete quests, and take scenic photos to earn Kerala Explorer badges!
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {account.achievements.map((badge) => (
                  <span
                    key={badge}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Quick Connected Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCharacter();
              }}
              className="py-2.5 px-3 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Shirt className="w-3.5 h-3.5" /> Customize Avatar
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenHome();
              }}
              className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" /> My Kerala Home
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFriends();
              }}
              className="py-2.5 px-3 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" /> Friends ({friendCount})
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="py-2.5 px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" /> Settings
            </button>
            {onReturnLobby && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReturnLobby();
                }}
                className="py-2.5 px-3 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer col-span-2 sm:col-span-2"
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Return to Game-Start Lobby
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
