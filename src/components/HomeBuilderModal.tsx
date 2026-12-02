import React, { useState } from 'react';
import { Home, MapPin, Plus, Save, Trash2, X } from 'lucide-react';
import type { HomeDesign } from '../game/types';
import { SHOP_ITEMS } from '../game/worldData';

interface HomeBuilderModalProps {
  homeDesign: HomeDesign;
  inventory: string[];
  onSaveHome: (design: HomeDesign) => void;
  onTeleportHome: () => void;
  onClose: () => void;
}

const HOUSE_STYLES: Array<{
  id: HomeDesign['type'];
  shopId?: string;
  name: string;
  desc: string;
}> = [
  {
    id: 'traditional_nalukettu',
    name: 'Traditional Nalukettu',
    desc: 'Classic courtyard Kerala home with Mangalore clay tiles.',
  },
  {
    id: 'village_cottage',
    name: 'Village Laterite Cottage',
    desc: 'Warm veranda cottage surrounded by coconut palms.',
  },
  {
    id: 'apartment',
    name: 'Kochi Harbour Apartment',
    desc: 'Double-story urban residence near Marine Drive.',
  },
  {
    id: 'modern_villa',
    shopId: 'home_modern_villa',
    name: 'Modern Courtyard Villa',
    desc: 'Glass, teak, and tropical stone villa (Unlock in Shop).',
  },
  {
    id: 'beach_house',
    shopId: 'home_beach_house',
    name: 'Kovalam Beach House',
    desc: 'Elevated coastal deck overlooking the Arabian Sea (Unlock in Shop).',
  },
  {
    id: 'luxury_mansion',
    shopId: 'home_luxury_mansion',
    name: 'Backwater Heritage Manor',
    desc: 'Grand double-story Kerala manor with private bathroom (Unlock in Shop).',
  },
  {
    id: 'luxury_5star',
    shopId: 'home_luxury_5star',
    name: '5-Star Luxury Kerala Villa',
    desc: 'Bedroom, living room, kitchen, bathroom, garden, pool, working TV & Servant NPC (20 Diamonds).',
  },
];

const WALL_COLORS = ['#F5EFE6', '#FEF3C7', '#E0F2FE', '#DCFCE7', '#FCE7F3', '#E7E5E4'];
const ROOF_COLORS = ['#B45309', '#991B1B', '#0F5132', '#334155', '#0D7377'];

const GARDEN_PRESETS = [
  { id: 'tulsi_thara', label: 'Tulsi Thara Pedestal' },
  { id: 'jasmine_bush', label: 'Mulla Jasmine Bush' },
  { id: 'lotus_urn', label: 'Urli Lotus Bowl' },
  { id: 'coconut_sapling', label: 'Dwarf Coconut Palm' },
];

