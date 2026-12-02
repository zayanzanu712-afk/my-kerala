import * as THREE from 'three';
import type { AnimationState, AvatarConfig, DistrictInfo, HomeDesign } from '../game/types';
import { SHOP_ITEMS } from '../game/worldData';
import type { ProceduralTextures } from './textures';
import { getFaceOverlayTexture, getOutfitTextures } from './avatarTextures';

export interface AvatarRig {
  group: THREE.Group;
  updateConfig: (cfg: AvatarConfig) => void;
  applyAnimation: (anim: AnimationState, elapsed: number, delta: number) => void;
  dispose: () => void;
}

function resolveColor(itemOrHex: string | undefined, fallback: string): string {
  if (!itemOrHex) return fallback;
  if (itemOrHex.startsWith('#')) return itemOrHex;
  const found = SHOP_ITEMS.find((i) => i.id === itemOrHex);
  return found?.previewColor || fallback;
}

function inferGender(cfg: AvatarConfig): 'female' | 'male' {
  if (cfg.gender === 'female' || cfg.gender === 'male') return cfg.gender;
  if (
    cfg.stylePreset?.startsWith('female_') ||
    cfg.shirt?.startsWith('dress_') ||
    cfg.hairStyle === 'long' ||
    cfg.hairStyle === 'wavy_long' ||
    cfg.hairStyle === 'ponytail' ||
    cfg.hairStyle === 'bob' ||
    cfg.hairStyle === 'twin_buns' ||
    cfg.hairStyle === 'bun' ||
    cfg.hairStyle === 'braids'
  ) {
    return 'female';
  }
  return 'male';
}

function disposeGroupChildren(mount: THREE.Group) {
  while (mount.children.length > 0) {
    const c = mount.children[0];
    mount.remove(c);
    c.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) {
        const mesh = n as THREE.Mesh;
        mesh.geometry.dispose();
        // Keep shared singleton textures alive; only dispose dynamic non-shared materials
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else if (mesh.material && !mesh.material.userData?.shared) {
          mesh.material.dispose();
        }
      }
    });
  }
}

/**
 * Stylized articulated multi-part 3D Avatar Rig (15+ composite parts, expressive
 * facial CanvasTexture, sculpted hairstyles, sheet-accurate outfits & accessories,
 * and full 29-state animation mixer for walking, running, jumping, and interacting).
 */
