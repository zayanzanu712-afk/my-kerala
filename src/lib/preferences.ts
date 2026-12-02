export type ThemeMode = 'dark' | 'light';
export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface UserPreferences {
  theme: ThemeMode;
  graphicsQuality: GraphicsQuality;
  cameraMotion: boolean;
}

const PREFS_STORAGE_KEY = 'littleKeralaPreferences_v1';

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  graphicsQuality: 'high',
  cameraMotion: true,
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      graphicsQuality:
        parsed.graphicsQuality === 'low' || parsed.graphicsQuality === 'medium'
          ? parsed.graphicsQuality
          : 'high',
      cameraMotion: typeof parsed.cameraMotion === 'boolean' ? parsed.cameraMotion : true,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePreferences(next: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}
