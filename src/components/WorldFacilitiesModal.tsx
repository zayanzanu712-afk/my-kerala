import React, { useState } from 'react';
import {
  Bike,
  Car,
  Check,
  Coffee,
  Coins,
  Dumbbell,
  Flame,
  Gem,
  Gift,
  Heart,
  Home,
  Music,
  Palette,
  ShoppingBag,
  Sparkles,
  Tv,
  Users,
  Volume2,
  Waves,
  X,
} from 'lucide-react';
import type { HomeDesign } from '../game/types';
import { SHOP_ITEMS, VEHICLE_COLOR_OPTIONS } from '../game/worldData';
import { audioEngine } from '../lib/audio';

export type FacilityModalKind =
  | 'tea_shop'
  | 'supermarket'
  | 'car_showroom'
  | 'bike_showroom'
  | 'hospital'
  | 'gym_normal'
  | 'gym_luxury'
  | 'masjid'
  | 'party'
  | 'luxury_home'
  | 'adventure_park'
  | 'park';

interface WorldFacilitiesModalProps {
  facility: FacilityModalKind;
  coins: number;
  diamonds: number;
  health: number;
  inventory: string[];
  gymMemberships: string[];
  consumables: Record<string, number>;
  ownedLuxuryHome: boolean;
  activeVehicle?: string;
  vehicleColors: Record<string, string>;
  homeDesign: HomeDesign;
  avatarBag?: string;
  friends: Array<{ uid: string; username: string; online?: boolean }>;
  onBuyItem: (itemId: string, vehicleColor?: string) => Promise<void>;
  onGiftFriend: (targetUid: string, itemId: string) => Promise<void>;
  onSelectVehicle: (vehId: string | undefined, colorOverride?: string) => void;
  onSetVehicleColor: (vehicleId: string, color: string) => Promise<void>;
  onHeal: () => Promise<void>;
  onWorkout: (isLuxury: boolean) => Promise<void>;
  onPray: () => void;
  onPlayParkAction: (action: 'swing' | 'slide' | 'swim' | 'climb' | 'dance' | 'sit') => void;
  onToggleLuxuryTv: (power: boolean, channel: number, volume: number) => void;
  onToggleBathroomDoor: (open: boolean) => void;
  onInviteFriendsToPlace: (
    targetUid: string,
    placeName: string,
    kind: 'party_invite' | 'home_invite' | 'play_invite'
  ) => void;
  onToggleBag: (equip: boolean) => void;
  onClose: () => void;
}

