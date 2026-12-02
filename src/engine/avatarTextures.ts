import * as THREE from 'three';
import type { AvatarConfig, CharacterGender } from '../game/types';

export interface OutfitTextureSet {
  pinkFloralDress: THREE.CanvasTexture;
  yellowFloralDress: THREE.CanvasTexture;
  partyDress: THREE.CanvasTexture;
  schoolShirtGirl: THREE.CanvasTexture;
  schoolShirtBoy: THREE.CanvasTexture;
  navyPleats: THREE.CanvasTexture;
  collegeHoodie: THREE.CanvasTexture;
  sportyTee: THREE.CanvasTexture;
  sportyTrackPants: THREE.CanvasTexture;
  tealDaisyShirt: THREE.CanvasTexture;
  olivePlaidShirt: THREE.CanvasTexture;
  kasavuCream: THREE.CanvasTexture;
  kasavuBorderSaree: THREE.CanvasTexture;
  cargoPocketShade: THREE.CanvasTexture;
  strawWeave: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function toTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

const faceCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates a transparent-background stylized Pixar-like face CanvasTexture
 * matching the reference sheet (expressive large eyes, glossy irises, arched brows,
 * rosy blush, subtle nose shadow, and warm smiling mouth).
 * Because the canvas background is transparent, the underlying skin mesh color
 * cleanly shifts across all light-to-dark skin tones without muting facial features.
 */
export function getFaceOverlayTexture(
  faceStyle: AvatarConfig['face'],
  eyeColor: string,
  gender: CharacterGender
): THREE.CanvasTexture {
  const key = `${faceStyle}|${eyeColor}|${gender}`;
  const existing = faceCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  const isFem = gender === 'female';
  const leftEyeX = 196;
  const rightEyeX = 316;
  const eyeY = 232;
  const eyeW = isFem ? 33 : 30;
  const eyeH = isFem ? 35 : 31;

  // Soft rosy cheek blush
  const drawBlush = (cx: number, cy: number) => {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    grad.addColorStop(0, isFem ? 'rgba(244, 114, 142, 0.34)' : 'rgba(234, 108, 108, 0.22)');
    grad.addColorStop(1, 'rgba(244, 114, 142, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(162, 286);
  drawBlush(350, 286);

  // Expressive Eyes
  const drawEye = (cx: number, cy: number, flip: number) => {
    ctx.save();

    // Sclera (bright white almond)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx, cy, eyeW, eyeH * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle upper sclera shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.10)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - eyeH * 0.25, eyeW * 0.94, eyeH * 0.48, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Iris
    const irisR = eyeW * 0.68;
    const irisGrad = ctx.createRadialGradient(cx, cy + 4, 2, cx, cy + 2, irisR);
    irisGrad.addColorStop(0, '#110907');
    irisGrad.addColorStop(0.45, eyeColor || '#3B1E14');
    irisGrad.addColorStop(0.88, '#2A140C');
    irisGrad.addColorStop(1, '#120805');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(cx, cy + 2, irisR, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#090707';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, irisR * 0.52, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dual glossy catchlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - irisR * 0.34, cy - irisR * 0.32, irisR * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + irisR * 0.28, cy + irisR * 0.28, irisR * 0.13, 0, Math.PI * 2);
    ctx.fill();

    // Upper Eyelash / Lid line
    ctx.strokeStyle = '#17110E';
    ctx.lineWidth = isFem ? 7.5 : 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - eyeW * 1.02, cy - 2);
    ctx.quadraticCurveTo(cx, cy - eyeH * 1.18, cx + eyeW * 1.02, cy - 2);
    ctx.stroke();

    // Winged outer lash flick for Girls
    if (isFem) {
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx + flip * eyeW * 0.94, cy - 4);
      ctx.lineTo(cx + flip * (eyeW * 1.18), cy - 13);
      ctx.stroke();
    }

    // Subtle lower lash hint
    ctx.strokeStyle = 'rgba(23, 17, 14, 0.35)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy + 2, eyeW * 0.92, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();

    ctx.restore();
  };

  drawEye(leftEyeX, eyeY, -1);
  drawEye(rightEyeX, eyeY, 1);

  // Eyebrows (thicker sculpted arches for boys, refined arches for girls)
  ctx.strokeStyle = '#1C1410';
  ctx.lineWidth = isFem ? 7.5 : 10.5;
  ctx.lineCap = 'round';
  const browTilt = faceStyle === 'bold' ? 6 : faceStyle === 'calm' ? -2 : 2;
  // Left brow
  ctx.beginPath();
  ctx.moveTo(leftEyeX - 30, eyeY - 40 + browTilt);
  ctx.quadraticCurveTo(leftEyeX, eyeY - 54, leftEyeX + 26, eyeY - 44 - browTilt * 0.5);
  ctx.stroke();
  // Right brow
  ctx.beginPath();
  ctx.moveTo(rightEyeX - 26, eyeY - 44 - browTilt * 0.5);
  ctx.quadraticCurveTo(rightEyeX, eyeY - 54, rightEyeX + 30, eyeY - 40 + browTilt);
  ctx.stroke();

  // Subtle nose bridge shadow highlight
  ctx.fillStyle = 'rgba(120, 65, 40, 0.16)';
  ctx.beginPath();
  ctx.ellipse(256, 286, 9, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive Smiling Mouth
  ctx.save();
  if (faceStyle === 'cheerful') {
    // Open warm smile with subtle teeth highlight
    ctx.fillStyle = '#9D174D';
    ctx.beginPath();
    ctx.moveTo(222, 330);
    ctx.quadraticCurveTo(256, 336, 290, 330);
    ctx.quadraticCurveTo(256, 362, 222, 330);
    ctx.fill();
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.moveTo(228, 332);
    ctx.quadraticCurveTo(256, 336, 284, 332);
    ctx.quadraticCurveTo(256, 346, 228, 332);
    ctx.fill();
    ctx.strokeStyle = isFem ? '#BE185D' : '#7C2D12';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(220, 329);
    ctx.quadraticCurveTo(256, 358, 292, 329);
    ctx.stroke();
  } else if (faceStyle === 'calm') {
    ctx.strokeStyle = isFem ? '#BE185D' : '#7C2D12';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(228, 336);
    ctx.quadraticCurveTo(256, 348, 284, 336);
    ctx.stroke();
  } else if (faceStyle === 'bold') {
    ctx.strokeStyle = isFem ? '#BE185D' : '#7C2D12';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(224, 338);
    ctx.quadraticCurveTo(258, 350, 290, 330);
    ctx.stroke();
  } else {
    // Warm gentle smile
    ctx.strokeStyle = isFem ? '#DB2777' : '#854D3D';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(224, 332);
    ctx.quadraticCurveTo(256, 354, 288, 332);
    ctx.stroke();
    if (isFem) {
      ctx.fillStyle = 'rgba(236, 72, 153, 0.35)';
      ctx.beginPath();
      ctx.ellipse(256, 344, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceCache.set(key, tex);
  return tex;
}

function drawBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  petalColor: string,
  centerColor: string,
  leafColor?: string
) {
  if (leafColor) {
    ctx.fillStyle = leafColor;
    ctx.beginPath();
    ctx.ellipse(cx + radius * 1.05, cy + radius * 0.4, radius * 0.55, radius * 0.25, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - radius * 1.0, cy - radius * 0.35, radius * 0.5, radius * 0.22, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = petalColor;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(
      cx + Math.cos(a) * radius * 0.55,
      cy + Math.sin(a) * radius * 0.55,
      radius * 0.42,
      radius * 0.28,
      a,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.26, 0, Math.PI * 2);
  ctx.fill();
}

let cachedOutfitTextures: OutfitTextureSet | null = null;

export function getOutfitTextures(): OutfitTextureSet {
  if (cachedOutfitTextures) return cachedOutfitTextures;

  // 1. Girl 1 — Pink Floral Puff-Sleeve Dress
  const [pfdC, pfd] = makeCanvas(256, 256);
  pfd.fillStyle = '#F472B6';
  pfd.fillRect(0, 0, 256, 256);
  for (let y = 20; y < 256; y += 44) {
    for (let x = 18; x < 256; x += 44) {
      const ox = (y % 88 === 20 ? 0 : 22) + x;
      drawBlossom(pfd, ox % 256, y, 13, '#FDF2F8', '#FDE047', '#FBCFE8');
    }
  }
  const pinkFloralDress = toTex(pfdC, 1, 1);

  // 2. Girl 4 / Tourist — Cream Yellow & Green Floral Sundress
  const [yfdC, yfd] = makeCanvas(256, 256);
  yfd.fillStyle = '#FFFBEB';
  yfd.fillRect(0, 0, 256, 256);
  for (let y = 22; y < 256; y += 46) {
    for (let x = 20; x < 256; x += 46) {
      const ox = (y % 92 === 22 ? 0 : 22) + x;
      drawBlossom(yfd, ox % 256, y, 13, '#FACC15', '#CA8A04', '#16A34A');
    }
  }
  const yellowFloralDress = toTex(yfdC, 1, 1);

  // 3. Girl 10 — Party Glamour Pink & Gold Dress
  const [pdC, pd] = makeCanvas(256, 256);
  const pdGrad = pd.createLinearGradient(0, 0, 0, 256);
  pdGrad.addColorStop(0, '#EC4899');
  pdGrad.addColorStop(0.7, '#BE185D');
  pdGrad.addColorStop(1, '#F59E0B');
  pd.fillStyle = pdGrad;
  pd.fillRect(0, 0, 256, 256);
  pd.fillStyle = '#FEF08A';
  for (let i = 0; i < 65; i++) {
    pd.beginPath();
    pd.arc((i * 47) % 256, (i * 73) % 210, 2.2, 0, Math.PI * 2);
    pd.fill();
  }
  pd.fillRect(0, 224, 256, 10);
  const partyDress = toTex(pdC, 1, 1);

  // 4. Girl 2 — Crisp White School Blouse
  const [ssgC, ssg] = makeCanvas(256, 256);
  ssg.fillStyle = '#F8FAFC';
  ssg.fillRect(0, 0, 256, 256);
  ssg.fillStyle = '#E2E8F0';
  ssg.fillRect(126, 0, 4, 256);
  const schoolShirtGirl = toTex(ssgC, 1, 1);

  // 5. Boy 2 — Crisp Pale-Lavender/White School Shirt with Emblem
  const [ssbC, ssb] = makeCanvas(256, 256);
  ssb.fillStyle = '#EEF2FF';
  ssb.fillRect(0, 0, 256, 256);
  ssb.fillStyle = '#CBD5E1';
  ssb.fillRect(126, 0, 4, 256);
  // Pocket + crest
  ssb.strokeStyle = '#94A3B8';
  ssb.lineWidth = 3;
  ssb.strokeRect(156, 86, 36, 42);
  ssb.fillStyle = '#1E3A8A';
  ssb.beginPath();
  ssb.arc(174, 106, 10, 0, Math.PI * 2);
  ssb.fill();
  ssb.fillStyle = '#FACC15';
  ssb.beginPath();
  ssb.arc(174, 106, 4, 0, Math.PI * 2);
  ssb.fill();
  const schoolShirtBoy = toTex(ssbC, 1, 1);

  // 6. Girl 2 — Royal Navy Pleated Skirt
  const [npC, np] = makeCanvas(256, 256);
  np.fillStyle = '#1D4ED8';
  np.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 24) {
    np.fillStyle = '#1E3A8A';
    np.fillRect(x, 0, 9, 256);
    np.fillStyle = '#2563EB';
    np.fillRect(x + 9, 0, 5, 256);
  }
  const navyPleats = toTex(npC, 2, 1);

  // 7. Girl 3 — Lavender Pullover Hoodie
  const [chC, ch] = makeCanvas(256, 256);
  ch.fillStyle = '#A78BFA';
  ch.fillRect(0, 0, 256, 256);
  ch.fillStyle = '#8B5CF6';
  ch.fillRect(68, 152, 120, 74); // kangaroo pocket
  ch.strokeStyle = '#7C3AED';
  ch.lineWidth = 3;
  ch.strokeRect(68, 152, 120, 74);
  ch.fillStyle = '#EDE9FE';
  ch.fillRect(114, 24, 5, 58);
  ch.fillRect(137, 24, 5, 58);
  const collegeHoodie = toTex(chC, 1, 1);

  // 8. Girl 9 — Sporty Hot-Pink & Black Color-Blocked Tee
  const [stC, st] = makeCanvas(256, 256);
  st.fillStyle = '#EC4899';
  st.fillRect(0, 0, 256, 256);
  st.fillStyle = '#111827';
  st.fillRect(0, 88, 256, 76); // bold black center band
  st.fillRect(0, 0, 256, 20); // black collar trim
  st.fillStyle = '#F9A8D4';
  st.fillRect(0, 86, 256, 4);
  st.fillRect(0, 164, 256, 4);
  const sportyTee = toTex(stC, 1, 1);

  // 9. Girl 9 — Black Track Pants with White Side Stripes
  const [stpC, stp] = makeCanvas(256, 256);
  stp.fillStyle = '#111827';
  stp.fillRect(0, 0, 256, 256);
  stp.fillStyle = '#F8FAFC';
  stp.fillRect(118, 0, 10, 256);
  stp.fillRect(132, 0, 6, 256);
  const sportyTrackPants = toTex(stpC, 1, 1);

  // 10. Boy 1 & Boy 3 — Teal White-Daisy Floral Shirt
  const [tdsC, tds] = makeCanvas(256, 256);
  tds.fillStyle = '#0E4E5A';
  tds.fillRect(0, 0, 256, 256);
  for (let y = 24; y < 256; y += 50) {
    for (let x = 22; x < 256; x += 50) {
      const ox = (y % 100 === 24 ? 0 : 25) + x;
      drawBlossom(tds, ox % 256, y, 16, '#FFFFFF', '#FACC15');
    }
  }
  const tealDaisyShirt = toTex(tdsC, 1, 1);

  // 11. Boy 4 — Olive-Green Plaid/Checkered Farmer Shirt
  const [opsC, ops] = makeCanvas(256, 256);
  ops.fillStyle = '#4D5D33';
  ops.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 32) {
    ops.fillStyle = 'rgba(24, 34, 16, 0.38)';
    ops.fillRect(i, 0, 10, 256);
    ops.fillRect(0, i, 256, 10);
    ops.fillStyle = 'rgba(229, 213, 168, 0.28)';
    ops.fillRect(i + 16, 0, 3, 256);
    ops.fillRect(0, i + 16, 256, 3);
  }
  const olivePlaidShirt = toTex(opsC, 1, 1);

  // 12. Cream & Gold Kasavu Cotton (Mundu / Set Mundu)
  const [kcC, kc] = makeCanvas(256, 256);
  kc.fillStyle = '#FAF5E8';
  kc.fillRect(0, 0, 256, 256);
  kc.fillStyle = 'rgba(217, 185, 130, 0.12)';
  for (let y = 0; y < 256; y += 8) kc.fillRect(0, y, 256, 2);
  const kasavuCream = toTex(kcC, 1, 1);

  // 13. Kasavu Border Saree Wrap
  const [kbsC, kbs] = makeCanvas(256, 256);
  kbs.fillStyle = '#FAF5E8';
  kbs.fillRect(0, 0, 256, 256);
  kbs.fillStyle = '#D97706';
  kbs.fillRect(0, 212, 256, 26);
  kbs.fillStyle = '#FDE047';
  kbs.fillRect(0, 216, 256, 8);
  kbs.fillRect(0, 232, 256, 3);
  const kasavuBorderSaree = toTex(kbsC, 1, 1);

  // 14. Cargo Pants subtle weave
  const [cpC, cp] = makeCanvas(128, 128);
  cp.fillStyle = '#FFFFFF';
  cp.fillRect(0, 0, 128, 128);
  cp.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 0; y < 128; y += 6) cp.fillRect(0, y, 128, 2);
  const cargoPocketShade = toTex(cpC, 2, 2);

  // 15. Woven Straw Hat & Straw Bag texture
  const [swC, sw] = makeCanvas(128, 128);
  sw.fillStyle = '#E6C280';
  sw.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    sw.fillStyle = y % 16 === 0 ? '#D4A85E' : '#EED19A';
    sw.fillRect(0, y, 128, 4);
  }
  const strawWeave = toTex(swC, 2, 2);

  cachedOutfitTextures = {
    pinkFloralDress,
    yellowFloralDress,
    partyDress,
    schoolShirtGirl,
    schoolShirtBoy,
    navyPleats,
    collegeHoodie,
    sportyTee,
    sportyTrackPants,
    tealDaisyShirt,
    olivePlaidShirt,
    kasavuCream,
    kasavuBorderSaree,
    cargoPocketShade,
    strawWeave,
    dispose: () => {
      pinkFloralDress.dispose();
      yellowFloralDress.dispose();
      partyDress.dispose();
      schoolShirtGirl.dispose();
      schoolShirtBoy.dispose();
      navyPleats.dispose();
      collegeHoodie.dispose();
      sportyTee.dispose();
      sportyTrackPants.dispose();
      tealDaisyShirt.dispose();
      olivePlaidShirt.dispose();
      kasavuCream.dispose();
      kasavuBorderSaree.dispose();
      cargoPocketShade.dispose();
      strawWeave.dispose();
      cachedOutfitTextures = null;
    },
  };

  return cachedOutfitTextures;
}