export function createAvatarRig(initialConfig: AvatarConfig, shadowTex?: THREE.Texture): AvatarRig {
  const outfitTex = getOutfitTextures();
  const group = new THREE.Group();
  const rootBody = new THREE.Group();
  group.add(rootBody);

  // Ground contact shadow
  if (shadowTex) {
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.02;
    group.add(shadowPlane);
  }

  // Core shared dynamic materials (reused across parts so skin tone / tinting updates cleanly)
  const skinMat = new THREE.MeshStandardMaterial({
    color: initialConfig.skinTone || '#ECC1A1',
    roughness: 0.56,
    metalness: 0.02,
  });
  skinMat.userData.shared = true;

  const shirtMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.68,
    metalness: 0.04,
  });
  shirtMat.userData.shared = true;

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.68,
    metalness: 0.04,
  });
  sleeveMat.userData.shared = true;

  const trouserMat = new THREE.MeshStandardMaterial({
    color: '#F8F4E6',
    roughness: 0.74,
    metalness: 0.03,
  });
  trouserMat.userData.shared = true;

  const legUpperMat = new THREE.MeshStandardMaterial({
    color: '#F8F4E6',
    roughness: 0.72,
    metalness: 0.02,
  });
  legUpperMat.userData.shared = true;

  const legLowerMat = new THREE.MeshStandardMaterial({
    color: initialConfig.skinTone || '#ECC1A1',
    roughness: 0.62,
    metalness: 0.02,
  });
  legLowerMat.userData.shared = true;

  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.42,
    metalness: 0.14,
  });
  shoeMat.userData.shared = true;

  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.5,
    metalness: 0.06,
  });
  shoeAccentMat.userData.shared = true;

  const hairMat = new THREE.MeshStandardMaterial({
    color: initialConfig.hairColor || '#2B1C16',
    roughness: 0.42,
    metalness: 0.08,
  });
  hairMat.userData.shared = true;

  const faceOverlayMat = new THREE.MeshStandardMaterial({
    map: getFaceOverlayTexture(initialConfig.face || 'cheerful', initialConfig.eyeColor || '#3B1E14', inferGender(initialConfig)),
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    roughness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  faceOverlayMat.userData.shared = true;

  const kasavuGoldMat = new THREE.MeshStandardMaterial({
    color: '#EAB308',
    roughness: 0.28,
    metalness: 0.68,
  });
  kasavuGoldMat.userData.shared = true;

  // Hips / Torso Hierarchy
  const hips = new THREE.Group();
  hips.position.y = 0.86;
  rootBody.add(hips);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.185, 0.54, 18), shirtMat);
  torso.position.y = 0.28;
  torso.castShadow = true;
  hips.add(torso);

  // Dynamic Torso Detail Mount (collars, ties, open daisy lapels, hoodies, saree pallu, blazer lapels)
  const torsoDetailMount = new THREE.Group();
  hips.add(torsoDetailMount);

  // Dynamic Skirt / Dress / Mundu Mount (anchored on hips)
  const skirtMount = new THREE.Group();
  hips.add(skirtMount);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.59;
  hips.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.14, 12), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  // Contoured Stylized Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.225, 24, 20), skinMat);
  head.scale.set(0.96, 1.07, 0.95);
  head.position.y = 0.255;
  head.castShadow = true;
  headGroup.add(head);

  // Front Curved Face Overlay (Eyes, Brows, Blush, Smile)
  const faceShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.228, 24, 18, Math.PI * 0.23, Math.PI * 0.54, Math.PI * 0.19, Math.PI * 0.60),
    faceOverlayMat
  );
  faceShell.scale.set(0.96, 1.07, 0.95);
  faceShell.position.y = 0.255;
  faceShell.renderOrder = 2;
  headGroup.add(faceShell);

  // Subtle Sculpted Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 10), skinMat);
  nose.scale.set(0.95, 0.82, 1.15);
  nose.position.set(0, 0.232, 0.212);
  headGroup.add(nose);

  // Eyelid Blink Caps (match skinMat; scale Y during periodic blink / sleep)
  const eyelidGeo = new THREE.SphereGeometry(0.036, 10, 8);
  const leftBlinkLid = new THREE.Mesh(eyelidGeo, skinMat);
  leftBlinkLid.position.set(-0.044, 0.286, 0.211);
  leftBlinkLid.scale.set(0.95, 0.04, 0.36);
  const rightBlinkLid = new THREE.Mesh(eyelidGeo, skinMat);
  rightBlinkLid.position.set(0.044, 0.286, 0.211);
  rightBlinkLid.scale.set(0.95, 0.04, 0.36);
  headGroup.add(leftBlinkLid, rightBlinkLid);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.scale.set(0.55, 1.0, 0.7);
  leftEar.position.set(-0.212, 0.248, -0.01);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.scale.set(0.55, 1.0, 0.7);
  rightEar.position.set(0.212, 0.248, -0.01);
  headGroup.add(leftEar, rightEar);

  // Hair, Hat, Glasses, Bag Mounts
  const hairMount = new THREE.Group();
  hairMount.position.y = 0.265;
  headGroup.add(hairMount);

  const hatMount = new THREE.Group();
  hatMount.position.y = 0.415;
  headGroup.add(hatMount);

  const glassesMount = new THREE.Group();
  glassesMount.position.set(0, 0.282, 0.222);
  headGroup.add(glassesMount);

  const bagMount = new THREE.Group();
  bagMount.position.set(0, 0.29, -0.2);
  hips.add(bagMount);

  // Arms (Articulated upper + forearm + sculpted hand)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.255, 0.495, 0);
  const lShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), sleeveMat);
  lShoulder.position.y = -0.04;
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.25, 12), sleeveMat);
  lUpper.position.y = -0.14;
  lUpper.castShadow = true;
  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.25, 12), skinMat);
  lFore.position.y = -0.37;
  lFore.castShadow = true;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), skinMat);
  lHand.scale.set(0.9, 1.1, 0.75);
  lHand.position.y = -0.51;
  const leftArmDetailMount = new THREE.Group();
  leftArm.add(lShoulder, lUpper, lFore, lHand, leftArmDetailMount);
  hips.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.255, 0.495, 0);
  const rShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), sleeveMat);
  rShoulder.position.y = -0.04;
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.25, 12), sleeveMat);
  rUpper.position.y = -0.14;
  rUpper.castShadow = true;
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.25, 12), skinMat);
  rFore.position.y = -0.37;
  rFore.castShadow = true;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), skinMat);
  rHand.scale.set(0.9, 1.1, 0.75);
  rHand.position.y = -0.51;
  const rightArmDetailMount = new THREE.Group();
  rightArm.add(rShoulder, rUpper, rFore, rHand, rightArmDetailMount);
  hips.add(rightArm);

  // Held Tea Glass prop (shown during 'tea' emote)
  const teaGlass = new THREE.Group();
  const glassCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.032, 0.11, 10),
    new THREE.MeshPhysicalMaterial({ color: '#FDE68A', roughness: 0.15, transparent: true, opacity: 0.85 })
  );
  const teaLiquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.03, 0.075, 10),
    new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.25 })
  );
  teaLiquid.position.y = -0.01;
  teaGlass.add(glassCup, teaLiquid);
  teaGlass.position.set(0, -0.53, 0.07);
  teaGlass.visible = false;
  rightArm.add(teaGlass);

  // Hand-carried shopping bag prop
  const shoppingBag = new THREE.Group();
  const sBagBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.22, 0.12),
    new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.65 })
  );
  const sBagHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.01, 6, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#FEF08A', roughness: 0.5 })
  );
  sBagHandle.position.y = 0.11;
  shoppingBag.add(sBagBody, sBagHandle);
  shoppingBag.position.set(0, -0.58, 0.04);
  shoppingBag.visible = false;
  leftArm.add(shoppingBag);

  // Character-specific carried props (silver kudam water pot for Girl 5/6, silver laptop for Boy 5)
  const kudamPotGroup = new THREE.Group();
  const potBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 18, 14),
    new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.18, metalness: 0.88 })
  );
  potBody.scale.set(1.0, 0.92, 1.0);
  const potNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.078, 0.062, 0.08, 14),
    new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.16, metalness: 0.9 })
  );
  potNeck.position.y = 0.14;
  const potRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.08, 0.016, 8, 16),
    new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.15, metalness: 0.92 })
  );
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.18;
  kudamPotGroup.add(potBody, potNeck, potRim);
  kudamPotGroup.position.set(0.24, 0.08, 0.08);
  kudamPotGroup.visible = false;
  hips.add(kudamPotGroup);

  const laptopGroup = new THREE.Group();
  const laptopChassis = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.25, 0.34),
    new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.24, metalness: 0.82 })
  );
  const laptopLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.012, 0.342),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.3, metalness: 0.6 })
  );
  laptopGroup.add(laptopChassis, laptopLine);
  laptopGroup.position.set(-0.04, -0.35, 0.04);
  laptopGroup.rotation.x = 0.12;
  laptopGroup.visible = false;
  leftArm.add(laptopGroup);

  // Legs (Upper + Lower + Sculpted Shoes)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.095, 0.02, 0);
  const lLegUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.066, 0.38, 14), legUpperMat);
  lLegUpper.position.y = -0.19;
  lLegUpper.castShadow = true;
  const lLegLower = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.05, 0.38, 14), legLowerMat);
  lLegLower.position.y = -0.56;
  lLegLower.castShadow = true;
  const lShoe = new THREE.Group();
  lShoe.position.set(0, -0.78, 0.035);
  const lShoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.075, 0.21), shoeMat);
  const lShoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.026, 0.22), shoeAccentMat);
  lShoeSole.position.y = -0.042;
  lShoe.add(lShoeUpper, lShoeSole);
  const leftLegDetailMount = new THREE.Group();
  leftLeg.add(lLegUpper, lLegLower, lShoe, leftLegDetailMount);
  hips.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.095, 0.02, 0);
  const rLegUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.066, 0.38, 14), legUpperMat);
  rLegUpper.position.y = -0.19;
  rLegUpper.castShadow = true;
  const rLegLower = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.05, 0.38, 14), legLowerMat);
  rLegLower.position.y = -0.56;
  rLegLower.castShadow = true;
  const rShoe = new THREE.Group();
  rShoe.position.set(0, -0.78, 0.035);
  const rShoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.075, 0.21), shoeMat);
  const rShoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.026, 0.22), shoeAccentMat);
  rShoeSole.position.y = -0.042;
  rShoe.add(rShoeUpper, rShoeSole);
  const rightLegDetailMount = new THREE.Group();
  rightLeg.add(rLegUpper, rLegLower, rShoe, rightLegDetailMount);
  hips.add(rightLeg);

  let hasKudamProp = false;
  let hasLaptopProp = false;

  function addPuffSleeves(colorOrTex: string | THREE.Texture) {
    const mat =
      typeof colorOrTex === 'string'
        ? new THREE.MeshStandardMaterial({ color: colorOrTex, roughness: 0.65 })
        : new THREE.MeshStandardMaterial({ map: colorOrTex, roughness: 0.65 });
    [leftArmDetailMount, rightArmDetailMount].forEach((m) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), mat);
      puff.scale.set(1.05, 1.15, 1.05);
      puff.position.y = -0.07;
      m.add(puff);
    });
  }

  function addLongSleeves(colorHex: string, mapTex?: THREE.Texture) {
    const mat = new THREE.MeshStandardMaterial({
      color: mapTex ? '#FFFFFF' : colorHex,
      map: mapTex || null,
      roughness: 0.68,
    });
    [leftArmDetailMount, rightArmDetailMount].forEach((m) => {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.044, 0.27, 12), mat);
      sleeve.position.y = -0.35;
      m.add(sleeve);
    });
  }

  function addCargoPockets(colorHex: string) {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map: outfitTex.cargoPocketShade,
      roughness: 0.8,
    });
    const pocketL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.11), mat);
    pocketL.position.set(-0.082, -0.32, 0.0);
    leftLegDetailMount.add(pocketL);

    const pocketR = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.11), mat);
    pocketR.position.set(0.082, -0.32, 0.0);
    rightLegDetailMount.add(pocketR);
  }

  function updateConfig(cfg: AvatarConfig) {
    const gender = inferGender(cfg);
    const preset = cfg.stylePreset || '';

    skinMat.color.set(cfg.skinTone || '#ECC1A1');
    hairMat.color.set(cfg.hairColor || '#2B1C16');

    // Update face CanvasTexture
    faceOverlayMat.map = getFaceOverlayTexture(
      cfg.face || 'cheerful',
      cfg.eyeColor || '#3B1E14',
      gender
    );
    faceOverlayMat.needsUpdate = true;

    // Height & Body Build proportions
    const hScale = Math.max(0.86, Math.min(1.16, cfg.heightScale ?? 1.0));
    const widthScale =
      cfg.bodyBuild === 'slim'
        ? 0.91
        : cfg.bodyBuild === 'athletic'
        ? 1.06
        : cfg.bodyBuild === 'curvy'
        ? 1.03
        : 1.0;
    rootBody.scale.set(widthScale, hScale, widthScale);
    torso.scale.set(gender === 'female' ? 0.9 : 1.02, 1, gender === 'female' ? 0.88 : 0.96);
    hips.scale.set(cfg.bodyBuild === 'curvy' || gender === 'female' ? 1.03 : 1.0, 1, 1);

    // Clear dynamic detail mounts
    disposeGroupChildren(torsoDetailMount);
    disposeGroupChildren(skirtMount);
    disposeGroupChildren(leftArmDetailMount);
    disposeGroupChildren(rightArmDetailMount);
    disposeGroupChildren(leftLegDetailMount);
    disposeGroupChildren(rightLegDetailMount);

    // Reset base materials
    shirtMat.map = null;
    shirtMat.color.set('#FFFFFF');
    sleeveMat.map = null;
    sleeveMat.color.set('#FFFFFF');
    trouserMat.map = null;
    trouserMat.color.set('#FFFFFF');
    legUpperMat.map = null;
    legLowerMat.map = null;
    legUpperMat.visible = true;
    legLowerMat.visible = true;
    lUpper.visible = true;
    lShoulder.visible = true;
    rUpper.visible = true;
    rShoulder.visible = true;

    hasKudamProp = false;
    hasLaptopProp = false;

    const PRESET_DEFAULT_SHIRT: Record<string, string> = {
      female_girl: '#F472B6',
      female_school_girl: '#F8FAFC',
      female_college: '#A78BFA',
      female_casual: '#FFFBEB',
      female_tourist: 'dress_monsoon',
      female_traditional: 'dress_setmundu',
      female_farmer: '#15803D',
      female_office: '#18181B',
      female_sporty: '#EC4899',
      female_party: '#DB2777',
      male_boy: '#0E4E5A',
      male_student: '#EEF2FF',
      male_tourist: '#0E4E5A',
      male_farmer: '#4D5D33',
      male_office: '#18181B',
    };
    const isCustomOutfitOverride =
      Boolean(cfg.dress) ||
      (Boolean(preset) && Boolean(cfg.shirt) && PRESET_DEFAULT_SHIRT[preset] !== cfg.shirt);

    const isOpenDaisyShirt = !isCustomOutfitOverride && (preset === 'male_boy' || preset === 'male_tourist');
    const isFemaleGirl = !isCustomOutfitOverride && preset === 'female_girl';
    const isFemaleSchool = !isCustomOutfitOverride && preset === 'female_school_girl';
    const isFemaleCollege = !isCustomOutfitOverride && preset === 'female_college';
    const isFemaleCasual = !isCustomOutfitOverride && preset === 'female_casual';
    const isFemaleTourist =
      (!isCustomOutfitOverride && preset === 'female_tourist') || cfg.shirt === 'dress_monsoon';
    const isFemaleTraditional =
      (!isCustomOutfitOverride && preset === 'female_traditional') ||
      cfg.shirt === 'dress_setmundu' ||
      cfg.dress === 'dress_setmundu';
    const isFemaleFarmer = !isCustomOutfitOverride && preset === 'female_farmer';
    const isFemaleOffice = !isCustomOutfitOverride && preset === 'female_office';
    const isFemaleSporty = !isCustomOutfitOverride && preset === 'female_sporty';
    const isFemaleParty = !isCustomOutfitOverride && preset === 'female_party';
    const isMaleStudent = !isCustomOutfitOverride && preset === 'male_student';
    const isMaleFarmer = !isCustomOutfitOverride && preset === 'male_farmer';
    const isMaleOffice = !isCustomOutfitOverride && preset === 'male_office';

    // 1. OUTFITS (Exact Reference Sheet Looks + Custom Overrides)
    if (isFemaleGirl) {
      // Pink floral puff-sleeve flare dress, white socks, white/pink sneakers
      shirtMat.map = outfitTex.pinkFloralDress;
      shirtMat.needsUpdate = true;
      sleeveMat.map = outfitTex.pinkFloralDress;
      sleeveMat.needsUpdate = true;
      addPuffSleeves(outfitTex.pinkFloralDress);

      const dressSkirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.37, 0.44, 24, 1, false),
        new THREE.MeshStandardMaterial({ map: outfitTex.pinkFloralDress, roughness: 0.65 })
      );
      dressSkirt.position.y = -0.14;
      dressSkirt.castShadow = true;
      skirtMount.add(dressSkirt);

      legUpperMat.color.set(cfg.skinTone || '#ECC1A1');
      legLowerMat.color.set('#FFFFFF'); // ankle socks + lower leg
      const sockBandL = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.064, 0.14, 12),
        new THREE.MeshStandardMaterial({ color: cfg.skinTone || '#ECC1A1', roughness: 0.6 })
      );
      sockBandL.position.y = -0.44;
      leftLegDetailMount.add(sockBandL);
      const sockBandR = sockBandL.clone();
      rightLegDetailMount.add(sockBandR);

      shoeMat.color.set('#FFFFFF');
      shoeAccentMat.color.set('#F472B6');
    } else if (isFemaleSchool) {
      // White collared shirt + navy tie + royal blue pleated skirt + knee socks + black Mary-Jane shoes
      shirtMat.map = outfitTex.schoolShirtGirl;
      shirtMat.needsUpdate = true;
      sleeveMat.color.set('#F8FAFC');

      // White collar + navy tie
      const collarMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.5 });
      const tieMat = new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.45 });
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16), collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.55, 0.01);
      const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.03), tieMat);
      tieKnot.position.set(0, 0.5, 0.195);
      const tieBlade = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.25, 4), tieMat);
      tieBlade.rotation.z = Math.PI;
      tieBlade.rotation.y = Math.PI / 4;
      tieBlade.scale.set(0.95, 1, 0.35);
      tieBlade.position.set(0, 0.37, 0.2);
      torsoDetailMount.add(collar, tieKnot, tieBlade);

      const pleatedSkirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.185, 0.34, 0.38, 24),
        new THREE.MeshStandardMaterial({ map: outfitTex.navyPleats, roughness: 0.62 })
      );
      pleatedSkirt.position.y = -0.11;
      pleatedSkirt.castShadow = true;
      skirtMount.add(pleatedSkirt);

      legUpperMat.color.set(cfg.skinTone || '#ECC1A1');
      legLowerMat.color.set('#FFFFFF'); // crisp white knee-high socks
      shoeMat.color.set('#111827');
      shoeAccentMat.color.set('#1F2937');
    } else if (isFemaleCollege) {
      // Lavender pullover hoodie + back hood + black cargo pants + black/white sneakers
      shirtMat.map = outfitTex.collegeHoodie;
      shirtMat.needsUpdate = true;
      sleeveMat.color.set('#A78BFA');
      addLongSleeves('#A78BFA');

      // Sculpted folded hood on back neck
      const hoodMat = new THREE.MeshStandardMaterial({ color: '#9F80FA', roughness: 0.72 });
      const backHood = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), hoodMat);
      backHood.scale.set(1.15, 0.78, 0.85);
      backHood.position.set(0, 0.5, -0.16);
      const neckRim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 8, 16), hoodMat);
      neckRim.rotation.x = Math.PI / 2;
      neckRim.position.set(0, 0.54, 0);
      torsoDetailMount.add(backHood, neckRim);

      legUpperMat.color.set('#18181B');
      legLowerMat.color.set('#18181B');
      addCargoPockets('#27272A');
      shoeMat.color.set('#18181B');
      shoeAccentMat.color.set('#FFFFFF');
    } else if (isFemaleCasual || isFemaleTourist) {
      // Cream yellow & green floral sundress + white sandals
      shirtMat.map = outfitTex.yellowFloralDress;
      shirtMat.needsUpdate = true;
      sleeveMat.map = outfitTex.yellowFloralDress;
      sleeveMat.needsUpdate = true;

      const flareDress = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.36, 0.45, 24),
        new THREE.MeshStandardMaterial({ map: outfitTex.yellowFloralDress, roughness: 0.65 })
      );
      flareDress.position.y = -0.14;
      flareDress.castShadow = true;
      skirtMount.add(flareDress);

      legUpperMat.color.set(cfg.skinTone || '#ECC1A1');
      legLowerMat.color.set(cfg.skinTone || '#ECC1A1');
      shoeMat.color.set('#F8FAFC');
      shoeAccentMat.color.set('#D6D3D1');
    } else if (isFemaleTraditional) {
      // Deep emerald puff-sleeve blouse + gold trim + cream gold-border Kasavu saree + draped pallu + silver kudam pot
      shirtMat.color.set('#0F5132');
      sleeveMat.color.set('#0F5132');
      addPuffSleeves('#0F5132');

      // Gold sleeve border bands
      [leftArmDetailMount, rightArmDetailMount].forEach((m) => {
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.012, 8, 16), kasavuGoldMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = -0.14;
        m.add(cuff);
      });

      // Diagonal Saree Pallu sash across torso & back
      const palluMat = new THREE.MeshStandardMaterial({ map: outfitTex.kasavuBorderSaree, roughness: 0.62 });
      const frontPallu = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.04), palluMat);
      frontPallu.position.set(0.02, 0.28, 0.185);
      frontPallu.rotation.z = -0.34;
      const backPallu = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.04), palluMat);
      backPallu.position.set(-0.02, 0.26, -0.185);
      backPallu.rotation.z = 0.32;
      const waistGold = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.215, 0.05, 18), kasavuGoldMat);
      waistGold.position.y = 0.03;
      torsoDetailMount.add(frontPallu, backPallu, waistGold);

      // Full-length Kasavu Saree skirt
      const sareeSkirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.195, 0.26, 0.72, 20),
        new THREE.MeshStandardMaterial({ map: outfitTex.kasavuBorderSaree, roughness: 0.66 })
      );
      sareeSkirt.position.y = -0.32;
      sareeSkirt.castShadow = true;
      skirtMount.add(sareeSkirt);

      legUpperMat.color.set(cfg.skinTone || '#ECC1A1');
      legLowerMat.color.set(cfg.skinTone || '#ECC1A1');
      shoeMat.color.set('#3F2A1D');
      shoeAccentMat.color.set('#291B12');
      hasKudamProp = true;
    } else if (isFemaleFarmer) {
      // Green village blouse + cream-gold mundu wrap + white shoulder thorthu
      shirtMat.color.set('#15803D');
      sleeveMat.color.set('#15803D');
      const thorthuMat = new THREE.MeshStandardMaterial({ color: '#FAF9F6', roughness: 0.76 });
      const thorthuFront = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.03), thorthuMat);
      thorthuFront.position.set(-0.1, 0.34, 0.185);
      const thorthuBack = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.03), thorthuMat);
      thorthuBack.position.set(-0.1, 0.34, -0.185);
      torsoDetailMount.add(thorthuFront, thorthuBack);

      const mundu = new THREE.Mesh(
        new THREE.CylinderGeometry(0.195, 0.25, 0.72, 18),
        new THREE.MeshStandardMaterial({ map: outfitTex.kasavuBorderSaree, roughness: 0.7 })
      );
      mundu.position.y = -0.32;
      mundu.castShadow = true;
      skirtMount.add(mundu);

      legUpperMat.color.set(cfg.skinTone || '#C68B59');
      legLowerMat.color.set(cfg.skinTone || '#C68B59');
      shoeMat.color.set('#5C3A21');
      shoeAccentMat.color.set('#3F2A1D');
    } else if (isFemaleOffice) {
      // Tailored black blazer + white inner top + black trousers + black heels
      shirtMat.color.set('#18181B');
      sleeveMat.color.set('#18181B');
      addLongSleeves('#18181B');

      const innerWhite = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.34, 0.03),
        new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.5 })
      );
      innerWhite.position.set(0, 0.36, 0.19);
      const lapelL = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.3, 0.035),
        new THREE.MeshStandardMaterial({ color: '#27272A', roughness: 0.45 })
      );
      lapelL.position.set(-0.07, 0.38, 0.195);
      lapelL.rotation.z = -0.22;
      const lapelR = lapelL.clone();
      lapelR.position.x = 0.07;
      lapelR.rotation.z = 0.22;
      torsoDetailMount.add(innerWhite, lapelL, lapelR);

      legUpperMat.color.set('#18181B');
      legLowerMat.color.set('#18181B');
      shoeMat.color.set('#09090B');
      shoeAccentMat.color.set('#09090B');
    } else if (isFemaleSporty) {
      // Bright pink & black color-blocked sporty tee + black track pants with white side stripes + black/white sneakers
      shirtMat.map = outfitTex.sportyTee;
      shirtMat.needsUpdate = true;
      sleeveMat.color.set('#EC4899');

      legUpperMat.map = outfitTex.sportyTrackPants;
      legUpperMat.needsUpdate = true;
      legLowerMat.map = outfitTex.sportyTrackPants;
      legLowerMat.needsUpdate = true;
      shoeMat.color.set('#111827');
      shoeAccentMat.color.set('#FFFFFF');
    } else if (isFemaleParty) {
      // Rose-pink & gold evening flare dress + golden heels
      shirtMat.map = outfitTex.partyDress;
      shirtMat.needsUpdate = true;
      sleeveMat.color.set('#EC4899');
      addPuffSleeves('#EC4899');

      const dressSkirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.38, 0.46, 24),
        new THREE.MeshStandardMaterial({ map: outfitTex.partyDress, roughness: 0.42, metalness: 0.2 })
      );
      dressSkirt.position.y = -0.15;
      dressSkirt.castShadow = true;
      skirtMount.add(dressSkirt);

      legUpperMat.color.set(cfg.skinTone || '#DCA77C');
      legLowerMat.color.set(cfg.skinTone || '#DCA77C');
      shoeMat.color.set('#F59E0B');
      shoeAccentMat.color.set('#FDE047');
    } else if (isOpenDaisyShirt) {
      // Boy 1 & Boy 3: Open teal daisy-floral shirt over crisp white inner tee + tan cargo pants + wristwatch + white sneakers
      shirtMat.map = outfitTex.tealDaisyShirt;
      shirtMat.needsUpdate = true;
      sleeveMat.map = outfitTex.tealDaisyShirt;
      sleeveMat.needsUpdate = true;

      // White inner crew-neck t-shirt panel on front chest
      const innerTee = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.51, 0.05),
        new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.68 })
      );
      innerTee.position.set(0, 0.285, 0.175);
      // Open left & right daisy shirt lapels
      const daisyMat = new THREE.MeshStandardMaterial({ map: outfitTex.tealDaisyShirt, roughness: 0.65 });
      const openLeft = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.52, 0.055), daisyMat);
      openLeft.position.set(-0.115, 0.285, 0.182);
      const openRight = openLeft.clone();
      openRight.position.x = 0.115;
      torsoDetailMount.add(innerTee, openLeft, openRight);

      // Black wristwatch on left wrist
      const watchMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.35, metalness: 0.4 });
      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.032, 12), watchMat);
      watch.position.y = -0.45;
      leftArmDetailMount.add(watch);

      legUpperMat.color.set('#D6C29F');
      legLowerMat.color.set('#D6C29F');
      addCargoPockets('#C7B08A');
      shoeMat.color.set('#F8FAFC');
      shoeAccentMat.color.set('#111827');
    } else if (isMaleStudent) {
      // Boy 2: Pale-lavender/white collared school shirt with chest crest + navy tie + black belt + navy trousers + black shoes
      shirtMat.map = outfitTex.schoolShirtBoy;
      shirtMat.needsUpdate = true;
      sleeveMat.color.set('#EEF2FF');

      const collarMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.5 });
      const tieMat = new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.45 });
      const beltMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.35, metalness: 0.3 });
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 16), collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.55, 0.01);
      const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), tieMat);
      tieKnot.position.set(0, 0.5, 0.2);
      const tieBlade = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.27, 4), tieMat);
      tieBlade.rotation.z = Math.PI;
      tieBlade.rotation.y = Math.PI / 4;
      tieBlade.scale.set(0.95, 1, 0.35);
      tieBlade.position.set(0, 0.36, 0.205);
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.194, 0.194, 0.048, 18), beltMat);
      belt.position.y = 0.03;
      const buckle = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.042, 0.03),
        new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.85, roughness: 0.2 })
      );
      buckle.position.set(0, 0.03, 0.195);
      torsoDetailMount.add(collar, tieKnot, tieBlade, belt, buckle);

      legUpperMat.color.set('#1E3A8A');
      legLowerMat.color.set('#1E3A8A');
      shoeMat.color.set('#111827');
      shoeAccentMat.color.set('#09090B');
    } else if (isMaleFarmer) {
      // Boy 4: Olive plaid short-sleeve shirt + white shoulder thorthu towel + gold-border white mundu + dark sandals
      shirtMat.map = outfitTex.olivePlaidShirt;
      shirtMat.needsUpdate = true;
      sleeveMat.map = outfitTex.olivePlaidShirt;
      sleeveMat.needsUpdate = true;

      // Folded white thorthu towel over left shoulder
      const thorthuMat = new THREE.MeshStandardMaterial({ color: '#FAF9F6', roughness: 0.78 });
      const thorthuFront = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.45, 0.035), thorthuMat);
      thorthuFront.position.set(-0.11, 0.34, 0.195);
      const thorthuTop = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.04, 0.42), thorthuMat);
      thorthuTop.position.set(-0.11, 0.56, 0);
      const thorthuBack = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.42, 0.035), thorthuMat);
      thorthuBack.position.set(-0.11, 0.34, -0.195);
      torsoDetailMount.add(thorthuFront, thorthuTop, thorthuBack);

      const munduWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.205, 0.245, 0.73, 20),
        new THREE.MeshStandardMaterial({ map: outfitTex.kasavuBorderSaree, roughness: 0.7 })
      );
      munduWrap.position.y = -0.32;
      munduWrap.castShadow = true;
      skirtMount.add(munduWrap);

      legUpperMat.color.set(cfg.skinTone || '#DCA77C');
      legLowerMat.color.set(cfg.skinTone || '#DCA77C');
      shoeMat.color.set('#3F2A1D');
      shoeAccentMat.color.set('#1C1917');
    } else if (isMaleOffice) {
      // Boy 5: Charcoal-black tailored suit + white dress shirt + black tie + silver laptop + black dress shoes
      shirtMat.color.set('#18181B');
      sleeveMat.color.set('#18181B');
      addLongSleeves('#18181B');

      const dressShirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.34, 0.035),
        new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.45 })
      );
      dressShirt.position.set(0, 0.37, 0.192);
      const tieMat = new THREE.MeshStandardMaterial({ color: '#09090B', roughness: 0.4 });
      const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.044, 0.03), tieMat);
      tieKnot.position.set(0, 0.5, 0.21);
      const tieBlade = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 4), tieMat);
      tieBlade.rotation.z = Math.PI;
      tieBlade.rotation.y = Math.PI / 4;
      tieBlade.scale.set(0.9, 1, 0.3);
      tieBlade.position.set(0, 0.38, 0.21);
      const lapelL = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.31, 0.036),
        new THREE.MeshStandardMaterial({ color: '#27272A', roughness: 0.42 })
      );
      lapelL.position.set(-0.075, 0.38, 0.198);
      lapelL.rotation.z = -0.22;
      const lapelR = lapelL.clone();
      lapelR.position.x = 0.075;
      lapelR.rotation.z = 0.22;
      torsoDetailMount.add(dressShirt, tieKnot, tieBlade, lapelL, lapelR);

      legUpperMat.color.set('#18181B');
      legLowerMat.color.set('#18181B');
      shoeMat.color.set('#09090B');
      shoeAccentMat.color.set('#18181B');
      hasLaptopProp = true;
    } else {
      // Custom / Shop Shirt, Dress & Trousers fallback
      const topSource = cfg.dress || cfg.shirt;
      const topCol = resolveColor(topSource, '#0F5132');
      const pantsCol = resolveColor(cfg.trousers, '#1E293B');
      shirtMat.color.set(topCol);
      sleeveMat.color.set(topCol);
      shoeMat.color.set(resolveColor(cfg.shoes, '#1F2937'));
      shoeAccentMat.color.set('#F8FAFC');
      if (cfg.dress || cfg.shirt?.startsWith('dress_')) {
        const dressMat = new THREE.MeshStandardMaterial({ color: topCol, roughness: 0.62 });
        const dressSkirt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.36, 0.45, 24),
          dressMat
        );
        dressSkirt.position.y = -0.14;
        dressSkirt.castShadow = true;
        skirtMount.add(dressSkirt);
        legUpperMat.color.set(cfg.skinTone || '#ECC1A1');
        legLowerMat.color.set(cfg.skinTone || '#ECC1A1');
      } else if (cfg.trousers?.includes('mundu')) {
        const munduWrap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.205, 0.245, 0.72, 18),
          new THREE.MeshStandardMaterial({ map: outfitTex.kasavuBorderSaree, roughness: 0.7 })
        );
        munduWrap.position.y = -0.32;
        skirtMount.add(munduWrap);
        legUpperMat.color.set(cfg.skinTone || '#ECC1A1');
        legLowerMat.color.set(cfg.skinTone || '#ECC1A1');
      } else {
        legUpperMat.color.set(pantsCol);
        legLowerMat.color.set(pantsCol);
      }
    }

    kudamPotGroup.visible = hasKudamProp;
    laptopGroup.visible = hasLaptopProp;
    shoppingBag.visible = cfg.bag === 'bag_shopping';

    // 2. HAIRSTYLES (Sculpted Volume + Back Fidelity!)
    disposeGroupChildren(hairMount);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.236, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.57),
      hairMat
    );
    cap.scale.set(0.98, 1.07, 0.97);
    cap.rotation.x = -0.22;
    hairMount.add(cap);

    if (cfg.hairStyle === 'curly') {
      // Iconic tousled curly crop across crown, forehead fringe, temples & full back
      const curlCoords: Array<[number, number, number, number]> = [
        [0, 0.21, 0.08, 0.115],
        [-0.1, 0.19, 0.12, 0.1],
        [0.1, 0.19, 0.12, 0.1],
        [-0.17, 0.13, 0.05, 0.095],
        [0.17, 0.13, 0.05, 0.095],
        [-0.08, 0.17, 0.17, 0.082],
        [0.06, 0.18, 0.17, 0.085],
        [0, 0.22, -0.04, 0.12],
        [-0.13, 0.15, -0.11, 0.105],
        [0.13, 0.15, -0.11, 0.105],
        [0, 0.12, -0.18, 0.11],
        [-0.12, 0.02, -0.18, 0.095],
        [0.12, 0.02, -0.18, 0.095],
        [0, -0.02, -0.19, 0.098],
      ];
      curlCoords.forEach(([x, y, z, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), hairMat);
        puff.position.set(x, y, z);
        hairMount.add(puff);
      });
    } else if (cfg.hairStyle === 'long' || cfg.hairStyle === 'wavy_long') {
      // Side bangs framing cheeks + flowing wavy back cascade
      const bangL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), hairMat);
      bangL.scale.set(0.6, 1.5, 0.7);
      bangL.position.set(-0.17, 0.05, 0.12);
      const bangR = bangL.clone();
      bangR.position.x = 0.17;
      hairMount.add(bangL, bangR);

      const backMane = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.27, 0.56, 16, 1, false, Math.PI * 0.46, Math.PI * 1.08),
        hairMat
      );
      backMane.position.set(0, -0.23, -0.03);
      hairMount.add(backMane);

      if (cfg.hairStyle === 'wavy_long') {
        [-0.17, -0.06, 0.06, 0.17].forEach((wx, idx) => {
          const wave = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), hairMat);
          wave.scale.set(0.85, 1.95, 0.8);
          wave.position.set(wx, -0.25 - (idx % 2) * 0.05, -0.11);
          hairMount.add(wave);
        });
      }

      // Girl 1 / Party Girl pink back bow OR Girl 3 half-up clip
      if (cfg.accessory === 'acc_bow_pink' || isFemaleCollege) {
        const bowMat = new THREE.MeshStandardMaterial({
          color: isFemaleCollege ? '#F9A8D4' : '#EC4899',
          roughness: 0.35,
        });
        const bowScale = isFemaleCollege ? 0.62 : 1.0;
        const bowGroup = new THREE.Group();
        const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.11, 8), bowMat);
        wingL.rotation.z = -Math.PI / 2;
        wingL.position.x = -0.06;
        const wingR = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.11, 8), bowMat);
        wingR.rotation.z = Math.PI / 2;
        wingR.position.x = 0.06;
        const centerKnot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), bowMat);
        bowGroup.add(wingL, wingR, centerKnot);
        bowGroup.scale.setScalar(bowScale);
        bowGroup.position.set(0, 0.14, -0.22);
        hairMount.add(bowGroup);
      }
    } else if (cfg.hairStyle === 'ponytail') {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.06, 0.016, 8, 14),
        new THREE.MeshStandardMaterial({ color: isFemaleSporty ? '#EC4899' : '#1E293B', roughness: 0.45 })
      );
      band.position.set(0, 0.14, -0.21);
      const tailTop = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), hairMat);
      tailTop.position.set(0, 0.13, -0.26);
      const tailBody = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.46, 12), hairMat);
      tailBody.position.set(0, -0.06, -0.29);
      tailBody.rotation.x = 0.26;
      const sideLockL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), hairMat);
      sideLockL.scale.set(0.55, 1.4, 0.6);
      sideLockL.position.set(-0.18, 0.04, 0.11);
      const sideLockR = sideLockL.clone();
      sideLockR.position.x = 0.18;
      hairMount.add(band, tailTop, tailBody, sideLockL, sideLockR);
    } else if (cfg.hairStyle === 'braids') {
      // Side braid draped neatly over front shoulder + low back bun (Kerala Traditional)
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.046 - i * 0.004, 8, 8), hairMat);
        seg.position.set(-0.17, 0.04 - i * 0.068, 0.11 + i * 0.01);
        hairMount.add(seg);
      }
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), hairMat);
      bun.position.set(0, -0.02, -0.21);
      hairMount.add(bun);
    } else if (cfg.hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 12), hairMat);
      bun.position.set(0, 0.06, -0.21);
      hairMount.add(bun);
    } else if (cfg.hairStyle === 'bob') {
      const bob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.235, 0.245, 0.3, 14, 1, false, Math.PI * 0.45, Math.PI * 1.1),
        hairMat
      );
      bob.position.set(0, -0.1, -0.02);
      hairMount.add(bob);
    } else if (cfg.hairStyle === 'twin_buns') {
      [-0.17, 0.17].forEach((bx) => {
        const tb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), hairMat);
        tb.position.set(bx, 0.2, -0.05);
        hairMount.add(tb);
      });
    } else if (cfg.hairStyle === 'spiky') {
      for (let i = 0; i < 6; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 6), hairMat);
        spike.position.set(((i % 3) - 1) * 0.09, 0.24, i < 3 ? 0.08 : -0.06);
        spike.rotation.x = i < 3 ? 0.25 : -0.2;
        hairMount.add(spike);
      }
    } else if (cfg.hairStyle === 'pompadour') {
      const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), hairMat);
      quiff.scale.set(1.15, 0.85, 1.4);
      quiff.position.set(0, 0.2, 0.1);
      hairMount.add(quiff);
    } else if (cfg.hairStyle === 'undercut' || cfg.hairStyle === 'side_part') {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.34), hairMat);
      crest.position.set(cfg.hairStyle === 'side_part' ? 0.03 : 0, 0.21, 0.02);
      hairMount.add(crest);
    }

    // Kerala White Jasmine Garland (Mullapoo) on bun
    if (cfg.accessory === 'acc_jasmine') {
      const jasMat = new THREE.MeshStandardMaterial({ color: '#FFFDF5', roughness: 0.55 });
      for (let j = 0; j < 9; j++) {
        const ang = (j / 8) * Math.PI - Math.PI / 2;
        const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 7), jasMat);
        blossom.position.set(Math.sin(ang) * 0.115, 0.05 + Math.cos(ang) * 0.06, -0.22 - Math.cos(ang) * 0.04);
        hairMount.add(blossom);
      }
    }

    // 3. HATS
    disposeGroupChildren(hatMount);
    if (cfg.hat && cfg.hat !== 'none') {
      if (cfg.hat === 'hat_straw') {
        const strawMat = new THREE.MeshStandardMaterial({ map: outfitTex.strawWeave, roughness: 0.82 });
        const ribbonMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.65 });
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.025, 22), strawMat);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.225, 0.14, 18), strawMat);
        crown.position.y = 0.075;
        const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.227, 0.227, 0.032, 18), ribbonMat);
        ribbon.position.y = 0.025;
        hatMount.add(brim, crown, ribbon);
      } else if (cfg.hat === 'hat_cap') {
        const capMat = new THREE.MeshStandardMaterial({ color: '#065F46', roughness: 0.7 });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.2), capMat);
        visor.position.set(0, 0.01, 0.21);
        hatMount.add(dome, visor);
      } else if (cfg.hat === 'hat_crown') {
        const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.2, metalness: 0.85 });
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.21, 0.14, 12), goldMat);
        ring.position.y = 0.05;
        hatMount.add(ring);
      }
    }

    // 4. SUNGLASSES
    disposeGroupChildren(glassesMount);
    if (cfg.glasses && cfg.glasses !== 'none') {
      const frameMat = new THREE.MeshStandardMaterial({ color: '#09090B', roughness: 0.18, metalness: 0.8 });
      const lensMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.1, metalness: 0.6 });
      const lRim = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.065, 0.02), lensMat);
      lRim.position.x = -0.07;
      const rRim = lRim.clone();
      rRim.position.x = 0.07;
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.014, 0.016), frameMat);
      bridge.position.y = 0.015;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.014, 0.018), frameMat);
      topBar.position.y = 0.032;
      glassesMount.add(lRim, rRim, bridge, topBar);
    }

    // 5. BAGS (Backpacks, Round Straw Crossbody, Office Shoulder Handbag)
    disposeGroupChildren(bagMount);
    if (cfg.bag === 'bag_backpack') {
      const packColor = isFemaleSchool ? '#1E3A8A' : '#18181B';
      const packMat = new THREE.MeshStandardMaterial({ color: packColor, roughness: 0.65 });
      const zipMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.3, metalness: 0.7 });
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.15), packMat);
      const frontPocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.04), packMat);
      frontPocket.position.set(0, -0.07, -0.09);
      const zipTag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.02), zipMat);
      zipTag.position.set(0, 0.02, -0.105);
      bagMount.add(pack, frontPocket, zipTag);

      // Shoulder straps visible on front chest
      const strapMat = new THREE.MeshStandardMaterial({ color: packColor, roughness: 0.65 });
      if (isMaleStudent) {
        // Boy 2 wears backpack over one shoulder (right shoulder)
        const singleStrap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.025), strapMat);
        singleStrap.position.set(0.12, 0.31, 0.195);
        torsoDetailMount.add(singleStrap);
      } else {
        [-0.11, 0.11].forEach((sx) => {
          const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.025), strapMat);
          strap.position.set(sx, 0.31, 0.195);
          torsoDetailMount.add(strap);
        });
      }
    } else if (cfg.bag === 'bag_straw_crossbody') {
      const strawMat = new THREE.MeshStandardMaterial({ map: outfitTex.strawWeave, roughness: 0.8 });
      const strapMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.6 });
      const discBag = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 18), strawMat);
      discBag.rotation.z = Math.PI / 2;
      discBag.position.set(0.25, -0.04, 0.06);
      skirtMount.add(discBag);

      // Diagonal crossbody strap across torso front & back
      const frontStrap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.62, 0.02), strapMat);
      frontStrap.position.set(0.03, 0.25, 0.195);
      frontStrap.rotation.z = 0.56;
      const backStrap = frontStrap.clone();
      backStrap.position.z = -0.195;
      backStrap.rotation.z = -0.56;
      torsoDetailMount.add(frontStrap, backStrap);
    } else if (cfg.bag === 'bag_shoulder_black') {
      const leatherMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.32, metalness: 0.25 });
      const handbag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.26), leatherMat);
      handbag.position.set(0.24, -0.02, 0.02);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.52, 0.024), leatherMat);
      strap.position.set(0.18, 0.28, 0.02);
      strap.rotation.z = -0.12;
      skirtMount.add(handbag);
      torsoDetailMount.add(strap);
    }
  }

  updateConfig(initialConfig);

  function applyAnimation(anim: AnimationState, elapsed: number, delta: number) {
    const k = 1 - Math.exp(-12 * delta);
    let targetHipY = 0.86;
    let targetBodyRotX = 0;
    let targetHeadRotX = 0;
    let targetHeadRotY = 0;
    let targetLArmX = 0;
    let targetRArmX = 0;
    let targetLArmZ = 0.08;
    let targetRArmZ = -0.08;
    let targetLLegX = 0;
    let targetRLegX = 0;

    teaGlass.visible = anim === 'tea';
    const incompatibleWithHeld =
      anim === 'drive' || anim === 'swim' || anim === 'sleep' || anim === 'tea' || anim === 'climb';
    kudamPotGroup.visible = hasKudamProp && !incompatibleWithHeld;
    laptopGroup.visible = hasLaptopProp && !incompatibleWithHeld;

    // Natural periodic blink using upper eyelid caps
    const blinkCycle = elapsed % 3.8;
    const isBlinking = blinkCycle > 3.66 || anim === 'sleep';
    const lidScaleY = isBlinking ? 1.15 : 0.04;
    leftBlinkLid.scale.y = lidScaleY;
    rightBlinkLid.scale.y = lidScaleY;

    switch (anim) {
      case 'walk': {
        const s = Math.sin(elapsed * 7.5);
        targetHipY = 0.86 + Math.abs(s) * 0.05;
        targetLLegX = s * 0.65;
        targetRLegX = -s * 0.65;
        targetLArmX = -s * 0.5;
        targetRArmX = s * 0.5;
        break;
      }
      case 'run': {
        const s = Math.sin(elapsed * 12.5);
        targetHipY = 0.86 + Math.abs(s) * 0.09;
        targetBodyRotX = 0.15;
        targetLLegX = s * 0.95;
        targetRLegX = -s * 0.95;
        targetLArmX = -s * 0.9;
        targetRArmX = s * 0.9;
        break;
      }
      case 'jump': {
        targetHipY = 1.05;
        targetLArmZ = 0.85;
        targetRArmZ = -0.85;
        targetLLegX = -0.35;
        targetRLegX = 0.25;
        break;
      }
      case 'sit': {
        targetHipY = 0.52;
        targetLLegX = -1.35;
        targetRLegX = -1.35;
        targetLArmX = -0.35;
        targetRArmX = -0.35;
        break;
      }
      case 'sleep': {
        targetHipY = 0.28;
        targetBodyRotX = -1.45;
        break;
      }
      case 'swim': {
        const s = Math.sin(elapsed * 6);
        targetBodyRotX = 1.15;
        targetHipY = 0.55;
        targetLArmX = s * 1.3 - 1.2;
        targetRArmX = -s * 1.3 - 1.2;
        targetLLegX = s * 0.5;
        targetRLegX = -s * 0.5;
        break;
      }
      case 'dance':
      case 'celebrate': {
        const s = Math.sin(elapsed * 8);
        targetHipY = 0.88 + Math.abs(s) * 0.08;
        targetLArmZ = 1.2 + s * 0.5;
        targetRArmZ = -1.2 + s * 0.5;
        targetLLegX = s * 0.35;
        targetRLegX = -s * 0.35;
        targetHeadRotY = Math.sin(elapsed * 4) * 0.25;
        break;
      }
      case 'wave': {
        targetRArmZ = -2.4 + Math.sin(elapsed * 10) * 0.35;
        targetHeadRotY = 0.15;
        break;
      }
      case 'laugh': {
        targetHipY = 0.86 + Math.abs(Math.sin(elapsed * 14)) * 0.04;
        targetHeadRotX = -0.2 + Math.sin(elapsed * 14) * 0.12;
        targetLArmX = -0.5;
        targetRArmX = -0.5;
        break;
      }
      case 'cry': {
        targetHeadRotX = 0.35;
        targetLArmX = -1.2;
        targetRArmX = -1.2;
        targetLArmZ = -0.25;
        targetRArmZ = 0.25;
        break;
      }
      case 'tea':
      case 'eat': {
        targetRArmX = -1.15 + Math.sin(elapsed * 3) * 0.2;
        targetHeadRotX = 0.1;
        break;
      }
      case 'selfie': {
        targetRArmX = -1.45;
        targetRArmZ = -0.25;
        targetHeadRotY = 0.2;
        break;
      }
      case 'hug': {
        targetLArmX = -1.1;
        targetRArmX = -1.1;
        targetLArmZ = -0.35;
        targetRArmZ = 0.35;
        break;
      }
      case 'kiss': {
        targetRArmX = -1.35 + Math.sin(elapsed * 5) * 0.25;
        targetHeadRotX = -0.08;
        break;
      }
      case 'sport': {
        const swing = Math.sin(elapsed * 6);
        targetRArmX = -1.3 + swing * 1.1;
        targetLArmX = -0.8 + swing * 0.6;
        break;
      }
      case 'ride': {
        targetHipY = 0.66;
        targetLLegX = -0.85;
        targetRLegX = -0.85;
        targetLArmX = -0.75;
        targetRArmX = -0.75;
        break;
      }
      case 'climb': {
        const c = Math.sin(elapsed * 7);
        targetLArmX = -1.6 + c * 0.5;
        targetRArmX = -1.6 - c * 0.5;
        targetLLegX = -c * 0.6;
        targetRLegX = c * 0.6;
        break;
      }
      case 'pray': {
        const bow = 0.28 + Math.sin(elapsed * 1.5) * 0.14;
        targetHipY = 0.5;
        targetBodyRotX = bow;
        targetHeadRotX = 0.22;
        targetLArmX = -0.85;
        targetRArmX = -0.85;
        targetLArmZ = -0.22;
        targetRArmZ = 0.22;
        targetLLegX = -1.45;
        targetRLegX = -1.45;
        break;
      }
      case 'workout': {
        const rep = Math.sin(elapsed * 7.5);
        targetHipY = 0.86 - Math.abs(rep) * 0.12;
        targetLArmX = -1.1 + rep * 0.95;
        targetRArmX = -1.1 + rep * 0.95;
        targetLLegX = rep * 0.35;
        targetRLegX = -rep * 0.35;
        break;
      }
      case 'swing': {
        const sw = Math.sin(elapsed * 3.4);
        targetHipY = 0.74 + Math.abs(sw) * 0.24;
        targetBodyRotX = sw * 0.28;
        targetLLegX = -1.1 + sw * 0.45;
        targetRLegX = -1.1 + sw * 0.45;
        targetLArmX = -0.9;
        targetRArmX = -0.9;
        break;
      }
      case 'slide': {
        targetHipY = 0.6;
        targetBodyRotX = -0.25;
        targetLLegX = -1.25;
        targetRLegX = -1.25;
        targetLArmZ = 0.75;
        targetRArmZ = -0.75;
        break;
      }
      case 'hurt': {
        targetBodyRotX = 0.22;
        targetHeadRotX = 0.25;
        targetRArmX = -0.95;
        targetLArmX = -0.45;
        break;
      }
      case 'drive': {
        targetHipY = 0.56;
        targetLLegX = -1.2;
        targetRLegX = -1.2;
        targetLArmX = -1.05;
        targetRArmX = -1.05;
        break;
      }
      case 'tv_watch':
      case 'bathroom': {
        targetHipY = 0.55;
        targetLLegX = -1.3;
        targetRLegX = -1.3;
        break;
      }
      default: {
        targetHipY = 0.86 + Math.sin(elapsed * 2.2) * 0.015;
        targetLArmZ = 0.08 + Math.sin(elapsed * 2.2) * 0.02;
        targetRArmZ = -0.08 - Math.sin(elapsed * 2.2) * 0.02;
        break;
      }
    }

    hips.position.y += (targetHipY - hips.position.y) * k;
    rootBody.rotation.x += (targetBodyRotX - rootBody.rotation.x) * k;
    headGroup.rotation.x += (targetHeadRotX - headGroup.rotation.x) * k;
    headGroup.rotation.y += (targetHeadRotY - headGroup.rotation.y) * k;
    leftArm.rotation.x += (targetLArmX - leftArm.rotation.x) * k;
    rightArm.rotation.x += (targetRArmX - rightArm.rotation.x) * k;
    leftArm.rotation.z += (targetLArmZ - leftArm.rotation.z) * k;
    rightArm.rotation.z += (targetRArmZ - rightArm.rotation.z) * k;
    leftLeg.rotation.x += (targetLLegX - leftLeg.rotation.x) * k;
    rightLeg.rotation.x += (targetRLegX - rightLeg.rotation.x) * k;
  }

  return {
    group,
    updateConfig,
    applyAnimation,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else if (m.material) {
            m.material.dispose();
          }
        }
      });
    },
  };
}

function makeChayaSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0B3B2E';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#FEF3C7';
  ctx.font = 'bold 40px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ചായക്കട · CHAYA KADA', 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Traditional Kerala Tea Shop (Chaya Kada) — 12-part composite Group.
 */
export function createTeaShop(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.78, metalness: 0.05 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.laterite, roughness: 0.88, metalness: 0.02 });
  const roofMat = new THREE.MeshStandardMaterial({ map: textures.terracotta, roughness: 0.62, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.2, metalness: 0.88 });
  const signMat = new THREE.MeshStandardMaterial({ map: makeChayaSignTexture(), roughness: 0.45 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#E0F2FE',
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.55,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#FEF08A',
    emissive: '#F59E0B',
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });

  // Raised laterite plinth & front stone step
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.36, 5.4), wallMat);
  plinth.position.y = 0.18;
  plinth.receiveShadow = true;
  const frontStep = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.75), wallMat);
  frontStep.position.set(0, 0.09, 2.95);
  g.add(plinth, frontStep);

  // Back wall + side half-walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.85, 0.4), wallMat);
  backWall.position.set(0, 1.78, -2.1);
  backWall.castShadow = true;
  g.add(backWall);

  [-3.05, 3.05].forEach((sx) => {
    const halfWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 3.8), wallMat);
    halfWall.position.set(sx, 1.02, -0.2);
    halfWall.castShadow = true;
    g.add(halfWall);
  });

  // Wooden Pillars
  [-2.85, 0, 2.85].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.9, 8), woodMat);
    pillar.position.set(px, 1.8, 2.1);
    pillar.castShadow = true;
    g.add(pillar);
  });

  // Pitched Terracotta Roof with timber trim eaves
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 1.9, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.18;
  roof.castShadow = true;
  const eaveTrim = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.16, 5.7), woodMat);
  eaveTrim.position.y = 3.24;
  g.add(roof, eaveTrim);

  // Counter, Brass Samovar & Glass Pazham-Pori Display Case
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.02, 0.95), woodMat);
  counter.position.set(0, 0.87, -0.5);
  counter.castShadow = true;
  const samovar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.88, 12), brassMat);
  samovar.position.set(-1.35, 1.8, -0.5);
  const snackCase = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 0.65), glassMat);
  snackCase.position.set(0.65, 1.74, -0.45);
  const snackTray = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.18, 0.42),
    new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.65 })
  );
  snackTray.position.set(0.65, 1.52, -0.45);
  g.add(counter, samovar, snackCase, snackTray);

  // Hanging Golden Kerala Banana Bunch (Pazham Kula)
  const bananaStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.85, 6), woodMat);
  bananaStem.position.set(2.45, 2.75, 1.75);
  const bananaMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.45 });
  g.add(bananaStem);
  for (let b = 0; b < 4; b++) {
    const bunch = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.24, 7), bananaMat);
    bunch.position.set(2.45, 2.58 - b * 0.16, 1.75);
    bunch.rotation.x = Math.PI;
    g.add(bunch);
  }

  // Warm veranda oil lantern
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), glowMat);
  lantern.position.set(-2.3, 2.72, 1.95);
  g.add(lantern);

  // Wooden Benches out front
  [-1.65, 1.65].forEach((bx) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.62), woodMat);
    bench.position.set(bx, 0.45, 1.4);
    bench.castShadow = true;
    g.add(bench);
  });

  // Hanging Chaya Kada Board
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.62, 0.12), signMat);
  board.position.set(0, 3.05, 2.28);
  g.add(board);

  return g;
}

