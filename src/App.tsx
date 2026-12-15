import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isVerifiedOwnerEmail,
  OperationType,
  testFirestoreConnection,
} from './firebase';
import { GameEngine } from './engine/GameEngine';
import { BUILTIN_STARTER_CHARACTERS } from './engine/starterCharacters';
import { DEFAULT_SETTINGS } from './game/rules';
import { MISSIONS, PLAYER_SPAWN, WORLD_LANDMARKS } from './game/worldData';
import type {
  CharacterRecord,
  GameSettings,
  GameStateMode,
  HudSnapshot,
  MissionState,
} from './types/game';
import { TitleScreen } from './components/TitleScreen';
import { GameHud } from './components/GameHud';
import { CharacterWheelModal } from './components/CharacterWheelModal';
import { WorldMapModal } from './components/WorldMapModal';
import { MissionsModal } from './components/MissionsModal';
import { SettingsModal } from './components/SettingsModal';
import { PauseOutcomeModal } from './components/PauseOutcomeModal';
import { OwnerAdminPanel } from './components/OwnerAdminPanel';

const SETTINGS_KEY = 'nexus_district_settings_v1';

function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  stamina: 100,
  medkits: 1,
  score: 0,
  kills: 0,
  activeCharacterId: BUILTIN_STARTER_CHARACTERS[0].id,
  activeCharacterName: BUILTIN_STARTER_CHARACTERS[0].name,
  activeWeaponId: 'pulse_pistol',
  ammoInMag: 12,
  reserveAmmo: 96,
  isReloading: false,
  reloadProgress: 0,
  isAiming: false,
  isCrouching: false,
  isSprinting: false,
  weapons: [{ id: 'pulse_pistol', ammoInMag: 12, reserveAmmo: 96, unlocked: true }],
  nearbyPickupLabel: null,
  activeMissionId: MISSIONS[0].id,
  activeMissionTitle: MISSIONS[0].title,
  activeObjectiveText: MISSIONS[0].objectives[0].label,
  waypoint: null,
  playerPos: { x: PLAYER_SPAWN.x, y: 0, z: PLAYER_SPAWN.z, yaw: 0 },
  enemiesOnMap: [],
  activePickups: [],
  hitmarkerAt: 0,
  damageFlashAt: 0,
  notification: null,
  modelLoadProgress: null,
  fps: 60,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [mode, setMode] = useState<GameStateMode>('title');
  const [settings, setSettings] = useState<GameSettings>(loadSavedSettings);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [missionState, setMissionState] = useState<MissionState>({
    activeMissionId: MISSIONS[0].id,
    objectiveProgress: {},
    completedMissionIds: [],
    defendTimer: 0,
  });
  const [discoveredDistricts, setDiscoveredDistricts] = useState<string[]>(['Downtown Core']);

  // Published global characters + starter characters
  const [publishedCharacters, setPublishedCharacters] = useState<CharacterRecord[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Modal states
  const [wheelOpen, setWheelOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  const allCharacters = useMemo(
    () => [...publishedCharacters, ...BUILTIN_STARTER_CHARACTERS],
    [publishedCharacters],
  );

  // Firebase Auth & Connectivity Check + Live Published Character Subscription
  useEffect(() => {
    testFirestoreConnection();
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });

    const q = query(collection(db, 'characters'), where('status', '==', 'published'));
    const unsubChars = onSnapshot(
      q,
      (snap) => {
        const list: CharacterRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as CharacterRecord);
        });
        setPublishedCharacters(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'characters'),
    );

    // Lightweight active session heartbeat
    const sessionId =
      sessionStorage.getItem('nexus_sid') ||
      `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    sessionStorage.setItem('nexus_sid', sessionId);
    const sendBeat = () => {
      fetch('/api/session/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      }).catch(() => {});
    };
    sendBeat();
    const beatTimer = window.setInterval(sendBeat, 20000);

    return () => {
      unsubAuth();
      unsubChars();
      clearInterval(beatTimer);
    };
  }, []);

  // Mount Three.js Engine ONCE in stable ref container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new GameEngine(container, settings, {
      onHudUpdate: (nextHud) => {
        setHud(nextHud);
        // Track discovered districts cleanly
        for (const lm of WORLD_LANDMARKS) {
          if (Math.hypot(lm.x - nextHud.playerPos.x, lm.z - nextHud.playerPos.z) < 26) {
            setDiscoveredDistricts((prev) =>
              prev.includes(lm.district) ? prev : [...prev, lm.district],
            );
          }
        }
        if (engineRef.current) {
          setMissionState(engineRef.current.getMissionState());
        }
      },
      onGameStateChange: (nextMode) => {
        setMode(nextMode);
      },
      onMissionComplete: () => {
        if (engineRef.current) {
          setMissionState(engineRef.current.getMissionState());
        }
      },
    });
    engineRef.current = engine;
    setMissionState(engine.getMissionState());

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.setMode('playing');
    } else if (params.get('studio') === '1') {
      setAdminOpen(true);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep engine synced with live published character list
  useEffect(() => {
    engineRef.current?.setAvailableCharacters(allCharacters);
  }, [allCharacters]);

  const requestLandscapeFullscreen = useCallback(async (toggle = false) => {
    try {
      if (toggle && document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        return;
      }
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Orientation lock / fullscreen may be blocked in desktop or iframe previews
    }
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    engineRef.current?.applyQualitySettings(next);
  }, []);

  const handleStartGame = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 1024) {
      void requestLandscapeFullscreen(false);
    }
    engineRef.current?.setMode('playing');
  }, [requestLandscapeFullscreen]);

  // Global keyboard shortcuts for Title start, Character Wheel (C), Map (M), Pause (Esc/P)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space') && !adminOpen && !settingsOpen && !missionsOpen && !mapOpen && !wheelOpen) {
        e.preventDefault();
        handleStartGame();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (wheelOpen) {
          setWheelOpen(false);
          return;
        }
        if (mapOpen) {
          setMapOpen(false);
          return;
        }
        if (missionsOpen) {
          setMissionsOpen(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (adminOpen) {
          setAdminOpen(false);
          return;
        }
        if (mode === 'playing') {
          engineRef.current?.setMode('paused');
        } else if (mode === 'paused') {
          engineRef.current?.setMode('playing');
        }
        return;
      }

      if (mode === 'playing') {
        if (e.code === 'KeyC') {
          setMapOpen(false);
          setMissionsOpen(false);
          setSettingsOpen(false);
          setWheelOpen((v) => !v);
        } else if (e.code === 'KeyM') {
          setWheelOpen(false);
          setMissionsOpen(false);
          setSettingsOpen(false);
          setMapOpen((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, wheelOpen, mapOpen, missionsOpen, settingsOpen, adminOpen, handleStartGame]);

  const handleSelectCharacter = async (char: CharacterRecord) => {
    setWheelOpen(false);
    await engineRef.current?.switchCharacter(char);
  };

  return (
    <div className="relative w-dvw h-dvh overflow-hidden bg-[#0b0f17]">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={mountRef}
        data-testid="game-viewport"
        className="fixed inset-0 w-full h-full"
      />

      {/* Title Screen */}
      {mode === 'title' && (
        <TitleScreen
          publishedCount={allCharacters.length}
          isOwnerDetected={Boolean(user && isVerifiedOwnerEmail(user.email, user.emailVerified))}
          onStart={handleStartGame}
          onOpenCharacters={() => setWheelOpen(true)}
          onOpenMissions={() => setMissionsOpen(true)}
          onOpenMap={() => setMapOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
        />
      )}

      {/* Active Gameplay HUD & Mobile Touch Controls */}
      {mode === 'playing' && (
        <GameHud
          hud={hud}
          settings={settings}
          onJoystickMove={(x, y) => engineRef.current?.setJoystick(x, y)}
          onCameraSwipe={(dx, dy) => engineRef.current?.addCameraLookDelta(dx, dy)}
          onRecenterCamera={() => engineRef.current?.recenterCamera()}
          onShootStart={() => engineRef.current?.setTouchShoot(true)}
          onShootEnd={() => {
            engineRef.current?.setTouchShoot(false);
            engineRef.current?.setMouseShoot(false);
          }}
          onToggleAim={(active) => engineRef.current?.setAiming(active)}
          onToggleCrouch={(active) => engineRef.current?.setCrouching(active)}
          onJump={() => engineRef.current?.triggerJump()}
          onToggleSprint={(active) => engineRef.current?.setSprinting(active)}
          onReload={() => engineRef.current?.triggerReload()}
          onUseMedkit={() => engineRef.current?.useMedkit()}
          onCycleWeapon={() => engineRef.current?.cycleWeapon()}
          onInteract={() => engineRef.current?.triggerInteract()}
          onOpenCharWheel={() => setWheelOpen(true)}
          onOpenMap={() => setMapOpen(true)}
          onPause={() => engineRef.current?.setMode('paused')}
          onToggleMute={() => handleSettingsChange({ ...settings, muted: !settings.muted })}
          onToggleFullscreen={() => void requestLandscapeFullscreen(true)}
        />
      )}

      {/* Pause & Game Over Modal */}
      <PauseOutcomeModal
        mode={mode}
        hud={hud}
        onResume={() => engineRef.current?.setMode('playing')}
        onRestart={() => engineRef.current?.resetRun()}
        onOpenSettings={() => setSettingsOpen(true)}
        onMainMenu={() => engineRef.current?.setMode('title')}
      />

      {/* Ben-10 Style GTA Character Selection Wheel */}
      <CharacterWheelModal
        open={wheelOpen}
        characters={allCharacters}
        activeCharacterId={hud.activeCharacterId}
        loadingProgress={hud.modelLoadProgress}
        onSelect={handleSelectCharacter}
        onClose={() => setWheelOpen(false)}
      />

      {/* Full-Screen Expandable Open-World Map */}
      <WorldMapModal
        open={mapOpen}
        hud={hud}
        discoveredDistricts={discoveredDistricts}
        onSetWaypoint={(wp) => engineRef.current?.setWaypoint(wp)}
        onClose={() => setMapOpen(false)}
      />

      {/* Missions Selection Screen */}
      <MissionsModal
        open={missionsOpen}
        missionState={missionState}
        onStartMission={(id) => {
          engineRef.current?.startMission(id);
          if (mode === 'title') engineRef.current?.setMode('playing');
        }}
        onClose={() => setMissionsOpen(false)}
      />

      {/* Settings Screen */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onChange={handleSettingsChange}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Private Owner Admin Panel */}
      <OwnerAdminPanel
        open={adminOpen}
        user={user}
        authReady={authReady}
        onClose={() => setAdminOpen(false)}
      />
    </div>
  );
}