export const HomeBuilderModal: React.FC<HomeBuilderModalProps> = ({
  homeDesign,
  inventory,
  onSaveHome,
  onTeleportHome,
  onClose,
}) => {
  const [draft, setDraft] = useState<HomeDesign>({
    ...homeDesign,
    gardenItems: homeDesign.gardenItems || [],
    furniture: homeDesign.furniture || [],
  });

  const ownedFurniture = SHOP_ITEMS.filter(
    (i) => i.category === 'furniture' && inventory.includes(i.id)
  );

  const toggleGardenItem = (itemId: string) => {
    const current = draft.gardenItems || [];
    const next = current.includes(itemId)
      ? current.filter((x) => x !== itemId)
      : [...current, itemId];
    setDraft({ ...draft, gardenItems: next });
  };

  const addFurniture = (value: string) => {
    const current = draft.furniture || [];
    setDraft({ ...draft, furniture: [...current, value] });
  };

  const removeFurnitureAt = (idx: number) => {
    const current = draft.furniture || [];
    setDraft({ ...draft, furniture: current.filter((_, i) => i !== idx) });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl rounded-2xl bg-[#132a22] border border-white/15 text-[#faf8f2] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Home className="h-5 w-5 text-[#d97706]" />
            <div>
              <h2 className="font-['Outfit'] text-xl font-bold">My Virtual Kerala Home</h2>
              <p className="text-xs text-[#94a3b8]">
                Ernakulam Home Plot · Private bathroom inside every home, garden, TV &amp; teak furniture
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-[#94a3b8] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Architectural Style */}
          <div>
            <h3 className="text-xs font-semibold text-[#cbd5e1] mb-2.5">Architectural Style</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {HOUSE_STYLES.map((style) => {
                const unlocked = !style.shopId || inventory.includes(style.shopId);
                const selected = draft.type === style.id;
                return (
                  <div
                    key={style.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                      selected
                        ? 'bg-[#0d7377]/30 border-[#d97706]'
                        : 'bg-[#0b1b16] border-white/10'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{style.name}</div>
                      <p className="text-[11px] text-[#94a3b8] mt-1">{style.desc}</p>
                    </div>
                    <button
                      disabled={!unlocked}
                      onClick={() => setDraft({ ...draft, type: style.id })}
                      className={`rounded-lg py-1.5 text-xs font-semibold ${
                        selected
                          ? 'bg-[#d97706] text-white'
                          : unlocked
                          ? 'bg-[#0d7377] text-white hover:bg-[#0f888d]'
                          : 'bg-white/10 text-[#64748b] cursor-not-allowed'
                      }`}
                    >
                      {selected ? 'Active Style' : unlocked ? 'Select Style' : 'Unlock in Marketplace'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Wall & Roof Palette */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#0b1b16] border border-white/10 p-4">
              <div className="text-xs font-semibold text-[#cbd5e1] mb-2.5">Exterior Lime Wash</div>
              <div className="flex flex-wrap gap-2">
                {WALL_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setDraft({ ...draft, wallColor: c })}
                    style={{ backgroundColor: c }}
                    className={`h-7 w-7 rounded-full border-2 ${
                      draft.wallColor === c ? 'border-[#d97706] scale-110' : 'border-white/25'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#0b1b16] border border-white/10 p-4">
              <div className="text-xs font-semibold text-[#cbd5e1] mb-2.5">Roof Tile Finish</div>
              <div className="flex flex-wrap gap-2">
                {ROOF_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setDraft({ ...draft, roofColor: c })}
                    style={{ backgroundColor: c }}
                    className={`h-7 w-7 rounded-full border-2 ${
                      draft.roofColor === c ? 'border-[#d97706] scale-110' : 'border-white/25'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Garden & Courtyard */}
          <div className="rounded-xl bg-[#0b1b16] border border-white/10 p-4">
            <div className="text-xs font-semibold text-[#cbd5e1] mb-2.5">Courtyard &amp; Garden Elements</div>
            <div className="flex flex-wrap gap-2">
              {GARDEN_PRESETS.map((g) => {
                const active = (draft.gardenItems || []).includes(g.id);
                return (
                  <button
                    key={g.id}
                    onClick={() => toggleGardenItem(g.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-emerald-800/70 border-emerald-400 text-white'
                        : 'bg-white/5 border-white/10 text-[#cbd5e1] hover:bg-white/10'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interior & Veranda Furniture */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#0b1b16] border border-white/10 p-4">
              <div className="text-xs font-semibold text-[#cbd5e1] mb-2.5">
                Owned Furniture ({ownedFurniture.length})
              </div>
              {ownedFurniture.length === 0 ? (
                <p className="text-xs text-[#64748b]">
                  Visit the Marketplace to collect teak benches, Nilavilakku lamps, and Oonjal swings.
                </p>
              ) : (
                <div className="space-y-2">
                  {ownedFurniture.map((item) => (
                    <div key={item.id} className="flex items-center justify-between text-xs">
                      <span>{item.name}</span>
                      <button
                        onClick={() => addFurniture(item.value)}
                        className="flex items-center gap-1 rounded bg-[#0d7377] px-2.5 py-1 font-semibold hover:bg-[#0f888d]"
                      >
                        <Plus className="h-3 w-3" /> Place
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#0b1b16] border border-white/10 p-4">
              <div className="text-xs font-semibold text-[#cbd5e1] mb-2.5">
                Placed Items ({(draft.furniture || []).length})
              </div>
              <div className="space-y-2 max-h-36 overflow-y-auto">
                {(draft.furniture || []).length === 0 ? (
                  <p className="text-xs text-[#64748b]">No furniture placed yet.</p>
                ) : (
                  (draft.furniture || []).map((f, idx) => (
                    <div key={`${f}_${idx}`} className="flex items-center justify-between text-xs">
                      <span className="capitalize">{f.replace(/_/g, ' ')}</span>
                      <button
                        onClick={() => removeFurnitureAt(idx)}
                        className="text-red-300 hover:text-red-200 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Smart TV & Bathroom Controls */}
          <div className="rounded-xl bg-[#0b1b16] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <div className="font-semibold text-[#cbd5e1]">Home Amenities</div>
              <div className="text-[11px] text-[#94a3b8]">Toggle Bathroom Door &amp; Living Room Smart TV</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, bathroomDoorOpen: !draft.bathroomDoorOpen })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  draft.bathroomDoorOpen
                    ? 'bg-emerald-800/70 border-emerald-400 text-white'
                    : 'bg-white/5 border-white/10 text-[#cbd5e1]'
                }`}
              >
                Bathroom Door: {draft.bathroomDoorOpen ? 'Open' : 'Closed'}
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, tvPower: !draft.tvPower })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  draft.tvPower
                    ? 'bg-indigo-700 border-indigo-400 text-white'
                    : 'bg-white/5 border-white/10 text-[#cbd5e1]'
                }`}
              >
                Smart TV: {draft.tvPower ? `ON (Ch ${(draft.tvChannel ?? 0) + 1})` : 'OFF'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-white/10">
          <button
            onClick={() => {
              onTeleportHome();
              onClose();
            }}
            className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-semibold"
          >
            <MapPin className="h-4 w-4 text-[#fde68a]" />
            Visit My Home in 3D
          </button>
          <button
            onClick={() => {
              onSaveHome(draft);
              onClose();
            }}
            className="flex items-center gap-2 rounded-xl bg-[#d97706] hover:bg-[#b45309] px-5 py-2.5 text-xs font-semibold text-white"
          >
            <Save className="h-4 w-4" />
            Save Home Design
          </button>
        </div>
      </div>
    </div>
  );
};