/**
 * Interactive Public Park Set (Swings, Slide, Fountain, Benches).
 */
export function createParkSet(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#D6D3D1', roughness: 0.75 });
  const waterMat = new THREE.MeshPhysicalMaterial({ color: '#0EA5E9', roughness: 0.12, metalness: 0.05 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.45, metalness: 0.2 });

  // Central Fountain
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.5, 20), stoneMat);
  basin.position.y = 0.25;
  basin.receiveShadow = true;
  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 0.42, 20), waterMat);
  fWater.position.y = 0.28;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 1.7, 12), stoneMat);
  spire.position.y = 0.9;
  g.add(basin, fWater, spire);

  // Park Benches
  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((ang) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.48, 0.6), woodMat);
    bench.position.set(Math.cos(ang) * 4.5, 0.24, Math.sin(ang) * 4.5);
    bench.rotation.y = -ang + Math.PI / 2;
    bench.castShadow = true;
    g.add(bench);
  });

  // Swing Frame
  const frameL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), accentMat);
  frameL.position.set(-5.8, 1.4, -3.5);
  const frameR = frameL.clone();
  frameR.position.set(-3.4, 1.4, -3.5);
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), accentMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(-4.6, 2.75, -3.5);
  const swingSeat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.4), woodMat);
  swingSeat.position.set(-4.6, 0.75, -3.5);
  g.add(frameL, frameR, topBar, swingSeat);

  // Slide
  const slideRamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 3.2), accentMat);
  slideRamp.position.set(5.0, 1.0, -3.4);
  slideRamp.rotation.x = 0.55;
  const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.0, 0.2), stoneMat);
  ladder.position.set(5.0, 1.0, -4.7);
  g.add(slideRamp, ladder);

  return g;
}

