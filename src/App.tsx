import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SPECIES_BY_ID, TOTAL_SPECIES, type SpeciesId } from './data/species';
import { ZONES, clamp, depthAt, formatDepth } from './data/zones';
import { Engine, type EngineCallbacks, type MilestoneName, type ResonanceInfo } from './engine/Engine';
import DepthRail from './components/DepthRail';
import FieldGuide from './components/FieldGuide';
import HelpPanel from './components/HelpPanel';
import PhotoOverlay from './components/PhotoOverlay';
import SettingsPanel from './components/SettingsPanel';
import {
  BottomBar,
  Epigraph,
  HeroOverlay,
  ToastStack,
  TopBar,
  type AppMode,
  type EpigraphItem,
  type Hint,
  type ToastItem,
} from './components/Hud';

type PanelName = 'guide' | 'help' | 'settings' | null;

interface SavedJourney {
  known: SpeciesId[];
}

interface SavedSettings {
  reducedMotion?: boolean;
}

const JOURNEY_KEY = 'lumen.journey.v1';
const SETTINGS_KEY = 'lumen.settings.v1';
const VALID_IDS = new Set<string>(Object.keys(SPECIES_BY_ID));
const WHALE_KNOWN_NEEDED = 5;

function loadJourney(): SavedJourney {
  try {
    const raw = window.localStorage.getItem(JOURNEY_KEY);
    if (!raw) return { known: [] };
    const parsed = JSON.parse(raw) as { known?: unknown };
    if (!Array.isArray(parsed.known)) return { known: [] };
    const known = parsed.known.filter((v): v is SpeciesId => typeof v === 'string' && VALID_IDS.has(v));
    return { known: Array.from(new Set(known)) };
  } catch {
    return { known: [] };
  }
}

function saveJourney(known: SpeciesId[]): void {
  try {
    window.localStorage.setItem(JOURNEY_KEY, JSON.stringify({ known, savedAt: Date.now() }));
  } catch {
    // Storage may be unavailable in private contexts; the expedition still works in memory.
  }
}

function loadSettings(): SavedSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedSettings;
    return typeof parsed.reducedMotion === 'boolean' ? { reducedMotion: parsed.reducedMotion } : {};
  } catch {
    return {};
  }
}

