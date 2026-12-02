import * as THREE from 'three';
import type { AnimalAnimState, AnimalSpecies } from '../game/types';

export interface AnimalRig {
  group: THREE.Group;
  species: AnimalSpecies;
  applyAnimation: (state: AnimalAnimState, elapsed: number, delta: number) => void;
  setHeartBurst: (active: boolean) => void;
  dispose: () => void;
}

const DEFAULT_COLORS: Record<AnimalSpecies, string> = {
  dog: '#F3EFE0',
  cat: '#EA580C',
  rabbit: '#E7E5E4',
  horse: '#7C3F1D',
  cow: '#D6B88D',
  goat: '#F5F5F4',
  bird: '#0EA5E9',
  deer: '#B45309',
  elephant: '#57534E',
  fish: '#06B6D4',
};

/**
 * Multi-part articulated 3D Animal Rig supporting all 10 Kerala animal species
 * with live idle, walk, run, and interact animations + optional heart reaction burst.
 */
export function createAnimalRig(
  speciesInput: string,
  colorOverride?: string,
  shadowTex?: THREE.Texture
): AnimalRig {
  const species: AnimalSpecies = (
    speciesInput in DEFAULT_COLORS ? speciesInput : 'dog'
  ) as AnimalSpecies;

  const group = new THREE.Group();
  const root = new THREE.Group();
  group.add(root);

  const primaryColor = colorOverride || DEFAULT_COLORS[species];
  const bodyMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.72, metalness: 0.04 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#FEFCE8', roughness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1C1917', roughness: 0.28, metalness: 0.1 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.22, metalness: 0.85 });
  const hornMat = new THREE.MeshStandardMaterial({ color: '#D6D3D1', roughness: 0.45, metalness: 0.12 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#38BDF8',
    roughness: 0.12,
    transparent: true,
    opacity: 0.62,
  });

  if (shadowTex && species !== 'bird') {
    const shScale = species === 'elephant' ? 2.6 : species === 'horse' || species === 'cow' ? 1.85 : 1.05;
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(shScale, shScale),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.4 })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    group.add(sh);
  }

  // Heart / joy burst indicator above animal when petted/fed/played with
  const heartGroup = new THREE.Group();
  heartGroup.visible = false;
  const heartMat = new THREE.MeshStandardMaterial({
    color: '#F43F5E',
    emissive: '#E11D48',
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const hLeft = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), heartMat);
  hLeft.position.set(-0.08, 0.06, 0);
  const hRight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), heartMat);
  hRight.position.set(0.08, 0.06, 0);
  const hTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 8), heartMat);
  hTip.rotation.x = Math.PI;
  hTip.position.set(0, -0.06, 0);
  heartGroup.add(hLeft, hRight, hTip);
  heartGroup.position.y = species === 'elephant' ? 3.05 : species === 'horse' ? 2.25 : 1.35;
  group.add(heartGroup);

  const legs: THREE.Group[] = [];
  let headPivot = new THREE.Group();
  let tailPivot = new THREE.Group();
  let wingL: THREE.Group | null = null;
  let wingR: THREE.Group | null = null;
  let wingTipL: THREE.Group | null = null;
  let wingTipR: THREE.Group | null = null;
  let trunkPivot: THREE.Group | null = null;
  let earL: THREE.Object3D | null = null;
  let earR: THREE.Object3D | null = null;
  let baseBodyY = 0;

  const addEyes = (parent: THREE.Object3D, x: number, y: number, z: number, r = 0.032) => {
    const eL = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), darkMat);
    eL.position.set(-x, y, z);
    const eR = eL.clone();
    eR.position.x = x;
    parent.add(eL, eR);
  };

  if (species === 'elephant') {
    baseBodyY = 1.45;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 2.25), bodyMat);
    body.position.y = baseBodyY;
    body.castShadow = true;
    root.add(body);

    headPivot.position.set(0, 1.95, 1.25);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), bodyMat);
    skull.castShadow = true;
    headPivot.add(skull);
    addEyes(headPivot, 0.34, 0.14, 0.52, 0.06);

    // Golden Kerala Nettipattam forehead ornament
    const netti = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.08), brassMat);
    netti.position.set(0, 0.16, 0.64);
    headPivot.add(netti);

    // Ivory Tusks
    [-0.24, 0.24].forEach((tx) => {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.52, 8), accentMat);
      tusk.position.set(tx, -0.25, 0.68);
      tusk.rotation.x = Math.PI * 0.42;
      headPivot.add(tusk);
    });

    trunkPivot = new THREE.Group();
    trunkPivot.position.set(0, -0.1, 0.62);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.09, 1.15, 10), bodyMat);
    trunk.position.set(0, -0.52, 0.12);
    trunk.rotation.x = -0.25;
    trunkPivot.add(trunk);
    headPivot.add(trunkPivot);

    const makeEar = (side: number) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.62), bodyMat);
      e.position.set(side * 0.7, 0.05, -0.1);
      return e;
    };
    earL = makeEar(-1);
    earR = makeEar(1);
    headPivot.add(earL, earR);
    root.add(headPivot);

    tailPivot.position.set(0, 1.6, -1.15);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.72, 6), bodyMat);
    tail.position.y = -0.34;
    tailPivot.add(tail);
    root.add(tailPivot);

    [[-0.5, 0.82], [0.5, 0.82], [-0.5, -0.82], [0.5, -0.82]].forEach(([lx, lz]) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.9, lz);
      const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.92, 10), bodyMat);
      legMesh.position.y = -0.45;
      legMesh.castShadow = true;
      lg.add(legMesh);
      root.add(lg);
      legs.push(lg);
    });
  } else if (species === 'bird') {
    baseBodyY = 0.92;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), bodyMat);
    torso.scale.set(0.86, 0.82, 1.55);
    torso.position.y = baseBodyY;
    torso.castShadow = true;
    root.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), accentMat);
    belly.scale.set(0.84, 0.78, 1.35);
    belly.position.set(0, baseBodyY - 0.06, 0.04);
    root.add(belly);

    headPivot.position.set(0, baseBodyY + 0.14, 0.28);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), bodyMat);
    head.scale.set(0.95, 0.95, 1.08);
    headPivot.add(head);
    addEyes(headPivot, 0.088, 0.03, 0.085, 0.024);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.25, 8), brassMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.015, 0.22);
    const casque = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.065, 0.14), brassMat);
    casque.position.set(0, 0.072, 0.14);
    headPivot.add(beak, casque);
    root.add(headPivot);

    // Swept multi-segment wings (inner shoulder + outer primary wingtip blade)
    wingL = new THREE.Group();
    wingL.position.set(-0.15, baseBodyY + 0.05, 0.03);
    const innerL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.042, 0.26), bodyMat);
    innerL.position.set(-0.18, 0, -0.02);
    innerL.rotation.y = 0.14;
    innerL.castShadow = true;
    wingTipL = new THREE.Group();
    wingTipL.position.set(-0.34, 0, -0.04);
    const outerL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.17), darkMat);
    outerL.position.set(-0.16, 0, -0.05);
    outerL.rotation.y = 0.34;
    outerL.castShadow = true;
    wingTipL.add(outerL);
    wingL.add(innerL, wingTipL);

    wingR = new THREE.Group();
    wingR.position.set(0.15, baseBodyY + 0.05, 0.03);
    const innerR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.042, 0.26), bodyMat);
    innerR.position.set(0.18, 0, -0.02);
    innerR.rotation.y = -0.14;
    innerR.castShadow = true;
    wingTipR = new THREE.Group();
    wingTipR.position.set(0.34, 0, -0.04);
    const outerR = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.17), darkMat);
    outerR.position.set(0.16, 0, -0.05);
    outerR.rotation.y = -0.34;
    outerR.castShadow = true;
    wingTipR.add(outerR);
    wingR.add(innerR, wingTipR);

    root.add(wingL, wingR);

    // Fanned tail feathers
    tailPivot.position.set(0, baseBodyY - 0.02, -0.32);
    [-0.24, 0, 0.24].forEach((ang) => {
      const feather = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.36), ang === 0 ? bodyMat : darkMat);
      feather.position.set(Math.sin(ang) * 0.08, 0, -0.17);
      feather.rotation.y = -ang;
      tailPivot.add(feather);
    });
    root.add(tailPivot);
  } else if (species === 'fish') {
    baseBodyY = 0.56;
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 22), waterMat);
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.05;
    root.add(ripple);

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), bodyMat);
    body.scale.set(0.62, 0.92, 1.55);
    body.position.y = baseBodyY;
    body.castShadow = true;
    root.add(body);

    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 4), accentMat);
    dorsal.position.set(0, baseBodyY + 0.24, -0.02);
    dorsal.rotation.x = -0.35;
    root.add(dorsal);

    headPivot.position.set(0, baseBodyY, 0.28);
    addEyes(headPivot, 0.14, 0.05, 0.06, 0.036);
    root.add(headPivot);

    wingL = new THREE.Group();
    wingL.position.set(-0.15, baseBodyY - 0.06, 0.08);
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.14), accentMat);
    finL.position.x = -0.1;
    wingL.add(finL);
    wingR = new THREE.Group();
    wingR.position.set(0.15, baseBodyY - 0.06, 0.08);
    const finR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.14), accentMat);
    finR.position.x = 0.1;
    wingR.add(finR);
    root.add(wingL, wingR);

    tailPivot.position.set(0, baseBodyY, -0.4);
    const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 4), brassMat);
    tailFin.rotation.x = Math.PI / 2;
    tailFin.position.z = -0.14;
    tailFin.scale.set(0.25, 1, 1);
    tailPivot.add(tailFin);
    root.add(tailPivot);
  } else {
    // Quadruped anatomy tuned per species (dog, cat, rabbit, horse, cow, goat, deer)
    const isLarge = species === 'horse' || species === 'cow';
    const isMed = species === 'deer' || species === 'goat';
    const s = isLarge ? 1.48 : isMed ? 1.12 : species === 'rabbit' ? 0.62 : 0.8;
    const legH = isLarge ? 0.68 : isMed ? 0.56 : species === 'rabbit' ? 0.22 : 0.36;
    baseBodyY = legH + 0.22 * s;

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.48 * s, 0.42 * s, (species === 'horse' ? 1.05 : 0.82) * s),
      bodyMat
    );
    torso.position.y = baseBodyY;
    torso.castShadow = true;
    root.add(torso);

    // Species torso accents (saddle, spotted coat, cow bell)
    if (species === 'horse') {
      const saddle = new THREE.Mesh(
        new THREE.BoxGeometry(0.52 * s, 0.08 * s, 0.42 * s),
        new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.5 })
      );
      saddle.position.set(0, baseBodyY + 0.22 * s, 0);
      root.add(saddle);
    } else if (species === 'cow' || species === 'goat') {
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 8, 8), brassMat);
      bell.position.set(0, baseBodyY - 0.14 * s, 0.44 * s);
      root.add(bell);
    } else if (species === 'deer') {
      [[-0.18, 0.1], [0.16, -0.15], [-0.14, -0.22]].forEach(([sx, sz]) => {
        const spot = new THREE.Mesh(new THREE.SphereGeometry(0.055 * s, 6, 6), accentMat);
        spot.position.set(sx * s, baseBodyY + 0.14 * s, sz * s);
        root.add(spot);
      });
    } else if (species === 'dog' || species === 'cat') {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.15 * s, 0.025 * s, 6, 12),
        new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.45 })
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, baseBodyY + 0.14 * s, 0.36 * s);
      root.add(collar);
    }

    // Neck & Head Pivot
    const hasLongNeck = species === 'horse' || species === 'deer';
    headPivot.position.set(0, baseBodyY + (hasLongNeck ? 0.38 : 0.2) * s, 0.38 * s);

    if (hasLongNeck) {
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.14 * s, 0.46 * s, 10), bodyMat);
      neck.position.set(0, -0.08 * s, -0.04 * s);
      neck.rotation.x = 0.38;
      headPivot.add(neck);
    }

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.21 * s, 14, 12), bodyMat);
    headMesh.position.set(0, hasLongNeck ? 0.18 * s : 0.08 * s, 0.06 * s);
    headMesh.castShadow = true;
    headPivot.add(headMesh);

    const snout = new THREE.Mesh(
      new THREE.BoxGeometry(0.16 * s, 0.13 * s, 0.22 * s),
      species === 'cow' ? accentMat : bodyMat
    );
    snout.position.set(0, (hasLongNeck ? 0.13 : 0.03) * s, 0.22 * s);
    headPivot.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042 * s, 8, 8), darkMat);
    nose.position.set(0, (hasLongNeck ? 0.15 : 0.05) * s, 0.33 * s);
    headPivot.add(nose);
    addEyes(headPivot, 0.11 * s, (hasLongNeck ? 0.22 : 0.12) * s, 0.2 * s, 0.032 * s);

    // Ears / Horns / Antlers / Mane
    if (species === 'rabbit') {
      earL = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.055 * s, 0.38 * s, 8), bodyMat);
      earL.position.set(-0.08 * s, 0.34 * s, 0.02 * s);
      earR = earL.clone();
      earR.position.x = 0.08 * s;
      headPivot.add(earL, earR);
    } else if (species === 'cow' || species === 'goat') {
      [-0.13, 0.13].forEach((hx, idx) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035 * s, 0.22 * s, 7), hornMat);
        horn.position.set(hx * s, 0.25 * s, 0.02 * s);
        horn.rotation.z = idx === 0 ? 0.45 : -0.45;
        horn.rotation.x = species === 'goat' ? -0.35 : 0.25;
        headPivot.add(horn);
      });
      if (species === 'goat') {
        const beard = new THREE.Mesh(new THREE.ConeGeometry(0.04 * s, 0.16 * s, 6), accentMat);
        beard.rotation.x = Math.PI;
        beard.position.set(0, -0.06 * s, 0.24 * s);
        headPivot.add(beard);
      }
    } else if (species === 'deer') {
      [-0.11, 0.11].forEach((ax, idx) => {
        const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * s, 0.025 * s, 0.32 * s, 6), hornMat);
        antler.position.set(ax * s, 0.42 * s, 0.02 * s);
        antler.rotation.z = idx === 0 ? 0.35 : -0.35;
        headPivot.add(antler);
      });
    } else if (species === 'horse') {
      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.42 * s, 0.16 * s), darkMat);
      mane.position.set(0, 0.04 * s, -0.14 * s);
      mane.rotation.x = 0.38;
      headPivot.add(mane);
    } else {
      // Dog / Cat ears
      earL = new THREE.Mesh(
        species === 'cat' ? new THREE.ConeGeometry(0.06 * s, 0.14 * s, 6) : new THREE.BoxGeometry(0.05 * s, 0.15 * s, 0.08 * s),
        bodyMat
      );
      earL.position.set(-0.14 * s, species === 'cat' ? 0.25 * s : 0.08 * s, 0.04 * s);
      earR = earL.clone();
      earR.position.x = 0.14 * s;
      headPivot.add(earL, earR);
    }
    root.add(headPivot);

    // Tail Pivot
    tailPivot.position.set(0, baseBodyY + 0.12 * s, -0.4 * s);
    const tailLen = species === 'horse' ? 0.56 * s : species === 'rabbit' ? 0.12 * s : 0.34 * s;
    const tailGeo =
      species === 'rabbit'
        ? new THREE.SphereGeometry(0.08 * s, 8, 8)
        : new THREE.CylinderGeometry(0.03 * s, 0.045 * s, tailLen, 6);
    const tailMesh = new THREE.Mesh(tailGeo, species === 'horse' ? darkMat : bodyMat);
    if (species !== 'rabbit') {
      tailMesh.position.set(0, 0.08 * s, -tailLen * 0.45);
      tailMesh.rotation.x = -0.95;
    }
    tailPivot.add(tailMesh);
    root.add(tailPivot);

    // 4 Articulated Legs
    const legOffsets = [
      [-0.16 * s, 0.26 * s],
      [0.16 * s, 0.26 * s],
      [-0.16 * s, -0.26 * s],
      [0.16 * s, -0.26 * s],
    ];
    legOffsets.forEach(([lx, lz]) => {
      const lg = new THREE.Group();
      lg.position.set(lx, legH, lz);
      const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.042 * s, legH, 8), bodyMat);
      lMesh.position.y = -legH / 2;
      lMesh.castShadow = true;
      lg.add(lMesh);
      root.add(lg);
      legs.push(lg);
    });
  }

  function applyAnimation(state: AnimalAnimState, elapsed: number, delta: number) {
    const k = 1 - Math.exp(-12 * delta);
    let targetRootY = 0;
    let targetRootRotX = 0;
    let targetHeadX = 0;
    let targetHeadY = 0;
    let targetTailZ = 0;
    let targetTailY = 0;
    let targetWingZ = 0;
    let targetWingTipZ = 0;
    let targetTailX = 0;

    if (species === 'bird') {
      // Every state for birds is active aerial flight (hover, soar/glide, fast swoop, joyful flutter)
      if (state === 'idle') {
        targetRootY = 0.14 + Math.sin(elapsed * 3.1) * 0.14;
        targetRootRotX = -0.08 + Math.sin(elapsed * 2.2) * 0.05;
        targetHeadX = 0.04 + Math.sin(elapsed * 1.8) * 0.08;
        targetHeadY = Math.sin(elapsed * 1.1) * 0.22;
        targetTailX = 0.22 + Math.sin(elapsed * 3.1) * 0.08;
        targetWingZ = 0.08 + Math.sin(elapsed * 7.8) * 0.56;
        targetWingTipZ = Math.sin(elapsed * 7.8 - 0.65) * 0.38;
      } else if (state === 'walk') {
        // Alternate smooth soaring glides and rhythmic wingbeats
        const glideCycle = Math.sin(elapsed * 0.9);
        const flapAmp = glideCycle > 0.45 ? 0.14 : 0.68;
        targetRootY = Math.sin(elapsed * 2.4) * 0.16;
        targetRootRotX = 0.14 + Math.sin(elapsed * 1.8) * 0.05;
        targetHeadX = -0.06;
        targetHeadY = Math.sin(elapsed * 0.9) * 0.12;
        targetTailX = 0.06 + Math.sin(elapsed * 2.4) * 0.08;
        targetWingZ = 0.12 + Math.sin(elapsed * 9.8) * flapAmp;
        targetWingTipZ = Math.sin(elapsed * 9.8 - 0.65) * (flapAmp * 0.68);
      } else if (state === 'run') {
        targetRootY = Math.sin(elapsed * 4.5) * 0.18;
        targetRootRotX = 0.24 + Math.sin(elapsed * 14.5) * 0.06;
        targetHeadX = -0.14;
        targetTailX = -0.04;
        targetWingZ = 0.08 + Math.sin(elapsed * 14.5) * 0.88;
        targetWingTipZ = Math.sin(elapsed * 14.5 - 0.7) * 0.55;
      } else {
        const b = Math.abs(Math.sin(elapsed * 8.5));
        targetRootY = 0.22 + b * 0.26;
        targetRootRotX = -0.14 + Math.sin(elapsed * 6) * 0.12;
        targetHeadX = -0.12;
        targetHeadY = Math.sin(elapsed * 5.2) * 0.28;
        targetTailX = 0.28 + Math.sin(elapsed * 9) * 0.14;
        targetTailZ = Math.sin(elapsed * 8) * 0.22;
        targetWingZ = 0.1 + Math.sin(elapsed * 16.5) * 0.95;
        targetWingTipZ = Math.sin(elapsed * 16.5 - 0.6) * 0.58;
      }
    } else if (state === 'idle') {
      targetRootY = species === 'fish' ? Math.sin(elapsed * 2.5) * 0.08 : Math.sin(elapsed * 2.2) * 0.015;
      targetHeadX = Math.sin(elapsed * 1.4) * 0.08;
      targetHeadY = Math.sin(elapsed * 0.9) * 0.14;
      targetTailY = Math.sin(elapsed * 4.5) * 0.25;
      targetWingZ = Math.sin(elapsed * 5.2) * 0.28;
    } else if (state === 'walk') {
      const freq = species === 'elephant' ? 5.2 : 7.8;
      const s = Math.sin(elapsed * freq);
      targetRootY = species === 'rabbit' ? Math.abs(s) * 0.18 : Math.abs(s) * 0.04;
      targetHeadX = s * 0.07;
      targetTailY = Math.sin(elapsed * 6) * 0.35;
      targetWingZ = Math.sin(elapsed * 10) * 0.55;
      legs.forEach((lg, idx) => {
        const phase = idx === 0 || idx === 3 ? s : -s;
        lg.rotation.x += (phase * 0.52 - lg.rotation.x) * k;
      });
    } else if (state === 'run') {
      const freq = species === 'elephant' ? 8.2 : 13.5;
      const s = Math.sin(elapsed * freq);
      targetRootY = species === 'rabbit' || species === 'deer' ? Math.abs(s) * 0.28 : Math.abs(s) * 0.09;
      targetRootRotX = Math.cos(elapsed * freq) * 0.08;
      targetHeadX = -0.08 + s * 0.1;
      targetTailY = Math.sin(elapsed * 10) * 0.45;
      targetWingZ = Math.sin(elapsed * 16) * 0.8;
      legs.forEach((lg, idx) => {
        const phase = idx < 2 ? s : -s;
        lg.rotation.x += (phase * 0.85 - lg.rotation.x) * k;
      });
    } else {
      // 'interact' — joyful bounce / wag / trunk trumpet / celebration
      const b = Math.abs(Math.sin(elapsed * 9));
      targetRootY = b * (species === 'elephant' ? 0.14 : 0.32);
      targetHeadX = -0.22 + Math.sin(elapsed * 8) * 0.16;
      targetHeadY = Math.sin(elapsed * 5) * 0.25;
      targetTailY = Math.sin(elapsed * 14) * 0.7;
      targetTailZ = Math.sin(elapsed * 10) * 0.25;
      targetWingZ = Math.sin(elapsed * 18) * 0.95;
      legs.forEach((lg, idx) => {
        const tgt = idx < 2 ? -b * 0.45 : b * 0.15;
        lg.rotation.x += (tgt - lg.rotation.x) * k;
      });
    }

    if (state === 'idle') {
      legs.forEach((lg) => {
        lg.rotation.x += (0 - lg.rotation.x) * k;
      });
    }

    root.position.y += (targetRootY - root.position.y) * k;
    root.rotation.x += (targetRootRotX - root.rotation.x) * k;
    headPivot.rotation.x += (targetHeadX - headPivot.rotation.x) * k;
    headPivot.rotation.y += (targetHeadY - headPivot.rotation.y) * k;
    tailPivot.rotation.x += (targetTailX - tailPivot.rotation.x) * k;
    tailPivot.rotation.y += (targetTailY - tailPivot.rotation.y) * k;
    tailPivot.rotation.z += (targetTailZ - tailPivot.rotation.z) * k;

    if (wingL && wingR) {
      wingL.rotation.z += (targetWingZ - wingL.rotation.z) * k;
      wingR.rotation.z += (-targetWingZ - wingR.rotation.z) * k;
    }
    if (wingTipL && wingTipR) {
      wingTipL.rotation.z += (targetWingTipZ - wingTipL.rotation.z) * k;
      wingTipR.rotation.z += (-targetWingTipZ - wingTipR.rotation.z) * k;
    }
    if (trunkPivot) {
      const trunkTarget = state === 'interact' ? -0.95 + Math.sin(elapsed * 7) * 0.25 : Math.sin(elapsed * 2.5) * 0.15;
      trunkPivot.rotation.x += (trunkTarget - trunkPivot.rotation.x) * k;
    }
    if (earL && earR && species === 'elephant') {
      const flap = state === 'interact' ? 0.45 : 0.12;
      earL.rotation.y = Math.sin(elapsed * 3.5) * flap;
      earR.rotation.y = -Math.sin(elapsed * 3.5) * flap;
    }
    if (heartGroup.visible) {
      heartGroup.position.y =
        (species === 'elephant' ? 3.05 : species === 'horse' ? 2.25 : 1.35) + Math.sin(elapsed * 6) * 0.12;
      heartGroup.rotation.y = elapsed * 2.5;
    }
  }

  return {
    group,
    species,
    applyAnimation,
    setHeartBurst: (active: boolean) => {
      heartGroup.visible = active;
    },
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    },
  };
}