/**
 * Interactive 3D Public Swimming Pool (Tiled Basin, Water, Diving Board, Loungers).
 */
export function createSwimmingPool(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({ color: '#E7E5E4', roughness: 0.7 });
  const tileMat = new THREE.MeshStandardMaterial({ map: textures.poolTile, roughness: 0.35 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#06B6D4',
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.78,
  });
  const boardMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(13, 0.28, 9), deckMat);
  deck.position.y = 0.14;
  deck.receiveShadow = true;
  g.add(deck);

  const basin = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.3, 6.2), tileMat);
  basin.position.y = 0.18;
  g.add(basin);

  const water = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.32, 6.0), waterMat);
  water.position.y = 0.2;
  g.add(water);

  // Diving board
  const divingBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), deckMat);
  divingBase.position.set(-5.6, 0.5, 0);
  const divingBoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.6), boardMat);
  divingBoard.position.set(-4.8, 0.88, 0);
  g.add(divingBase, divingBoard);

  // Poolside loungers
  [-3.0, 0, 3.0].forEach((lx) => {
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.28, 1.9), boardMat);
    chair.position.set(lx, 0.36, 3.8);
    g.add(chair);
  });

  return g;
}

/**
 * Customizable Virtual Home Builder (6 Architectural Styles).
 */
export function createKeralaHouse(design: HomeDesign, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: design.wallColor || '#F5EFE6', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: design.roofColor || '#B45309',
    map: design.type === 'modern_villa' || design.type === 'apartment' ? null : textures.terracotta,
    roughness: 0.62,
  });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#93C5FD',
    emissive: '#FDE047',
    emissiveIntensity: 0.1,
    roughness: 0.14,
    metalness: 0.25,
  });
  g.userData.windowMats = [glassMat];

  // Laterite Plinth & Front Veranda Steps
  const plinthMat = new THREE.MeshStandardMaterial({ map: textures.laterite, roughness: 0.9 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.44, 8.6), plinthMat);
  plinth.position.y = 0.22;
  plinth.receiveShadow = true;
  const frontSteps = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.85), plinthMat);
  frontSteps.position.set(0, 0.11, 4.55);
  g.add(plinth, frontSteps);

  const floors = design.type === 'apartment' ? 2.2 : design.type === 'luxury_mansion' ? 1.7 : 1;
  const bodyH = 3.2 * floors;
  const body = new THREE.Mesh(new THREE.BoxGeometry(8.4, bodyH, 6.4), wallMat);
  body.position.set(0, 0.44 + bodyH / 2, -0.2);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Cozy Front Veranda Columns & Warm Porch Beam (Kerala Sit-out / Charupadi)
  [-3.8, -1.5, 1.5, 3.8].forEach((px) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 2.85, 8), woodMat);
    col.position.set(px, 1.86, 3.9);
    col.castShadow = true;
    g.add(col);
  });
  const verandaSeatL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.65), woodMat);
  verandaSeatL.position.set(-2.65, 0.65, 3.55);
  const verandaSeatR = verandaSeatL.clone();
  verandaSeatR.position.x = 2.65;
  g.add(verandaSeatL, verandaSeatR);

  // Teak Door & Framed Windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.16), woodMat);
  door.position.set(0, 1.59, 3.04);
  g.add(door);

  [-2.5, 2.5].forEach((wx) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.36, 0.14), woodMat);
    frame.position.set(wx, 2.1, 3.01);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.14, 0.18), glassMat);
    win.position.set(wx, 2.1, 3.03);
    g.add(frame, win);
  });

  // Roof (Overhanging Mangalore Tiled Hip Roof with Ridge Cap or Modern Flat Terrace)
  if (design.type === 'modern_villa' || design.type === 'apartment') {
    const flatRoof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.36, 8.2), roofMat);
    flatRoof.position.y = 0.44 + bodyH + 0.18;
    flatRoof.castShadow = true;
    g.add(flatRoof);
  } else {
    const eaveRim = new THREE.Mesh(new THREE.BoxGeometry(9.9, 0.16, 8.6), woodMat);
    eaveRim.position.set(0, 0.44 + bodyH + 0.04, 0.25);
    const pitched = new THREE.Mesh(new THREE.ConeGeometry(7.35, 2.55, 4), roofMat);
    pitched.rotation.y = Math.PI / 4;
    pitched.position.set(0, 0.44 + bodyH + 1.32, 0.25);
    pitched.castShadow = true;
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 8), roofMat);
    ridgeCap.position.set(0, 0.44 + bodyH + 2.65, 0.25);
    g.add(eaveRim, pitched, ridgeCap);
  }

  // Tulsi Thara / Brass Nilavilakku Lamp in front courtyard
  const lamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.28, 0.95, 10),
    new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.22, metalness: 0.85 })
  );
  lamp.position.set(2.8, 0.88, 4.9);
  g.add(lamp);

  // Dedicated Private Bathroom Wing on right side of home (Hinged Door, Toilet, Sink, Shower, Mirror)
  const bathWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.9, 3.2), wallMat);
  bathWall.position.set(5.4, 1.85, 0);
  bathWall.castShadow = true;
  const bathRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 3.4), roofMat);
  bathRoof.position.set(5.4, 3.42, 0);
  const bathDoorPivot = new THREE.Group();
  bathDoorPivot.position.set(4.925, 1.45, 1.62);
  const bathDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.1, 0.14), woodMat);
  bathDoorLeaf.position.set(0.475, 0, 0);
  bathDoorPivot.add(bathDoorLeaf);
  g.userData.bathroomDoor = bathDoorPivot;
  const bathSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.28, 0.08),
    new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.4 })
  );
  bathSign.position.set(5.4, 2.7, 1.66);
  const ceramicMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.25 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.2, metalness: 0.88 });
  const toiletBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.42, 10), ceramicMat);
  toiletBase.position.set(6.2, 0.61, 2.0);
  const sinkPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.78, 0.4), ceramicMat);
  sinkPedestal.position.set(4.6, 0.79, 2.0);
  const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 10), chromeMat);
  showerHead.position.set(6.2, 2.55, 1.85);
  const mirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.65, 0.05),
    new THREE.MeshPhysicalMaterial({ color: '#BAE6FD', metalness: 0.9, roughness: 0.08 })
  );
  mirror.position.set(4.6, 1.65, 1.68);
  g.add(bathWall, bathRoof, bathDoorPivot, bathSign, toiletBase, sinkPedestal, showerHead, mirror);

  return g;
}

/**
 * Multi-part 3D Vehicles (Free Bike, Luxury Bikes, Touring Car, Luxury Sedans/SUVs/Sports Cars, Bus, Boat).
 */
export function createVehicleMesh(type: string, colorOverride?: string): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1C1917', roughness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#E4E4E7', roughness: 0.18, metalness: 0.92 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#FEF9C3',
    emissive: '#FDE047',
    emissiveIntensity: 0.45,
    roughness: 0.15,
  });

  const makeWheel = (x: number, y: number, z: number, r = 0.32) => {
    const wheelGroup = new THREE.Group();
    wheelGroup.userData.isWheel = true;
    const w = new THREE.Mesh(new THREE.TorusGeometry(r, 0.085, 8, 18), tireMat);
    w.rotation.y = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.12, 10), chromeMat);
    rim.rotation.z = Math.PI / 2;
    wheelGroup.add(w, rim);
    wheelGroup.position.set(x, y, z);
    return wheelGroup;
  };

  if (type === 'veh_boat' || type === 'boat') {
    const hullMat = new THREE.MeshStandardMaterial({ color: colorOverride || '#78350F', roughness: 0.72 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#D6B683', roughness: 0.85 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 4.4), hullMat);
    hull.position.y = 0.3;
    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.3, 4), hullMat);
    prow.rotation.x = Math.PI / 2;
    prow.rotation.y = Math.PI / 4;
    prow.position.set(0, 0.45, 2.7);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.2, 10, 1, false, 0, Math.PI), canopyMat);
    canopy.rotation.z = Math.PI / 2;
    canopy.rotation.y = Math.PI / 2;
    canopy.position.set(0, 0.62, -0.3);
    g.add(hull, prow, canopy);
  } else if (type === 'veh_bus' || type === 'bus') {
    const redMat = new THREE.MeshStandardMaterial({ color: colorOverride || '#DC2626', roughness: 0.4, metalness: 0.25 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.4 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#BAE6FD', roughness: 0.1 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.1, 5.8), redMat);
    chassis.position.y = 1.4;
    chassis.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.3, 5.82), yellowMat);
    stripe.position.y = 1.2;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 0.1), glassMat);
    windshield.position.set(0, 1.85, 2.91);
    g.add(
      chassis,
      stripe,
      windshield,
      makeWheel(-1.05, 0.42, 1.9, 0.42),
      makeWheel(1.05, 0.42, 1.9, 0.42),
      makeWheel(-1.05, 0.42, -1.9, 0.42),
      makeWheel(1.05, 0.42, -1.9, 0.42)
    );
  } else if (type === 'veh_auto' || type === 'auto') {
    const bodyYellow = new THREE.MeshPhysicalMaterial({
      color: colorOverride || '#FACC15',
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.5,
    });
    const canopyBlack = new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.68 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#BAE6FD', roughness: 0.1 });

    const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.24, 2.35), canopyBlack);
    floorPan.position.set(0, 0.36, 0);
    const cabinLower = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.62, 1.35), bodyYellow);
    cabinLower.position.set(0, 0.72, -0.35);
    cabinLower.castShadow = true;
    const frontCowling = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.85, 0.78), bodyYellow);
    frontCowling.position.set(0, 0.8, 0.68);
    frontCowling.castShadow = true;
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.62, 1.55), canopyBlack);
    canopyRoof.position.set(0, 1.48, -0.22);
    canopyRoof.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.08), glassMat);
    windshield.position.set(0, 1.42, 0.56);
    windshield.rotation.x = -0.18;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.52), canopyBlack);
    seat.position.set(0, 0.68, -0.58);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), headlightMat);
    hl.userData.isHeadlight = true;
    hl.position.set(0, 0.84, 1.09);
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.65, 8), chromeMat);
    fork.position.set(0, 0.52, 0.92);

    g.add(
      floorPan,
      cabinLower,
      frontCowling,
      canopyRoof,
      windshield,
      seat,
      hl,
      fork,
      makeWheel(0, 0.26, 0.94, 0.26),
      makeWheel(-0.68, 0.26, -0.78, 0.26),
      makeWheel(0.68, 0.26, -0.78, 0.26)
    );
  } else if (type.includes('car') || type.includes('sedan') || type.includes('suv') || type.includes('sports')) {
    const isSuv = type.includes('suv');
    const isSport = type.includes('sport');
    const defaultPaint = isSport ? '#DC2626' : isSuv ? '#0F766E' : type.includes('luxury') ? '#1E293B' : '#B45309';
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: colorOverride || defaultPaint,
      roughness: 0.18,
      metalness: 0.72,
      clearcoat: 0.9,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#93C5FD', roughness: 0.08, metalness: 0.2 });

    const bodyW = isSuv ? 2.1 : 1.95;
    const bodyH = isSuv ? 0.92 : isSport ? 0.56 : 0.72;
    const bodyL = isSport ? 4.15 : isSuv ? 4.3 : 3.95;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyL), paintMat);
    lower.position.y = isSuv ? 0.82 : 0.62;
    lower.castShadow = true;

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.85, isSuv ? 0.78 : isSport ? 0.52 : 0.66, isSuv ? 2.4 : 2.05),
      glassMat
    );
    cabin.position.set(0, lower.position.y + bodyH / 2 + (isSuv ? 0.34 : 0.28), isSport ? -0.28 : -0.18);
    g.add(lower, cabin);

    if (isSport) {
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.32), paintMat);
      spoiler.position.set(0, lower.position.y + 0.42, -bodyL / 2 + 0.2);
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 0.28), tireMat);
      splitter.position.set(0, 0.28, bodyL / 2 - 0.05);
      g.add(spoiler, splitter);
    }

    [-0.68, 0.68].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.1), headlightMat);
      hl.userData.isHeadlight = true;
      hl.position.set(hx, lower.position.y + 0.08, bodyL / 2 + 0.02);
      g.add(hl);
    });

    const wheelR = isSuv ? 0.42 : 0.34;
    const axleZ = bodyL * 0.34;
    const axleX = bodyW * 0.49;
    g.add(
      makeWheel(-axleX, wheelR, axleZ, wheelR),
      makeWheel(axleX, wheelR, axleZ, wheelR),
      makeWheel(-axleX, wheelR, -axleZ, wheelR),
      makeWheel(axleX, wheelR, -axleZ, wheelR)
    );
  } else {
    // Free Commuter Bike / Atlas Bicycle / Scooter / Motorcycle / Luxury Sport & Superbikes
    const isSuper = type.includes('super') || type.includes('sport');
    const defaultCol = isSuper
      ? type.includes('super')
        ? '#F59E0B'
        : '#DC2626'
      : type.includes('scooter')
      ? '#0D9488'
      : type.includes('motor')
      ? '#1C1917'
      : type.includes('free')
      ? '#16A34A'
      : '#0F5132';
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: colorOverride || defaultCol,
      roughness: 0.25,
      metalness: isSuper ? 0.78 : 0.5,
      clearcoat: isSuper ? 0.85 : 0.2,
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(isSuper ? 0.36 : 0.24, isSuper ? 0.5 : 0.42, isSuper ? 1.55 : 1.4), bodyMat);
    frame.position.y = 0.65;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.55), tireMat);
    seat.position.set(0, 0.94, -0.2);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), chromeMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 1.06, 0.58);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), chromeMat);
    stem.position.set(0, 0.82, 0.58);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), headlightMat);
    hl.userData.isHeadlight = true;
    hl.position.set(0, 0.92, 0.72);
    g.add(frame, seat, handle, stem, hl, makeWheel(0, 0.34, 0.7, 0.34), makeWheel(0, 0.34, -0.68, 0.34));
  }
  return g;
}

/**
 * Pets & Kerala Wildlife (Dog, Cat, Bird, Rabbit, Butterfly, Fish, Elephant, Deer).
 */
export function createAnimalMesh(species: string, colorOverride?: string): THREE.Group {
  const g = new THREE.Group();
  const baseColor =
    colorOverride ||
    (species === 'elephant'
      ? '#57534E'
      : species === 'deer'
      ? '#B45309'
      : species === 'cat'
      ? '#EA580C'
      : species === 'rabbit'
      ? '#E7E5E4'
      : '#F3EFE0');
  const mat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1C1917', roughness: 0.3 });

  if (species === 'elephant') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 2.5), mat);
    body.position.y = 1.6;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 12), mat);
    head.position.set(0, 2.1, 1.4);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 1.25, 10), mat);
    trunk.position.set(0, 1.45, 2.05);
    trunk.rotation.x = 0.35;
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.65), mat);
    earL.position.set(-0.75, 2.1, 1.25);
    const earR = earL.clone();
    earR.position.x = 0.75;
    g.add(body, head, trunk, earL, earR);
    [[-0.55, 0.9], [0.55, 0.9], [-0.55, -0.9], [0.55, -0.9]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 1.2, 10), mat);
      leg.position.set(lx, 0.6, lz);
      g.add(leg);
    });
  } else {
    // Quadruped pet / deer
    const scale = species === 'deer' ? 1.5 : 0.75;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.45 * scale, 0.38 * scale, 0.72 * scale), mat);
    body.position.y = 0.36 * scale;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2 * scale, 10, 10), mat);
    head.position.set(0, 0.62 * scale, 0.38 * scale);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05 * scale, 8, 8), darkMat);
    nose.position.set(0, 0.6 * scale, 0.56 * scale);
    g.add(body, head, nose);
    [[-0.15, 0.24], [0.15, 0.24], [-0.15, -0.24], [0.15, -0.24]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.045 * scale, 0.32 * scale, 8), mat);
      leg.position.set(lx * scale, 0.16 * scale, lz * scale);
      g.add(leg);
    });
  }
  return g;
}

