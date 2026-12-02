import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarConfig, CharacterStylePreset } from '../game/types';
import { createAvatarRig } from './models';

export interface AvatarSnapshotPair {
  front: string;
  back: string;
}

const snapshotCache = new Map<string, AvatarSnapshotPair>();

function getPresetCacheKey(presetId: string, avatar: AvatarConfig): string {
  return `${presetId}:${avatar.skinTone}:${avatar.hairStyle}:${avatar.hairColor}:${avatar.shirt}:${avatar.trousers}:${avatar.hat || 'none'}:${avatar.glasses || 'none'}:${avatar.bag || 'none'}:${avatar.accessory || 'none'}`;
}

export function getCachedCharacterSnapshot(preset: CharacterStylePreset): AvatarSnapshotPair | undefined {
  return snapshotCache.get(getPresetCacheKey(preset.id, preset.avatar));
}

/**
 * Renders crisp Front & Back 3D snapshots for all character presets using ONE
 * temporary offscreen WebGLRenderer so we never exhaust browser WebGL contexts.
 */
export async function renderCharacterShowroomSnapshots(
  presets: CharacterStylePreset[],
  onProgress?: (presetId: string, pair: AvatarSnapshotPair) => void
): Promise<Record<string, AvatarSnapshotPair>> {
  const result: Record<string, AvatarSnapshotPair> = {};
  const missing: CharacterStylePreset[] = [];

  for (const preset of presets) {
    const cached = getCachedCharacterSnapshot(preset);
    if (cached) {
      result[preset.id] = cached;
    } else {
      missing.push(preset);
    }
  }

  if (missing.length === 0) {
    return result;
  }

  const width = 220;
  const height = 340;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
  camera.position.set(0, 1.04, 3.85);
  camera.lookAt(0, 0.98, 0);

  scene.add(new THREE.HemisphereLight('#FFFBEB', '#1E293B', 0.95));
  const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.65);
  keyLight.position.set(2.4, 4.2, 3.8);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#E0F2FE', 0.65);
  fillLight.position.set(-2.6, 2.2, 2.5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#FDE68A', 0.45);
  rimLight.position.set(0, 3.0, -3.5);
  scene.add(rimLight);

  try {
    for (let i = 0; i < missing.length; i++) {
      const preset = missing[i];
      const rig = createAvatarRig(preset.avatar);
      scene.add(rig.group);

      // Neutral poised pose so full outfit, bag, hair, and shoes read cleanly
      rig.applyAnimation('idle', 0.25, 0.25);

      // Front render
      rig.group.rotation.y = 0;
      renderer.render(scene, camera);
      const front = renderer.domElement.toDataURL('image/png');

      // Back render
      rig.group.rotation.y = Math.PI;
      renderer.render(scene, camera);
      const back = renderer.domElement.toDataURL('image/png');

      scene.remove(rig.group);
      rig.dispose();

      const pair: AvatarSnapshotPair = { front, back };
      snapshotCache.set(getPresetCacheKey(preset.id, preset.avatar), pair);
      result[preset.id] = pair;
      onProgress?.(preset.id, pair);

      // Yield briefly every 4 renders to keep UI responsive
      if ((i + 1) % 4 === 0 && i + 1 < missing.length) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
    }
  } finally {
    envRT.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return result;
}
