import React, { useState } from 'react';
import type { CoinTransaction, PetInstance, ShopItem } from '../game/types';
import { EMOTES_CATALOG, SHOP_ITEMS, VEHICLE_COLOR_OPTIONS } from '../game/worldData';
import { Coins, Gem, Gift, ShoppingBag, Sparkles, Car, PawPrint, Coffee, X, Check } from 'lucide-react';

interface ShopAndInventoryModalProps {
  initialTab?: 'shop' | 'inventory' | 'pets' | 'vehicles' | 'wallet' | 'tea';
  coins: number;
  diamonds?: number;
  dailyStreak: number;
  canClaimDaily: boolean;
  inventory: string[];
  consumables?: Record<string, number>;
  vehicleColors?: Record<string, string>;
  pets: PetInstance[];
  activePetId?: string;
  activeVehicle?: string;
  transactions: CoinTransaction[];
  onClaimDaily: () => Promise<void>;
  onBuyItem: (itemId: string, vehicleColor?: string) => Promise<void>;
  onUseConsumable?: (itemId: string) => Promise<void>;
  onEquipClothing: (item: ShopItem) => void;
  onSelectPet: (petId: string | undefined) => void;
  onCarePet: (petId: string, action: 'feed' | 'pet' | 'play') => void;
  onSelectVehicle: (vehId: string | undefined, colorOverride?: string) => void;
  onSetVehicleColor?: (vehId: string, color: string) => Promise<void>;
  onUseEmote: (anim: string) => void;
  onClose: () => void;
}