/**
 * District-specific Architectural Landmarks for all 14 Districts.
 */
export function createDistrictLandmark(district: DistrictInfo, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.laterite, roughness: 0.88 });
  const accentMat = new THREE.MeshStandardMaterial({ color: district.accentColor, roughness: 0.48, metalness: 0.15 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#FAF8F2', roughness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.78 });

  if (district.id === 'ernakulam') {
    // Fort Kochi Chinese Fishing Nets + Archway
    for (let i = 0; i < 2; i++) {
      const xOff = i === 0 ? -4 : 4;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 3.8, 8), woodMat);
      base.position.set(xOff, 1.9, 0);
      base.rotation.z = -0.35;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 8), woodMat);
      arm.position.set(xOff - 1.8, 3.6, 0);
      arm.rotation.z = 1.05;
      const net = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 1.4, 4, 1, true),
        new THREE.MeshStandardMaterial({ color: '#A8A29E', wireframe: true })
      );
      net.position.set(xOff - 3.6, 2.2, 0);
      g.add(base, arm, net);
    }
  } else if (district.id === 'kozhikode' || district.id === 'kollam' || district.id === 'thiruvananthapuram') {
    // Coastal Lighthouse Tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.45, 9.5, 16), whiteMat);
    tower.position.y = 4.75;
    tower.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.24, 2.4, 16), accentMat);
    band.position.y = 5.4;
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 1.2, 12),
      new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#F59E0B', emissiveIntensity: 0.9 })
    );
    lantern.position.y = 10.1;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.2, 12), accentMat);
    cap.position.y = 11.2;
    g.add(tower, band, lantern, cap);
  } else if (district.id === 'kasaragod' || district.id === 'palakkad' || district.id === 'kannur') {
    // Laterite Sea/Stone Fort Bastion
    const bastion = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 4.6, 16), stoneMat);
    bastion.position.y = 2.3;
    bastion.castShadow = true;
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.4, 1.2), stoneMat);
    wallL.position.set(-4.5, 1.7, 0);
    const wallR = wallL.clone();
    wallR.position.set(4.5, 1.7, 0);
    g.add(bastion, wallL, wallR);
  } else if (district.id === 'alappuzha' || district.id === 'kottayam') {
    // Kettuvallam Boat Pier + Houseboat Showcase
    const pier = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 7.5), woodMat);
    pier.position.y = 0.25;
    const houseboat = createVehicleMesh('boat');
    houseboat.scale.set(1.5, 1.5, 1.5);
    houseboat.position.set(-3.8, -0.1, 0);
    g.add(pier, houseboat);
  } else if (district.id === 'idukki' || district.id === 'wayanad') {
    // Arch Dam / Treehouse Eco Lookout
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 0.5, 12), woodMat);
    deck.position.y = 4.2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.6, 8), accentMat);
    roof.position.y = 6.2;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 8), woodMat);
      post.position.set(Math.cos(ang) * 1.8, 2.2, Math.sin(ang) * 1.8);
      g.add(post);
    }
    g.add(deck, roof);
  } else {
    // Thrissur / Malappuram / Pathanamthitta Cultural Arch & Stage
    const stage = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.6, 5.2), stoneMat);
    stage.position.y = 0.3;
    const colL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 4.6, 12), accentMat);
    colL.position.set(-2.8, 2.6, 0);
    const colR = colL.clone();
    colR.position.x = 2.8;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.35, 8, 18, Math.PI), accentMat);
    arch.position.y = 4.8;
    g.add(stage, colL, colR, arch);
  }

  return g;
}

/**
 * Timber Resort / Forest Homestay / Backwater Lodge Compound.
 */
export function createLodgeResort(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.75 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#FDF6E9', roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: accentColor || '#9A3412', map: textures.terracotta, roughness: 0.62 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.laterite, roughness: 0.88 });
  const glowMat = new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#F59E0B', emissiveIntensity: 0.9 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.42, 7.2), stoneMat);
  deck.position.y = 0.21;
  deck.receiveShadow = true;
  g.add(deck);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.0, 4.8), wallMat);
  cabin.position.set(0, 1.92, -0.5);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.3, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 4.5, -0.5);
  roof.castShadow = true;
  g.add(roof);

  // Veranda pillars + lanterns
  [-2.6, 2.6].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.8, 8), woodMat);
    post.position.set(px, 1.8, 2.6);
    post.castShadow = true;
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), glowMat);
    lantern.position.set(px, 2.9, 2.65);
    g.add(post, lantern);
  });

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, 0.14), woodMat);
  door.position.set(0, 1.45, 1.95);
  g.add(door);

  // Cozy outdoor bench & table
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 12), woodMat);
  table.position.set(-1.5, 0.95, 2.5);
  const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.55, 8), woodMat);
  tableLeg.position.set(-1.5, 0.68, 2.5);
  g.add(table, tableLeg);

  return g;
}

/**
 * Beach Party Bonfire & Carnival Music Stage (Deck, Bonfire, String Lights, Speakers).
 */
export function createPartyStage(
  accentColor: string,
  textures: ProceduralTextures
): {
  group: THREE.Group;
  flame: THREE.Mesh;
  discoRingMat: THREE.MeshStandardMaterial;
  discoBulbs: THREE.Mesh[];
} {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.78 });
  const stageMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.7 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor || '#DB2777', roughness: 0.4, metalness: 0.25 });

  // Dance deck
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.34, 24), woodMat);
  deck.position.y = 0.17;
  deck.receiveShadow = true;
  g.add(deck);

  // Illuminated Neon Dance Ring
  const discoRingMat = new THREE.MeshStandardMaterial({
    color: '#EC4899',
    emissive: '#EC4899',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const discoRing = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.6, 28), discoRingMat);
  discoRing.rotation.x = -Math.PI / 2;
  discoRing.position.y = 0.36;
  g.add(discoRing);

  // Bonfire stone ring & logs
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.2, 8, 16), new THREE.MeshStandardMaterial({ color: '#78716C', roughness: 0.9 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.42;
  g.add(ring);

  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.5, 8), woodMat);
    log.position.y = 0.52;
    log.rotation.z = Math.PI / 2.4;
    log.rotation.y = (i / 4) * Math.PI;
    g.add(log);
  }

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 1.5, 10),
    new THREE.MeshStandardMaterial({ color: '#F97316', emissive: '#F59E0B', emissiveIntensity: 1.4, roughness: 0.2 })
  );
  flame.position.y = 1.15;
  g.add(flame);

  const discoBulbs: THREE.Mesh[] = [];

  // Speaker stacks & festive poles
  [-3.8, 3.8].forEach((sx, idx) => {
    const speaker = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.6, 0.85), stageMat);
    speaker.position.set(sx, 1.1, -2.5);
    speaker.castShadow = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.4, 8), accentMat);
    pole.position.set(sx * 1.05, 2.2, 1.6);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshStandardMaterial({
        color: idx === 0 ? '#38BDF8' : '#F472B6',
        emissive: idx === 0 ? '#38BDF8' : '#F472B6',
        emissiveIntensity: 1.2,
      })
    );
    bulb.position.set(sx * 1.05, 4.45, 1.6);
    discoBulbs.push(bulb);
    g.add(speaker, pole, bulb);
  });

  // Overhead festival arch bar + center disco lights
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 8.2, 8), accentMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 4.35, 1.6);
  g.add(topBar);

  [-2.0, 0, 2.0].forEach((bx, idx) => {
    const col = idx === 0 ? '#FACC15' : idx === 1 ? '#A855F7' : '#22D3EE';
    const dBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 10, 10),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.3 })
    );
    dBulb.position.set(bx, 4.18, 1.6);
    discoBulbs.push(dBulb);
    g.add(dBulb);
  });

  return { group: g, flame, discoRingMat, discoBulbs };
}

/**
 * Highland Mountain Peak / Tea Terrace Lookout Gazebo.
 */
export function createHillLookout(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: accentColor || '#15803D', roughness: 0.55 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#78716C', roughness: 0.88 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.7, 0.5, 16), stoneMat);
  base.position.y = 0.25;
  base.receiveShadow = true;
  g.add(base);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.22, 16), woodMat);
  deck.position.y = 0.6;
  g.add(deck);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 8), woodMat);
    post.position.set(Math.cos(ang) * 2.5, 2.2, Math.sin(ang) * 2.5);
    post.castShadow = true;
    g.add(post);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 1.8, 8), roofMat);
  roof.position.y = 4.55;
  roof.castShadow = true;
  g.add(roof);

  // Scenic viewpoint sign
  const sign = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 0.14), woodMat);
  sign.position.set(0, 1.4, 3.2);
  g.add(sign);

  return g;
}

/**
 * Coastal Beach Spot (Colorful Umbrellas, Loungers, Surfboards, Lanterns).
 */
export function createBeachSpot(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.8 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#FAF8F2', roughness: 0.5 });
  const umbColors = [accentColor || '#0284C7', '#F59E0B', '#E11D48'];

  [-2.6, 0, 2.6].forEach((bx, idx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.6, 8), woodMat);
    pole.position.set(bx, 1.3, -0.5);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 0.7, 10),
      new THREE.MeshStandardMaterial({ color: umbColors[idx % umbColors.length], roughness: 0.55 })
    );
    canopy.position.set(bx, 2.65, -0.5);
    canopy.castShadow = true;

    const lounger = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.25, 2.0), whiteMat);
    lounger.position.set(bx, 0.22, 0.75);
    lounger.castShadow = true;
    g.add(pole, canopy, lounger);
  });

  // Standing surfboard rack
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 2.1, 0.12),
    new THREE.MeshStandardMaterial({ color: '#06B6D4', roughness: 0.3 })
  );
  board.position.set(4.1, 1.05, 0.2);
  board.rotation.z = -0.15;
  g.add(board);

  return g;
}

/**
 * Cascading Rainforest / Highland Waterfall (Rock Cliff, Rushing Water Sheet, Foam Pool, Timber Bridge).
 */
export function createWaterfallLandmark(
  accentColor: string,
  textures: ProceduralTextures
): { group: THREE.Group; waterSheet: THREE.Mesh } {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#57534E', roughness: 0.92, metalness: 0.04 });
  const darkRockMat = new THREE.MeshStandardMaterial({ color: '#44403C', roughness: 0.94 });
  const mossMat = new THREE.MeshStandardMaterial({ color: '#3F6212', roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.78 });
  const foamMat = new THREE.MeshStandardMaterial({
    color: '#E0F2FE',
    roughness: 0.25,
    emissive: '#38BDF8',
    emissiveIntensity: 0.35,
  });

  // Multi-tiered granite waterfall cliff faces
  const cliffUpper = new THREE.Mesh(new THREE.BoxGeometry(7.8, 7.2, 3.8), rockMat);
  cliffUpper.position.set(0, 3.6, -2.1);
  cliffUpper.castShadow = true;
  const cliffLedge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.4, 2.2), darkRockMat);
  cliffLedge.position.set(0, 1.7, -0.9);
  const cliffL = new THREE.Mesh(new THREE.DodecahedronGeometry(2.7, 0), rockMat);
  cliffL.position.set(-3.8, 2.3, -1.0);
  const cliffR = new THREE.Mesh(new THREE.DodecahedronGeometry(2.5, 0), rockMat);
  cliffR.position.set(3.8, 2.0, -1.0);
  const mossCap = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.55, 4.1), mossMat);
  mossCap.position.set(0, 7.3, -2.1);
  g.add(cliffUpper, cliffLedge, cliffL, cliffR, mossCap);

  // Plunge pool, wet stream outlet & mist foam boulders
  const pool = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 4.8, 0.24, 22),
    new THREE.MeshPhysicalMaterial({
      color: accentColor || '#0284C7',
      roughness: 0.12,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.9,
    })
  );
  pool.position.set(0, 0.12, 1.5);
  const foam = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.36, 8, 18), foamMat);
  foam.rotation.x = Math.PI / 2;
  foam.position.set(0, 0.3, 0.55);
  g.add(pool, foam);

  [-2.1, -0.9, 0.9, 2.1].forEach((fx) => {
    const mistPuff = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), foamMat);
    mistPuff.position.set(fx, 0.36, 0.35 + Math.abs(fx) * 0.2);
    g.add(mistPuff);
  });

  // Dual cascading water chutes (upper ledge -> lower plunge)
  const waterSheet = new THREE.Mesh(
    new THREE.BoxGeometry(3.0, 6.9, 0.38),
    new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      emissive: '#0EA5E9',
      emissiveIntensity: 0.52,
      roughness: 0.16,
      transparent: true,
      opacity: 0.9,
    })
  );
  waterSheet.position.set(0, 3.65, 0.05);
  g.add(waterSheet);

  // Wooden viewing footbridge + guardrail in front of plunge pool
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 1.5), woodMat);
  bridgeDeck.position.set(0, 0.65, 4.1);
  const railBar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.1, 0.1), woodMat);
  railBar.position.set(0, 1.48, 3.4);
  [-3.0, 0, 3.0].forEach((bx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.55, 8), woodMat);
    post.position.set(bx, 0.88, 3.4);
    g.add(post);
  });
  g.add(bridgeDeck, railBar);

  return { group: g, waterSheet };
}

/**
 * Historic Laterite / Granite Fort (Bastions, Crenellated Ramparts, Arched Gate, Flagstaff).
 */
export function createCoastalFortLandmark(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.laterite, color: '#B45309', roughness: 0.88 });
  const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#57534E', roughness: 0.9 });
  const flagMat = new THREE.MeshStandardMaterial({ color: accentColor || '#DC2626', roughness: 0.55 });

  // Central round observation bastion
  const bastion = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.4, 4.8, 16), stoneMat);
  bastion.position.set(0, 2.4, -0.6);
  bastion.castShadow = true;
  const parapet = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 0.55, 16, 1, true), darkStoneMat);
  parapet.position.set(0, 5.05, -0.6);
  g.add(bastion, parapet);

  // Flanking fortress walls + corner turrets
  [-4.6, 4.6].forEach((wx) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.4, 1.25), stoneMat);
    wall.position.set(wx, 1.7, 0.4);
    wall.castShadow = true;
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 4.2, 12), stoneMat);
    turret.position.set(wx > 0 ? wx + 2.4 : wx - 2.4, 2.1, 0.5);
    g.add(wall, turret);
  });

  // Arched gateway & flag mast
  const gateArch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 1.45), darkStoneMat);
  gateArch.position.set(0, 1.4, 2.2);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8), darkStoneMat);
  mast.position.set(0, 6.4, -0.6);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.08), flagMat);
  banner.position.set(0.7, 7.45, -0.6);
  g.add(gateArch, mast, banner);

  return g;
}

