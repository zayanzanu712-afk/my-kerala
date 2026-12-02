import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AnimationState,
  AvatarConfig,
  CharacterStylePreset,
  DistrictInfo,
  OutfitPreset,
} from '../game/types';
import {
  BOY_HAIRSTYLES,
  FEMALE_CHARACTER_STYLES,
  GIRL_HAIRSTYLES,
  HAIR_COLOR_SWATCHES,
  KERALA_DISTRICTS,
  MALE_CHARACTER_STYLES,
  SKIN_TONE_SPECTRUM,
} from '../game/worldData';
import { createAvatarRig, type AvatarRig } from '../engine/models';
import {
  getCachedCharacterSnapshot,
  renderCharacterShowroomSnapshots,
  type AvatarSnapshotPair,
} from '../engine/avatarPreviewRenderer';
import { LittleKeralaLogo } from './LittleKeralaLogo';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  MapPin,
  Maximize2,
  Minimize2,
  Palette,
  Play,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  UserCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface CharacterCreatorProps {
  username: string;
  avatar: AvatarConfig;
  inventory: string[];
  savedOutfits: OutfitPreset[];
  initialDistrictId?: string;
  onSave: (
    username: string,
    avatar: AvatarConfig,
    savedOutfits: OutfitPreset[],
    selectedDistrict?: DistrictInfo
  ) => void;
  onClose?: () => void;
  isInitialSetup?: boolean;
}

const ALL_CHARACTER_PRESETS: CharacterStylePreset[] = [
  ...FEMALE_CHARACTER_STYLES,
  ...MALE_CHARACTER_STYLES,
];

const SUGGESTED_USERNAMES = [
  'KochiVoyager',
  'MunnarBreeze',
  'AlleppeyDrift',
  'MalabarNomad',
  'VembanadAce',
  'KovalamSun',
];

function findMatchingPreset(avatar: AvatarConfig): CharacterStylePreset {
  if (avatar.stylePreset) {
    const byId = ALL_CHARACTER_PRESETS.find((p) => p.id === avatar.stylePreset);
    if (byId) return byId;
  }
  return avatar.gender === 'female' ? FEMALE_CHARACTER_STYLES[0] : MALE_CHARACTER_STYLES[0];
}