function saveSettings(settings: SavedSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function rgbString(rgb: [number, number, number]): string {
  return rgb.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(', ');
}

export default function App() {
  const initialRef = useRef<{ known: SpeciesId[]; reducedMotion: boolean; saved: SavedSettings } | null>(null);
  if (!initialRef.current) {
    const saved = loadSettings();
    initialRef.current = {
      known: loadJourney().known,
      reducedMotion: typeof saved.reducedMotion === 'boolean' ? saved.reducedMotion : prefersReducedMotion(),
      saved,
    };
  }
  const initialKnown = initialRef.current.known;

  // --- state ---------------------------------------------------------------
  const [mode, setMode] = useState<AppMode>('arrival');
  const [heroMounted, setHeroMounted] = useState(true);
  const [depthT, setDepthT] = useState(2);
  const [discovered, setDiscovered] = useState<Set<SpeciesId>>(() => new Set(initialKnown));
  const [panel, setPanel] = useState<PanelName>(null);
  const [guideSelected, setGuideSelected] = useState<SpeciesId | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(initialRef.current.reducedMotion);
  const [milestones, setMilestones] = useState<Record<'move' | 'light' | 'sonar' | 'dive', boolean>>({
    move: false,
    light: false,
    sonar: false,
    dive: false,
  });
  const [guideOpened, setGuideOpened] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [epigraph, setEpigraph] = useState<EpigraphItem | null>(null);
  const [whaleActive, setWhaleActive] = useState(false);
  const [resonanceCount, setResonanceCount] = useState(0);
  const [photoGrid, setPhotoGrid] = useState(true);
  const [photoSaved, setPhotoSaved] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [completionToastSeen, setCompletionToastSeen] = useState(false);
  const [ready, setReady] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [touchUi, setTouchUi] = useState<boolean>(() => {
    try {
      return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches);
    } catch {
      return false;
    }
  });

  // --- refs ----------------------------------------------------------------
  const glRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const cbRef = useRef<EngineCallbacks | null>(null);
  const modeRef = useRef<AppMode>(mode);
  const depthRef = useRef(depthT);
  const soundRef = useRef(soundOn);
  const activePanelRef = useRef<PanelName>(panel);
  const discoveredRef = useRef(discovered);
  const heroLeaveTimer = useRef<number | null>(null);
  const celebrateTimer = useRef<number | null>(null);
  const toastIdRef = useRef(1);
  const toastTimers = useRef(new Map<number, number[]>());
  const epigraphIdRef = useRef(1);
  const epigraphTimers = useRef<number[]>([]);
  const resonanceTimer = useRef<number | null>(null);
  const photoSavedTimer = useRef<number | null>(null);
  const completionTimer = useRef<number | null>(null);
  const soundReqRef = useRef(0);
  const captureInFlight = useRef(false);
  const prevKnownCount = useRef(discovered.size);
  const completionToastShown = useRef(false);
  const [keyboardUi, setKeyboardUi] = useState(false);
  const uiRef = useRef<Record<string, unknown>>({});
  const apiRef = useRef<Record<string, unknown>>({});

  modeRef.current = mode;
  depthRef.current = depthT;
  soundRef.current = soundOn;
  activePanelRef.current = panel;
  discoveredRef.current = discovered;

  const depth = depthAt(depthT);
  const zoneIndex = Math.max(0, Math.min(ZONES.length - 1, Math.round(clamp(depthT, 0, ZONES.length - 1))));
  const zone = ZONES[zoneIndex];

  // --- toasts --------------------------------------------------------------
  const removeToastNow = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timers = toastTimers.current.get(id);
    if (timers) {
      timers.forEach((t) => window.clearTimeout(t));
      toastTimers.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: number) => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      const timers = toastTimers.current.get(id) ?? [];
      timers.push(window.setTimeout(() => removeToastNow(id), 420));
      toastTimers.current.set(id, timers);
    },
    [removeToastNow],
  );

  const addToast = useCallback(
    (payload: Omit<ToastItem, 'id' | 'leaving'> & { ttl?: number }): number => {
      const id = toastIdRef.current++;
      const { ttl, ...rest } = payload;
      const item: ToastItem = { id, ...rest };
      setToasts((prev) => [...prev.slice(-3), item]);
      const ttlMs = ttl ?? 5600;
      const t1 = window.setTimeout(() => {
        setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      }, ttlMs);
      const t2 = window.setTimeout(() => removeToastNow(id), ttlMs + 460);
      toastTimers.current.set(id, [t1, t2]);
      return id;
    },
    [removeToastNow],
  );

  // --- epigraph ------------------------------------------------------------
  const showEpigraph = useCallback((eyebrow: string, text: string, ttl: number) => {
    epigraphTimers.current.forEach((t) => window.clearTimeout(t));
    epigraphTimers.current = [];
    const id = epigraphIdRef.current++;
    setEpigraph({ id, eyebrow, text });
    const t1 = window.setTimeout(() => {
      setEpigraph((prev) => (prev && prev.id === id ? { ...prev, leaving: true } : prev));
    }, Math.max(400, ttl - 680));
    const t2 = window.setTimeout(() => {
      setEpigraph((prev) => (prev && prev.id === id ? null : prev));
    }, ttl);
    epigraphTimers.current = [t1, t2];
  }, []);

  // --- depth ---------------------------------------------------------------
  const changeDepth = useCallback((t: number, immediate = false) => {
    const next = Math.max(0, Math.min(ZONES.length - 1, t));
    depthRef.current = next;
    setDepthT(next);
    engineRef.current?.setDepth(next, immediate);
  }, []);

  // --- panels --------------------------------------------------------------
  const closePanel = useCallback(() => {
    setPanel(null);
    setGuideSelected(null);
  }, []);

  const openGuide = useCallback(() => {
    setGuideSelected(null);
    setPanel('guide');
    setGuideOpened(true);
  }, []);

  const openHelp = useCallback(() => {
    setPanel('help');
  }, []);

  const openSettings = useCallback(() => {
    setPanel('settings');
  }, []);

  // --- mode transitions ----------------------------------------------------
  const beginExploring = useCallback((enableSound: boolean) => {
    if (modeRef.current !== 'arrival') return;
    modeRef.current = 'exploring';
    setMode('exploring');
    engineRef.current?.setMode('exploring');
    if (heroLeaveTimer.current) window.clearTimeout(heroLeaveTimer.current);
    heroLeaveTimer.current = window.setTimeout(() => setHeroMounted(false), 920);
    if (enableSound) {
      if (!soundRef.current) {
        soundRef.current = true;
        setSoundOn(true);
        const req = ++soundReqRef.current;
        void engineRef.current?.setSoundEnabled(true).then((ok) => {
          if (req !== soundReqRef.current) return;
          if (!ok) {
            soundRef.current = false;
            setSoundOn(false);
          }
        });
      }
      if (celebrateTimer.current) window.clearTimeout(celebrateTimer.current);
      celebrateTimer.current = window.setTimeout(() => engineRef.current?.celebrateArrival(), 140);
    }
  }, []);

  const enterPhoto = useCallback(() => {
    if (modeRef.current !== 'exploring') return;
    setPanel(null);
    setGuideSelected(null);
    setPhotoSaved(false);
    setPhotoError(false);
    modeRef.current = 'photo';
    setMode('photo');
    engineRef.current?.setMode('photo');
  }, []);

  const exitPhoto = useCallback(() => {
    if (modeRef.current !== 'photo') return;
    modeRef.current = 'exploring';
    setMode('exploring');
    engineRef.current?.setMode('exploring');
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>('[data-testid="photo-button"]');
      el?.focus({ preventScroll: true });
    }, 70);
  }, []);

  // --- sound ---------------------------------------------------------------
  const handleToggleSound = useCallback(() => {
    const next = !soundRef.current;
    soundRef.current = next;
    setSoundOn(next);
    const eng = engineRef.current;
    if (!eng) return;
    const req = ++soundReqRef.current;
    void eng.setSoundEnabled(next).then((ok) => {
      if (req !== soundReqRef.current) return; // a newer toggle owns the UI now
      if (next && !ok) {
        soundRef.current = false;
        setSoundOn(false);
        addToast({
          kind: 'event',
          eyebrow: 'Sound',
          title: 'The score could not wake here.',
          subtitle: 'Your browser kept audio asleep — the visuals carry on.',
          ttl: 4400,
        });
      }
    });
  }, [addToast]);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => {
      const next = !prev;
      saveSettings({ ...initialRef.current?.saved, reducedMotion: next });
      engineRef.current?.setReducedMotion(next);
      return next;
    });
  }, []);

  const handleResetJourney = useCallback(() => {
    try {
      window.localStorage.removeItem(JOURNEY_KEY);
    } catch {
      // ignore
    }
    window.location.reload();
  }, []);

  // --- photo ---------------------------------------------------------------
  const handleCapture = useCallback(async () => {
    if (captureInFlight.current) return;
    const eng = engineRef.current;
    if (!eng) return;
    captureInFlight.current = true;
    try {
      const ok = await eng.capturePhoto();
      if (ok) {
        setPhotoSaved(true);
        setPhotoError(false);
        if (photoSavedTimer.current) window.clearTimeout(photoSavedTimer.current);
        photoSavedTimer.current = window.setTimeout(() => setPhotoSaved(false), 4200);
      } else {
        setPhotoSaved(false);
        setPhotoError(true);
        if (photoSavedTimer.current) window.clearTimeout(photoSavedTimer.current);
        photoSavedTimer.current = window.setTimeout(() => setPhotoError(false), 5000);
      }
    } finally {
      captureInFlight.current = false;
    }
  }, []);

  // --- engine callbacks (always fresh) --------------------------------------
  const handleDiscovered = useCallback(
    (id: SpeciesId) => {
      const def = SPECIES_BY_ID[id];
      setDiscovered((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      addToast({
        kind: 'species',
        speciesId: id,
        eyebrow: id === 'balaena' ? 'The leviathan · Logged' : 'Field note added',
        title: def.latin,
        subtitle: `${def.common} · ${def.number} / 08`,
        ttl: 5800,
      });
    },
    [addToast],
  );

  const handleResonance = useCallback(
    (info: ResonanceInfo) => {
      if (resonanceTimer.current) {
        window.clearTimeout(resonanceTimer.current);
        resonanceTimer.current = null;
      }
      switch (info.outcome) {
        case 'progress': {
          if (info.known >= info.needed && info.count > 0) {
            setResonanceCount(info.count);
            resonanceTimer.current = window.setTimeout(() => setResonanceCount(0), 9000);
            if (info.count === 1) {
              addToast({
                kind: 'event',
                eyebrow: 'Resonance',
                title: 'The dark is listening.',
                subtitle: 'Answer twice more, before the echo fades.',
                ttl: 4400,
              });
            }
          } else {
            setResonanceCount(0);
          }
          break;
        }
        case 'too-few-known': {
          setResonanceCount(0);
          addToast({
            kind: 'event',
            eyebrow: 'Resonance',
            title: 'Something vast stirs — then settles.',
            subtitle: 'The abyss does not yet know you. Find more of its children.',
            ttl: 5200,
          });
          break;
        }
        case 'already': {
          addToast({
            kind: 'event',
            eyebrow: 'Resonance',
            title: 'The deep is already answering.',
            subtitle: 'Look up. Hold still.',
            ttl: 3800,
          });
          break;
        }
        case 'cooldown': {
          addToast({
            kind: 'event',
            eyebrow: 'Resonance',
            title: 'It heard you. Not yet.',
            subtitle: 'Give the water time to answer again.',
            ttl: 3800,
          });
          break;
        }
        default:
          break;
      }
    },
    [addToast],
  );

  cbRef.current = {
    onDiscover: handleDiscovered,
    onMilestone: (name: MilestoneName) =>
      setMilestones((prev) => (prev[name] ? prev : { ...prev, [name]: true })),
    onDepthRequest: (t: number) => changeDepth(t),
    onBloom: () => {
      addToast({
        kind: 'event',
        eyebrow: 'Aurora bloom',
        title: 'The water remembers.',
        subtitle: 'Every light you gave it, returned.',
        ttl: 5200,
      });
    },
    onResonance: handleResonance,
    onWhaleStart: () => {
      setWhaleActive(true);
      setResonanceCount(0);
      showEpigraph('The dark answers', 'Something vast is passing.', 4600);
    },
    onWhaleEnd: () => {
      setWhaleActive(false);
      showEpigraph('Balaena lucis · The Light Whale', 'It was never hiding. You were looking with light.', 8400);
    },
    onRequestExplore: () => beginExploring(false),
    onReady: () => undefined,
  };

  // --- engine lifecycle -----------------------------------------------------
  useEffect(() => {
    if (!glRef.current || !stageRef.current) return;
    (window as unknown as { __lumenReady?: boolean }).__lumenReady = false;
    let engine: Engine | null = null;
    try {
      engine = new Engine({
        glCanvas: glRef.current,
        stageCanvas: stageRef.current,
        initialKnown: Array.from(discoveredRef.current),
        initialClicks: 0,
        reducedMotion: initialRef.current?.reducedMotion ?? false,
        callbacks: {
          onDiscover: (id) => cbRef.current?.onDiscover(id),
          onMilestone: (name) => cbRef.current?.onMilestone(name),
          onDepthRequest: (t) => cbRef.current?.onDepthRequest(t),
          onBloom: () => cbRef.current?.onBloom(),
          onResonance: (info) => cbRef.current?.onResonance(info),
          onWhaleStart: () => cbRef.current?.onWhaleStart(),
          onWhaleEnd: () => cbRef.current?.onWhaleEnd(),
          onRequestExplore: () => cbRef.current?.onRequestExplore(),
          onReady: () => {
            setReady(true);
          },
        },
      });
    } catch (err) {
      console.error('[LUMEN] engine failed to start', err);
      setFatal('The deep could not be summoned on this device. WebGL2 and Canvas are required to draw the living ocean.');
      return;
    }
    engineRef.current = engine;
    (window as unknown as { __lumen?: unknown }).__lumen = {
      engine,
      ui: () => uiRef.current,
      api: apiRef.current,
    };
    engine.setDepth(depthRef.current, true);
    engine.setReducedMotion(initialRef.current?.reducedMotion ?? false);
    engine.setUiBlocked(activePanelRef.current !== null);
    engine.start();
    return () => {
      engine?.destroy();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, []);

  // Announce readiness only after React has committed the first rendered frame.
  useEffect(() => {
    if (!ready) return;
    const id = requestAnimationFrame(() => {
      (window as unknown as { __lumenReady?: boolean }).__lumenReady = true;
    });
    return () => cancelAnimationFrame(id);
  }, [ready]);

  // Touch switches the whisper to tap-first wording; a mouse returns it to pointer wording.
  useEffect(() => {
    const onPointer = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') setTouchUi(true);
      else if (e.pointerType === 'mouse') setKeyboardUi(false);
    };
    window.addEventListener('pointerdown', onPointer, { capture: true, passive: true });
    return () => window.removeEventListener('pointerdown', onPointer, true);
  }, []);

  // block scene wheel shortcuts while a panel is open
  useEffect(() => {
    engineRef.current?.setUiBlocked(panel !== null);
  }, [panel]);

  // persist discoveries
  useEffect(() => {
    saveJourney(Array.from(discovered));
  }, [discovered]);

  // completion whisper
  useEffect(() => {
    const count = discovered.size;
    const prev = prevKnownCount.current;
    prevKnownCount.current = count;
    if (count >= TOTAL_SPECIES && prev < TOTAL_SPECIES && !completionToastShown.current) {
      completionToastShown.current = true;
      completionTimer.current = window.setTimeout(() => {
        setCompletionToastSeen(true);
        addToast({
          kind: 'event',
          eyebrow: 'Field guide complete',
          title: 'Eight lives, named in the dark.',
          subtitle: 'You were expected.',
          ttl: 6800,
        });
      }, 1900);
    }
  }, [discovered, addToast]);

  // cleanup timers
  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      timers.forEach((list) => list.forEach((t) => window.clearTimeout(t)));
      epigraphTimers.current.forEach((t) => window.clearTimeout(t));
      if (heroLeaveTimer.current) window.clearTimeout(heroLeaveTimer.current);
      if (celebrateTimer.current) window.clearTimeout(celebrateTimer.current);
      if (resonanceTimer.current) window.clearTimeout(resonanceTimer.current);
      if (photoSavedTimer.current) window.clearTimeout(photoSavedTimer.current);
      if (completionTimer.current) window.clearTimeout(completionTimer.current);
    };
  }, []);

  // --- hints ----------------------------------------------------------------
  const hint: Hint | null = useMemo(() => {
    if (mode !== 'exploring') return null;
    if (touchUi) {
      if (!milestones.light) return { key: 'touch-light', text: 'Tap the water to release light' };
      if (!milestones.sonar) return { key: 'touch-sonar', text: 'Tap Sonar to sound the dark' };
      if (!milestones.dive) return { key: 'dive', text: 'Dive with the sounding line' };
      if (!guideOpened) return { key: 'guide', text: 'Open the field guide to see what you found' };
      return null;
    }
    if (keyboardUi && !milestones.light) return { key: 'key-light', text: 'Release light at the centre', kbd: 'R' };
    if (!keyboardUi && !milestones.move) return { key: 'move', text: 'Move to stir the water' };
    if (!milestones.light) return { key: 'light', text: 'Click the water to release light' };
    if (!milestones.sonar) return { key: 'sonar', text: 'Sound the dark', kbd: 'Space' };
    if (!milestones.dive) return { key: 'dive', text: 'Dive with the sounding line', kbd: '↓' };
    if (!guideOpened) return { key: 'guide', text: 'Open the field guide to see what you found', kbd: 'G' };
    return null;
  }, [mode, milestones, guideOpened, touchUi, keyboardUi]);

  // --- global keyboard --------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      const isRange = !!target && target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'range';
      const isTyping =
        !!target &&
        !isRange &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable === true);
      const isButtonLike = !!target && target.closest('button, a, [role="button"], [role="switch"]') !== null;

      // Escape closes overlays from anywhere
      if (e.key === 'Escape') {
        if (activePanelRef.current !== null) {
          if (isTyping) (target as HTMLElement).blur();
          e.preventDefault();
          closePanel();
          return;
        }
        if (modeRef.current === 'photo') {
          e.preventDefault();
          exitPhoto();
          return;
        }
        return;
      }

      if (isTyping) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // While a panel is open, only its own controls and Escape are active.
      if (activePanelRef.current !== null) return;

      setKeyboardUi(true);
      const curMode = modeRef.current;
      const code = e.code;

      if (curMode === 'photo') {
        if (code === 'KeyP') {
          e.preventDefault();
          exitPhoto();
          return;
        }
        if (code === 'KeyG') {
          e.preventDefault();
          setPhotoGrid((prev) => !prev);
          return;
        }
        if (code === 'Enter') {
          if (isButtonLike) return;
          e.preventDefault();
          void handleCapture();
          return;
        }
        if (code === 'KeyM') {
          e.preventDefault();
          handleToggleSound();
          return;
        }
        return;
      }

      // arrival & exploring
      switch (code) {
        case 'Space':
        case 'Enter': {
          if (curMode === 'arrival') {
            if (isButtonLike) return;
            e.preventDefault();
            beginExploring(true);
            return;
          }
          if (code === 'Space') {
            if (isButtonLike) return;
            e.preventDefault();
            engineRef.current?.publicFireSonar();
          }
          return;
        }
        case 'KeyR': {
          e.preventDefault();
          if (curMode === 'arrival') beginExploring(false);
          engineRef.current?.publicReleaseLight();
          return;
        }
        case 'KeyP': {
          if (curMode === 'exploring') {
            e.preventDefault();
            enterPhoto();
          }
          return;
        }
        case 'KeyG': {
          e.preventDefault();
          openGuide();
          return;
        }
        case 'KeyM': {
          e.preventDefault();
          handleToggleSound();
          return;
        }
        case 'Slash': {
          e.preventDefault();
          openHelp();
          return;
        }
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4':
        case 'Digit5': {
          e.preventDefault();
          if (curMode === 'arrival') beginExploring(false);
          changeDepth(Number(code.slice(-1)) - 1);
          return;
        }
        case 'ArrowUp':
        case 'ArrowDown':
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'KeyW':
        case 'KeyS': {
          if (isButtonLike) return;
          // Scene-wide keys follow the direction of travel: down / right / S dive, up / left / W rise.
          const deeper = code === 'ArrowDown' || code === 'ArrowRight' || code === 'KeyS';
          e.preventDefault();
          if (curMode === 'arrival') beginExploring(false);
          changeDepth(clamp(depthRef.current + (deeper ? 0.25 : -0.25), 0, ZONES.length - 1));
          return;
        }
        default:
          if (e.key === '?') {
            e.preventDefault();
            openHelp();
          }
          return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [beginExploring, changeDepth, closePanel, enterPhoto, exitPhoto, handleCapture, handleToggleSound, openGuide, openHelp]);

  // --- handlers exposed to UI ------------------------------------------------
  const canResonate = discovered.size >= WHALE_KNOWN_NEEDED;
  const knownIds = useMemo(() => discovered, [discovered]);

  const handleDepthFromRail = useCallback(
    (t: number) => {
      if (modeRef.current === 'arrival') beginExploring(false);
      changeDepth(t);
    },
    [beginExploring, changeDepth],
  );

  const handleSonar = useCallback(() => {
    engineRef.current?.publicFireSonar();
  }, []);

  const handleToggleGrid = useCallback(() => setPhotoGrid((prev) => !prev), []);

  // debug & QA bridge
  uiRef.current = {
    mode,
    heroMounted,
    depthT,
    zoneIndex,
    depth: depthAt(depthT),
    discovered: Array.from(discovered),
    panel,
    guideSelected,
    soundOn,
    reducedMotion,
    touchUi,
    whaleActive,
    resonanceCount,
    heroVisible: heroMounted && mode === 'arrival',
    hintKey: hint?.key ?? null,
    toasts: toasts.map((t) => ({ id: t.id, kind: t.kind, title: t.title, eyebrow: t.eyebrow })),
    epigraph: epigraph ? { eyebrow: epigraph.eyebrow, text: epigraph.text } : null,
    photoGrid,
    photoSaved,
    photoError,
    completionToastSeen,
    milestones,
    ready,
  };
  apiRef.current = {
    begin: () => beginExploring(true),
    enterPhoto,
    exitPhoto,
    capturePhoto: handleCapture,
    changeDepth,
    openGuide,
    openHelp,
    openSettings,
    closePanel,
    toggleSound: handleToggleSound,
    showEpigraph: (eyebrow: string, text: string, ttl = 7000) => showEpigraph(eyebrow, text, ttl),
  };

  if (fatal) {
    return (
      <div className="fatal-screen">
        <div className="fatal-card">
          <span className="eyebrow">Lumen</span>
          <h1>The dark stayed quiet.</h1>
          <p>{fatal}</p>
        </div>
      </div>
    );
  }

  const appStyle = {
    ['--accent' as string]: zone.accent,
    ['--glow-rgb' as string]: rgbString(zone.palette.glow),
    ['--accent-rgb' as string]: rgbString(zone.palette.accent),
    ['--ray-rgb' as string]: rgbString(zone.palette.ray),
  } as CSSProperties;

  const showChrome = mode !== 'photo';

  return (
    <div className={`app${ready ? ' is-ready' : ''}${reducedMotion ? ' is-calm' : ''} mode-${mode}`} style={appStyle}>
      <canvas ref={glRef} className="gl-canvas" aria-hidden="true" />
      <canvas
        ref={stageRef}
        className="stage-canvas"
        role="img"
        aria-label="Interactive scene: Lumen, a living abyssal ocean. Move or tap the water to stir it. Click or tap to release light. Press Space for sonar, R to release light at the centre, G for the field guide, P for photo mode."
      />

      {showChrome && (
        <div className="chrome-layer" inert={panel !== null ? true : undefined} aria-hidden={panel !== null ? true : undefined}>
          {heroMounted && (
            <HeroOverlay
              leaving={mode !== 'arrival'}
              onBegin={() => {
                if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                beginExploring(true);
              }}
              onHelp={openHelp}
            />
          )}
          <TopBar
            mode={mode}
            depthT={depthT}
            zoneIndex={zoneIndex}
            discoveredCount={discovered.size}
            onOpenGuide={openGuide}
            onOpenHelp={openHelp}
          />
          <DepthRail depthT={depthT} zoneIndex={zoneIndex} onChange={handleDepthFromRail} />
          <BottomBar
            mode={mode}
            soundOn={soundOn}
            hint={hint}
            showWhisper={!epigraph && !whaleActive}
            resonanceCount={resonanceCount}
            canResonate={canResonate}
            onToggleSound={handleToggleSound}
            onOpenSettings={openSettings}
            onSonar={handleSonar}
            onPhoto={enterPhoto}
          />
          <ToastStack toasts={toasts} onDismiss={dismissToast} />
          <Epigraph item={epigraph} />
        </div>
      )}

      {mode === 'photo' && (
        <PhotoOverlay
          gridOn={photoGrid}
          saved={photoSaved}
          error={photoError}
          onToggleGrid={handleToggleGrid}
          onCapture={() => void handleCapture()}
          onExit={exitPhoto}
        />
      )}

      {panel === 'guide' && (
        <FieldGuide
          discovered={knownIds}
          selected={guideSelected}
          onSelect={setGuideSelected}
          onBack={() => setGuideSelected(null)}
          onClose={closePanel}
          zoneLabel={zone.label}
          depthText={`${formatDepth(depth)} m`}
        />
      )}
      {panel === 'help' && <HelpPanel onClose={closePanel} />}
      {panel === 'settings' && (
        <SettingsPanel
          soundOn={soundOn}
          reducedMotion={reducedMotion}
          discoveredCount={discovered.size}
          onToggleSound={handleToggleSound}
          onToggleReducedMotion={handleToggleReducedMotion}
          onReset={handleResetJourney}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