export const WorldFacilitiesModal: React.FC<WorldFacilitiesModalProps> = ({
  facility,
  coins,
  diamonds,
  health,
  inventory,
  gymMemberships,
  consumables,
  ownedLuxuryHome,
  activeVehicle,
  vehicleColors,
  homeDesign,
  avatarBag,
  friends,
  onBuyItem,
  onGiftFriend,
  onSelectVehicle,
  onSetVehicleColor,
  onHeal,
  onWorkout,
  onPray,
  onPlayParkAction,
  onToggleLuxuryTv,
  onToggleBathroomDoor,
  onInviteFriendsToPlace,
  onToggleBag,
  onClose,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [selectedFriendUid, setSelectedFriendUid] = useState<string>(friends[0]?.uid || '');
  const [selectedPaint, setSelectedPaint] = useState<string>(VEHICLE_COLOR_OPTIONS[0].hex);
  const [servantMessage, setServantMessage] = useState<string>(
    'Namaskaram! Welcome to your 5-Star Luxury Kerala Villa. Tea, TV, or pool is ready anytime.'
  );

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setStatusMsg(null);
    try {
      await fn();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const titleMap: Record<FacilityModalKind, string> = {
    tea_shop: 'Kerala Chaya Kada & Snacks',
    supermarket: 'Malabar Fresh Supermarket',
    car_showroom: 'Cochin Luxury Car Showroom',
    bike_showroom: 'Malabar Bikes, Auto-Rickshaw & Starter Bike',
    hospital: 'Kerala Care Hospital',
    gym_normal: 'Kochi Fitness Gym (500 Coins)',
    gym_luxury: 'Royal Malabar Luxury Gym (2,000 Coins)',
    masjid: 'Palarivattom Grand Masjid (Free Entry)',
    party: 'MY KERALA Neon Party Place',
    luxury_home: '5-Star Luxury Kerala Villa',
    adventure_park: 'Kochi Adventure Park & Swimming Pool',
    park: 'Kochi Family Village Park',
  };

  const teaMenuItems = SHOP_ITEMS.filter((i) => i.category === 'tea');
  const supermarketItems = SHOP_ITEMS.filter((i) => i.category === 'supermarket');
  const carItems = SHOP_ITEMS.filter(
    (i) => i.category === 'vehicle' && (i.value.includes('car') || i.value.includes('sedan') || i.value.includes('suv') || i.value.includes('sports') || i.value === 'bus')
  );
  const bikeItems = SHOP_ITEMS.filter(
    (i) =>
      i.category === 'vehicle' &&
      (i.value === 'bicycle' || i.value === 'scooter' || i.value === 'motorcycle' || i.value === 'auto' || i.value.includes('bike'))
  );

  const tvPower = Boolean(homeDesign.tvPower);
  const tvChannel = homeDesign.tvChannel ?? 0;
  const tvVolume = homeDesign.tvVolume ?? 0.6;
  const bathroomOpen = Boolean(homeDesign.bathroomDoorOpen);

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/70 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-[#FAF8F2] text-[#1C1917] border border-stone-300 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#0F3D36] to-[#114B5F] text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">{titleMap[facility]}</h2>
            <div className="flex items-center gap-3 text-xs text-amber-200 mt-0.5">
              <span className="flex items-center gap-1 font-bold">
                <Coins className="w-3.5 h-3.5 text-amber-300" /> {coins.toLocaleString()} Coins
              </span>
              <span className="flex items-center gap-1 font-bold">
                <Gem className="w-3.5 h-3.5 text-sky-300" /> {diamonds} Diamonds
              </span>
              <span className="flex items-center gap-1 font-bold">
                <Heart className="w-3.5 h-3.5 text-rose-400" /> {health}/100 HP
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {statusMsg && (
          <div className="mx-5 mt-3 p-2.5 rounded-xl bg-emerald-100 text-emerald-950 border border-emerald-300 text-xs font-semibold">
            {statusMsg}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto custom-scroll space-y-4 flex-1">
          {/* TEA SHOP & SUPERMARKET */}
          {(facility === 'tea_shop' || facility === 'supermarket') && (
            <>
              {facility === 'supermarket' && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-amber-950">
                    Carry a Supermarket Shopping Bag while browsing &amp; strolling!
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const equip = avatarBag !== 'bag_shopping';
                      onToggleBag(equip);
                      setStatusMsg(equip ? 'Equipped Shopping Bag!' : 'Put away Shopping Bag.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    {avatarBag === 'bag_shopping' ? 'Remove Shopping Bag' : 'Carry Shopping Bag'}
                  </button>
                </div>
              )}

              {friends.length > 0 && (
                <div className="p-3 rounded-xl bg-white border border-stone-200 flex flex-wrap items-center gap-2 text-xs">
                  <Gift className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="font-bold">Gift Target Friend:</span>
                  <select
                    value={selectedFriendUid}
                    onChange={(e) => setSelectedFriendUid(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-stone-300 bg-stone-50 font-semibold"
                  >
                    {friends.map((f) => (
                      <option key={f.uid} value={f.uid}>
                        {f.username} {f.online ? '(Online)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(facility === 'tea_shop' ? teaMenuItems : supermarketItems).map((item) => {
                  const qty = consumables[item.id] || 0;
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-white border border-stone-200 flex flex-col justify-between gap-2.5 shadow-sm"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm flex items-center gap-1.5">
                            <Coffee className="w-4 h-4 text-amber-700" /> {item.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-xs">
                            {item.price} Coins
                          </span>
                        </div>
                        <p className="text-xs text-stone-600 mt-1">{item.description}</p>
                        {item.healthBoost && (
                          <div className="text-[11px] font-semibold text-emerald-700 mt-1">
                            +{item.healthBoost} HP Boost {qty > 0 ? `· In Bag: ${qty}` : ''}
                          </div>
                        )}
                      </div>
                      <div className="flex gap-2 pt-2 border-t border-stone-100">
                        <button
                          type="button"
                          disabled={busyId === item.id || coins < item.price}
                          onClick={() =>
                            void runAction(item.id, async () => {
                              await onBuyItem(item.id);
                              setStatusMsg(`Enjoyed ${item.name}!`);
                            })
                          }
                          className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          {facility === 'tea_shop' ? 'Buy & Enjoy' : 'Buy Item'}
                        </button>
                        {friends.length > 0 && selectedFriendUid && (
                          <button
                            type="button"
                            disabled={busyId === `gift_${item.id}` || coins < item.price}
                            onClick={() =>
                              void runAction(`gift_${item.id}`, async () => {
                                await onGiftFriend(selectedFriendUid, item.id);
                                setStatusMsg(`Sent ${item.name} as a gift!`);
                              })
                            }
                            className="py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                          >
                            <Gift className="w-3.5 h-3.5" /> Gift
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {facility === 'tea_shop' && (
                <button
                  type="button"
                  onClick={() => {
                    onPlayParkAction('sit');
                    onClose();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Coffee className="w-4 h-4" /> Sit on Chaya Bench &amp; Relax
                </button>
              )}
            </>
          )}

          {/* CAR & BIKE SHOWROOMS */}
          {(facility === 'car_showroom' || facility === 'bike_showroom') && (
            <>
              <div className="p-3.5 rounded-xl bg-white border border-stone-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Palette className="w-4 h-4 text-emerald-700" />
                  <span>Select Paint Color:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {VEHICLE_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => {
                        setSelectedPaint(c.hex);
                        if (activeVehicle) {
                          void onSetVehicleColor(activeVehicle, c.hex);
                          setStatusMsg(`Painted active vehicle ${c.name}!`);
                        }
                      }}
                      title={c.name}
                      style={{ backgroundColor: c.hex }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        selectedPaint === c.hex ? 'border-amber-500 scale-110' : 'border-stone-300'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(facility === 'car_showroom' ? carItems : bikeItems).map((veh) => {
                  const owned = inventory.includes(veh.id) || veh.price === 0;
                  const isActive = activeVehicle === veh.id;
                  const isDiamond = veh.currency === 'diamonds';
                  const canAfford = isDiamond ? diamonds >= veh.price : coins >= veh.price;
                  const chosenColor = vehicleColors[veh.id] || selectedPaint || veh.previewColor;

                  return (
                    <div
                      key={veh.id}
                      className="p-4 rounded-xl bg-white border border-stone-200 flex flex-col justify-between gap-3 shadow-sm"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm flex items-center gap-1.5">
                            {facility === 'car_showroom' ? (
                              <Car className="w-4 h-4 text-emerald-700" />
                            ) : (
                              <Bike className="w-4 h-4 text-emerald-700" />
                            )}
                            {veh.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-bold flex items-center gap-1 ${
                              veh.price === 0
                                ? 'bg-emerald-100 text-emerald-900'
                                : isDiamond
                                ? 'bg-sky-100 text-sky-900'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {veh.price === 0
                              ? 'FREE'
                              : isDiamond
                              ? `${veh.price} Diamonds`
                              : `${veh.price} Coins`}
                          </span>
                        </div>
                        <p className="text-xs text-stone-600 mt-1">{veh.description}</p>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                        {owned ? (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectVehicle(isActive ? undefined : veh.id, chosenColor);
                              onClose();
                            }}
                            className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                              isActive
                                ? 'bg-stone-800 text-white'
                                : 'bg-emerald-800 hover:bg-emerald-900 text-white'
                            }`}
                          >
                            {isActive ? 'Park Vehicle' : 'Drive / Ride Now'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === veh.id || !canAfford}
                            onClick={() =>
                              void runAction(veh.id, async () => {
                                await onBuyItem(veh.id, selectedPaint);
                                onSelectVehicle(veh.id, selectedPaint);
                                setStatusMsg(`Purchased ${veh.name}!`);
                              })
                            }
                            className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === veh.id
                              ? 'Purchasing...'
                              : `Buy (${veh.price} ${isDiamond ? 'Diamonds' : 'Coins'})`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* HOSPITAL */}
          {facility === 'hospital' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-white border border-rose-200 flex items-start gap-3">
                <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-black shrink-0">
                  Dr
                </div>
                <div>
                  <div className="text-sm font-bold text-stone-900">Dr. Ananya · Kerala Care Hospital</div>
                  <p className="text-xs text-stone-600 mt-1">
                    Welcome! Here you can recover your in-game character energy after fast bike or car bumps in the virtual world.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-2">
                <div className="flex justify-between text-xs font-bold">
                  <span>In-Game Character Health</span>
                  <span className={health < 50 ? 'text-rose-600' : 'text-emerald-700'}>
                    {health} / 100
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className={`h-full transition-all ${health < 45 ? 'bg-rose-500' : 'bg-emerald-600'}`}
                    style={{ width: `${health}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busyId === 'heal'}
                onClick={() =>
                  void runAction('heal', async () => {
                    await onHeal();
                    setStatusMsg('In-game health restored to 100%!');
                  })
                }
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Heart className="w-4 h-4 fill-white" />
                {health >= 100 ? 'Health Already Full (100%)' : 'Recover Full Health (Free)'}
              </button>
            </div>
          )}

          {/* GYMS (NORMAL 500c & LUXURY 2000c) */}
          {(facility === 'gym_normal' || facility === 'gym_luxury') && (() => {
            const isLux = facility === 'gym_luxury';
            const passId = isLux ? 'gym_luxury' : 'gym_normal';
            const passPrice = isLux ? 2000 : 500;
            const hasAccess = gymMemberships.includes(passId) || inventory.includes(passId);
            return (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-white border border-stone-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      <Dumbbell className="w-4 h-4 text-amber-600" />
                      {isLux ? 'Royal Malabar Luxury Gym VIP' : 'Kochi Fitness Gym'}
                    </div>
                    <p className="text-xs text-stone-600 mt-0.5">
                      {hasAccess
                        ? 'Membership Active! Pick a workout station to train & earn Coins + XP.'
                        : `Entry Fee: ${passPrice.toLocaleString()} Coins for permanent membership access.`}
                    </p>
                  </div>
                  {!hasAccess && (
                    <button
                      type="button"
                      disabled={busyId === passId || coins < passPrice}
                      onClick={() =>
                        void runAction(passId, async () => {
                          await onBuyItem(passId);
                          setStatusMsg('Gym membership activated!');
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold text-xs disabled:opacity-50 cursor-pointer"
                    >
                      Join Gym ({passPrice.toLocaleString()} Coins)
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {['Treadmill Sprint', 'Dumbbell Strength', 'Cable Press'].map((station) => (
                    <button
                      key={station}
                      type="button"
                      disabled={!hasAccess || busyId === station}
                      onClick={() =>
                        void runAction(station, async () => {
                          await onWorkout(isLux);
                          setStatusMsg(`Completed ${station}!`);
                        })
                      }
                      className="p-3.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:bg-stone-200 disabled:text-stone-500 text-white text-xs font-bold flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <Dumbbell className="w-5 h-5" />
                      <span>{station}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* MASJID */}
          {facility === 'masjid' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-700 text-white text-[11px] font-bold">
                  <Check className="w-3.5 h-3.5" /> 100% Free &amp; Open Entry
                </div>
                <div className="text-sm font-bold text-emerald-950">Palarivattom Grand Masjid</div>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  A peaceful prayer hall with woven prayer carpets and warm lanterns. Entry and prayer are always free for everyone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onPray();
                  onClose();
                }}
                className="w-full py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-extrabold text-sm cursor-pointer"
              >
                Enter Quietly &amp; Pray
              </button>
            </div>
          )}

          {/* PARTY PLACE */}
          {facility === 'party' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-gradient-to-r from-fuchsia-900 to-purple-900 text-white flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-extrabold flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-amber-300" /> Live Neon Dance Plaza
                  </div>
                  <p className="text-xs text-fuchsia-100 mt-0.5">
                    Start the Kerala music stream, hit the floor, and invite your friends!
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => audioEngine.toggleRadio()}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Music className="w-3.5 h-3.5" /> Toggle Music
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.nextRadioTrack()}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
                  >
                    Next Track
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onPlayParkAction('dance');
                  onClose();
                }}
                className="w-full py-2.5 rounded-xl bg-fuchsia-700 hover:bg-fuchsia-800 text-white text-xs font-extrabold cursor-pointer"
              >
                Dance on Neon Floor
              </button>

              {friends.length > 0 && (
                <div className="p-3 rounded-xl bg-white border border-stone-200 space-y-2">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-fuchsia-700" /> Invite Friends to Party Place
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {friends.map((f) => (
                      <button
                        key={f.uid}
                        type="button"
                        onClick={() => {
                          onInviteFriendsToPlace(f.uid, 'MY KERALA Party Place', 'party_invite');
                          setStatusMsg(`Invited ${f.username} to the Party Place!`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-fuchsia-100 hover:bg-fuchsia-200 text-fuchsia-950 text-xs font-bold cursor-pointer"
                      >
                        Invite {f.username}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* LUXURY 5-STAR HOME */}
          {facility === 'luxury_home' && (
            <div className="space-y-4">
              {!ownedLuxuryHome && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
                      <Home className="w-4 h-4" /> Unlock Your Own 5-Star Luxury Home
                    </div>
                    <p className="text-xs text-amber-900 mt-0.5">
                      Includes Bedroom, Living Room, Kitchen, Bathroom, Garden, Pool, Working TV &amp; Servant NPC.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === 'home_luxury_5star' || diamonds < 20}
                    onClick={() =>
                      void runAction('home_luxury_5star', async () => {
                        await onBuyItem('home_luxury_5star');
                        setStatusMsg('Unlocked 5-Star Luxury Kerala Villa!');
                      })
                    }
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Gem className="w-3.5 h-3.5" /> Buy for 20 Diamonds
                  </button>
                </div>
              )}

              {/* Working TV Remote */}
              <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold flex items-center gap-1.5">
                    <Tv className="w-4 h-4 text-indigo-700" /> Living Room Smart TV
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleLuxuryTv(!tvPower, tvChannel, tvVolume)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      tvPower ? 'bg-emerald-700 text-white' : 'bg-stone-200 text-stone-800'
                    }`}
                  >
                    {tvPower ? 'TV ON' : 'TV OFF'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { idx: 0, label: 'Ch 1 · Kerala Travel' },
                    { idx: 1, label: 'Ch 2 · Backwater Music' },
                    { idx: 2, label: 'Ch 3 · Malabar Sports' },
                  ].map((ch) => (
                    <button
                      key={ch.idx}
                      type="button"
                      onClick={() => onToggleLuxuryTv(true, ch.idx, tvVolume)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        tvPower && tvChannel === ch.idx
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-stone-50 border-stone-200'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <Volume2 className="w-4 h-4 text-stone-500" />
                  <span>TV Volume</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={tvVolume}
                    onChange={(e) => onToggleLuxuryTv(tvPower, tvChannel, parseFloat(e.target.value))}
                    className="flex-1 accent-indigo-700"
                  />
                </div>
              </div>

              {/* Bathroom Door & Pool */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onToggleBathroomDoor(!bathroomOpen)}
                  className="p-3 rounded-xl bg-white border border-stone-200 hover:border-emerald-600 text-xs font-bold text-left cursor-pointer"
                >
                  Bathroom Door: <span className="text-emerald-700">{bathroomOpen ? 'Open (Tap to Close)' : 'Closed (Tap to Open)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayParkAction('swim');
                    onClose();
                  }}
                  className="p-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Waves className="w-4 h-4" /> Dive into Villa Private Pool
                </button>
              </div>

              {/* Servant NPC */}
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                <div className="text-xs font-extrabold text-emerald-950">
                  Servant Keshavan · Villa Hospitality
                </div>
                <p className="text-xs text-emerald-900 italic">&ldquo;{servantMessage}&rdquo;</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playChime();
                      setServantMessage('Here is fresh hot cardamom Chaya on the terrace for you!');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    Serve Tea
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playChime();
                      setServantMessage('All 5-star rooms and the courtyard garden have been tidied!');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-950 text-xs font-bold cursor-pointer"
                  >
                    Refresh Villa
                  </button>
                </div>
              </div>

              {friends.length > 0 && (
                <div className="p-3 rounded-xl bg-white border border-stone-200 space-y-2">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-700" /> Invite Friends to Your Home
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {friends.map((f) => (
                      <button
                        key={f.uid}
                        type="button"
                        onClick={() => {
                          onInviteFriendsToPlace(f.uid, '5-Star Luxury Kerala Villa', 'home_invite');
                          setStatusMsg(`Invited ${f.username} to your Luxury Home!`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-950 text-xs font-bold cursor-pointer"
                      >
                        Invite {f.username}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PARK & ADVENTURE PARK */}
          {(facility === 'park' || facility === 'adventure_park') && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onPlayParkAction('swing');
                    onClose();
                  }}
                  className="p-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-5 h-5 text-amber-300" />
                  <span>Ride Swing</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayParkAction('slide');
                    onClose();
                  }}
                  className="p-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>Slide Down</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayParkAction('climb');
                    onClose();
                  }}
                  className="p-3 rounded-xl bg-orange-700 hover:bg-orange-800 text-white text-xs font-bold flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>Climb &amp; Jump</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayParkAction('swim');
                    onClose();
                  }}
                  className="p-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <Waves className="w-5 h-5" />
                  <span>Dive in Pool</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