/**
 * Heritage Kerala Temple / Royal Palace (Granite Plinth, Double-Tiered Terracotta Roof, Brass Kodimaram).
 */
export function createHeritageTemplePalace(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#78716C', roughness: 0.86 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#FAF4E6', roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ map: textures.terracotta, color: '#9A3412', roughness: 0.6 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.22, metalness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#F59E0B', emissiveIntensity: 0.9 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.65, 6.8), stoneMat);
  plinth.position.y = 0.32;
  plinth.receiveShadow = true;

  const hall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 4.4), wallMat);
  hall.position.set(0, 1.9, -0.4);
  hall.castShadow = true;

  const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.6, 4), roofMat);
  lowerRoof.rotation.y = Math.PI / 4;
  lowerRoof.position.set(0, 3.85, -0.4);

  const upperTier = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.3, 2.6), wallMat);
  upperTier.position.set(0, 4.4, -0.4);

  const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.5, 4), roofMat);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.position.set(0, 5.7, -0.4);

  const kalasam = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.8, 10), brassMat);
  kalasam.position.set(0, 6.75, -0.4);

  // Brass Kodimaram / Courtyard lamp pillars
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 4.5, 10), brassMat);
  pillar.position.set(0, 2.6, 2.8);
  const lampL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.4, 8), stoneMat);
  lampL.position.set(-2.6, 1.35, 2.6);
  const flameL = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), glowMat);
  flameL.position.set(-2.6, 2.15, 2.6);
  const lampR = lampL.clone();
  lampR.position.x = 2.6;
  const flameR = flameL.clone();
  flameR.position.x = 2.6;

  // Decorative accent trim beam
  const trim = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.2, 4.6), new THREE.MeshStandardMaterial({ color: accentColor || '#D97706', roughness: 0.45 }));
  trim.position.set(0, 3.1, -0.4);

  g.add(plinth, hall, lowerRoof, upperTier, upperRoof, kalasam, pillar, lampL, flameL, lampR, flameR, trim);
  return g;
}

/**
 * Mountain Arch / Gravity Dam & Reservoir (Curved Wall, Spillways, Lookout Bridge, Reservoir Basin).
 */
export function createDamReservoirLandmark(accentColor: string): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.82, metalness: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72, metalness: 0.25 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: accentColor || '#0284C7',
    roughness: 0.14,
    clearcoat: 0.85,
    transparent: true,
    opacity: 0.88,
  });

  // Curved concrete dam wall
  const wall = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.4, 1.7), concreteMat);
  wall.position.set(0, 2.2, 0);
  wall.castShadow = true;

  // Buttress piers & crest railing
  [-3.8, -1.3, 1.3, 3.8].forEach((bx) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.6, 2.4), darkMat);
    pier.position.set(bx, 2.3, 0.25);
    g.add(pier);
  });

  // Spillway stream + reservoir behind wall
  const reservoir = new THREE.Mesh(new THREE.BoxGeometry(10.0, 3.2, 5.2), waterMat);
  reservoir.position.set(0, 1.6, -3.4);
  const spillway = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 3.6, 0.35),
    new THREE.MeshStandardMaterial({ color: '#BAE6FD', emissive: '#0EA5E9', emissiveIntensity: 0.35, roughness: 0.2 })
  );
  spillway.position.set(0, 1.9, 1.0);
  spillway.rotation.x = -0.2;

  const walkway = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.25, 2.1), darkMat);
  walkway.position.set(0, 4.5, 0);

  g.add(wall, reservoir, spillway, walkway);
  return g;
}

/**
 * Munnar / Nelliyampathy Terraced Tea Estate Slopes + Tasting Kiosk.
 */
export function createTeaEstateSlopes(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const terraceColors = ['#15803D', '#16A34A', '#22C55E', '#166534'];
  for (let i = 0; i < 4; i++) {
    const tier = new THREE.Mesh(
      new THREE.BoxGeometry(9.2 - i * 1.1, 1.1, 4.8 - i * 0.7),
      new THREE.MeshStandardMaterial({ color: terraceColors[i], roughness: 0.85 })
    );
    tier.position.set(-0.6, 0.55 + i * 0.95, -1.8 - i * 0.5);
    tier.receiveShadow = true;
    g.add(tier);
  }

  // Estate tea tasting kiosk
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.78 });
  const kioskBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 2.4), woodMat);
  kioskBase.position.set(2.4, 1.1, 1.5);
  kioskBase.castShadow = true;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 1.2, 4),
    new THREE.MeshStandardMaterial({ color: accentColor || '#047857', roughness: 0.55 })
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(2.4, 2.75, 1.5);
  g.add(kioskBase, roof);

  return g;
}

/**
 * Vibrant Kerala Bazaar / Heritage City Street Promenade (Cobblestone Strip, Awnings, Street Lamps).
 */
export function createCityStreetPlaza(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const roadMat = new THREE.MeshStandardMaterial({ map: textures.road, color: '#D6D3D1', roughness: 0.8 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.75 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#FEF3C7', roughness: 0.76 });
  const lampGlow = new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#F59E0B', emissiveIntensity: 1.0 });

  const promenade = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.2, 6.2), roadMat);
  promenade.position.y = 0.1;
  promenade.receiveShadow = true;
  g.add(promenade);

  const awningColors = [accentColor || '#D97706', '#0D7377', '#BE123C'];
  [-3.1, 0, 3.1].forEach((sx, idx) => {
    const shop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 2.4), wallMat);
    shop.position.set(sx, 1.45, -1.6);
    shop.castShadow = true;
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 0.18, 1.3),
      new THREE.MeshStandardMaterial({ color: awningColors[idx % awningColors.length], roughness: 0.55 })
    );
    awning.position.set(sx, 2.25, -0.05);
    awning.rotation.x = 0.25;
    g.add(shop, awning);
  });

  // Heritage cast-iron street lamps
  [-3.8, 3.8].forEach((lx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.4, 8), woodMat);
    post.position.set(lx, 1.8, 1.8);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), lampGlow);
    bulb.position.set(lx, 3.55, 1.8);
    g.add(post, bulb);
  });

  return g;
}

/**
 * Wildlife Sanctuary / Forest Reserve Watchtower & Timber Entry Gate.
 */
export function createWildlifeReservePost(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.82 });
  const leafMat = new THREE.MeshStandardMaterial({ color: accentColor || '#15803D', roughness: 0.72 });

  // Elevated ranger watchtower
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.6, 8), woodMat);
    leg.position.set(Math.cos(ang) * 1.5, 2.3, Math.sin(ang) * 1.5 - 0.8);
    leg.castShadow = true;
    g.add(leg);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 3.2), woodMat);
  deck.position.set(0, 4.1, -0.8);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.4, 4), leafMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 5.7, -0.8);
  g.add(deck, roof);

  // Bamboo forest perimeter rail
  const railL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 0.18), woodMat);
  railL.position.set(-2.6, 0.55, 2.2);
  const railR = railL.clone();
  railR.position.x = 2.6;
  g.add(railL, railR);

  return g;
}

/**
 * Iconic Striped Coastal Lighthouse Beacon with Glowing Lantern Dome.
 */
export function createLighthouseBeacon(accentColor: string, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.laterite, roughness: 0.86 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#FAF8F2', roughness: 0.55 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: accentColor || '#DC2626', roughness: 0.5 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#FEF08A',
    emissive: '#F59E0B',
    emissiveIntensity: 1.1,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.9, 14), stoneMat);
  base.position.y = 0.45;
  base.receiveShadow = true;

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.45, 8.6, 16), whiteMat);
  tower.position.y = 5.1;
  tower.castShadow = true;

  const band1 = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.24, 1.8, 16), stripeMat);
  band1.position.y = 4.3;
  const band2 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 1.5, 16), stripeMat);
  band2.position.y = 7.4;

  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.1, 0.3, 14), stripeMat);
  gallery.position.y = 9.45;

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.15, 12), lanternMat);
  lantern.position.y = 10.15;

  const dome = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.1, 12), stripeMat);
  dome.position.y = 11.2;

  g.add(base, tower, band1, band2, gallery, lantern, dome);
  return g;
}

/**
 * Adventure Park Set (Tall Climbing Tower, Obstacle Bridge, Jump Pads, Swings, Slide, Swimming Pool).
 */
export function createAdventureParkSet(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.75 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.6 });
  const padMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.4, metalness: 0.15 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.45 });

  // Climbing Tower
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5.0, 8), frameMat);
    leg.position.set(Math.cos(ang) * 1.4 - 5.5, 2.5, Math.sin(ang) * 1.4 - 2.5);
    g.add(leg);
  }
  const towerDeck = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 3.0), woodMat);
  towerDeck.position.set(-5.5, 4.4, -2.5);
  const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.4, 4), ropeMat);
  towerRoof.rotation.y = Math.PI / 4;
  towerRoof.position.set(-5.5, 5.9, -2.5);
  g.add(towerDeck, towerRoof);

  // Obstacle Jump Bridge & Stepping Pads
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.45, 12), s % 2 === 0 ? padMat : ropeMat);
    step.position.set(-2.2 + s * 1.65, 0.45 + (s % 2) * 0.45, -2.5);
    g.add(step);
  }

  // Attached Swimming Pool on right half
  const pool = createSwimmingPool(textures);
  pool.position.set(2.5, 0, 4.2);
  g.add(pool);

  return g;
}

/**
 * Dedicated Kerala Masjid (White Domes, Twin Minarets, Arched Open Hall, Prayer Carpets, Warm Lanterns).
 */
export function createMasjidLandmark(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#FAF8F2', roughness: 0.52 });
  const domeMat = new THREE.MeshStandardMaterial({ color: '#047857', roughness: 0.35, metalness: 0.25 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.2, metalness: 0.85 });
  const carpetMat = new THREE.MeshStandardMaterial({ color: '#065F46', roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.laterite, roughness: 0.88 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.42, 9.6), stoneMat);
  plinth.position.y = 0.21;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Prayer Carpet Floor inside open hall
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.08, 7.2), carpetMat);
  carpet.position.set(0, 0.46, -0.3);
  g.add(carpet);

  // Side walls & Back wall (open front archway for free walking inside)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.2, 4.2, 0.4), whiteMat);
  backWall.position.set(0, 2.5, -4.1);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.2, 8.2), whiteMat);
  leftWall.position.set(-4.9, 2.5, -0.2);
  const rightWall = leftWall.clone();
  rightWall.position.x = 4.9;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.35, 8.6), whiteMat);
  roof.position.set(0, 4.75, -0.2);
  g.add(backWall, leftWall, rightWall, roof);

  // Central Onion Dome + Finial
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.3, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65), domeMat);
  dome.position.set(0, 5.2, -0.4);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 1.3, 8), goldMat);
  spire.position.set(0, 7.8, -0.4);
  g.add(dome, spire);

  // Twin Minarets
  [-4.6, 4.6].forEach((mx) => {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 7.6, 12), whiteMat);
    shaft.position.set(mx, 4.2, 3.5);
    const minDome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), domeMat);
    minDome.position.set(mx, 8.3, 3.5);
    g.add(shaft, minDome);
  });

  // Warm Hanging Lanterns
  [-2.2, 0, 2.2].forEach((lx) => {
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#F59E0B', emissiveIntensity: 1.1 })
    );
    lantern.position.set(lx, 3.9, 1.2);
    g.add(lantern);
  });

  return g;
}

/**
 * Kerala Care Hospital (Reception, Waiting Benches, Cross Emblem, Doctor NPC).
 */
export function createHospitalBuilding(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.45 });
  const tealMat = new THREE.MeshStandardMaterial({ color: '#0D9488', roughness: 0.4 });
  const crossMat = new THREE.MeshStandardMaterial({ color: '#DC2626', emissive: '#DC2626', emissiveIntensity: 0.25 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.75 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.3, 8.4), new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.8 }));
  pad.position.y = 0.15;
  const building = new THREE.Mesh(new THREE.BoxGeometry(10.0, 4.4, 6.4), wallMat);
  building.position.set(0, 2.5, -0.6);
  building.castShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.45, 6.6), tealMat);
  trim.position.set(0, 4.6, -0.6);
  g.add(pad, building, trim);

  // Red Cross Emblem
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.45, 0.14), crossMat);
  crossV.position.set(0, 3.6, 2.66);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.45, 0.14), crossMat);
  crossH.position.set(0, 3.6, 2.66);
  g.add(crossV, crossH);

  // Reception Desk & Waiting Bench outside porch
  const desk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 0.8), woodMat);
  desk.position.set(-1.6, 0.8, 3.1);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.48, 0.65), tealMat);
  bench.position.set(2.4, 0.54, 3.1);
  g.add(desk, bench);

  return g;
}

/**
 * Malabar Fresh Supermarket (Colorful Storefront, Canopy, Shelves of Fruits/Snacks/Groceries).
 */
export function createSupermarketBuilding(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: '#FFFBEB', roughness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.45 });
  const greenMat = new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.5 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#BAE6FD', roughness: 0.1 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.72 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.3, 8.2), new THREE.MeshStandardMaterial({ color: '#E5E7EB' }));
  base.position.y = 0.15;
  const hall = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.9, 6.2), wallMat);
  hall.position.set(0, 2.25, -0.6);
  hall.castShadow = true;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.35, 1.8), accentMat);
  awning.position.set(0, 3.4, 2.8);
  awning.rotation.x = 0.18;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.75, 0.18), greenMat);
  sign.position.set(0, 4.4, 2.55);
  const windowPane = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.1, 0.1), glassMat);
  windowPane.position.set(0, 1.7, 2.52);
  g.add(base, hall, awning, sign, windowPane);

  // Outdoor fruit/snack display crates
  ['#F59E0B', '#EF4444', '#22C55E'].forEach((c, idx) => {
    const stall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.9), woodMat);
    stall.position.set(-2.8 + idx * 2.8, 0.72, 3.2);
    const goods = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshStandardMaterial({ color: c }));
    goods.position.set(-2.8 + idx * 2.8, 1.3, 3.2);
    g.add(stall, goods);
  });

  return g;
}

/**
 * Interactive Gym Building (Normal Gym 500c & Luxury Gold/Marble Gym 2,000c).
 */
export function createGymBuilding(isLuxury: boolean, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: isLuxury ? '#1C1917' : '#1E3A8A', roughness: isLuxury ? 0.28 : 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: isLuxury ? '#F59E0B' : '#38BDF8', roughness: 0.25, metalness: 0.75 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#93C5FD', roughness: 0.1 });
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.road, color: isLuxury ? '#44403C' : '#334155', roughness: 0.7 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.3, 8.2), floorMat);
  pad.position.y = 0.15;
  const body = new THREE.Mesh(new THREE.BoxGeometry(9.4, 4.0, 6.4), wallMat);
  body.position.set(0, 2.3, -0.5);
  body.castShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.32, 6.6), trimMat);
  trim.position.set(0, 4.35, -0.5);
  const windowFront = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.3, 0.1), glassMat);
  windowFront.position.set(0, 1.8, 2.72);
  g.add(pad, body, trim, windowFront);

  // Outdoor Dumbbell Rack & Exercise Station
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), trimMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(-2.5, 1.0, 3.3);
  [-3.2, -1.8].forEach((wx) => {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 12), trimMat);
    plate.rotation.z = Math.PI / 2;
    plate.position.set(wx, 1.0, 3.3);
    g.add(plate);
  });
  const treadmill = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.9), trimMat);
  treadmill.position.set(2.4, 0.42, 3.2);
  g.add(bar, treadmill);

  return g;
}

