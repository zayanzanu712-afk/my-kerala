import React, { useEffect, useRef, useState } from 'react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  signOut,
  updateProfile,
} from '../lib/firebase';
import type { User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { VeyloLandingScene } from '../engine/VeyloLandingScene';
import { WorldMapModal } from './WorldMapModal';
import { audioEngine, type RadioTrackInfo } from '../lib/audio';
import {
  applyThemeToDocument,
  loadPreferences,
  savePreferences,
  type GraphicsQuality,
  type ThemeMode,
} from '../lib/preferences';
import type { MapLocation } from '../game/types';
import { KERALA_DISTRICTS } from '../game/worldData';
import {
  CheckCircle2,
  Mail,
  KeyRound,
  UserPlus,
  LogIn,
  Sparkles,
  ExternalLink,
  Play,
  Radio,
  SkipForward,
  Volume2,
  VolumeX,
  X,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  MapPin,
  Settings,
  Navigation,
  Sun,
  Moon,
  Monitor,
  Video,
  Globe,
  MoreVertical,
  ChevronRight,
} from 'lucide-react';

type HomeLanguage = 'ml' | 'en' | 'hi' | 'ta' | 'ar';

const HOME_COPY: Record<
  HomeLanguage,
  {
    subtitle: string;
    playNow: string;
    playingNow: string;
    privacy: string;
    terms: string;
    about: string;
    contact: string;
    radioOn: string;
    radioOff: string;
  }
> = {
  ml: {
    subtitle: 'നമ്മുടെ കേരളം',
    playNow: 'Play Now',
    playingNow: 'People Playing Now',
    privacy: 'Privacy Policy',
    terms: 'Terms',
    about: 'About',
    contact: 'Contact',
    radioOn: 'Radio on',
    radioOff: 'Radio off',
  },
  en: {
    subtitle: 'നമ്മുടെ കേരളം · Our Beautiful World',
    playNow: 'Play Now',
    playingNow: 'People Playing Now',
    privacy: 'Privacy Policy',
    terms: 'Terms',
    about: 'About',
    contact: 'Contact',
    radioOn: 'Radio on',
    radioOff: 'Radio off',
  },
  hi: {
    subtitle: 'हमारा केरल · നമ്മുടെ കേരളം',
    playNow: 'अभी खेलें',
    playingNow: 'खिलाड़ी अभी ऑनलाइन हैं',
    privacy: 'गोपनीयता नीति',
    terms: 'शर्तें',
    about: 'परिचय',
    contact: 'संपर्क',
    radioOn: 'रेडियो चालू',
    radioOff: 'रेडियो बंद',
  },
  ta: {
    subtitle: 'நமது கேரளம் · നമ്മുടെ കേരളം',
    playNow: 'இப்போது விளையாடு',
    playingNow: 'வீரர்கள் ஆன்லைனில் உள்ளனர்',
    privacy: 'தனியுரிமைக் கொள்கை',
    terms: 'விதிகள்',
    about: 'பற்றி',
    contact: 'தொடர்பு',
    radioOn: 'ரேடியோ ஆன்',
    radioOff: 'ரேடியோ ஆஃப்',
  },
  ar: {
    subtitle: 'كيرالا الجميلة · നമ്മുടെ കേരളം',
    playNow: 'العب الآن',
    playingNow: 'لاعب متصل الآن',
    privacy: 'سياسة الخصوصية',
    terms: 'الشروط',
    about: 'حول',
    contact: 'تواصل',
    radioOn: 'الراديو يعمل',
    radioOff: 'الراديو متوقف',
  },
};

interface AuthGateProps {
  currentUser: User | null;
  pendingLocation: MapLocation | null;
  onSelectPendingLocation: (loc: MapLocation | null) => void;
  onVerifiedUser: (user: User) => void;
}

const EMAIL_LINK_STORAGE_KEY = 'littleKeralaEmailForSignIn';

function formatAuthError(err: unknown): { message: string; needsEmailProviderSetup: boolean } {
  const raw = err instanceof Error ? err.message : 'Authentication failed.';
  const code = (err as { code?: string })?.code || '';

  if (code === 'auth/operation-not-allowed' || raw.includes('operation-not-allowed')) {
    return {
      message:
        'Email Sign-In is not enabled yet in Firebase Authentication for this project. You can sign in right now with Google above, or enable Email/Password below.',
      needsEmailProviderSetup: true,
    };
  }
  if (code === 'auth/popup-blocked' || raw.includes('popup-blocked')) {
    return {
      message: 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
      needsEmailProviderSetup: false,
    };
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      message: 'Google sign-in popup was closed before completing. Click "Continue with Google" to try again.',
      needsEmailProviderSetup: false,
    };
  }
  if (code === 'auth/unauthorized-domain' || raw.includes('unauthorized-domain')) {
    return {
      message: `Domain "${window.location.hostname}" must be added under Firebase Console → Authentication → Settings → Authorized domains.`,
      needsEmailProviderSetup: false,
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return {
      message: 'Invalid email or password. Please check your credentials or use Reset Password.',
      needsEmailProviderSetup: false,
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      message: 'An account with this email already exists. Switch to Login or continue with Google.',
      needsEmailProviderSetup: false,
    };
  }
  if (code === 'auth/weak-password') {
    return {
      message: 'Password must be at least 6 characters long.',
      needsEmailProviderSetup: false,
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      message: 'Too many attempts. Please wait a moment before trying again.',
      needsEmailProviderSetup: false,
    };
  }
  return { message: raw, needsEmailProviderSetup: false };
}

export const AuthGate: React.FC<AuthGateProps> = ({
  currentUser,
  pendingLocation,
  onSelectPendingLocation,
  onVerifiedUser,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<VeyloLandingScene | null>(null);

  const [sceneReady, setSceneReady] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showEmailOptions, setShowEmailOptions] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | 'about' | 'contact' | null>(null);
  const [lang, setLang] = useState<HomeLanguage>('ml');
  const [langCardOpen, setLangCardOpen] = useState(true);
  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Real multiplayer live player count from /api/world/stats
  const [onlineCount, setOnlineCount] = useState<number | null>(null);

  // Vintage Radio & Audio state (never starts audio until user interacts)
  const [radioState, setRadioState] = useState<RadioTrackInfo>(() => audioEngine.getRadioState());
  const [radioHovered, setRadioHovered] = useState(false);
  const [muted, setMuted] = useState(() => audioEngine.isMuted());
  const [volume, setVolume] = useState(() => audioEngine.getVolume());

  // Persistent Visual, Graphics & Camera Preferences
  const [prefs, setPrefs] = useState(() => {
    const loaded = loadPreferences();
    applyThemeToDocument(loaded.theme);
    return loaded;
  });

  // Auth form state
  const [mode, setMode] = useState<'login' | 'signup' | 'link' | 'reset'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsEmailSetup, setNeedsEmailSetup] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingLinkConfirmEmail, setPendingLinkConfirmEmail] = useState(false);

  const updatePreferences = (
    patch: Partial<{ theme: ThemeMode; graphicsQuality: GraphicsQuality; cameraMotion: boolean }>
  ) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      if (patch.theme) applyThemeToDocument(patch.theme);
      if (patch.graphicsQuality) sceneRef.current?.setGraphicsQuality(patch.graphicsQuality);
      if (typeof patch.cameraMotion === 'boolean') {
        sceneRef.current?.setCameraMotionEnabled(patch.cameraMotion);
      }
      return next;
    });
  };

  // Mount real-time animated 3D Kerala Landing Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initialPrefs = loadPreferences();
    const landingScene = new VeyloLandingScene(container, {
      onReady: () => setSceneReady(true),
      onRadioClick: () => {
        audioEngine.toggleRadio();
      },
      onRadioHoverChange: (hovering) => {
        setRadioHovered(hovering);
      },
    });
    landingScene.setGraphicsQuality(initialPrefs.graphicsQuality);
    landingScene.setCameraMotionEnabled(initialPrefs.cameraMotion);
    sceneRef.current = landingScene;

    return () => {
      landingScene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Shift 3D camera framing gently when Login panel is opened
  useEffect(() => {
    sceneRef.current?.setMode(panelOpen ? 'login' : 'welcome');
  }, [panelOpen]);

  // Open auth panel automatically if user is mid-verification or returning from email link
  useEffect(() => {
    if ((currentUser && !currentUser.emailVerified) || pendingLinkConfirmEmail) {
      setPanelOpen(true);
    }
  }, [currentUser, pendingLinkConfirmEmail]);

  // Subscribe to Vintage Radio audio state and sync 3D radio glow/notes
  useEffect(() => {
    return audioEngine.subscribeRadio((info) => {
      setRadioState(info);
      sceneRef.current?.setRadioPlaying(info.playing);
    });
  }, []);

  // Poll real live multiplayer player count from backend
  useEffect(() => {
    let active = true;
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/world/stats');
        if (!res.ok) return;
        const data = (await res.json()) as { onlineCount?: number };
        if (active && typeof data.onlineCount === 'number') {
          setOnlineCount(data.onlineCount);
        }
      } catch {
        // Ignore transient poll errors
      }
    };
    void fetchStats();
    const timer = window.setInterval(() => {
      void fetchStats();
    }, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Complete passwordless email sign-in link if returning from inbox
  useEffect(() => {
    if (!isSignInWithEmailLink(auth, window.location.href)) return;
    const savedEmail = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
    if (!savedEmail) {
      setPendingLinkConfirmEmail(true);
      setNotice('Please confirm your email address to complete your sign-in link.');
      return;
    }
    setLoading(true);
    signInWithEmailLink(auth, savedEmail, window.location.href)
      .then((cred) => {
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
        window.history.replaceState({}, document.title, window.location.pathname);
        if (cred.user.emailVerified) {
          onVerifiedUser(cred.user);
        }
      })
      .catch((err: unknown) => {
        const parsed = formatAuthError(err);
        setError(parsed.message);
        setNeedsEmailSetup(parsed.needsEmailProviderSetup);
      })
      .finally(() => setLoading(false));
  }, [onVerifiedUser]);

  const handlePlayNow = () => {
    audioEngine.unlock();
    audioEngine.playChime();
    setPanelOpen(true);
  };

  const handleGoogleSignIn = async () => {
    audioEngine.unlock();
    setError(null);
    setNotice(null);
    setNeedsEmailSetup(false);
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.emailVerified) {
        onVerifiedUser(cred.user);
      } else {
        await sendEmailVerification(cred.user);
        setNotice('Please verify your email address before entering MY KERALA.');
      }
    } catch (err: unknown) {
      const parsed = formatAuthError(err);
      setError(parsed.message);
      setNeedsEmailSetup(parsed.needsEmailProviderSetup);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteEmailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cred = await signInWithEmailLink(auth, email.trim(), window.location.href);
      window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
      window.history.replaceState({}, document.title, window.location.pathname);
      setPendingLinkConfirmEmail(false);
      if (cred.user.emailVerified) {
        onVerifiedUser(cred.user);
      }
    } catch (err: unknown) {
      const parsed = formatAuthError(err);
      setError(parsed.message);
      setNeedsEmailSetup(parsed.needsEmailProviderSetup);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setNeedsEmailSetup(false);
    setLoading(true);
    const cleanEmail = email.trim();
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice(`Password reset link sent to ${cleanEmail}. Check your inbox.`);
        setMode('login');
      } else if (mode === 'link') {
        await sendSignInLinkToEmail(auth, cleanEmail, {
          url: window.location.origin + window.location.pathname,
          handleCodeInApp: true,
        });
        window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
        setNotice(`One-click sign-in link sent to ${cleanEmail}. Open your inbox and click the link!`);
      } else if (mode === 'signup') {
        const cleanName = username.trim();
        if (cleanName.length < 2 || cleanName.length > 24) {
          throw new Error('Username must be 2 to 24 characters.');
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: cleanName });
        await sendEmailVerification(cred.user);
        setNotice('Verification email sent! Please check your inbox and verify before entering.');
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        if (cred.user.emailVerified) {
          onVerifiedUser(cred.user);
        }
      }
    } catch (err: unknown) {
      const parsed = formatAuthError(err);
      setError(parsed.message);
      setNeedsEmailSetup(parsed.needsEmailProviderSetup);
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      await sendEmailVerification(currentUser);
      setNotice('Verification link re-sent to ' + (currentUser.email || 'your email') + '.');
    } catch (err: unknown) {
      setError(formatAuthError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      await currentUser.reload();
      if (auth.currentUser?.emailVerified) {
        onVerifiedUser(auth.currentUser);
      } else {
        setError('Email is not verified yet. Please click the verification link in your inbox.');
      }
    } catch (err: unknown) {
      setError(formatAuthError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

  const t = HOME_COPY[lang];
  const playerCountText =
    onlineCount === null ? `... ${t.playingNow}` : `${onlineCount} ${t.playingNow}`;

  return (
    <div className="relative w-screen h-dvh overflow-hidden bg-[#0E2821] text-white select-none">
      {/* Instant Clean Reference Kerala Landscape until WebGL scene is ready */}
      {!sceneReady && (
        <img
          src="/assets/aistudio/kerala_clean_bg.jpg"
          alt="MY KERALA Village Landscape"
          className="pointer-events-none fixed inset-0 w-full h-full object-cover z-0 select-none"
        />
      )}

      {/* Real-Time Multi-Layer Animated 3D Kerala Parallax World (sharp, blur-free) */}
      <div
        ref={mountRef}
        className={`fixed inset-0 w-full h-full z-0 transition-opacity duration-300 ${
          sceneReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Top-Right Language Selector + Quick Map & Settings Controls */}
      {!panelOpen && !mapOpen && (
        <div className="fixed top-3 right-3 sm:top-4 sm:right-4 z-20 flex items-start gap-2.5">
          {/* Quick Map & Settings Buttons */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playChime();
                setMapOpen(true);
              }}
              className="w-10 h-10 rounded-full bg-stone-950/90 hover:bg-stone-950 border border-white/30 shadow-lg flex items-center justify-center transition-all duration-150 hover:-translate-y-0.5 hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              title="Open Kerala Map"
              aria-label="Open Kerala Map"
            >
              <MapPin className="w-4 h-4 text-rose-400 fill-rose-500/90" />
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                setSettingsOpen(true);
              }}
              className="w-10 h-10 rounded-full bg-stone-950/90 hover:bg-stone-950 border border-white/30 shadow-lg flex items-center justify-center transition-all duration-150 hover:-translate-y-0.5 hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              title="Open Settings"
              aria-label="Open Settings"
            >
              <Settings className="w-4 h-4 text-stone-100" />
            </button>
          </div>

          {/* Crisp Solid Language Selector (zero blur/frosted glass) */}
          {langCardOpen ? (
            <div className="w-[248px] sm:w-[272px] bg-white text-stone-900 rounded-xl shadow-[0_14px_34px_rgba(0,0,0,0.28)] border border-stone-200 overflow-hidden transition-all duration-200 origin-top-right">
              <div className="flex items-center justify-between px-3 pt-2.5 border-b border-stone-200">
                <div className="flex items-center gap-4 text-xs sm:text-[13px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setLang('ml')}
                    className={`pb-2 border-b-2 transition-colors cursor-pointer ${
                      lang === 'ml'
                        ? 'border-amber-500 text-stone-950 font-bold'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    Malayalam
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`pb-2 border-b-2 transition-colors cursor-pointer ${
                      lang === 'en'
                        ? 'border-amber-500 text-stone-950 font-bold'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    English
                  </button>
                </div>
                <div className="flex items-center gap-0.5 pb-1.5 text-stone-600">
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    className="p-1 rounded-md hover:bg-stone-100 transition-colors cursor-pointer"
                    aria-label="More options"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLangCardOpen(false);
                      setLangPickerOpen(false);
                      setMoreMenuOpen(false);
                    }}
                    className="p-1 rounded-md hover:bg-stone-100 transition-colors cursor-pointer"
                    aria-label="Collapse language menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {moreMenuOpen && (
                <div className="px-3 py-2 bg-stone-50 border-b border-stone-200 flex items-center gap-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setMapOpen(true);
                    }}
                    className="px-2.5 py-1 rounded-md bg-white border border-stone-200 hover:border-amber-400 cursor-pointer"
                  >
                    Kerala Map
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setSettingsOpen(true);
                    }}
                    className="px-2.5 py-1 rounded-md bg-white border border-stone-200 hover:border-amber-400 cursor-pointer"
                  >
                    Audio & Graphics
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setLangPickerOpen((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-left text-xs font-medium text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <span>Choose Language to Translate to</span>
                <ChevronRight
                  className={`w-4 h-4 text-stone-500 transition-transform duration-200 ${
                    langPickerOpen ? 'rotate-90' : ''
                  }`}
                />
              </button>

              <div
                className={`overflow-hidden transition-all duration-200 bg-stone-50 ${
                  langPickerOpen ? 'max-h-40 border-t border-stone-200' : 'max-h-0'
                }`}
              >
                <div className="p-2 grid grid-cols-3 gap-1 text-[11px] font-semibold">
                  {(
                    [
                      ['ml', 'മലയാളം'],
                      ['en', 'English'],
                      ['hi', 'हिन्दी'],
                      ['ta', 'தமிழ்'],
                      ['ar', 'العربية'],
                    ] as Array<[HomeLanguage, string]>
                  ).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setLang(code);
                        setLangPickerOpen(false);
                      }}
                      className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                        lang === code
                          ? 'bg-amber-400 text-stone-950 font-bold'
                          : 'bg-white text-stone-700 hover:bg-amber-50 border border-stone-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'ml' ? 'en' : 'ml'))}
                className="w-full px-3.5 py-2 border-t border-stone-200 flex items-center justify-between text-left text-xs font-medium text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <span>Google Translate</span>
                <ChevronRight className="w-4 h-4 text-stone-500" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLangCardOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-stone-900 text-xs font-bold shadow-lg border border-stone-200 hover:scale-105 active:scale-95 transition-all duration-150 cursor-pointer"
            >
              <Globe className="w-4 h-4 text-amber-600" />
              <span>{lang === 'ml' ? 'Malayalam' : lang.toUpperCase()}</span>
            </button>
          )}
        </div>
      )}

      {/* Upper-Left MY KERALA Hero Title, Subtitle, Golden Glowing Play Now & Pulsing Online Indicator */}
      {!panelOpen && !mapOpen && (
        <main className="pointer-events-none fixed inset-0 z-10 flex items-start justify-start px-5 pt-[15vh] sm:pt-[17vh] md:pl-[5vw] md:pt-[17vh]">
          <div className="pointer-events-auto flex flex-col items-start max-w-2xl">
            {/* Crisp Clean White Title "MY KERALA" with zero blur behind it */}
            <h1
              className="font-['Outfit',sans-serif] font-extrabold text-[clamp(2.65rem,5.8vw,4.75rem)] leading-[1.06] tracking-tight text-white select-none"
              style={{
                textShadow: '0 2px 3px rgba(0,0,0,0.45)',
              }}
            >
              MY KERALA
            </h1>

            {/* Subtitle */}
            <p
              className="mt-1 sm:mt-1.5 font-['Noto_Sans_Malayalam',sans-serif] font-bold text-[clamp(1.05rem,2.1vw,1.65rem)] text-white tracking-wide select-none"
              style={{
                textShadow: '0 2px 3px rgba(0,0,0,0.48)',
              }}
            >
              {t.subtitle}
            </p>

            {/* Crisp Golden Rectangular Play Now Button (zero outer blur/haze) */}
            <button
              type="button"
              onClick={handlePlayNow}
              className="group relative overflow-hidden mt-4 sm:mt-5 inline-flex items-center justify-center gap-3 px-7 sm:px-9 py-2.5 sm:py-3 rounded-lg bg-gradient-to-b from-[#FFE66D] via-[#FBBF24] to-[#E5920A] text-[#1C1206] font-['Outfit',sans-serif] text-xl sm:text-2xl font-extrabold tracking-tight border border-[#FEF3C7]/90 border-b-[3px] border-b-[#B45309] shadow-[0_4px_10px_rgba(0,0,0,0.28)] hover:-translate-y-0.5 hover:scale-[1.03] hover:brightness-105 active:translate-y-0.5 active:scale-[0.98] transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-1.5 top-0.5 h-1/3 rounded-sm bg-gradient-to-b from-white/55 to-transparent"
              />
              <span className="relative">
                {pendingLocation ? `Go to ${pendingLocation.name}` : t.playNow}
              </span>
              <Play className="relative w-4 h-4 sm:w-5 sm:h-5 fill-[#1C1206] text-[#1C1206] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>

            {/* Online Players Indicator with Soft Green Pulse */}
            <div className="mt-3 inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-stone-950/88 border border-white/20 shadow-lg text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
              <span className="online-dot-pulse w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" />
              <span className="tabular-nums">{playerCountText}</span>
            </div>

            {/* Optional Selected Map Destination Chip */}
            {pendingLocation && (
              <div className="mt-2.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-950/92 border border-amber-300/50 text-xs font-bold text-amber-200 shadow-xl whitespace-nowrap">
                <Navigation className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Destination Ready: {pendingLocation.name}</span>
                <button
                  type="button"
                  onClick={() => onSelectPendingLocation(null)}
                  className="ml-1 text-stone-300 hover:text-white cursor-pointer"
                  aria-label="Clear selected destination"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </main>
      )}

      {/* Hover hint when user points at the vintage radio on the wooden table */}
      {radioHovered && !panelOpen && !mapOpen && (
        <div className="pointer-events-none fixed bottom-14 right-4 z-20 px-3 py-1.5 rounded-xl bg-stone-950/88 border border-amber-300/40 text-xs font-semibold text-amber-200 shadow-lg">
          Click Radio to {radioState.playing ? 'Pause' : 'Play'} Music
        </div>
      )}

      {/* Login Panel Overlay (Opens over live animated 3D Kerala scene) */}
      {panelOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-stone-950/35">
          <div className="w-full max-w-md bg-[#FAF8F2]/96 dark:bg-stone-950/94 text-stone-900 dark:text-white border border-stone-300 dark:border-amber-200/20 rounded-2xl p-6 sm:p-7 shadow-[0_24px_80px_rgba(0,0,0,0.65)] max-h-[90vh] overflow-y-auto">
            {pendingLinkConfirmEmail ? (
              <form onSubmit={handleCompleteEmailLink} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-lg">
                    <Mail className="w-5 h-5" />
                    <span>Confirm Your Email</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPanelOpen(false)}
                    className="p-1.5 rounded-lg text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-sm text-stone-600 dark:text-stone-300">
                  Enter the email address where you received your MY KERALA sign-in link.
                </p>
                {error && (
                  <div className="p-3 text-xs bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-400/30 rounded-xl">
                    {error}
                  </div>
                )}
                {notice && (
                  <div className="p-3 text-xs bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-400/30 rounded-xl">
                    {notice}
                  </div>
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-white/10 border border-stone-300 dark:border-white/20 text-stone-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 bg-gradient-to-b from-amber-300 to-amber-500 text-stone-950 text-sm font-bold rounded-xl hover:brightness-105 transition-all cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Complete Sign-In'}
                </button>
              </form>
            ) : currentUser && !currentUser.emailVerified ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-lg">
                    <Mail className="w-5 h-5" />
                    <span>Verify Your Email</span>
                  </div>
                </div>
                <p className="text-sm text-stone-600 dark:text-stone-300">
                  A verification email was sent to{' '}
                  <span className="font-semibold text-stone-900 dark:text-white">{currentUser.email}</span>. Verify
                  your inbox to continue into MY KERALA.
                </p>
                {error && (
                  <div className="p-3 text-xs bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-400/30 rounded-xl">
                    {error}
                  </div>
                )}
                {notice && (
                  <div className="p-3 text-xs bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-400/30 rounded-xl">
                    {notice}
                  </div>
                )}
                <div className="flex flex-col gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleCheckVerified}
                    disabled={loading}
                    className="w-full py-3 px-4 bg-gradient-to-b from-amber-300 to-amber-500 text-stone-950 text-sm font-bold rounded-xl hover:brightness-105 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    I Have Verified — Continue
                  </button>
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-stone-200 dark:bg-white/10 text-stone-900 dark:text-white text-sm font-medium rounded-xl hover:bg-stone-300 dark:hover:bg-white/20 transition-colors cursor-pointer"
                  >
                    Resend Verification Email
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut(auth)}
                    className="w-full py-2 text-xs text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                  >
                    Sign Out & Use Another Account
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Panel Header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <button
                      type="button"
                      onClick={() => setPanelOpen(false)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-200/85 hover:text-amber-900 dark:hover:text-amber-200 mb-2 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to Village View
                    </button>
                    <h2 className="font-['Outfit',sans-serif] text-2xl font-extrabold tracking-tight text-stone-900 dark:text-white">
                      Welcome to <span className="text-amber-600 dark:text-amber-300">MY KERALA</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 mt-1">
                      Sign in to choose your username, pick your 3D character, select a district, and enter the live world.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPanelOpen(false)}
                    className="p-1.5 rounded-lg text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                    aria-label="Close Login Panel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {error && (
                  <div className="p-3 text-xs bg-red-50 dark:bg-red-950/85 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-400/35 rounded-xl space-y-2">
                    <div>{error}</div>
                    {needsEmailSetup && (
                      <div className="pt-2 border-t border-red-200 dark:border-red-400/25 text-[11px] space-y-1">
                        <div className="font-semibold">To enable Email Sign-In in Firebase Console:</div>
                        <ol className="list-decimal list-inside space-y-0.5">
                          <li>
                            Open Sign-in providers for <span className="font-mono">{firebaseConfig.projectId}</span>
                          </li>
                          <li>
                            Enable <strong>Email/Password</strong> and save
                          </li>
                        </ol>
                        <a
                          href={firebaseProvidersUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline text-amber-700 dark:text-amber-300 pt-0.5"
                        >
                          Open Firebase Sign-In Providers <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {notice && (
                  <div className="p-3 text-xs bg-emerald-50 dark:bg-emerald-950/85 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-400/35 rounded-xl">
                    {notice}
                  </div>
                )}

                {/* Primary Google Sign-In Button */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="w-full py-3.5 px-4 bg-white text-stone-900 text-sm font-bold rounded-xl border border-stone-200 hover:bg-amber-50 hover:border-amber-300 transition-all flex items-center justify-center gap-3 shadow-lg disabled:opacity-60 cursor-pointer"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28V6.61H1.28A12 12 0 0 0 0 12c0 1.93.46 3.76 1.28 5.39l4.01-3.11Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77Z"
                      />
                    </svg>
                    <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
                  </button>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 text-center">
                    Fast, secure sign-in — next you&apos;ll choose a username and customize your 3D character
                  </p>
                </div>

                {/* Collapsible Secondary Email Options */}
                <div className="border-t border-stone-200 dark:border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowEmailOptions((v) => !v)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white py-1 cursor-pointer"
                  >
                    <span>Other sign-in options (Email & Password)</span>
                    {showEmailOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                  {showEmailOptions && (
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-4 gap-1 p-1 bg-stone-200/80 dark:bg-white/10 rounded-xl">
                        {(['login', 'signup', 'link', 'reset'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setMode(m);
                              setError(null);
                              setNotice(null);
                              setNeedsEmailSetup(false);
                            }}
                            className={`py-1.5 text-[11px] font-semibold rounded-lg transition-colors capitalize cursor-pointer ${
                              mode === m
                                ? 'bg-amber-400 text-stone-950'
                                : 'text-stone-700 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white'
                            }`}
                          >
                            {m === 'link' ? 'Link' : m}
                          </button>
                        ))}
                      </div>

                      <form onSubmit={handleEmailSubmit} className="space-y-2.5">
                        {mode === 'signup' && (
                          <input
                            type="text"
                            required
                            minLength={2}
                            maxLength={24}
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="Choose a username (2–24 chars)"
                            className="w-full px-3 py-2 text-xs bg-white dark:bg-white/10 border border-stone-300 dark:border-white/15 text-stone-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                        )}
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Email address"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-white/10 border border-stone-300 dark:border-white/15 text-stone-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                        />
                        {(mode === 'login' || mode === 'signup') && (
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password (min 6 characters)"
                            className="w-full px-3 py-2 text-xs bg-white dark:bg-white/10 border border-stone-300 dark:border-white/15 text-stone-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                        )}
                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                        >
                          {mode === 'login' && <LogIn className="w-3.5 h-3.5" />}
                          {mode === 'signup' && <UserPlus className="w-3.5 h-3.5" />}
                          {mode === 'link' && <Sparkles className="w-3.5 h-3.5" />}
                          {mode === 'reset' && <KeyRound className="w-3.5 h-3.5" />}
                          <span>
                            {loading
                              ? 'Please wait...'
                              : mode === 'login'
                              ? 'Login with Email'
                              : mode === 'signup'
                              ? 'Create Account'
                              : mode === 'link'
                              ? 'Send Sign-In Link'
                              : 'Send Reset Email'}
                          </span>
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom-Left Footer: Privacy Policy | Terms | About | Contact */}
      <footer className="pointer-events-none fixed bottom-3 left-4 sm:left-6 z-20 flex flex-wrap items-center gap-2 text-xs font-medium text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
        <button
          type="button"
          onClick={() => setLegalModal('privacy')}
          className="pointer-events-auto hover:text-amber-300 transition-colors cursor-pointer"
        >
          {t.privacy}
        </button>
        <span className="text-white/60">|</span>
        <button
          type="button"
          onClick={() => setLegalModal('terms')}
          className="pointer-events-auto hover:text-amber-300 transition-colors cursor-pointer"
        >
          {t.terms}
        </button>
        <span className="text-white/60">|</span>
        <button
          type="button"
          onClick={() => setLegalModal('about')}
          className="pointer-events-auto hover:text-amber-300 transition-colors cursor-pointer"
        >
          {t.about}
        </button>
        <span className="text-white/60">|</span>
        <button
          type="button"
          onClick={() => setLegalModal('contact')}
          className="pointer-events-auto hover:text-amber-300 transition-colors cursor-pointer"
        >
          {t.contact}
        </button>
      </footer>

      {/* Bottom-Right Radio Widget Matching Reference Image */}
      <div className="group fixed bottom-2.5 right-3 sm:right-4 z-20 flex items-center gap-1.5 bg-stone-950/90 border border-white/20 rounded-full px-3 py-1.5 shadow-xl transition-all duration-150 hover:bg-stone-950">
        <button
          type="button"
          onClick={() => audioEngine.toggleRadio()}
          className="flex items-center gap-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap transition-transform duration-150 active:scale-95"
          title="Toggle Radio Music"
          aria-label={radioState.playing ? 'Turn Radio Off' : 'Turn Radio On'}
        >
          <Radio className={`w-4 h-4 ${radioState.playing ? 'text-amber-300' : 'text-stone-300'}`} />
          <span>{radioState.playing ? t.radioOn : t.radioOff}</span>
          {radioState.playing && !muted ? (
            <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
              <span className="w-0.5 h-2 bg-emerald-400 rounded-full animate-bounce" style={{ animationDuration: '0.55s' }} />
              <span
                className="w-0.5 h-3 bg-emerald-300 rounded-full animate-bounce"
                style={{ animationDuration: '0.42s', animationDelay: '0.1s' }}
              />
              <span
                className="w-0.5 h-1.5 bg-emerald-400 rounded-full animate-bounce"
                style={{ animationDuration: '0.52s', animationDelay: '0.2s' }}
              />
            </span>
          ) : null}
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              radioState.playing && !muted ? 'online-dot-pulse bg-emerald-400' : 'bg-stone-500'
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => audioEngine.nextRadioTrack()}
          className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-amber-200 transition-all duration-150 active:scale-90 cursor-pointer"
          title="Next Station"
          aria-label="Next Station"
        >
          <SkipForward className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={() => {
            audioEngine.unlock();
            const next = !muted;
            audioEngine.setMuted(next);
            setMuted(next);
          }}
          className={`p-1 rounded-full transition-all duration-150 active:scale-90 cursor-pointer ${
            muted ? 'bg-rose-500/85 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title={muted ? 'Unmute Sound' : 'Mute Sound'}
          aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
        >
          {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
        </button>
      </div>

      {/* Privacy Policy / Terms / About / Contact Modal */}
      {legalModal && (
        <div className="fixed inset-0 z-40 bg-stone-950/70 flex items-center justify-center p-4">
          <div className="bg-[#FAF8F2] text-stone-900 dark:bg-stone-950 dark:text-stone-100 border border-stone-300 dark:border-white/15 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-amber-700 dark:text-amber-300">
                {legalModal === 'privacy'
                  ? 'MY KERALA — Privacy Policy'
                  : legalModal === 'terms'
                  ? 'MY KERALA — Terms of Play'
                  : legalModal === 'about'
                  ? 'About MY KERALA'
                  : 'Contact MY KERALA'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-stone-700 dark:text-stone-300 space-y-2.5 leading-relaxed">
              {legalModal === 'privacy' ? (
                <>
                  <p>
                    MY KERALA stores only your verified account ID, chosen display name, avatar customization,
                    adopted pets, and in-world progress in Firebase Firestore.
                  </p>
                  <p>
                    You control location sharing, direct messages, and social interaction requests directly from your
                    in-game Settings & Safety menu at any time.
                  </p>
                </>
              ) : legalModal === 'terms' ? (
                <>
                  <p>
                    Welcome to MY KERALA. Be kind and respectful to fellow explorers across all 14 districts.
                    Consent-based emotes, safe chat filtering, and player blocking/reporting keep the village
                    welcoming for everyone.
                  </p>
                  <p>
                    Virtual coins, diamonds, clothing items, homes, vehicles, and pets earned in-world have no monetary value outside
                    MY KERALA.
                  </p>
                </>
              ) : legalModal === 'about' ? (
                <>
                  <p>
                    MY KERALA is a living multiplayer 3D virtual world spanning all 14
                    districts of Kerala — from Kovalam and Alappuzha backwaters to Munnar misty peaks and Wayanad
                    forests.
                  </p>
                  <p>
                    Explore landmarks, drive vehicles, visit tea stalls & parks, build 5-star homes, customize your character, and meet
                    friends across God&apos;s Own Country.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Have feedback, district landmark suggestions, or community questions? Reach our village team
                    directly through your in-game player feedback card or email{' '}
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      hello@mykerala.world
                    </span>
                    .
                  </p>
                </>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-2 rounded-xl bg-amber-400 text-stone-950 text-xs font-bold hover:bg-amber-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Homepage Map Modal (All 14 Districts + Real Kerala Places) */}
      {mapOpen && (
        <WorldMapModal
          currentDistrict={KERALA_DISTRICTS[7]}
          playerPos={{ x: -22, z: 8 }}
          friendsSharingLocation={[]}
          onlinePlayers={[]}
          discoveredDistricts={['ernakulam']}
          onTravelToLocation={(loc) => {
            onSelectPendingLocation(loc);
            setMapOpen(false);
            setPanelOpen(true);
          }}
          onFastTravelDistrict={(d) => {
            onSelectPendingLocation({
              id: `district_${d.id}`,
              name: d.name,
              districtId: d.id,
              category: 'town',
              description: d.tagline,
              highlights: d.landmarks,
              lat: 9.97,
              lng: 76.28,
              x: d.x,
              z: d.z,
              mapX: 50,
              mapY: 50,
              accentColor: d.accentColor,
              previewGradient: 'from-emerald-700 to-teal-900',
              activityLabel: 'District Travel',
            });
            setMapOpen(false);
            setPanelOpen(true);
          }}
          onJoinFriend={() => {}}
          onOpenSettings={() => {
            setMapOpen(false);
            setSettingsOpen(true);
          }}
          onClose={() => setMapOpen(false)}
        />
      )}

      {/* Homepage Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-40 bg-stone-950/70 flex items-center justify-center p-4">
          <div className="bg-[#FAF8F2] text-stone-900 dark:bg-stone-950 dark:text-stone-100 border border-stone-300 dark:border-white/15 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-lg">
                <Settings className="w-5 h-5" />
                <span>Homepage & Audio Settings</span>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close Settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Music & Sound */}
              <div className="p-4 rounded-xl bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {muted ? (
                      <VolumeX className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    )}
                    <span>Music & Ambient Nature</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.unlock();
                      const next = !muted;
                      audioEngine.setMuted(next);
                      setMuted(next);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      muted
                        ? 'bg-rose-600 text-white'
                        : 'bg-emerald-700 text-white dark:bg-emerald-600'
                    }`}
                  >
                    {muted ? 'Muted' : 'Sound On'}
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-stone-600 dark:text-stone-400 mb-1">
                    <span>Master Volume</span>
                    <span className="tabular-nums font-semibold">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      audioEngine.unlock();
                      audioEngine.setVolume(v);
                      setVolume(v);
                      if (v > 0 && muted) {
                        audioEngine.setMuted(false);
                        setMuted(false);
                      }
                    }}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="text-xs">
                    <div className="font-semibold">Village Radio</div>
                    <div className="text-stone-500 dark:text-stone-400">{radioState.trackName}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => audioEngine.toggleRadio()}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        radioState.playing
                          ? 'bg-amber-400 text-stone-950'
                          : 'bg-stone-200 dark:bg-white/10 text-stone-800 dark:text-white'
                      }`}
                    >
                      {radioState.playing ? 'Pause' : 'Play'}
                    </button>
                    <button
                      type="button"
                      onClick={() => audioEngine.nextRadioTrack()}
                      className="px-2.5 py-1.5 rounded-lg bg-stone-200 dark:bg-white/10 hover:bg-stone-300 dark:hover:bg-white/20 text-xs font-semibold cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>

              {/* Theme Mode */}
              <div className="p-4 rounded-xl bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {prefs.theme === 'dark' ? (
                    <Moon className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Sun className="w-4 h-4 text-amber-600" />
                  )}
                  <div>
                    <div className="text-sm font-semibold">Theme Mode</div>
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      {prefs.theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-white/10">
                  {(['light', 'dark'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => updatePreferences({ theme: t })}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        prefs.theme === t
                          ? 'bg-amber-400 text-stone-950 shadow-sm'
                          : 'text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Graphics Quality */}
              <div className="p-4 rounded-xl bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Monitor className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>3D Graphics Quality</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['low', 'medium', 'high'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => updatePreferences({ graphicsQuality: q })}
                      className={`py-2 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        prefs.graphicsQuality === q
                          ? 'bg-amber-400 text-stone-950'
                          : 'bg-stone-100 dark:bg-white/10 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-white/20'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera Motion */}
              <div className="p-4 rounded-xl bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Video className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <div>
                    <div className="text-sm font-semibold">Cinematic Camera Motion</div>
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      Gentle parallax & scenic drift
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updatePreferences({ cameraMotion: !prefs.cameraMotion })}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    prefs.cameraMotion
                      ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                      : 'bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  {prefs.cameraMotion ? 'Enabled' : 'Static'}
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="px-5 py-2 rounded-xl bg-amber-400 text-stone-950 text-xs font-bold hover:bg-amber-300 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
