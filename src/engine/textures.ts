import * as THREE from 'three';

export interface ProceduralTextures {
  grass: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  laterite: THREE.CanvasTexture;
  terracotta: THREE.CanvasTexture;
  poolTile: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  pookalam: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1. Tropical Grass
  const [gCanvas, gCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#3B7A3E';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    gCtx.fillStyle = i % 3 === 0 ? '#4A8E4B' : i % 3 === 1 ? '#2E6932' : '#5EA055';
    gCtx.fillRect(x, y, 2, 5);
  }
  const grass = finalizeTex(gCanvas, aniso, 24, 24);

  // 2. Coastal Sand
  const [sCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#E5D1A4';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    sCtx.fillStyle = i % 2 === 0 ? '#D8BF8D' : '#EFE0BA';
    sCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sand = finalizeTex(sCanvas, aniso, 16, 16);

  // 3. Paved Kerala Road
  const [rCanvas, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#36383A';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    rCtx.fillStyle = i % 2 === 0 ? '#2D2F31' : '#444649';
    rCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  rCtx.fillStyle = '#F5F5F4';
  rCtx.fillRect(8, 0, 8, 256);
  rCtx.fillRect(240, 0, 8, 256);
  rCtx.fillStyle = '#FBBF24';
  for (let y = 12; y < 256; y += 48) {
    rCtx.fillRect(124, y, 8, 28);
  }
  const road = finalizeTex(rCanvas, aniso, 1, 20);

  // 4. Laterite Stone Wall
  const [lCanvas, lCtx] = makeCanvas(256, 256);
  lCtx.fillStyle = '#9A442C';
  lCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      lCtx.fillStyle = (row + col) % 2 === 0 ? '#A64D34' : '#8A3B25';
      lCtx.fillRect(x + 2, y + 2, 60, 28);
    }
  }
  const laterite = finalizeTex(lCanvas, aniso, 2, 2);

  // 5. Terracotta Mangalore Tiles
  const [tCanvas, tCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#B44323';
  tCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    tCtx.fillStyle = '#8F3116';
    tCtx.fillRect(0, y, 256, 3);
    for (let x = 0; x < 256; x += 32) {
      tCtx.fillStyle = '#C95432';
      tCtx.fillRect(x + 4, y + 4, 24, 16);
    }
  }
  const terracotta = finalizeTex(tCanvas, aniso, 3, 3);

  // 6. Swimming Pool Mosaic Tile
  const [pCanvas, pCtx] = makeCanvas(256, 256);
  pCtx.fillStyle = '#0EA5E9';
  pCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      pCtx.fillStyle = (x + y) % 32 === 0 ? '#38BDF8' : '#0284C7';
      pCtx.fillRect(x + 1, y + 1, 14, 14);
    }
  }
  const poolTile = finalizeTex(pCanvas, aniso, 4, 4);

  // 7. Teak Wood Plank
  const [wCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#6B4226';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wCtx.fillStyle = y % 64 === 0 ? '#784B2C' : '#5D381F';
    wCtx.fillRect(0, y + 1, 256, 30);
  }
  const wood = finalizeTex(wCanvas, aniso, 2, 2);

  // 8. Onam Pookalam Floral Carpet
  const [pkCanvas, pkCtx] = makeCanvas(256, 256);
  pkCtx.clearRect(0, 0, 256, 256);
  const cx = 128;
  const cy = 128;
  const rings = [
    { r: 120, c: '#15803D' },
    { r: 102, c: '#FACC15' },
    { r: 84, c: '#EA580C' },
    { r: 64, c: '#DC2626' },
    { r: 44, c: '#FEFCE8' },
    { r: 24, c: '#A855F7' },
    { r: 12, c: '#F59E0B' },
  ];
  rings.forEach((ring, idx) => {
    pkCtx.beginPath();
    pkCtx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    pkCtx.fillStyle = ring.c;
    pkCtx.fill();
    // Petal spokes
    pkCtx.strokeStyle = idx % 2 === 0 ? '#FEF08A' : '#FFFFFF';
    pkCtx.lineWidth = 2;
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      pkCtx.beginPath();
      pkCtx.moveTo(cx + Math.cos(ang) * (ring.r - 12), cy + Math.sin(ang) * (ring.r - 12));
      pkCtx.lineTo(cx + Math.cos(ang) * ring.r, cy + Math.sin(ang) * ring.r);
      pkCtx.stroke();
    }
  });
  const pookalam = finalizeTex(pkCanvas, aniso, 1, 1);

  // 9. Radial Contact Shadow
  const [cCanvas, cCtx] = makeCanvas(128, 128);
  const grad = cCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(cCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    grass,
    sand,
    road,
    laterite,
    terracotta,
    poolTile,
    wood,
    pookalam,
    contactShadow,
    dispose: () => {
      grass.dispose();
      sand.dispose();
      road.dispose();
      laterite.dispose();
      terracotta.dispose();
      poolTile.dispose();
      wood.dispose();
      pookalam.dispose();
      contactShadow.dispose();
    },
  };
}