/**
 * Vehicle Showroom Glass Pavilion (Cars or Bikes) with Featured Display Vehicle.
 */
export function createVehicleShowroomBuilding(isCar: boolean, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ map: textures.road, color: '#334155', roughness: 0.5 });
  const roofMat = new THREE.MeshStandardMaterial({ color: isCar ? '#B91C1C' : '#0F766E', roughness: 0.35, metalness: 0.4 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.7, roughness: 0.2 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.28, 8.2), baseMat);
  floor.position.y = 0.14;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.36, 7.6), roofMat);
  canopy.position.y = 4.2;
  canopy.castShadow = true;
  g.add(floor, canopy);

  [[-4.6, -3.3], [4.6, -3.3], [-4.6, 3.3], [4.6, 3.3]].forEach(([px, pz]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.0, 10), pillarMat);
    p.position.set(px, 2.15, pz);
    g.add(p);
  });

  // Display turntable + featured vehicle
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.26, 20), pillarMat);
  pedestal.position.y = 0.4;
  const featured = createVehicleMesh(isCar ? 'veh_car_luxury_sport' : 'veh_bike_super');
  featured.position.y = 0.52;
  featured.rotation.y = Math.PI / 5;
  g.add(pedestal, featured);

  return g;
}

/**
 * Full Walkable 5-Star Luxury Kerala Villa (Bedroom, Living Room + Working TV, Kitchen, Bathroom, Garden, Pool & Servant NPC).
 */
export interface LuxuryVillaRig {
  group: THREE.Group;
  tvScreenMesh: THREE.Mesh;
  tvCanvas: HTMLCanvasElement;
  tvCtx: CanvasRenderingContext2D;
  tvTexture: THREE.CanvasTexture;
  bathroomDoor: THREE.Group;
  servantGroup: THREE.Group;
}

export function createLuxury5StarVilla(design: HomeDesign, textures: ProceduralTextures): LuxuryVillaRig {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.25, metalness: 0.08 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.22, metalness: 0.85 });
  const wallMat = new THREE.MeshStandardMaterial({ color: design.wallColor || '#FFFBEB', roughness: 0.55 });
  const roofMat = new THREE.MeshStandardMaterial({ color: design.roofColor || '#9A3412', roughness: 0.45 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.65 });

  // Grand Marble Terrace & Lawn Base
  const deck = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.36, 15.0), marbleMat);
  deck.position.y = 0.18;
  deck.receiveShadow = true;
  g.add(deck);

  // Back & Side Walls (open front view into Living Room, Bedroom, Kitchen & Bathroom)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(15.0, 4.2, 0.35), wallMat);
  backWall.position.set(0, 2.46, -5.2);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.2, 10.4), wallMat);
  leftWall.position.set(-7.35, 2.46, -0.2);
  const rightWall = leftWall.clone();
  rightWall.position.x = 7.35;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.38, 11.2), roofMat);
  roof.position.set(0, 4.75, -0.2);
  roof.castShadow = true;
  g.add(backWall, leftWall, rightWall, roof);

  // Front Luxury Pillars
  [-6.8, -2.2, 2.2, 6.8].forEach((px) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.3, 12), goldMat);
    col.position.set(px, 2.5, 4.8);
    g.add(col);
  });

  // Living Room Sofa + Table + Working Television
  const sofaMat = new THREE.MeshStandardMaterial({ color: '#0F766E', roughness: 0.7 });
  const sofa = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 1.1), sofaMat);
  sofa.position.set(-2.5, 0.78, -0.8);
  const tvStand = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.65), woodMat);
  tvStand.position.set(-2.5, 0.68, -4.4);
  const tvFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 1.45, 0.12),
    new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.3 })
  );
  tvFrame.position.set(-2.5, 1.85, -4.5);

  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 512;
  tvCanvas.height = 288;
  const tvCtx = tvCanvas.getContext('2d')!;
  tvCtx.fillStyle = '#0B1220';
  tvCtx.fillRect(0, 0, 512, 288);
  const tvTexture = new THREE.CanvasTexture(tvCanvas);
  const tvScreenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.25),
    new THREE.MeshBasicMaterial({ map: tvTexture, toneMapped: false })
  );
  tvScreenMesh.position.set(-2.5, 1.85, -4.43);
  g.add(sofa, tvStand, tvFrame, tvScreenMesh);

  // Bedroom (Left-Back Corner: King Bed + Nightstand Lamp)
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 2.8), woodMat);
  bedFrame.position.set(-5.6, 0.62, -3.2);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 2.6), new THREE.MeshStandardMaterial({ color: '#FEF3C7' }));
  mattress.position.set(-5.6, 0.95, -3.2);
  g.add(bedFrame, mattress);

  // Kitchen Counter (Center-Right)
  const kitchenCounter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 0.9), marbleMat);
  kitchenCounter.position.set(1.8, 0.82, -4.3);
  const island = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.9), goldMat);
  island.position.set(1.8, 0.8, -2.2);
  g.add(kitchenCounter, island);

  // Bathroom Wing (Right Corner) with hinged door + Toilet + Sink + Shower
  const bathPartition = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.4, 4.4), wallMat);
  bathPartition.position.set(4.1, 2.0, -2.8);
  const bathDoorGroup = new THREE.Group();
  bathDoorGroup.position.set(4.1, 1.4, -0.2);
  const bathDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.12), woodMat);
  bathDoorLeaf.position.set(0.55, 0, 0);
  bathDoorGroup.add(bathDoorLeaf);
  const toilet = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.45, 10), marbleMat);
  toilet.position.set(6.2, 0.58, -4.1);
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.45), marbleMat);
  sink.position.set(5.4, 0.75, -4.4);
  const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 10), goldMat);
  showerHead.position.set(6.5, 2.6, -2.2);
  g.add(bathPartition, bathDoorGroup, toilet, sink, showerHead);

  // Private Swimming Pool in Front Garden
  const pool = createSwimmingPool(textures);
  pool.scale.set(0.75, 1, 0.65);
  pool.position.set(-3.2, 0.04, 8.2);
  g.add(pool);

  // Friendly Villa Servant NPC standing at front terrace
  const servantGroup = new THREE.Group();
  const sBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, 0.9, 10),
    new THREE.MeshStandardMaterial({ color: '#0F766E' })
  );
  sBody.position.y = 0.85;
  const sHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 12),
    new THREE.MeshStandardMaterial({ color: '#C68B59' })
  );
  sHead.position.y = 1.52;
  servantGroup.add(sBody, sHead);
  servantGroup.position.set(3.2, 0.36, 4.4);
  g.add(servantGroup);

  return {
    group: g,
    tvScreenMesh,
    tvCanvas,
    tvCtx,
    tvTexture,
    bathroomDoor: bathDoorGroup,
    servantGroup,
  };
}

/**
 * Walkable Kerala Backwater Timber & Laterite Arched Bridge.
 */
export function createKeralaBridge(length = 14, width = 3.8, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.74 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.laterite, roughness: 0.88 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#FEF08A',
    emissive: '#F59E0B',
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });

  const centerLen = length * 0.56;
  const rampLen = length * 0.24;

  // Raised flat center span
  const centerDeck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.24, centerLen), woodMat);
  centerDeck.position.set(0, 0.82, 0);
  centerDeck.castShadow = true;
  centerDeck.receiveShadow = true;
  g.add(centerDeck);

  // Sloped approaches at both ends
  [-1, 1].forEach((dir) => {
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, rampLen), woodMat);
    ramp.position.set(0, 0.44, dir * (centerLen * 0.5 + rampLen * 0.45));
    ramp.rotation.x = dir * 0.22;
    ramp.receiveShadow = true;
    g.add(ramp);

    // Laterite stone support piers under center bridge
    const pier = new THREE.Mesh(new THREE.BoxGeometry(width + 0.35, 1.4, 0.85), stoneMat);
    pier.position.set(0, 0.1, dir * (centerLen * 0.38));
    pier.castShadow = true;
    g.add(pier);
  });

  // Left & Right Wooden Guardrails + Brass Corner Lanterns
  [-width * 0.46, width * 0.46].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, centerLen + 1.2), woodMat);
    rail.position.set(rx, 1.72, 0);
    g.add(rail);

    [-centerLen * 0.5, 0, centerLen * 0.5].forEach((rz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 8), stoneMat);
      post.position.set(rx, 1.32, rz);
      g.add(post);

      if (rz !== 0) {
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glowMat);
        lantern.position.set(rx, 1.92, rz);
        g.add(lantern);
      }
    });
  });

  return g;
}

/**
 * Emerald Kerala Paddy Field Plot (Kuttanad / Palakkad terraced rice fields with bunds & irrigation).
 */
export function createPaddyFieldPlot(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const bundMat = new THREE.MeshStandardMaterial({ map: textures.laterite, color: '#6E5038', roughness: 0.92 });
  const mudMat = new THREE.MeshStandardMaterial({ color: '#3F4E2E', roughness: 0.95 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#2E7D6B',
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.82,
  });
  const paddyMat = new THREE.MeshStandardMaterial({ color: '#22C55E', roughness: 0.72 });
  const tipMat = new THREE.MeshStandardMaterial({ color: '#84CC16', roughness: 0.68 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.8 });

  // Outer raised earthen bund frame
  const baseMud = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.14, 8.6), mudMat);
  baseMud.position.y = 0.07;
  baseMud.receiveShadow = true;
  g.add(baseMud);

  const paddyWater = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 7.6), waterMat);
  paddyWater.rotation.x = -Math.PI / 2;
  paddyWater.position.y = 0.16;
  g.add(paddyWater);

  // Perimeter laterite/earth bund ridges
  [-4.1, 4.1].forEach((bz) => {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.34, 0.45), bundMat);
    ridge.position.set(0, 0.17, bz);
    ridge.castShadow = true;
    ridge.receiveShadow = true;
    g.add(ridge);
  });
  [-5.7, 5.7].forEach((bx) => {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 8.6), bundMat);
    ridge.position.set(bx, 0.17, 0);
    ridge.castShadow = true;
    ridge.receiveShadow = true;
    g.add(ridge);
  });
  // Center divider walk bund
  const midBund = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 8.2), bundMat);
  midBund.position.set(0, 0.15, 0);
  g.add(midBund);

  // Lush emerald rice stalk clumps planted in neat terraced rows
  const stalkGeo = new THREE.ConeGeometry(0.24, 0.62, 5);
  const tipGeo = new THREE.ConeGeometry(0.14, 0.32, 5);
  for (let row = -3; row <= 3; row += 1.2) {
    for (let col = -4.5; col <= 4.5; col += 1.15) {
      if (Math.abs(col) < 0.55) continue;
      const clump = new THREE.Mesh(stalkGeo, paddyMat);
      clump.position.set(col, 0.4, row);
      clump.rotation.y = (col + row) * 0.7;
      g.add(clump);

      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.set(col, 0.68, row);
      tip.rotation.y = (col - row) * 0.5;
      g.add(tip);
    }
  }

  // Traditional wooden water sluice gate on front bund
  const sluiceL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.14), woodMat);
  sluiceL.position.set(-0.35, 0.38, 4.1);
  const sluiceR = sluiceL.clone();
  sluiceR.position.x = 0.35;
  const sluiceBar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 0.14), woodMat);
  sluiceBar.position.set(0, 0.72, 4.1);
  g.add(sluiceL, sluiceR, sluiceBar);

  return g;
}

/**
 * Red Laterite Coastal Cliff Formation (Varkala / Bekal sea cliffs with grassy crown & beach rocks).
 */
export function createCoastalCliffFormation(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const cliffMat = new THREE.MeshStandardMaterial({ map: textures.laterite, color: '#A1462A', roughness: 0.92 });
  const rockMat = new THREE.MeshStandardMaterial({ color: '#6B584C', roughness: 0.94 });
  const grassTopMat = new THREE.MeshStandardMaterial({ color: '#2E7D32', roughness: 0.82 });

  const tiers: Array<[number, number, number, number, number]> = [
    [0, 3.4, 0, 7.5, 11.0],
    [1.8, 4.6, -4.5, 6.2, 8.2],
    [1.4, 3.0, 5.0, 5.8, 7.6],
  ];
  tiers.forEach(([tx, h, tz, w, d]) => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cliffMat);
    block.position.set(tx, h / 2, tz);
    block.castShadow = true;
    block.receiveShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.45, d + 0.25), grassTopMat);
    crown.position.set(tx, h + 0.2, tz);
    crown.receiveShadow = true;
    g.add(block, crown);
  });

  // Base granite boulders & tidal ledges
  [
    [-4.1, 0.8, -3.2, 1.4],
    [-3.9, 0.7, 2.4, 1.2],
    [-4.3, 0.9, 5.2, 1.5],
    [-3.4, 0.65, -7.2, 1.1],
  ].forEach(([bx, by, bz, r]) => {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
    boulder.position.set(bx, by, bz);
    boulder.rotation.set(bx, bz, 0.3);
    boulder.castShadow = true;
    g.add(boulder);
  });

  return g;
}

/**
 * Clean Stylized Low-Poly 3D Kettuvallam Backwater Houseboat (for navigable backwaters & rivers).
 */
export function createKeralaBackwaterHouseboat(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: textures.wood, color: '#5C3317', roughness: 0.74 });
  const weaveMat = new THREE.MeshStandardMaterial({ color: '#D6B683', roughness: 0.86 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.68 });
  const deckMat = new THREE.MeshStandardMaterial({ map: textures.wood, color: '#9A6B3F', roughness: 0.75 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    emissive: '#F59E0B',
    emissiveIntensity: 1.0,
  });

  // Sleek boat hull + tapered prow & stern
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.75, 7.6), hullMat);
  hull.position.y = 0.28;
  hull.castShadow = true;
  const prow = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.2, 4), hullMat);
  prow.rotation.x = Math.PI / 2;
  prow.rotation.y = Math.PI / 4;
  prow.position.set(0, 0.42, 4.7);
  const stern = prow.clone();
  stern.rotation.x = -Math.PI / 2;
  stern.position.set(0, 0.42, -4.6);

  // Wooden front sun deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.14, 7.0), deckMat);
  deck.position.y = 0.7;

  // Vaulted woven bamboo Kettuvallam canopy roof
  const cabinRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(1.22, 1.22, 4.4, 12, 1, false, 0, Math.PI),
    weaveMat
  );
  cabinRoof.rotation.z = Math.PI / 2;
  cabinRoof.rotation.y = Math.PI / 2;
  cabinRoof.position.set(0, 1.08, -0.7);
  cabinRoof.castShadow = true;

  const cabinBase = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 4.2), trimMat);
  cabinBase.position.set(0, 1.06, -0.7);

  // Front bow rails + warm deck lantern
  [-0.95, 0.95].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.62, 6), trimMat);
    rail.position.set(rx, 1.05, 2.75);
    g.add(rail);
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), glowMat);
  lantern.position.set(0, 2.18, 1.55);

  g.add(hull, prow, stern, deck, cabinBase, cabinRoof, lantern);
  return g;
}