export const ShopAndInventoryModal: React.FC<ShopAndInventoryModalProps> = ({
  initialTab = 'shop',
  coins,
  diamonds = 0,
  dailyStreak,
  canClaimDaily,
  inventory,
  consumables = {},
  vehicleColors = {},
  pets,
  activePetId,
  activeVehicle,
  transactions,
  onClaimDaily,
  onBuyItem,
  onUseConsumable,
  onEquipClothing,
  onSelectPet,
  onCarePet,
  onSelectVehicle,
  onSetVehicleColor,
  onUseEmote,
  onClose,
}) => {
  const [tab, setTab] = useState(initialTab);
  const [shopCat, setShopCat] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const handleBuy = async (id: string) => {
    setBusyId(id);
    setMsg(null);
    try {
      await onBuyItem(id);
      setMsg('Purchase confirmed!');
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Purchase failed.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredShop = SHOP_ITEMS.filter((i) =>
    tab === 'tea' ? i.category === 'tea' : shopCat === 'all' ? i.category !== 'tea' : i.category === shopCat
  );

  const ownedVehicles = SHOP_ITEMS.filter((i) => i.category === 'vehicle' && inventory.includes(i.id));

  return (
    <div className="fixed inset-0 z-40 bg-stone-900/55 flex items-center justify-center p-4">
      <div className="bg-[#FAF8F2] text-[#1C1917] w-full max-w-4xl rounded-xl border border-stone-300 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Kerala Marketplace, Wardrobe & Wallet</h2>
            <p className="text-xs text-stone-500">Coins &amp; Diamonds · Daily Rewards · Pets &amp; Luxury Vehicles</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 bg-amber-100 border border-amber-300 text-amber-950 rounded-lg text-xs font-bold font-mono-num flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-700" />
              {coins.toLocaleString()} Coins
            </div>
            <div className="px-3 py-1.5 bg-sky-100 border border-sky-300 text-sky-950 rounded-lg text-xs font-bold font-mono-num flex items-center gap-1.5">
              <Gem className="w-4 h-4 text-sky-600" />
              {diamonds.toLocaleString()} Diamonds
            </div>
            <button onClick={onClose} className="p-2 rounded-lg hover:bg-stone-200" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 pt-3 flex gap-1 p-1 bg-stone-100 mx-5 mt-3 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'shop', label: 'Marketplace', icon: ShoppingBag },
              { id: 'tea', label: 'Chaya Kada', icon: Coffee },
              { id: 'inventory', label: 'Wardrobe & Emotes', icon: Sparkles },
              { id: 'pets', label: 'Pets', icon: PawPrint },
              { id: 'vehicles', label: 'Vehicles', icon: Car },
              { id: 'wallet', label: 'Coin Wallet', icon: Coins },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 whitespace-nowrap ${
                  tab === t.id ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {msg && <div className="mx-5 mt-3 p-2.5 text-xs bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg">{msg}</div>}

        <div className="p-5 overflow-y-auto custom-scroll flex-1">
          {(tab === 'shop' || tab === 'tea') && (
            <div className="space-y-4">
              {tab === 'shop' && (
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'clothing', 'hair', 'accessory', 'pet', 'vehicle', 'supermarket', 'gym', 'home', 'furniture'].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setShopCat(cat)}
                      className={`px-3 py-1 text-xs font-medium rounded-md capitalize border ${
                        shopCat === cat ? 'bg-emerald-800 text-white border-emerald-800' : 'bg-white border-stone-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredShop.map((item) => {
                  const isConsumable = item.category === 'tea' || item.category === 'supermarket';
                  const owned = !isConsumable && item.category !== 'furniture' && inventory.includes(item.id);
                  const isDiamond = item.currency === 'diamonds';
                  const canAfford = isDiamond ? diamonds >= item.price : coins >= item.price;
                  return (
                    <div key={item.id} className="p-3.5 bg-white border border-stone-200 rounded-lg flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-sm font-bold">{item.name}</span>
                          {item.previewColor && (
                            <span className="w-4 h-4 rounded-full border border-stone-300 shrink-0" style={{ backgroundColor: item.previewColor }} />
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500 capitalize mb-1.5">{item.category}</div>
                        <p className="text-xs text-stone-600">{item.description}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                        <span className={`text-xs font-bold font-mono-num ${isDiamond ? 'text-sky-700' : 'text-amber-800'}`}>
                          {item.price === 0 ? 'Free' : isDiamond ? `${item.price} Diamonds` : `${item.price} Coins`}
                        </span>
                        {owned ? (
                          <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Owned
                          </span>
                        ) : (
                          <button
                            disabled={busyId === item.id || !canAfford}
                            onClick={() => void handleBuy(item.id)}
                            className="px-3 py-1.5 bg-emerald-800 text-white text-xs font-semibold rounded-md hover:bg-emerald-900 disabled:opacity-50"
                          >
                            {tab === 'tea' ? 'Order' : 'Buy'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {tab === 'shop' && (
                <div className="pt-4 border-t border-stone-200">
                  <h3 className="text-sm font-bold mb-2">Premium Emotes Shop</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {EMOTES_CATALOG.filter((e) => e.premium).map((em) => {
                      const owned = inventory.includes(em.id);
                      return (
                        <div key={em.id} className="p-3 bg-white border border-stone-200 rounded-lg flex flex-col justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold">{em.name}</div>
                            <p className="text-xs text-stone-600 mt-0.5">{em.description}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                            <span className="text-xs font-bold font-mono-num text-amber-800">{em.price} Coins</span>
                            {owned ? (
                              <button onClick={() => { onUseEmote(em.anim); onClose(); }} className="px-2.5 py-1 bg-stone-800 text-white text-xs rounded">Play</button>
                            ) : (
                              <button disabled={coins < em.price || busyId === em.id} onClick={() => void handleBuy(em.id)} className="px-3 py-1 bg-emerald-800 text-white text-xs font-semibold rounded disabled:opacity-50">Buy</button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'inventory' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold">Owned Clothing & Accessories</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {SHOP_ITEMS.filter((i) => inventory.includes(i.id) && ['clothing', 'hair', 'accessory'].includes(i.category)).map((item) => (
                  <div key={item.id} className="p-3 bg-white border border-stone-200 rounded-lg flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold">{item.name}</div>
                      <div className="text-[11px] text-stone-500 capitalize">{item.category}</div>
                    </div>
                    <button
                      onClick={() => onEquipClothing(item)}
                      className="px-2.5 py-1 bg-emerald-800 text-white text-xs font-semibold rounded"
                    >
                      Equip
                    </button>
                  </div>
                ))}
              </div>
              {Object.entries(consumables).some(([, q]) => q > 0) && (
                <>
                  <h3 className="text-sm font-bold pt-2">Consumables Bag</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {Object.entries(consumables)
                      .filter(([, q]) => q > 0)
                      .map(([itemId, qty]) => {
                        const def = SHOP_ITEMS.find((s) => s.id === itemId);
                        if (!def) return null;
                        return (
                          <div key={itemId} className="p-3 bg-white border border-stone-200 rounded-lg flex items-center justify-between">
                            <div>
                              <div className="text-xs font-bold">{def.name} (x{qty})</div>
                              <div className="text-[11px] text-emerald-700">+{def.healthBoost || 10} HP</div>
                            </div>
                            {onUseConsumable && (
                              <button
                                onClick={() => void onUseConsumable(itemId)}
                                className="px-2.5 py-1 bg-amber-500 text-stone-950 text-xs font-bold rounded"
                              >
                                Use
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </>
              )}
              <h3 className="text-sm font-bold pt-3">Emotes</h3>
              <div className="flex flex-wrap gap-2">
                {EMOTES_CATALOG.filter((e) => !e.premium || inventory.includes(e.id)).map((e) => (
                  <button
                    key={e.id}
                    onClick={() => { onUseEmote(e.anim); onClose(); }}
                    className="px-3 py-1.5 bg-white border border-stone-200 hover:border-emerald-700 rounded-lg text-xs font-semibold"
                  >
                    {e.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'pets' && (
            <div className="space-y-3">
              {pets.length === 0 ? (
                <p className="text-sm text-stone-500 py-6 text-center">
                  You have not adopted a companion animal yet! Visit Marketplace or the 3D Animal Showroom to adopt a Dog, Cat, Rabbit, Horse, Cow, Goat, Bird, Deer, Elephant, or Fish.
                </p>
              ) : (
                pets.map((p) => (
                  <div key={p.id} className="p-4 bg-white border border-stone-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold">{p.name} ({p.species})</div>
                      <div className="text-xs text-stone-500">Lv {p.level} · Happiness {p.happiness}% · Fullness {p.hunger}%</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => onCarePet(p.id, 'feed')} className="px-3 py-1.5 bg-amber-100 text-amber-900 text-xs font-semibold rounded">Feed</button>
                      <button onClick={() => onCarePet(p.id, 'pet')} className="px-3 py-1.5 bg-rose-100 text-rose-900 text-xs font-semibold rounded">Pet</button>
                      <button onClick={() => onCarePet(p.id, 'play')} className="px-3 py-1.5 bg-sky-100 text-sky-900 text-xs font-semibold rounded">Play</button>
                      <button
                        onClick={() => onSelectPet(activePetId === p.id ? undefined : p.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded ${activePetId === p.id ? 'bg-stone-800 text-white' : 'bg-emerald-800 text-white'}`}
                      >
                        {activePetId === p.id ? 'Rest Pet' : 'Walk Beside Me'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'vehicles' && (
            <div className="space-y-3">
              {activeVehicle && (
                <button
                  onClick={() => onSelectVehicle(undefined)}
                  className="px-4 py-2 bg-stone-800 text-white text-xs font-semibold rounded-lg"
                >
                  Dismount Current Vehicle
                </button>
              )}
              {ownedVehicles.length === 0 ? (
                <p className="text-sm text-stone-500 py-6 text-center">
                  No vehicles owned yet. Buy a Bicycle, Scooter, Enfield, Car, KSRTC Mini-Bus, or Houseboat in the Marketplace!
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ownedVehicles.map((v) => {
                    const currentColor = vehicleColors[v.id] || v.previewColor || '#DC2626';
                    return (
                      <div key={v.id} className="p-4 bg-white border border-stone-200 rounded-lg space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold">{v.name}</div>
                            <div className="text-xs text-stone-500">{v.description}</div>
                          </div>
                          <button
                            onClick={() => {
                              onSelectVehicle(activeVehicle === v.id ? undefined : v.id, currentColor);
                              onClose();
                            }}
                            className="px-3 py-1.5 bg-emerald-800 text-white text-xs font-semibold rounded-md shrink-0"
                          >
                            {activeVehicle === v.id ? 'Park' : 'Ride'}
                          </button>
                        </div>
                        {onSetVehicleColor && (
                          <div className="flex items-center gap-1.5 pt-2 border-t border-stone-100">
                            <span className="text-[11px] font-semibold text-stone-500 mr-1">Paint:</span>
                            {VEHICLE_COLOR_OPTIONS.map((c) => (
                              <button
                                key={c.hex}
                                type="button"
                                title={c.name}
                                onClick={() => {
                                  void onSetVehicleColor(v.id, c.hex);
                                  setMsg(`Updated ${v.name} paint to ${c.name}!`);
                                }}
                                style={{ backgroundColor: c.hex }}
                                className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                                  currentColor === c.hex ? 'border-amber-500 scale-110' : 'border-stone-300'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'wallet' && (
            <div className="space-y-4">
              <div className="p-4 bg-gradient-to-r from-amber-50 to-emerald-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold flex items-center gap-2">
                    <Gift className="w-4 h-4 text-amber-700" />
                    Daily Kerala Login Reward (Streak: {dailyStreak} days)
                  </div>
                  <div className="text-xs text-stone-600 mt-0.5">Earn 50 + streak bonus Kerala Coins & 40 XP every day.</div>
                </div>
                <button
                  disabled={!canClaimDaily}
                  onClick={() => void onClaimDaily()}
                  className="px-4 py-2 bg-amber-600 text-white text-xs font-bold rounded-lg hover:bg-amber-700 disabled:opacity-50"
                >
                  {canClaimDaily ? 'Claim Daily Coins' : 'Claimed Today'}
                </button>
              </div>

              <div>
                <h3 className="text-sm font-bold mb-2">Recent Transactions</h3>
                <div className="space-y-1.5 max-h-60 overflow-y-auto custom-scroll">
                  {transactions.length === 0 ? (
                    <p className="text-xs text-stone-500">No transactions recorded yet.</p>
                  ) : (
                    transactions.map((tx) => (
                      <div key={tx.id} className="p-2.5 bg-white border border-stone-200 rounded-lg flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold">{tx.reason}</div>
                          <div className="text-[11px] text-stone-500 capitalize">{tx.category}</div>
                        </div>
                        <div className={`font-bold font-mono-num ${tx.type === 'earn' ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {tx.type === 'earn' ? '+' : '-'}{tx.amount}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