export const CharacterCreator: React.FC<CharacterCreatorProps> = ({
  username: initialUsername,
  avatar: initialAvatar,
  savedOutfits: initialOutfits,
  initialDistrictId,
  onSave,
  onClose,
  isInitialSetup,
}) => {
  const [step, setStep] = useState<'username' | 'character' | 'district'>(
    isInitialSetup ? 'username' : 'character'
  );
  const [name, setName] = useState(initialUsername);
  const [nameError, setNameError] = useState<string | null>(null);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>(
    initialDistrictId || 'ernakulam'
  );
  const [regionFilter, setRegionFilter] = useState<'All' | 'North' | 'Central' | 'South'>('All');

  const initialPreset = useMemo(() => findMatchingPreset(initialAvatar), [initialAvatar]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id);
  const [cfg, setCfg] = useState<AvatarConfig>(() =>
    isInitialSetup ? { ...FEMALE_CHARACTER_STYLES[0].avatar } : { ...initialAvatar }
  );
  const [genderFilter, setGenderFilter] = useState<'all' | 'female' | 'male'>('all');
  const [previewAnim, setPreviewAnim] = useState<AnimationState>('idle');
  const [autoSpin, setAutoSpin] = useState(false);
  const [expandedPreview, setExpandedPreview] = useState(false);
  const [showAdvancedDrawer, setShowAdvancedDrawer] = useState(false);
  const [outfits, setOutfits] = useState<OutfitPreset[]>(initialOutfits);
  const [presetName, setPresetName] = useState('');
  const [saving, setSaving] = useState(false);

  // Real 3D Front/Back snapshot cache for all 15 cards
  const [snapshots, setSnapshots] = useState<Record<string, AvatarSnapshotPair>>(() => {
    const initial: Record<string, AvatarSnapshotPair> = {};
    for (const p of ALL_CHARACTER_PRESETS) {
      const cached = getCachedCharacterSnapshot(p);
      if (cached) initial[p.id] = cached;
    }
    return initial;
  });

  // Live 3D preview controls
  const mountRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<AvatarRig | null>(null);
  const targetRotYRef = useRef(0);
  const currentRotYRef = useRef(0);
  const targetZoomRef = useRef(3.35);
  const currentZoomRef = useRef(3.35);
  const autoSpinRef = useRef(autoSpin);
  const animRef = useRef<AnimationState>(previewAnim);

  autoSpinRef.current = autoSpin;
  animRef.current = previewAnim;

  const activePreset = useMemo(
    () => ALL_CHARACTER_PRESETS.find((p) => p.id === selectedPresetId) || ALL_CHARACTER_PRESETS[0],
    [selectedPresetId]
  );

  const activeSkinLabel = useMemo(() => {
    const match = SKIN_TONE_SPECTRUM.find(
      (s) => s.hex.toLowerCase() === (cfg.skinTone || '').toLowerCase()
    );
    return match ? match.name : 'Custom Tone';
  }, [cfg.skinTone]);

  // Render real 3D Front & Back snapshots for all 15 character cards once
  useEffect(() => {
    if (step !== 'character') return;
    let cancelled = false;
    void renderCharacterShowroomSnapshots(ALL_CHARACTER_PRESETS, (id, pair) => {
      if (!cancelled) {
        setSnapshots((prev) => ({ ...prev, [id]: pair }));
      }
    }).then((all) => {
      if (!cancelled) {
        setSnapshots((prev) => ({ ...all, ...prev }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [step]);

  // Sync live 3D rig whenever selected character or skin tone changes
  useEffect(() => {
    rigRef.current?.updateConfig(cfg);
  }, [cfg]);

  // Trigger resize on preview expansion toggle
  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
    return () => window.clearTimeout(t);
  }, [expandedPreview]);

  // Live Large 3D Interactive Character Preview
  useEffect(() => {
    if (step !== 'character') return;
    const el = mountRef.current;
    if (!el) return;

    let disposed = false;
    let raf = 0;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const w0 = el.clientWidth || 440;
    const h0 = el.clientHeight || 480;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(w0, h0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, w0 / h0, 0.1, 40);
    camera.position.set(0, 1.18, currentZoomRef.current);
    camera.lookAt(0, 0.98, 0);

    scene.add(new THREE.HemisphereLight('#FFFBEB', '#0F172A', 0.95));
    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.7);
    keyLight.position.set(2.6, 4.8, 3.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#BAE6FD', 0.6);
    fillLight.position.set(-2.8, 2.6, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#FBBF24', 0.45);
    rimLight.position.set(0, 3.2, -3.5);
    scene.add(rimLight);

    // Sleek studio turntable pedestal
    const plinthGeo = new THREE.CylinderGeometry(0.88, 0.98, 0.12, 36);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.48,
      metalness: 0.35,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.06;
    plinth.receiveShadow = true;

    const goldRingGeo = new THREE.TorusGeometry(0.89, 0.024, 10, 48);
    const goldRingMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#B45309',
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.8,
    });
    const goldRing = new THREE.Mesh(goldRingGeo, goldRingMat);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.005;
    scene.add(plinth, goldRing);

    const rig = createAvatarRig(cfg);
    rigRef.current = rig;
    scene.add(rig.group);

    let dragging = false;
    let lastX = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      setAutoSpin(false);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      targetRotYRef.current += dx * 0.013;
      lastX = e.clientX;
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetZoomRef.current = THREE.MathUtils.clamp(
        targetZoomRef.current + e.deltaY * 0.0022,
        2.0,
        4.6
      );
    };

    const onResize = () => {
      if (disposed) return;
      const w = el.clientWidth || 440;
      const h = el.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const onContextLost = (ev: Event) => ev.preventDefault();

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);
    dom.addEventListener('webglcontextlost', onContextLost);

    const clock = new THREE.Clock();

    const renderStep = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (!dragging && autoSpinRef.current) {
        targetRotYRef.current += dt * 0.7;
      }

      currentRotYRef.current = THREE.MathUtils.damp(
        currentRotYRef.current,
        targetRotYRef.current,
        10,
        dt
      );
      currentZoomRef.current = THREE.MathUtils.damp(
        currentZoomRef.current,
        targetZoomRef.current,
        10,
        dt
      );

      rig.group.rotation.y = currentRotYRef.current;
      rig.applyAnimation(animRef.current, elapsed, dt);

      camera.position.z = currentZoomRef.current;
      // Slightly tilt camera upward as user zooms into face/outfit
      const lookY = THREE.MathUtils.lerp(1.22, 0.96, (currentZoomRef.current - 2.0) / 2.6);
      camera.position.y = lookY + 0.16;
      camera.lookAt(0, lookY, 0);

      renderer.render(scene, camera);
    };

    const animate = () => {
      if (disposed) return;
      raf = requestAnimationFrame(animate);
      renderStep();
    };

    if (isSoftwareGl) {
      const ext = renderer as unknown as { afterDraw?: (fn: (tick: number) => void) => void };
      if (typeof ext.afterDraw === 'function') ext.afterDraw(() => renderStep());
    }
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('webglcontextlost', onContextLost);
      rig.dispose();
      rigRef.current = null;
      plinthGeo.dispose();
      plinthMat.dispose();
      goldRingGeo.dispose();
      goldRingMat.dispose();
      envRT.dispose();
      renderer.dispose();
      if (dom.parentNode === el) el.removeChild(dom);
    };
  }, [step]);

  const handleSelectPreset = (preset: CharacterStylePreset) => {
    setSelectedPresetId(preset.id);
    setCfg({ ...preset.avatar });
  };

  const handleSnapView = (angle: number) => {
    setAutoSpin(false);
    // Normalize current rotation near target so snap takes shortest smooth path
    const twoPi = Math.PI * 2;
    const mod = ((currentRotYRef.current % twoPi) + twoPi) % twoPi;
    currentRotYRef.current = mod;
    let diff = angle - mod;
    if (diff > Math.PI) diff -= twoPi;
    if (diff < -Math.PI) diff += twoPi;
    targetRotYRef.current = mod + diff;
  };

  const handleZoomDelta = (delta: number) => {
    targetZoomRef.current = THREE.MathUtils.clamp(targetZoomRef.current + delta, 2.0, 4.6);
  };

  const handleSavePresetOutfit = () => {
    const label = presetName.trim() || `${activePreset.name} Look`;
    const next = [
      ...outfits.slice(0, 19),
      { id: `preset_${Date.now()}`, name: label, avatar: { ...cfg } },
    ];
    setOutfits(next);
    setPresetName('');
  };

  const handleConfirmCharacter = async () => {
    const cleanName = name.trim() || initialUsername || 'Explorer';
    if (isInitialSetup) {
      setStep('district');
      return;
    }
    setSaving(true);
    try {
      await onSave(cleanName, cfg, outfits);
    } finally {
      setSaving(false);
    }
  };

  const handleUsernameContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (clean.length < 2 || clean.length > 24) {
      setNameError('Please enter a username between 2 and 24 characters.');
      return;
    }
    setNameError(null);
    setStep('character');
  };

  // STEP 1 (Onboarding): Choose Username
  if (isInitialSetup && step === 'username') {
    return (
      <div className="fixed inset-0 z-50 bg-gradient-to-br from-[#0B3B49] via-[#0F5257] to-[#064E3B] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-stone-950/95 border border-amber-200/20 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Step 1 of 3 · Player Identity
            </span>
            <LittleKeralaLogo variant="compact" />
          </div>

          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Choose Your Username
            </h2>
            <p className="text-xs sm:text-sm text-stone-300 mt-1.5">
              Other players will see this name above your 3D avatar across MY KERALA.
            </p>
          </div>

          <form onSubmit={handleUsernameContinue} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-amber-100 mb-1.5">
                Player Username
              </label>
              <input
                type="text"
                autoFocus
                required
                minLength={2}
                maxLength={24}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. KochiVoyager"
                className="w-full px-4 py-3 text-base font-semibold bg-white/10 border border-white/20 text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              {nameError && <p className="text-xs text-red-300 mt-1.5">{nameError}</p>}
            </div>

            <div>
              <div className="text-[11px] font-medium text-stone-400 mb-1.5">Quick Ideas</div>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_USERNAMES.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setName(sug)}
                    className="px-2.5 py-1 text-xs rounded-lg bg-white/10 hover:bg-amber-400 hover:text-stone-950 transition-colors cursor-pointer"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 px-5 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-stone-950 text-sm font-extrabold rounded-xl border-b-4 border-amber-700 hover:brightness-105 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Open Character Showroom</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // STEP 3 (Onboarding): Choose Starting Kerala District
  if (isInitialSetup && step === 'district') {
    const chosenDistrict =
      KERALA_DISTRICTS.find((d) => d.id === selectedDistrictId) || KERALA_DISTRICTS[7];
    const filteredDistricts =
      regionFilter === 'All'
        ? KERALA_DISTRICTS
        : KERALA_DISTRICTS.filter((d) => d.region === regionFilter);

    return (
      <div className="fixed inset-0 z-50 bg-gradient-to-br from-[#0B3B49] via-[#0F5257] to-[#064E3B] text-white flex items-center justify-center p-3 sm:p-5">
        <div className="w-full max-w-4xl bg-[#FAF8F2] text-stone-900 border border-stone-300 rounded-2xl p-5 sm:p-6 shadow-2xl flex flex-col max-h-[92vh]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-200">
            <div>
              <button
                type="button"
                onClick={() => setStep('character')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline mb-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Character Showroom
              </button>
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-amber-500" />
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  Choose Your Starting District
                </h2>
              </div>
              <p className="text-xs text-stone-600">
                Step 3 of 3 · Pick any of Kerala&apos;s 14 districts to spawn as{' '}
                <strong className="text-emerald-800">{activePreset.name}</strong>
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-200/80">
              {(['All', 'North', 'Central', 'South'] as const).map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setRegionFilter(reg)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    regionFilter === reg
                      ? 'bg-amber-400 text-stone-950 shadow-sm'
                      : 'text-stone-700 hover:text-stone-950'
                  }`}
                >
                  {reg}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 py-4 overflow-y-auto custom-scroll pr-1">
            {filteredDistricts.map((d) => {
              const selected = d.id === selectedDistrictId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDistrictId(d.id)}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    selected
                      ? 'bg-emerald-900 text-white border-amber-400 ring-2 ring-amber-400/50 shadow-lg'
                      : 'bg-white border-stone-200 hover:border-amber-400/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-sm flex items-center gap-1.5">
                        <MapPin
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: selected ? '#FCD34D' : d.accentColor }}
                        />
                        <span>{d.name}</span>
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          selected ? 'text-amber-300' : 'text-stone-500'
                        }`}
                      >
                        {d.malayalam}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        selected ? 'bg-amber-400 text-stone-950' : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {d.region}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] mt-1.5 line-clamp-2 ${
                      selected ? 'text-emerald-100' : 'text-stone-600'
                    }`}
                  >
                    {d.tagline}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <span className="text-stone-500">Selected: </span>
              <span className="font-extrabold text-emerald-800">
                {chosenDistrict.name} ({chosenDistrict.malayalam})
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                onSave(name.trim() || initialUsername, cfg, outfits, chosenDistrict)
              }
              className="px-7 py-3 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-stone-950 text-sm font-extrabold tracking-wide rounded-xl border-b-4 border-amber-700 hover:brightness-105 active:translate-y-0.5 transition-all flex items-center gap-2 shadow-lg cursor-pointer"
            >
              <span>ENTER MY KERALA</span>
              <Play className="w-4 h-4 fill-stone-950 text-stone-950" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderCharacterCard = (preset: CharacterStylePreset) => {
    const selected = selectedPresetId === preset.id;
    const snap = snapshots[preset.id];
    const isFemale = preset.gender === 'female';
    return (
      <button
        key={preset.id}
        type="button"
        onClick={() => handleSelectPreset(preset)}
        className={`group relative rounded-2xl border text-left transition-all overflow-hidden cursor-pointer flex flex-col ${
          selected
            ? 'bg-[#10383F] border-amber-400 ring-2 ring-amber-400 shadow-xl'
            : 'bg-[#0C2B32] border-white/12 hover:border-amber-300/60 hover:bg-[#10353D]'
        }`}
      >
        {/* Top Tag Row */}
        <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
          <span
            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
              isFemale
                ? 'bg-pink-500/20 text-pink-200 border border-pink-400/25'
                : 'bg-sky-500/20 text-sky-200 border border-sky-400/25'
            }`}
          >
            {isFemale ? 'Girl' : 'Boy'}
          </span>
          {selected && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400 text-stone-950 text-[10px] font-extrabold">
              <Check className="w-3 h-3 stroke-[3]" /> Selected
            </span>
          )}
        </div>

        {/* Real 3D Front & Back Character Views */}
        <div className="grid grid-cols-2 gap-1.5 px-2.5 pt-1 pb-2">
          <div className="rounded-xl bg-gradient-to-b from-[#F8FAFC] to-[#E2E8F0] p-1 flex flex-col items-center justify-between aspect-[3/4] overflow-hidden">
            {snap?.front ? (
              <img
                src={snap.front}
                alt={`${preset.name} Front View`}
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                draggable={false}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[10px] font-semibold text-stone-500">
                3D Front
              </div>
            )}
            <span className="text-[9px] font-bold uppercase tracking-wider text-stone-600 -mt-3 bg-white/85 px-1.5 py-0.5 rounded">
              Front
            </span>
          </div>
          <div className="rounded-xl bg-gradient-to-b from-[#F8FAFC] to-[#E2E8F0] p-1 flex flex-col items-center justify-between aspect-[3/4] overflow-hidden">
            {snap?.back ? (
              <img
                src={snap.back}
                alt={`${preset.name} Back View`}
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                draggable={false}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[10px] font-semibold text-stone-500">
                3D Back
              </div>
            )}
            <span className="text-[9px] font-bold uppercase tracking-wider text-stone-600 -mt-3 bg-white/85 px-1.5 py-0.5 rounded">
              Back
            </span>
          </div>
        </div>

        {/* Name & Complete Outfit Summary */}
        <div className="px-3 pb-3 pt-0.5 mt-auto">
          <div className="text-sm font-extrabold text-white leading-tight truncate">
            {preset.name}
          </div>
          <p className="text-[11px] text-slate-300 mt-0.5 line-clamp-2 leading-snug">
            {preset.description}
          </p>
        </div>
      </button>
    );
  };

  const showGirls = genderFilter === 'all' || genderFilter === 'female';
  const showBoys = genderFilter === 'all' || genderFilter === 'male';

  return (
    <div className="fixed inset-0 z-50 bg-[#082228] text-white flex flex-col overflow-hidden">
      {/* Crisp Studio Top Header (Zero Blur) */}
      <header className="shrink-0 bg-[#0B2B33] border-b border-white/12 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {isInitialSetup ? (
            <button
              type="button"
              onClick={() => setStep('username')}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Username</span>
            </button>
          ) : null}
          <LittleKeralaLogo variant="compact" />
          <div className="border-l border-white/15 pl-3">
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Character Selection Showroom</span>
            </h1>
            <p className="text-[11px] text-slate-300">
              {isInitialSetup
                ? 'Step 2 of 3 · Choose your exact 3D MY KERALA character (10 Girls & 5 Boys)'
                : 'Select any of the 15 exact 3D characters, inspect 360°, and customize skin tone'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Collection Filter Tabs */}
          <div className="flex items-center gap-1 bg-[#071D22] border border-white/12 rounded-xl p-1">
            {(
              [
                ['all', 'All (15)'],
                ['female', 'Girls (10)'],
                ['male', 'Boys (5)'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setGenderFilter(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  genderFilter === id
                    ? 'bg-amber-400 text-stone-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {onClose && !isInitialSetup && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-red-500/80 text-white transition-colors cursor-pointer"
              aria-label="Close Character Showroom"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Split Showroom: Organized 15-Character Gallery (Left) + Large Interactive 3D Preview (Right) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT: Full 15-Character Front/Back Gallery */}
        {!expandedPreview && (
          <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-4 sm:p-5 space-y-6 order-2 lg:order-1">
            {showGirls && (
              <section>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-lg bg-[#123D47] border border-pink-400/35 text-xs font-extrabold text-pink-200 uppercase tracking-wide">
                      Girls Character Sheet · 10 Styles
                    </span>
                    <span className="text-xs text-slate-300 hidden sm:inline">
                      Front &amp; Back 3D Models
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                  {FEMALE_CHARACTER_STYLES.map(renderCharacterCard)}
                </div>
              </section>
            )}

            {showBoys && (
              <section>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-lg bg-[#123D47] border border-sky-400/35 text-xs font-extrabold text-sky-200 uppercase tracking-wide">
                      Boys Character Sheet · 5 Styles
                    </span>
                    <span className="text-xs text-slate-300 hidden sm:inline">
                      Front &amp; Back 3D Models
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                  {MALE_CHARACTER_STYLES.map(renderCharacterCard)}
                </div>
              </section>
            )}
          </div>
        )}

        {/* RIGHT: Large Interactive 3D Preview + Skin Tone Customization + Confirm */}
        <aside
          className={`shrink-0 bg-[#0A272E] border-b lg:border-b-0 lg:border-l border-white/12 flex flex-col order-1 lg:order-2 overflow-y-auto custom-scroll ${
            expandedPreview
              ? 'w-full h-full'
              : 'w-full lg:w-[410px] xl:w-[450px] max-h-[50vh] lg:max-h-full'
          }`}
        >
          {/* Selected Character Title Header */}
          <div className="px-4 pt-3.5 pb-2.5 border-b border-white/10 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-amber-400 text-stone-950 text-[10px] font-extrabold uppercase">
                  {activePreset.gender === 'female' ? 'Girl Style' : 'Boy Style'}
                </span>
                <span className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5" /> @{name.trim() || initialUsername}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1 truncate">
                {activePreset.name}
              </h2>
              <p className="text-xs text-slate-300 line-clamp-2">{activePreset.description}</p>
            </div>
            <button
              type="button"
              onClick={() => setExpandedPreview((v) => !v)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer"
              title={expandedPreview ? 'Show Gallery Grid' : 'Expand 3D Preview'}
            >
              {expandedPreview ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* 3D Interactive Stage */}
          <div className="relative bg-gradient-to-b from-[#0E3F4B] via-[#0B333C] to-[#082228]">
            <div
              ref={mountRef}
              className={`w-full cursor-grab active:cursor-grabbing ${
                expandedPreview ? 'h-[52vh]' : 'h-[260px] lg:h-[340px]'
              }`}
            />
            <div className="pointer-events-none absolute top-2.5 left-3 px-2.5 py-1 rounded-md bg-stone-950/75 border border-white/10 text-[10px] font-semibold text-amber-200 flex items-center gap-1">
              <RotateCw className="w-3 h-3" /> Drag to Rotate 360° · Scroll to Zoom
            </div>

            {/* Zoom + / - floating controls on canvas edge */}
            <div className="absolute top-2.5 right-3 flex flex-col gap-1">
              <button
                type="button"
                onClick={() => handleZoomDelta(-0.4)}
                className="p-1.5 rounded-lg bg-stone-950/80 hover:bg-amber-400 hover:text-stone-950 border border-white/15 text-white cursor-pointer"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomDelta(0.4)}
                className="p-1.5 rounded-lg bg-stone-950/80 hover:bg-amber-400 hover:text-stone-950 border border-white/15 text-white cursor-pointer"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Preview Camera & Animation Controls */}
          <div className="p-4 space-y-3.5">
            {/* Front / Side / Back + Rotate + Spin */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleSnapView(0)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-amber-400 hover:text-stone-950 text-xs font-bold cursor-pointer transition-colors"
                >
                  Front
                </button>
                <button
                  type="button"
                  onClick={() => handleSnapView(Math.PI / 2)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-amber-400 hover:text-stone-950 text-xs font-bold cursor-pointer transition-colors"
                >
                  Side
                </button>
                <button
                  type="button"
                  onClick={() => handleSnapView(Math.PI)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-amber-400 hover:text-stone-950 text-xs font-bold cursor-pointer transition-colors"
                >
                  Back
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setAutoSpin(false);
                    targetRotYRef.current -= 0.6;
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Rotate Left"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoSpin(false);
                    targetRotYRef.current += 0.6;
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Rotate Right"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setAutoSpin((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    autoSpin ? 'bg-amber-400 text-stone-950' : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {autoSpin ? 'Spinning' : '360° Spin'}
                </button>
              </div>
            </div>

            {/* Live Animation Preview (Idle default + Walk / Run / Jump / Wave) */}
            <div>
              <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                Live 3D Animation Preview
              </div>
              <div className="grid grid-cols-5 gap-1">
                {(['idle', 'walk', 'run', 'jump', 'wave'] as const).map((anim) => (
                  <button
                    key={anim}
                    type="button"
                    onClick={() => setPreviewAnim(anim)}
                    className={`py-1.5 rounded-lg text-[11px] font-bold capitalize transition-colors cursor-pointer ${
                      previewAnim === anim
                        ? 'bg-emerald-500 text-stone-950'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                  >
                    {anim}
                  </button>
                ))}
              </div>
            </div>

            {/* Skin Tone Customization (Light to Dark) */}
            <div className="p-3 rounded-xl bg-[#071D22] border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5" /> Skin Tone (Light to Dark)
                </span>
                <span className="text-[11px] font-semibold text-slate-300">{activeSkinLabel}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                {SKIN_TONE_SPECTRUM.map((st) => {
                  const active = (cfg.skinTone || '').toLowerCase() === st.hex.toLowerCase();
                  return (
                    <button
                      key={st.hex}
                      type="button"
                      title={st.name}
                      onClick={() => setCfg((prev) => ({ ...prev, skinTone: st.hex }))}
                      style={{ backgroundColor: st.hex }}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        active
                          ? 'border-amber-400 scale-110 ring-2 ring-amber-400/50'
                          : 'border-white/50 hover:scale-105'
                      }`}
                      aria-label={`Skin tone ${st.name}`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Hair Style & Hair Color */}
            <div className="p-3 rounded-xl bg-[#071D22] border border-white/10 space-y-2.5">
              <div>
                <div className="text-xs font-bold text-amber-200 mb-1.5">Hairstyle</div>
                <div className="flex flex-wrap gap-1">
                  {(cfg.gender === 'female' ? GIRL_HAIRSTYLES : BOY_HAIRSTYLES).map((hs) => (
                    <button
                      key={hs.id}
                      type="button"
                      onClick={() => setCfg((prev) => ({ ...prev, hairStyle: hs.id }))}
                      className={`px-2 py-1 rounded text-[10px] font-semibold cursor-pointer ${
                        cfg.hairStyle === hs.id
                          ? 'bg-emerald-500 text-stone-950'
                          : 'bg-white/10 hover:bg-white/15 text-slate-200'
                      }`}
                    >
                      {hs.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-300 mb-1.5">Hair Color</div>
                <div className="flex flex-wrap gap-1.5">
                  {HAIR_COLOR_SWATCHES.map((hc) => (
                    <button
                      key={hc.hex}
                      type="button"
                      title={hc.name}
                      onClick={() => setCfg((prev) => ({ ...prev, hairColor: hc.hex }))}
                      style={{ backgroundColor: hc.hex }}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        cfg.hairColor === hc.hex ? 'border-amber-400 scale-110' : 'border-white/40'
                      }`}
                      aria-label={`Hair color ${hc.name}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Outfits & Height / Body Appearance */}
            <div className="p-3 rounded-xl bg-[#071D22] border border-white/10 space-y-2.5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-amber-200">Outfit Style</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        shirt: activePreset.avatar.shirt,
                        trousers: activePreset.avatar.trousers,
                        dress: activePreset.avatar.dress,
                        shoes: activePreset.avatar.shoes,
                      }))
                    }
                    className="text-[10px] font-semibold text-emerald-300 hover:underline cursor-pointer"
                  >
                    Reset Signature Outfit
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {[
                    { id: 'shirt_emerald', label: 'Emerald Shirt', hex: '#0F5132', isDress: false },
                    { id: 'shirt_kasavu', label: 'Kasavu Kurta', hex: '#F6E8C8', isDress: false },
                    { id: 'shirt_kochi_teal', label: 'Kochi Teal', hex: '#0D7377', isDress: false },
                    { id: 'dress_setmundu', label: 'Kasavu Saree', hex: '#FFF8E7', isDress: true },
                    { id: 'dress_monsoon', label: 'Floral Sundress', hex: '#1E40AF', isDress: true },
                    { id: '#DB2777', label: 'Rose Pink', hex: '#DB2777', isDress: cfg.gender === 'female' },
                    { id: '#D97706', label: 'Onam Gold', hex: '#D97706', isDress: false },
                  ].map((opt) => {
                    const selectedOutfit =
                      cfg.shirt === opt.id || cfg.dress === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setCfg((prev) => ({
                            ...prev,
                            shirt: opt.id,
                            dress: opt.isDress ? opt.id : undefined,
                            trousers:
                              opt.id === 'shirt_kasavu'
                                ? 'mundu_white_gold'
                                : prev.trousers,
                          }))
                        }
                        className={`px-2 py-1 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer border ${
                          selectedOutfit
                            ? 'bg-amber-400 text-stone-950 border-amber-300'
                            : 'bg-white/10 text-slate-200 border-white/10 hover:bg-white/15'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/30"
                          style={{ backgroundColor: opt.hex }}
                        />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-1 border-t border-white/10 grid grid-cols-1 gap-2">
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                    <span className="font-semibold">Height</span>
                    <span className="font-mono-num text-amber-300">
                      {Math.round((cfg.heightScale ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.88}
                    max={1.14}
                    step={0.02}
                    value={cfg.heightScale ?? 1.0}
                    onChange={(e) =>
                      setCfg((prev) => ({ ...prev, heightScale: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-300 mb-1">Body Appearance</div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['slim', 'average', 'athletic', 'curvy'] as const).map((build) => (
                      <button
                        key={build}
                        type="button"
                        onClick={() => setCfg((prev) => ({ ...prev, bodyBuild: build }))}
                        className={`py-1 rounded text-[10px] font-bold capitalize cursor-pointer ${
                          (cfg.bodyBuild || 'average') === build
                            ? 'bg-emerald-500 text-stone-950'
                            : 'bg-white/10 text-slate-200 hover:bg-white/15'
                        }`}
                      >
                        {build}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Display Name & Saved Wardrobe Drawer */}
            <div className="rounded-xl border border-white/10 bg-[#071D22] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvancedDrawer((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between text-xs font-bold text-slate-200 hover:bg-white/5 cursor-pointer"
              >
                <span>Player Name &amp; Saved Outfits ({outfits.length})</span>
                {showAdvancedDrawer ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showAdvancedDrawer && (
                <div className="p-3 pt-2 space-y-3 border-t border-white/10">
                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">Display Name</label>
                    <input
                      type="text"
                      value={name}
                      maxLength={24}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-white/10 border border-white/15 text-white rounded-lg focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <div className="text-[11px] text-slate-300 mb-1 flex items-center gap-1">
                      <Bookmark className="w-3 h-3" /> Save Current Look ({outfits.length})
                    </div>
                    <div className="flex gap-1.5 mb-2">
                      <input
                        type="text"
                        value={presetName}
                        onChange={(e) => setPresetName(e.target.value)}
                        placeholder="Preset name..."
                        maxLength={24}
                        className="flex-1 px-2.5 py-1 text-xs bg-white/10 border border-white/15 rounded-lg text-white"
                      />
                      <button
                        type="button"
                        onClick={handleSavePresetOutfit}
                        className="px-2.5 py-1 rounded-lg bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Save className="w-3 h-3" /> Save
                      </button>
                    </div>
                    {outfits.length > 0 && (
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {outfits.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => {
                              setCfg({ ...o.avatar });
                              if (o.avatar.stylePreset) setSelectedPresetId(o.avatar.stylePreset);
                            }}
                            className="px-2 py-1 rounded bg-white/10 hover:bg-emerald-600 text-[10px] font-semibold cursor-pointer"
                          >
                            {o.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Confirm Character Primary CTA */}
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmCharacter}
              className="w-full py-3.5 px-5 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-stone-950 text-sm font-extrabold tracking-wide rounded-xl border-b-4 border-amber-700 hover:brightness-105 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 shadow-xl cursor-pointer disabled:opacity-60"
            >
              {isInitialSetup ? (
                <>
                  <span>Confirm Character &amp; Pick District</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>{saving ? 'Saving Character...' : 'Confirm Character'}</span>
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
