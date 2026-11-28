import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coins,
  Flame,
  Home,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShoppingCart,
  Trash2,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Bullet,
  CarId,
  Coin,
  FireGunPickup,
  FloatingText,
  GameState,
  GameStats,
  Obstacle,
  Particle,
  Player,
  ShieldOrb,
  SpeedLine,
} from '../game/types';
import {
  clearLeaderboard,
  LeaderboardEntry,
  loadLeaderboard,
  loadPlayerName,
  recordLeaderboardRun,
  savePlayerName,
} from '../game/leaderboard';
import { getCarById, loadWalletData, saveWalletData, SHOP_CARS } from '../game/shop';
import { sound } from '../game/sound';

const CANVAS_WIDTH = 400;
const CANVAS_HEIGHT = 600;
const LANE_COUNT = 4;
const TRACK_PADDING = 18;
const TRACK_WIDTH = CANVAS_WIDTH - TRACK_PADDING * 2;
const PLAYER_WIDTH = 38;
const PLAYER_HEIGHT = 50;
const PLAYER_Y = CANVAS_HEIGHT - 84;
const BASE_SCROLL_SPEED = 250;
const MAX_STEER_SPEED = 590;
const COINS_PER_PICKUP = 10;
const INITIAL_GUN_AMMO = 16;
const AMMO_PER_PICKUP = 18;
const MAX_GUN_AMMO = 60;
const AD_REWARD_COINS = 500;
const AD_DURATION_SECONDS = 5;

const STORAGE_BEST_SCORE = 'neon_turbo_best_score';

function loadSavedNumber(key: string): number {
  try {
    const val = Number(localStorage.getItem(key));
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function saveNumber(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage errors
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export const NeonTurboGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [autoFire, setAutoFire] = useState<boolean>(true);

  const initialWallet = loadWalletData();
  const [totalCoins, setTotalCoins] = useState<number>(initialWallet.totalCoins);
  const [unlockedCars, setUnlockedCars] = useState<CarId[]>(initialWallet.unlockedCars);
  const [equippedCar, setEquippedCar] = useState<CarId>(initialWallet.equippedCar);

  const [adActive, setAdActive] = useState<boolean>(false);
  const [adSecondsLeft, setAdSecondsLeft] = useState<number>(AD_DURATION_SECONDS);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(
    null
  );

  const [playerName, setPlayerName] = useState<string>(() => loadPlayerName());
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());
  const [lastRunId, setLastRunId] = useState<string | null>(null);
  const [lastRunRank, setLastRunRank] = useState<number>(0);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const [stats, setStats] = useState<GameStats>(() => ({
    score: 0,
    runCoins: 0,
    ammo: INITIAL_GUN_AMMO,
    bestScore: loadSavedNumber(STORAGE_BEST_SCORE),
    speedLevel: 1,
    combo: 0,
    isNewBest: false,
  }));

  // Refs synced with React state for zero-overhead 60fps canvas access
  const stateRef = useRef<GameState>('TITLE_MENU');
  const autoFireRef = useRef<boolean>(true);
  const totalCoinsRef = useRef<number>(initialWallet.totalCoins);
  const unlockedCarsRef = useRef<CarId[]>(initialWallet.unlockedCars);
  const equippedCarRef = useRef<CarId>(initialWallet.equippedCar);
  const playerNameRef = useRef<string>(playerName);
  const keysRef = useRef<{ left: boolean; right: boolean; fire: boolean }>({
    left: false,
    right: false,
    fire: false,
  });
  const pointerTargetXRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const engineRef = useRef({
    player: {
      x: CANVAS_WIDTH / 2 - PLAYER_WIDTH / 2,
      y: PLAYER_Y,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
      vx: 0,
      tilt: 0,
      shieldTimer: 0,
      invulnTimer: 0,
      muzzleFlash: 0,
    } as Player,
    bullets: [] as Bullet[],
    obstacles: [] as Obstacle[],
    coins: [] as Coin[],
    shields: [] as ShieldOrb[],
    fireGunPickups: [] as FireGunPickup[],
    particles: [] as Particle[],
    floatingTexts: [] as FloatingText[],
    speedLines: [] as SpeedLine[],
    nextEntityId: 1,
    scoreFloat: 0,
    runCoins: 0,
    ammo: INITIAL_GUN_AMMO,
    combo: 0,
    bestScore: loadSavedNumber(STORAGE_BEST_SCORE),
    isNewBest: false,
    elapsed: 0,
    trackOffset: 0,
    fireCooldown: 0,
    emptyWarningCooldown: 0,
    obstacleTimer: 0.7,
    coinTimer: 0.45,
    shieldTimerSpawn: 14,
    fireGunTimerSpawn: 2.4,
    shakeTimer: 0,
    shakeMagnitude: 0,
  });

  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    autoFireRef.current = autoFire;
  }, [autoFire]);

  useEffect(() => {
    equippedCarRef.current = equippedCar;
  }, [equippedCar]);

  useEffect(() => {
    unlockedCarsRef.current = unlockedCars;
  }, [unlockedCars]);

  useEffect(() => {
    totalCoinsRef.current = totalCoins;
  }, [totalCoins]);

  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    setToast({ text, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const persistWallet = useCallback(
    (nextCoins: number, nextUnlocked: CarId[], nextEquipped: CarId) => {
      totalCoinsRef.current = nextCoins;
      unlockedCarsRef.current = nextUnlocked;
      equippedCarRef.current = nextEquipped;
      setTotalCoins(nextCoins);
      setUnlockedCars(nextUnlocked);
      setEquippedCar(nextEquipped);
      saveWalletData({
        totalCoins: nextCoins,
        unlockedCars: nextUnlocked,
        equippedCar: nextEquipped,
      });
    },
    []
  );

  const initSpeedLines = useCallback(() => {
    const lines: SpeedLine[] = [];
    for (let i = 0; i < 16; i++) {
      lines.push({
        x: TRACK_PADDING + 8 + Math.random() * (TRACK_WIDTH - 16),
        y: Math.random() * CANVAS_HEIGHT,
        length: 18 + Math.random() * 34,
        speed: 0.8 + Math.random() * 0.7,
        alpha: 0.08 + Math.random() * 0.16,
      });
    }
    engineRef.current.speedLines = lines;
  }, []);

  useEffect(() => {
    initSpeedLines();
  }, [initSpeedLines]);

  const spawnBurst = (
    x: number,
    y: number,
    color: string,
    count: number,
    speedScale: number = 1
  ) => {
    const eng = engineRef.current;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (50 + Math.random() * 170) * speedScale;
      eng.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2 + Math.random() * 3.5,
        alpha: 1,
        decay: 1.6 + Math.random() * 1.4,
        color,
      });
    }
  };

  const addFloatingText = (x: number, y: number, text: string, color: string) => {
    engineRef.current.floatingTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      alpha: 1,
    });
  };

  const resetEngine = useCallback(() => {
    const eng = engineRef.current;
    eng.player = {
      x: CANVAS_WIDTH / 2 - PLAYER_WIDTH / 2,
      y: PLAYER_Y,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
      vx: 0,
      tilt: 0,
      shieldTimer: 0,
      invulnTimer: 0,
      muzzleFlash: 0,
    };
    eng.bullets = [];
    eng.obstacles = [];
    eng.coins = [];
    eng.shields = [];
    eng.fireGunPickups = [];
    eng.particles = [];
    eng.floatingTexts = [];
    eng.scoreFloat = 0;
    eng.runCoins = 0;
    eng.ammo = INITIAL_GUN_AMMO;
    eng.combo = 0;
    eng.isNewBest = false;
    eng.elapsed = 0;
    eng.fireCooldown = 0;
    eng.emptyWarningCooldown = 0;
    eng.obstacleTimer = 0.65;
    eng.coinTimer = 0.35;
    eng.shieldTimerSpawn = 11 + Math.random() * 6;
    eng.fireGunTimerSpawn = 2.4;
    eng.shakeTimer = 0;
    eng.shakeMagnitude = 0;
    pointerTargetXRef.current = null;
    keysRef.current.left = false;
    keysRef.current.right = false;
    keysRef.current.fire = false;
    initSpeedLines();

    setStats({
      score: 0,
      runCoins: 0,
      ammo: INITIAL_GUN_AMMO,
      bestScore: eng.bestScore,
      speedLevel: 1,
      combo: 0,
      isNewBest: false,
    });
  }, [initSpeedLines]);

  const startGame = useCallback(() => {
    if (adActive) return;
    resetEngine();
    sound.playStart();
    stateRef.current = 'PLAYING';
    setGameState('PLAYING');
  }, [adActive, resetEngine]);

  const togglePause = useCallback(() => {
    if (stateRef.current === 'PLAYING') {
      keysRef.current.left = false;
      keysRef.current.right = false;
      keysRef.current.fire = false;
      pointerTargetXRef.current = null;
      stateRef.current = 'PAUSED';
      setGameState('PAUSED');
    } else if (stateRef.current === 'PAUSED') {
      stateRef.current = 'PLAYING';
      setGameState('PLAYING');
    }
  }, []);

  const quitToHome = useCallback(() => {
    resetEngine();
    setConfirmClear(false);
    stateRef.current = 'TITLE_MENU';
    setGameState('TITLE_MENU');
  }, [resetEngine]);

  const openShop = useCallback(() => {
    if (adActive) return;
    setConfirmClear(false);
    stateRef.current = 'SHOP';
    setGameState('SHOP');
  }, [adActive]);

  const openLeaderboard = useCallback(() => {
    if (adActive) return;
    setConfirmClear(false);
    setLeaderboard(loadLeaderboard());
    stateRef.current = 'LEADERBOARD';
    setGameState('LEADERBOARD');
  }, [adActive]);

  const handlePlayerNameChange = useCallback((value: string) => {
    setPlayerName(value);
    const cleaned = savePlayerName(value);
    playerNameRef.current = cleaned;
  }, []);

  const handleClearLeaderboard = useCallback(() => {
    const empty = clearLeaderboard();
    setLeaderboard(empty);
    setLastRunId(null);
    setLastRunRank(0);
    setConfirmClear(false);
    showToast('Leaderboard records cleared.', 'info');
  }, [showToast]);

  const handleShopAction = useCallback(
    (carId: CarId) => {
      const car = getCarById(carId);
      const isOwned = unlockedCarsRef.current.includes(carId);

      if (isOwned) {
        if (equippedCarRef.current !== carId) {
          persistWallet(totalCoinsRef.current, unlockedCarsRef.current, carId);
          sound.playCoin(2);
          showToast(`${car.name} equipped!`, 'info');
        }
        return;
      }

      if (totalCoinsRef.current >= car.price) {
        const nextCoins = totalCoinsRef.current - car.price;
        const nextUnlocked = [...unlockedCarsRef.current, carId];
        persistWallet(nextCoins, nextUnlocked, carId);
        sound.playPurchase();
        showToast(`Badhai ho! Aapne ${car.name} kharid li hai!`, 'success');
      } else {
        sound.playError();
        showToast('Coins kam hain! Game khelein ya Ad dekh kar coins kamayein.', 'error');
      }
    },
    [persistWallet, showToast]
  );

  // Simulated Rewarded Ad Timer
  const watchAd = useCallback(() => {
    if (adActive) return;
    setAdSecondsLeft(AD_DURATION_SECONDS);
    setAdActive(true);
  }, [adActive]);

  useEffect(() => {
    if (!adActive) return;
    if (adSecondsLeft <= 0) {
      const nextCoins = totalCoinsRef.current + AD_REWARD_COINS;
      persistWallet(nextCoins, unlockedCarsRef.current, equippedCarRef.current);
      setAdActive(false);
      sound.playPurchase();
      showToast(`+${AD_REWARD_COINS} Coins aapke wallet mein add ho gaye!`, 'success');
      return;
    }

    const timer = window.setTimeout(() => {
      setAdSecondsLeft((s) => s - 1);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [adActive, adSecondsLeft, persistWallet, showToast]);

  const handleToggleMute = useCallback(() => {
    const next = sound.toggleMute();
    setMuted(next);
  }, []);

  const toggleAutoFire = useCallback(() => {
    const next = !autoFireRef.current;
    autoFireRef.current = next;
    setAutoFire(next);
    const eng = engineRef.current;
    addFloatingText(
      eng.player.x + eng.player.width / 2,
      eng.player.y - 14,
      next ? 'AUTO FIRE ON' : 'AUTO FIRE OFF',
      next ? '#ff9f1c' : '#94a3b8'
    );
  }, []);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (adActive) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true;
        pointerTargetXRef.current = null;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = true;
        pointerTargetXRef.current = null;
      } else if (e.key === 'f' || e.key === 'F') {
        if (stateRef.current === 'PLAYING' && !e.repeat) {
          e.preventDefault();
          toggleAutoFire();
        }
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        if (stateRef.current === 'PLAYING') {
          e.preventDefault();
          keysRef.current.fire = true;
        }
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (stateRef.current === 'PLAYING' || stateRef.current === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (stateRef.current === 'TITLE_MENU' || stateRef.current === 'GAME_OVER') {
          e.preventDefault();
          startGame();
        } else if (e.key === ' ' && stateRef.current === 'PLAYING') {
          e.preventDefault();
          keysRef.current.fire = true;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = false;
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        keysRef.current.fire = false;
      }
    };

    const handleBlur = () => {
      keysRef.current.left = false;
      keysRef.current.right = false;
      keysRef.current.fire = false;
      pointerTargetXRef.current = null;
      if (stateRef.current === 'PLAYING') {
        stateRef.current = 'PAUSED';
        setGameState('PAUSED');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [adActive, startGame, toggleAutoFire, togglePause]);

  // Main Canvas Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_WIDTH * dpr;
    canvas.height = CANVAS_HEIGHT * dpr;

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const spawnObstacleWave = (scrollSpeed: number) => {
      const eng = engineRef.current;
      const laneWidth = TRACK_WIDTH / LANE_COUNT;

      const speedFactor = (scrollSpeed - BASE_SCROLL_SPEED) / BASE_SCROLL_SPEED;
      const doubleChance = Math.min(0.42, Math.max(0, speedFactor * 0.35));
      const count = Math.random() < doubleChance ? 2 : 1;

      const availableLanes = [0, 1, 2, 3];
      for (let i = 0; i < count; i++) {
        const laneIdx = Math.floor(Math.random() * availableLanes.length);
        const lane = availableLanes.splice(laneIdx, 1)[0];

        const width = 46 + Math.random() * 24;
        const height = 26 + Math.random() * 10;
        const laneCenter = TRACK_PADDING + lane * laneWidth + laneWidth / 2;
        const jitter = (Math.random() - 0.5) * 14;
        const x = Math.max(
          TRACK_PADDING + 6,
          Math.min(CANVAS_WIDTH - TRACK_PADDING - width - 6, laneCenter - width / 2 + jitter)
        );

        const hp = width > 62 && scrollSpeed > 330 ? 2 : 1;
        eng.obstacles.push({
          id: eng.nextEntityId++,
          x,
          y: -height - 16 - i * 24,
          width,
          height,
          speedMultiplier: 0.96 + Math.random() * 0.14,
          nearMissed: false,
          pulsePhase: Math.random() * Math.PI * 2,
          hp,
          maxHp: hp,
          hitFlash: 0,
        });
      }
    };

    const spawnCoinCluster = () => {
      const eng = engineRef.current;
      const laneWidth = TRACK_WIDTH / LANE_COUNT;
      const lane = Math.floor(Math.random() * LANE_COUNT);
      const centerX = TRACK_PADDING + lane * laneWidth + laneWidth / 2;

      const blockedNearTop = eng.obstacles.some(
        (obs) =>
          obs.y < 110 && centerX > obs.x - 24 && centerX < obs.x + obs.width + 24
      );
      if (blockedNearTop) return;

      const chainLength = Math.random() < 0.32 ? 3 : 1;
      for (let i = 0; i < chainLength; i++) {
        eng.coins.push({
          id: eng.nextEntityId++,
          x: centerX,
          y: -24 - i * 38,
          radius: 12,
          spinPhase: i * 0.5,
          collected: false,
        });
      }
    };

    const spawnShieldOrb = () => {
      const eng = engineRef.current;
      const x = TRACK_PADDING + 34 + Math.random() * (TRACK_WIDTH - 68);
      eng.shields.push({
        id: eng.nextEntityId++,
        x,
        y: -26,
        radius: 14,
        phase: 0,
      });
    };

    const spawnFireGunPickup = () => {
      const eng = engineRef.current;
      const laneWidth = TRACK_WIDTH / LANE_COUNT;
      const lane = Math.floor(Math.random() * LANE_COUNT);
      const x = TRACK_PADDING + lane * laneWidth + laneWidth / 2;
      eng.fireGunPickups.push({
        id: eng.nextEntityId++,
        x,
        y: -28,
        radius: 15,
        phase: 0,
      });
    };

    const triggerGameOver = () => {
      const eng = engineRef.current;
      const activeSkin = getCarById(equippedCarRef.current);
      sound.playCrash();
      eng.shakeTimer = 0.35;
      eng.shakeMagnitude = 8;

      spawnBurst(
        eng.player.x + eng.player.width / 2,
        eng.player.y + eng.player.height / 2,
        '#ff2a55',
        26,
        1.3
      );
      spawnBurst(
        eng.player.x + eng.player.width / 2,
        eng.player.y + eng.player.height / 2,
        activeSkin.color,
        16,
        1.0
      );

      const finalScore = Math.floor(eng.scoreFloat);
      const isNewBest = finalScore > eng.bestScore;
      if (isNewBest) {
        eng.bestScore = finalScore;
        saveNumber(STORAGE_BEST_SCORE, finalScore);
      }
      eng.isNewBest = isNewBest;

      // Ensure wallet is persisted
      saveWalletData({
        totalCoins: totalCoinsRef.current,
        unlockedCars: unlockedCarsRef.current,
        equippedCar: equippedCarRef.current,
      });

      if (finalScore > 0) {
        const result = recordLeaderboardRun({
          name: savePlayerName(playerNameRef.current),
          score: finalScore,
          coins: eng.runCoins,
          carId: equippedCarRef.current,
        });
        setLeaderboard(result.entries);
        setLastRunId(result.newEntryId);
        setLastRunRank(result.rank);
      } else {
        setLastRunId(null);
        setLastRunRank(0);
      }

      setStats({
        score: finalScore,
        runCoins: eng.runCoins,
        ammo: eng.ammo,
        bestScore: eng.bestScore,
        speedLevel: Math.min(12, 1 + Math.floor(eng.elapsed / 10)),
        combo: eng.combo,
        isNewBest,
      });

      stateRef.current = 'GAME_OVER';
      setGameState('GAME_OVER');
    };

    const update = (dt: number) => {
      const eng = engineRef.current;
      const currentState = stateRef.current;

      if (
        currentState === 'TITLE_MENU' ||
        currentState === 'SHOP' ||
        currentState === 'LEADERBOARD'
      ) {
        eng.trackOffset = (eng.trackOffset + BASE_SCROLL_SPEED * 0.45 * dt) % 60;
        for (const line of eng.speedLines) {
          line.y += BASE_SCROLL_SPEED * 0.55 * line.speed * dt;
          if (line.y > CANVAS_HEIGHT) {
            line.y = -line.length;
            line.x = TRACK_PADDING + 8 + Math.random() * (TRACK_WIDTH - 16);
          }
        }
        return;
      }

      if (currentState === 'GAME_OVER') {
        if (eng.shakeTimer > 0) {
          eng.shakeTimer = Math.max(0, eng.shakeTimer - dt);
        }
        for (let i = eng.particles.length - 1; i >= 0; i--) {
          const p = eng.particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.alpha -= p.decay * dt;
          if (p.alpha <= 0) eng.particles.splice(i, 1);
        }
        for (let i = eng.floatingTexts.length - 1; i >= 0; i--) {
          const ft = eng.floatingTexts[i];
          ft.y += ft.vy * dt;
          ft.alpha -= 1.5 * dt;
          if (ft.alpha <= 0) eng.floatingTexts.splice(i, 1);
        }
        return;
      }

      if (currentState !== 'PLAYING') return;

      eng.elapsed += dt;
      const speedLevel = Math.min(12, 1 + Math.floor(eng.elapsed / 10));
      const scrollSpeed = Math.min(610, BASE_SCROLL_SPEED + eng.elapsed * 7.5);
      eng.trackOffset = (eng.trackOffset + scrollSpeed * dt) % 60;

      if (eng.shakeTimer > 0) {
        eng.shakeTimer = Math.max(0, eng.shakeTimer - dt);
      }

      eng.scoreFloat += (14 + speedLevel * 2.2) * dt;

      // Fast responsive player steering
      const p = eng.player;
      if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

      let steerDir = 0;
      if (keysRef.current.left && !keysRef.current.right) steerDir = -1;
      else if (keysRef.current.right && !keysRef.current.left) steerDir = 1;
      else if (pointerTargetXRef.current !== null) {
        const playerCenter = p.x + p.width / 2;
        const diff = pointerTargetXRef.current - playerCenter;
        if (Math.abs(diff) > 3) {
          steerDir = Math.sign(diff) * Math.min(1, Math.abs(diff) / 16);
        }
      }

      const activeSkin = getCarById(equippedCarRef.current);
      const effectiveSteerSpeed = MAX_STEER_SPEED * activeSkin.speedBonus;
      const targetVx = steerDir * effectiveSteerSpeed;
      const accel = steerDir !== 0 ? 36 : 28;
      p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);
      p.x += p.vx * dt;

      const minX = TRACK_PADDING + 6;
      const maxX = CANVAS_WIDTH - TRACK_PADDING - p.width - 6;
      if (p.x < minX) {
        p.x = minX;
        p.vx = 0;
      } else if (p.x > maxX) {
        p.x = maxX;
        p.vx = 0;
      }

      const targetTilt = (p.vx / effectiveSteerSpeed) * 0.22;
      p.tilt += (targetTilt - p.tilt) * Math.min(1, 20 * dt);

      if (Math.random() < 0.75) {
        eng.particles.push({
          x: p.x + p.width / 2 + (Math.random() - 0.5) * 8,
          y: p.y + p.height - 2,
          vx: (Math.random() - 0.5) * 24,
          vy: scrollSpeed * 0.45 + Math.random() * 50,
          size: 2 + Math.random() * 2,
          alpha: 0.75,
          decay: 3.2,
          color: p.shieldTimer > 0 ? '#34d399' : activeSkin.color,
        });
      }

      for (const line of eng.speedLines) {
        line.y += scrollSpeed * 1.25 * line.speed * dt;
        if (line.y > CANVAS_HEIGHT) {
          line.y = -line.length;
          line.x = TRACK_PADDING + 8 + Math.random() * (TRACK_WIDTH - 16);
        }
      }

      eng.obstacleTimer -= dt;
      if (eng.obstacleTimer <= 0) {
        spawnObstacleWave(scrollSpeed);
        const minInterval = Math.max(0.46, 1.05 - eng.elapsed * 0.011);
        eng.obstacleTimer = minInterval + Math.random() * 0.34;
      }

      eng.coinTimer -= dt;
      if (eng.coinTimer <= 0) {
        spawnCoinCluster();
        eng.coinTimer = 0.75 + Math.random() * 0.65;
      }

      eng.shieldTimerSpawn -= dt;
      if (eng.shieldTimerSpawn <= 0) {
        if (p.shieldTimer <= 0) {
          spawnShieldOrb();
        }
        eng.shieldTimerSpawn = 16 + Math.random() * 8;
      }

      eng.fireGunTimerSpawn -= dt;
      if (eng.fireGunTimerSpawn <= 0) {
        spawnFireGunPickup();
        eng.fireGunTimerSpawn = 4.2 + Math.random() * 2.6;
      }

      // Automatic & Manual Fire Gun update with ammo gating
      if (eng.fireCooldown > 0) eng.fireCooldown = Math.max(0, eng.fireCooldown - dt);
      if (eng.emptyWarningCooldown > 0) {
        eng.emptyWarningCooldown = Math.max(0, eng.emptyWarningCooldown - dt);
      }
      if (p.muzzleFlash > 0) p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);

      const wantsToFire = autoFireRef.current || keysRef.current.fire;
      if (wantsToFire && eng.fireCooldown <= 0) {
        if (eng.ammo > 0) {
          eng.ammo = Math.max(0, eng.ammo - 1);
          const isTriCannon = activeSkin.price >= 60000;
          const isTwinCannon = activeSkin.price >= 10000 && !isTriCannon;
          const centerX = p.x + p.width / 2;
          const gunY = p.y - 4;
          if (isTriCannon) {
            eng.bullets.push(
              {
                id: eng.nextEntityId++,
                x: centerX,
                y: gunY - 2,
                vy: -810,
                radius: 4.5,
                color: activeSkin.highlightColor,
              },
              {
                id: eng.nextEntityId++,
                x: centerX - 13,
                y: gunY + 10,
                vy: -790,
                radius: 3.8,
                color: activeSkin.color,
              },
              {
                id: eng.nextEntityId++,
                x: centerX + 13,
                y: gunY + 10,
                vy: -790,
                radius: 3.8,
                color: activeSkin.color,
              }
            );
          } else if (isTwinCannon) {
            eng.bullets.push(
              {
                id: eng.nextEntityId++,
                x: centerX - 10,
                y: gunY + 8,
                vy: -780,
                radius: 4,
                color: activeSkin.color,
              },
              {
                id: eng.nextEntityId++,
                x: centerX + 10,
                y: gunY + 8,
                vy: -780,
                radius: 4,
                color: activeSkin.color,
              }
            );
          } else {
            eng.bullets.push({
              id: eng.nextEntityId++,
              x: centerX,
              y: gunY,
              vy: -760,
              radius: 4.5,
              color: activeSkin.color,
            });
          }
          const baseInterval = keysRef.current.fire ? 0.2 : 0.27;
          eng.fireCooldown = Math.max(0.14, baseInterval / activeSkin.speedBonus);
          p.muzzleFlash = 0.085;
          sound.playShoot();

          if (eng.ammo === 0) {
            addFloatingText(centerX, p.y - 14, 'COLLECT FIRE GUN!', '#ff9f1c');
          }
        } else if (keysRef.current.fire && eng.emptyWarningCooldown <= 0) {
          eng.emptyWarningCooldown = 0.65;
          sound.playError();
          addFloatingText(p.x + p.width / 2, p.y - 12, 'COLLECT FIRE GUN!', '#ff9f1c');
        }
      }

      // Move bullets & check hits on Red Blocks
      for (let bi = eng.bullets.length - 1; bi >= 0; bi--) {
        const b = eng.bullets[bi];
        b.y += b.vy * dt;
        if (b.y < -20) {
          eng.bullets.splice(bi, 1);
          continue;
        }

        let hit = false;
        for (let oi = eng.obstacles.length - 1; oi >= 0; oi--) {
          const obs = eng.obstacles[oi];
          if (
            b.x + b.radius > obs.x &&
            b.x - b.radius < obs.x + obs.width &&
            b.y + b.radius > obs.y &&
            b.y - b.radius < obs.y + obs.height
          ) {
            hit = true;
            obs.hp -= 1;
            obs.hitFlash = 0.09;
            spawnBurst(b.x, b.y, '#ff9f1c', 6, 0.7);

            if (obs.hp <= 0) {
              const bx = obs.x + obs.width / 2;
              const by = obs.y + obs.height / 2;
              sound.playBlockDestroy();
              eng.scoreFloat += 25;
              spawnBurst(bx, by, '#ff2a55', 14, 1.05);
              spawnBurst(bx, by, '#ff9f1c', 8, 0.8);
              addFloatingText(bx, by - 8, '+25 BLAST!', '#ff9f1c');
              // Drop a golden coin when block is blasted
              eng.coins.push({
                id: eng.nextEntityId++,
                x: bx,
                y: by,
                radius: 12,
                spinPhase: 0,
                collected: false,
              });
              eng.obstacles.splice(oi, 1);
            }
            break;
          }
        }

        if (hit) {
          eng.bullets.splice(bi, 1);
        }
      }

      const hitPadX = 6;
      const hitPadY = 7;
      const px1 = p.x + hitPadX;
      const py1 = p.y + hitPadY;
      const px2 = p.x + p.width - hitPadX;
      const py2 = p.y + p.height - hitPadY;
      const playerCenterX = p.x + p.width / 2;
      const playerCenterY = p.y + p.height / 2;

      for (let i = eng.obstacles.length - 1; i >= 0; i--) {
        const obs = eng.obstacles[i];
        obs.y += scrollSpeed * obs.speedMultiplier * dt;
        obs.pulsePhase += dt * 5;
        if (obs.hitFlash > 0) obs.hitFlash = Math.max(0, obs.hitFlash - dt);

        const ox1 = obs.x + 2;
        const oy1 = obs.y + 2;
        const ox2 = obs.x + obs.width - 2;
        const oy2 = obs.y + obs.height - 2;

        const collided = px1 < ox2 && px2 > ox1 && py1 < oy2 && py2 > oy1;
        if (collided && p.invulnTimer <= 0) {
          if (p.shieldTimer > 0) {
            p.shieldTimer = 0;
            p.invulnTimer = 1.0;
            eng.shakeTimer = 0.2;
            eng.shakeMagnitude = 5;
            sound.playShieldBreak();
            spawnBurst(obs.x + obs.width / 2, obs.y + obs.height / 2, '#34d399', 18, 1.1);
            spawnBurst(obs.x + obs.width / 2, obs.y + obs.height / 2, '#ff2a55', 10, 0.9);
            addFloatingText(playerCenterX, p.y - 10, 'SHIELD SAVED!', '#34d399');
            eng.obstacles.splice(i, 1);
            continue;
          } else {
            triggerGameOver();
            return;
          }
        }

        if (!obs.nearMissed && obs.y > p.y + p.height * 0.4) {
          const horizGap =
            playerCenterX < obs.x
              ? obs.x - (p.x + p.width)
              : playerCenterX > obs.x + obs.width
                ? p.x - (obs.x + obs.width)
                : 999;

          if (horizGap >= 0 && horizGap <= 20 && obs.y < p.y + p.height + 16) {
            obs.nearMissed = true;
            eng.scoreFloat += 15;
            sound.playNearMiss();
            addFloatingText(playerCenterX, p.y - 8, '+15 CLOSE!', '#00f3ff');
          }
        }

        if (obs.y > CANVAS_HEIGHT + 60) {
          eng.obstacles.splice(i, 1);
        }
      }

      for (let i = eng.coins.length - 1; i >= 0; i--) {
        const coin = eng.coins[i];
        coin.y += scrollSpeed * 0.98 * dt;
        coin.spinPhase += dt * 6;

        const dx = playerCenterX - coin.x;
        const dy = playerCenterY - coin.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 62 && dist > 1) {
          coin.x += (dx / dist) * 230 * dt;
          coin.y += (dy / dist) * 230 * dt;
        }

        if (dist < coin.radius + 21) {
          const coinsEarned = Math.round(COINS_PER_PICKUP * activeSkin.coinMultiplier);
          eng.runCoins += coinsEarned;
          totalCoinsRef.current += coinsEarned;
          setTotalCoins(totalCoinsRef.current);
          saveWalletData({
            totalCoins: totalCoinsRef.current,
            unlockedCars: unlockedCarsRef.current,
            equippedCar: equippedCarRef.current,
          });

          eng.combo += 1;
          const scoreBonus = 10 + Math.min(eng.combo - 1, 8) * 5;
          eng.scoreFloat += scoreBonus;
          sound.playCoin(eng.combo);
          spawnBurst(coin.x, coin.y, '#ffd700', 11, 0.85);
          addFloatingText(coin.x, coin.y - 10, `+${coinsEarned} COINS`, '#ffd700');
          eng.coins.splice(i, 1);
          continue;
        }

        if (coin.y > CANVAS_HEIGHT + 40) {
          eng.combo = 0;
          eng.coins.splice(i, 1);
        }
      }

      for (let i = eng.shields.length - 1; i >= 0; i--) {
        const orb = eng.shields[i];
        orb.y += scrollSpeed * 0.94 * dt;
        orb.phase += dt * 4.5;

        const dist = Math.hypot(playerCenterX - orb.x, playerCenterY - orb.y);
        if (dist < orb.radius + 22) {
          p.shieldTimer = 9;
          sound.playShieldPickup();
          spawnBurst(orb.x, orb.y, '#34d399', 16, 1.0);
          addFloatingText(orb.x, orb.y - 12, 'SHIELD ON', '#34d399');
          eng.shields.splice(i, 1);
          continue;
        }

        if (orb.y > CANVAS_HEIGHT + 40) {
          eng.shields.splice(i, 1);
        }
      }

      // Fire Gun Pickups collection
      for (let i = eng.fireGunPickups.length - 1; i >= 0; i--) {
        const pickup = eng.fireGunPickups[i];
        pickup.y += scrollSpeed * 0.94 * dt;
        pickup.phase += dt * 5;

        const dist = Math.hypot(playerCenterX - pickup.x, playerCenterY - pickup.y);
        if (dist < pickup.radius + 23) {
          eng.ammo = Math.min(MAX_GUN_AMMO, eng.ammo + AMMO_PER_PICKUP);
          sound.playGunPickup();
          spawnBurst(pickup.x, pickup.y, '#ff9f1c', 16, 1.0);
          addFloatingText(pickup.x, pickup.y - 12, `FIRE GUN +${AMMO_PER_PICKUP}`, '#ff9f1c');
          eng.fireGunPickups.splice(i, 1);
          continue;
        }

        if (pickup.y > CANVAS_HEIGHT + 40) {
          eng.fireGunPickups.splice(i, 1);
        }
      }

      for (let i = eng.particles.length - 1; i >= 0; i--) {
        const pt = eng.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.alpha -= pt.decay * dt;
        if (pt.alpha <= 0) eng.particles.splice(i, 1);
      }

      for (let i = eng.floatingTexts.length - 1; i >= 0; i--) {
        const ft = eng.floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.alpha -= 1.45 * dt;
        if (ft.alpha <= 0) eng.floatingTexts.splice(i, 1);
      }

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.065) {
        hudSyncAccum = 0;
        const currentScore = Math.floor(eng.scoreFloat);
        setStats({
          score: currentScore,
          runCoins: eng.runCoins,
          ammo: eng.ammo,
          bestScore: Math.max(eng.bestScore, currentScore),
          speedLevel,
          combo: eng.combo,
          isNewBest: currentScore > eng.bestScore && eng.bestScore > 0,
        });
      }
    };

    const draw = () => {
      const eng = engineRef.current;
      const activeSkin = getCarById(equippedCarRef.current);

      ctx.save();
      ctx.scale(dpr, dpr);

      if (eng.shakeTimer > 0) {
        const mag = eng.shakeMagnitude * (eng.shakeTimer / 0.35);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // Track background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
      bgGrad.addColorStop(0, '#0d0f24');
      bgGrad.addColorStop(0.55, '#131636');
      bgGrad.addColorStop(1, '#1a1e47');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      ctx.fillStyle = 'rgba(0, 243, 255, 0.035)';
      ctx.fillRect(0, 0, TRACK_PADDING, CANVAS_HEIGHT);
      ctx.fillRect(CANVAS_WIDTH - TRACK_PADDING, 0, TRACK_PADDING, CANVAS_HEIGHT);

      ctx.strokeStyle = 'rgba(0, 243, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(TRACK_PADDING, 0);
      ctx.lineTo(TRACK_PADDING, CANVAS_HEIGHT);
      ctx.moveTo(CANVAS_WIDTH - TRACK_PADDING, 0);
      ctx.lineTo(CANVAS_WIDTH - TRACK_PADDING, CANVAS_HEIGHT);
      ctx.stroke();

      // Grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let y = eng.trackOffset - 60; y < CANVAS_HEIGHT; y += 60) {
        ctx.beginPath();
        ctx.moveTo(TRACK_PADDING, y);
        ctx.lineTo(CANVAS_WIDTH - TRACK_PADDING, y);
        ctx.stroke();
      }

      const laneWidth = TRACK_WIDTH / LANE_COUNT;
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.12)';
      ctx.lineWidth = 2;
      ctx.setLineDash([20, 40]);
      ctx.lineDashOffset = -eng.trackOffset;
      for (let l = 1; l < LANE_COUNT; l++) {
        const lx = TRACK_PADDING + l * laneWidth;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, CANVAS_HEIGHT);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      for (const line of eng.speedLines) {
        ctx.strokeStyle = `rgba(0, 243, 255, ${line.alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(line.x, line.y);
        ctx.lineTo(line.x, line.y + line.length);
        ctx.stroke();
      }

      // Coins
      for (const coin of eng.coins) {
        const scaleX = Math.max(0.22, Math.abs(Math.cos(coin.spinPhase)));
        ctx.save();
        ctx.translate(coin.x, coin.y);
        ctx.shadowColor = 'rgba(255, 215, 0, 0.65)';
        ctx.shadowBlur = 12;
        ctx.scale(scaleX, 1);

        const coinGrad = ctx.createRadialGradient(-3, -4, 2, 0, 0, coin.radius);
        coinGrad.addColorStop(0, '#fff7ae');
        coinGrad.addColorStop(0.55, '#ffd700');
        coinGrad.addColorStop(1, '#d97706');
        ctx.fillStyle = coinGrad;
        ctx.beginPath();
        ctx.arc(0, 0, coin.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, coin.radius - 3.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(3.5, 0);
        ctx.lineTo(0, 4.5);
        ctx.lineTo(-3.5, 0);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // Shield Orbs
      for (const orb of eng.shields) {
        ctx.save();
        ctx.translate(orb.x, orb.y);
        const pulse = 1 + Math.sin(orb.phase) * 0.08;
        ctx.scale(pulse, pulse);

        ctx.shadowColor = 'rgba(52, 211, 153, 0.75)';
        ctx.shadowBlur = 14;

        ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#a7f3d0';
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(5.5, -3.5);
        ctx.lineTo(5.5, 1.5);
        ctx.quadraticCurveTo(0, 7.5, 0, 7.5);
        ctx.quadraticCurveTo(0, 7.5, -5.5, 1.5);
        ctx.lineTo(-5.5, -3.5);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // Fire Gun Pickups
      for (const pickup of eng.fireGunPickups) {
        ctx.save();
        ctx.translate(pickup.x, pickup.y);
        const pulse = 1 + Math.sin(pickup.phase) * 0.1;
        ctx.scale(pulse, pulse);

        ctx.shadowColor = 'rgba(255, 123, 0, 0.85)';
        ctx.shadowBlur = 15;

        ctx.fillStyle = 'rgba(255, 123, 0, 0.25)';
        ctx.strokeStyle = '#ff9f1c';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, pickup.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Blaster flame symbol inside
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(5.5, 1);
        ctx.lineTo(2, 1);
        ctx.lineTo(3, 7);
        ctx.lineTo(-3, 7);
        ctx.lineTo(-2, 1);
        ctx.lineTo(-5.5, 1);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // Fire Gun Plasma Bolts
      for (const b of eng.bullets) {
        ctx.save();
        ctx.shadowColor = '#ff7b00';
        ctx.shadowBlur = 12;

        const boltGrad = ctx.createLinearGradient(b.x, b.y - 10, b.x, b.y + 10);
        boltGrad.addColorStop(0, '#fff7ae');
        boltGrad.addColorStop(0.5, '#ff7b00');
        boltGrad.addColorStop(1, b.color);

        ctx.fillStyle = boltGrad;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.radius * 0.85, b.radius * 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Red Hazard Blocks
      for (const obs of eng.obstacles) {
        ctx.save();
        const glowAlpha = 0.45 + Math.sin(obs.pulsePhase) * 0.15;
        ctx.shadowColor = `rgba(255, 42, 85, ${glowAlpha})`;
        ctx.shadowBlur = 14;

        const blockGrad = ctx.createLinearGradient(obs.x, obs.y, obs.x, obs.y + obs.height);
        if (obs.hitFlash > 0) {
          blockGrad.addColorStop(0, '#fff1f2');
          blockGrad.addColorStop(1, '#ff758f');
        } else {
          blockGrad.addColorStop(0, '#ff4d6d');
          blockGrad.addColorStop(1, '#c9184a');
        }
        ctx.fillStyle = blockGrad;
        drawRoundedRect(ctx, obs.x, obs.y, obs.width, obs.height, 6);
        ctx.fill();

        ctx.shadowBlur = 0;

        ctx.save();
        drawRoundedRect(ctx, obs.x + 2, obs.y + 2, obs.width - 4, obs.height - 4, 4);
        ctx.clip();
        ctx.fillStyle = 'rgba(15, 10, 24, 0.34)';
        for (let sx = -obs.height; sx < obs.width + obs.height; sx += 14) {
          ctx.beginPath();
          ctx.moveTo(obs.x + sx, obs.y + obs.height);
          ctx.lineTo(obs.x + sx + 6, obs.y + obs.height);
          ctx.lineTo(obs.x + sx + 14, obs.y);
          ctx.lineTo(obs.x + sx + 8, obs.y);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        ctx.strokeStyle = obs.hitFlash > 0 ? '#ffffff' : '#ff8fa3';
        ctx.lineWidth = 1.6;
        drawRoundedRect(ctx, obs.x, obs.y, obs.width, obs.height, 6);
        ctx.stroke();

        ctx.restore();
      }

      // Player Craft (styled with equipped skin!)
      if (stateRef.current !== 'GAME_OVER') {
        const p = eng.player;
        const blink = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0;

        if (!blink) {
          ctx.save();
          ctx.translate(p.x + p.width / 2, p.y + p.height / 2);
          ctx.rotate(p.tilt);

          if (p.shieldTimer > 0) {
            const shieldAlpha =
              p.shieldTimer < 2.5 ? 0.3 + Math.sin(p.shieldTimer * 16) * 0.2 : 0.45;
            ctx.strokeStyle = `rgba(52, 211, 153, ${shieldAlpha + 0.35})`;
            ctx.fillStyle = `rgba(16, 185, 129, ${shieldAlpha * 0.35})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, p.height * 0.66, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          // Twin / Triple Thruster Flame
          const flameH = (activeSkin.price >= 30000 ? 14 : 10) + Math.random() * 8;
          ctx.fillStyle = activeSkin.color;
          ctx.shadowColor = activeSkin.color;
          ctx.shadowBlur = activeSkin.price >= 60000 ? 18 : 14;
          ctx.beginPath();
          ctx.moveTo(-9, p.height / 2 - 4);
          ctx.lineTo(-5, p.height / 2 + flameH);
          ctx.lineTo(-1, p.height / 2 - 4);
          ctx.moveTo(1, p.height / 2 - 4);
          ctx.lineTo(5, p.height / 2 + flameH);
          ctx.lineTo(9, p.height / 2 - 4);
          if (activeSkin.price >= 60000) {
            ctx.moveTo(-3, p.height / 2 - 4);
            ctx.lineTo(0, p.height / 2 + flameH + 5);
            ctx.lineTo(3, p.height / 2 - 4);
          }
          ctx.fill();

          // Swept Aero Wing Fins for 30K+ Turbo Models
          if (activeSkin.price >= 30000) {
            ctx.fillStyle = activeSkin.secondaryColor;
            ctx.strokeStyle = activeSkin.highlightColor;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-p.width / 2 + 4, 2);
            ctx.lineTo(-p.width / 2 - 6, p.height / 2 - 4);
            ctx.lineTo(-p.width / 2 + 2, p.height / 2 - 6);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(p.width / 2 - 4, 2);
            ctx.lineTo(p.width / 2 + 6, p.height / 2 - 4);
            ctx.lineTo(p.width / 2 - 2, p.height / 2 - 6);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }

          // Craft Main Hull
          const hullGrad = ctx.createLinearGradient(0, -p.height / 2, 0, p.height / 2);
          hullGrad.addColorStop(0, activeSkin.highlightColor);
          hullGrad.addColorStop(0.42, activeSkin.color);
          hullGrad.addColorStop(1, activeSkin.secondaryColor);

          ctx.fillStyle = hullGrad;
          ctx.beginPath();
          ctx.moveTo(0, -p.height / 2);
          ctx.lineTo(p.width / 2, p.height / 2 - 8);
          ctx.lineTo(p.width / 2 - 5, p.height / 2);
          ctx.lineTo(6, p.height / 2 - 5);
          ctx.lineTo(-6, p.height / 2 - 5);
          ctx.lineTo(-p.width / 2 + 5, p.height / 2);
          ctx.lineTo(-p.width / 2, p.height / 2 - 8);
          ctx.closePath();
          ctx.fill();

          ctx.shadowBlur = 0;

          ctx.strokeStyle = activeSkin.highlightColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Cockpit Canopy
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.moveTo(0, -p.height / 2 + 12);
          ctx.lineTo(6.5, 4);
          ctx.lineTo(0, 9);
          ctx.lineTo(-6.5, 4);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.beginPath();
          ctx.moveTo(-1.5, -p.height / 2 + 15);
          ctx.lineTo(2, -p.height / 2 + 21);
          ctx.lineTo(-2.5, 2);
          ctx.closePath();
          ctx.fill();

          // Front Fire Gun Tip & Muzzle Flash
          ctx.fillStyle = '#ff7b00';
          ctx.fillRect(-2, -p.height / 2 - 3, 4, 5);
          if (activeSkin.price >= 10000) {
            ctx.fillRect(-13, -4, 3, 8);
            ctx.fillRect(10, -4, 3, 8);
          }

          if (p.muzzleFlash > 0) {
            ctx.fillStyle = '#fff3b0';
            ctx.shadowColor = '#ff7b00';
            ctx.shadowBlur = 16;
            ctx.beginPath();
            ctx.arc(0, -p.height / 2 - 6, 5.5, 0, Math.PI * 2);
            ctx.fill();
            if (activeSkin.price >= 60000) {
              ctx.beginPath();
              ctx.arc(-11.5, -5, 4, 0, Math.PI * 2);
              ctx.arc(11.5, -5, 4, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          ctx.restore();
        }
      }

      for (const pt of eng.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.alpha);
        ctx.fillStyle = pt.color;
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const ft of eng.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.alpha);
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = ft.color;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 6;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      update(dt);
      draw();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const updateCanvasPointer = (clientX: number) => {
    if (stateRef.current !== 'PLAYING' || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    pointerTargetXRef.current = Math.max(
      TRACK_PADDING,
      Math.min(CANVAS_WIDTH - TRACK_PADDING, relX)
    );
  };

  const handleLeftDown = (e: React.PointerEvent) => {
    e.preventDefault();
    pointerTargetXRef.current = null;
    keysRef.current.left = true;
  };

  const handleLeftUp = () => {
    keysRef.current.left = false;
  };

  const handleRightDown = (e: React.PointerEvent) => {
    e.preventDefault();
    pointerTargetXRef.current = null;
    keysRef.current.right = true;
  };

  const handleRightUp = () => {
    keysRef.current.right = false;
  };

  const isPlayActive = gameState === 'PLAYING' || gameState === 'PAUSED';

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-[420px] mx-auto select-none">
      {/* Main Arcade Container */}
      <div
        className={`relative w-full aspect-[2/3] rounded-2xl overflow-hidden border-2 border-[#00f3ff]/80 bg-[#12122b] ${
          isPlayActive ? 'max-h-[calc(100dvh-112px)]' : 'max-h-[calc(100dvh-28px)]'
        }`}
        style={{
          boxShadow: '0 0 32px rgba(0, 243, 255, 0.24), inset 0 0 24px rgba(0, 0, 0, 0.5)',
        }}
      >
        {/* Top Bar (Wallet & Controls) */}
        <header className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-[#090a15]/90 via-[#090a15]/50 to-transparent pointer-events-none">
          {isPlayActive ? (
            <div className="flex items-center gap-3.5">
              <div>
                <div className="text-[10px] font-medium tracking-wider text-slate-400">SCORE</div>
                <div className="font-mono-tabular text-base font-bold leading-tight text-[#00f3ff]">
                  {stats.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-medium tracking-wider text-slate-400">WALLET</div>
                <div className="font-mono-tabular text-base font-bold leading-tight text-[#ffd700] flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 shrink-0" />
                  {totalCoins.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-medium tracking-wider text-slate-400">AMMO</div>
                <div
                  className={`font-mono-tabular text-base font-bold leading-tight flex items-center gap-1 ${
                    stats.ammo > 0 ? 'text-[#ff9f1c]' : 'text-rose-400'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  {stats.ammo}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 pointer-events-auto">
              <div className="flex items-center gap-1.5 text-[#ffd700] font-mono-tabular font-bold text-base">
                <Coins className="w-4 h-4 shrink-0" />
                <span>{totalCoins.toLocaleString()}</span>
              </div>
              {stats.bestScore > 0 && (
                <>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-tabular text-xs text-slate-300">
                    Best {stats.bestScore.toLocaleString()}
                  </span>
                </>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 pointer-events-auto">
            {stats.combo >= 3 && gameState === 'PLAYING' && (
              <span className="font-mono-tabular text-xs font-bold text-[#ffd700] mr-1">
                {stats.combo}x
              </span>
            )}
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              className="flex items-center justify-center w-10 h-10 rounded-lg bg-[#161938]/85 border border-slate-700/80 text-slate-200 hover:border-[#00f3ff] hover:text-[#00f3ff] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00f3ff]"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            {isPlayActive && (
              <>
                <button
                  type="button"
                  onClick={togglePause}
                  aria-label={gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
                  title={gameState === 'PAUSED' ? 'Resume' : 'Pause'}
                  className="flex items-center justify-center w-10 h-10 rounded-lg bg-[#161938]/85 border border-slate-700/80 text-slate-200 hover:border-[#00f3ff] hover:text-[#00f3ff] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00f3ff]"
                >
                  {gameState === 'PAUSED' ? (
                    <Play className="w-4 h-4 fill-current" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={quitToHome}
                  aria-label="Quit game"
                  title="Quit Game"
                  className="flex items-center justify-center w-10 h-10 rounded-lg bg-[#161938]/85 border border-slate-700/80 text-slate-200 hover:border-[#ff2a55] hover:text-[#ff2a55] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ff2a55]"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Inline Toast Banner (replaces window.alert) */}
        {toast && (
          <div
            role="status"
            className={`absolute top-14 inset-x-4 z-40 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-center border shadow-lg transition-opacity ${
              toast.tone === 'success'
                ? 'bg-emerald-950/95 border-emerald-400/70 text-emerald-200'
                : toast.tone === 'error'
                  ? 'bg-rose-950/95 border-rose-400/70 text-rose-200'
                  : 'bg-slate-900/95 border-cyan-400/70 text-cyan-200'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Interactive Game Canvas */}
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (stateRef.current !== 'PLAYING') return;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateCanvasPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0 && stateRef.current === 'PLAYING') {
              updateCanvasPointer(e.clientX);
            }
          }}
          onPointerUp={() => {
            pointerTargetXRef.current = null;
          }}
          onPointerCancel={() => {
            pointerTargetXRef.current = null;
          }}
          className="block w-full h-full touch-none"
        />

        {/* 1. HOME SCREEN */}
        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 pt-14 text-center bg-[#090b1a]/88 backdrop-blur-xs">
            <h1
              className="font-display italic font-extrabold text-5xl tracking-tight text-[#00f3ff] mb-1.5"
              style={{ textShadow: '0 0 22px rgba(0, 243, 255, 0.55)' }}
            >
              NEON TURBO
            </h1>
            <p className="text-sm text-slate-300 max-w-[300px] leading-relaxed mb-5">
              Auto Fire Gun se Red blocks blast karein aur Coins ikattha karke Super Cars kharidein!
            </p>

            {/* Clear Non-Hue-Only Legend */}
            <div className="w-full max-w-[300px] grid grid-cols-4 gap-1.5 mb-6 py-2.5 px-2.5 rounded-xl bg-[#141736]/90 border border-slate-700/60">
              <div className="flex flex-col items-center gap-1">
                <div className="w-7 h-4 rounded bg-[#ff2a55] border border-[#ff8fa3]" />
                <span className="text-[10px] font-medium text-slate-300">Dodge</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <div className="w-4 h-4 rounded-full bg-[#ff7b00]/30 border border-[#ff7b00] flex items-center justify-center">
                  <Flame className="w-2.5 h-2.5 text-[#ff9f1c]" />
                </div>
                <span className="text-[10px] font-medium text-slate-300">Auto Fire</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <div className="w-4 h-4 rounded-full bg-[#ffd700] border-2 border-[#fef08a]" />
                <span className="text-[10px] font-medium text-slate-300">+10 Coins</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <div className="w-4 h-4 rounded-full bg-emerald-500/30 border border-emerald-400 flex items-center justify-center">
                  <Shield className="w-2.5 h-2.5 text-emerald-300" />
                </div>
                <span className="text-[10px] font-medium text-slate-300">Shield</span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 w-full max-w-[270px]">
              <button
                type="button"
                onClick={startGame}
                className="w-full py-3.5 rounded-full font-display text-xl font-bold tracking-wide text-[#060913] bg-gradient-to-r from-[#00f3ff] to-[#38bdf8] hover:brightness-110 active:scale-95 transition-transform cursor-pointer whitespace-nowrap flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-white"
                style={{ boxShadow: '0 0 20px rgba(0, 243, 255, 0.5)' }}
              >
                <Play className="w-5 h-5 fill-current" />
                PLAY GAME
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={openShop}
                  className="py-3 rounded-full font-display text-base font-bold tracking-wide text-[#090a15] bg-gradient-to-r from-[#ffd700] to-[#f59e0b] hover:brightness-110 active:scale-95 transition-transform cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-white"
                  style={{ boxShadow: '0 0 14px rgba(255, 215, 0, 0.3)' }}
                >
                  <ShoppingCart className="w-4 h-4" />
                  SHOP
                </button>
                <button
                  type="button"
                  onClick={openLeaderboard}
                  className="py-3 rounded-full font-display text-base font-bold tracking-wide text-slate-100 bg-[#1a1f45] border border-[#00f3ff]/60 hover:border-[#00f3ff] hover:text-[#00f3ff] active:scale-95 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Trophy className="w-4 h-4 text-[#ffd700]" />
                  RANKS
                </button>
              </div>

              <button
                type="button"
                onClick={watchAd}
                className="w-full py-2.5 rounded-full font-display text-base font-bold tracking-wide text-[#04120c] bg-gradient-to-r from-[#00e676] to-[#38bdf8] hover:brightness-110 active:scale-95 transition-transform cursor-pointer whitespace-nowrap flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-white"
              >
                <Tv className="w-4 h-4" />
                WATCH AD (+{AD_REWARD_COINS} COINS)
              </button>
            </div>

            <p className="mt-4 text-xs text-slate-400">
              Active Car:{' '}
              <span className="font-semibold" style={{ color: getCarById(equippedCar).color }}>
                {getCarById(equippedCar).name}
              </span>
            </p>
          </div>
        )}

        {/* 2. CAR GARAGE / TURBO SHOP SCREEN */}
        {gameState === 'SHOP' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-between p-5 pt-16 text-center bg-[#090b1a]/94 backdrop-blur-xs">
            <div className="w-full flex-1 flex flex-col min-h-0">
              <h2 className="font-display text-3xl font-extrabold tracking-wide text-[#ffd700]">
                TURBO SHOP
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 mb-3">
                10k se 250k tak Super Turbo Cars unlock karein
              </p>

              <div className="space-y-2.5 flex-1 overflow-y-auto pr-1 min-h-0">
                {SHOP_CARS.map((car) => {
                  const isUnlocked = unlockedCars.includes(car.id);
                  const isEquipped = equippedCar === car.id;

                  return (
                    <div
                      key={car.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                        isEquipped
                          ? 'bg-[#1a1f45] border-[#00e676]/70'
                          : car.price >= 10000
                            ? 'bg-[#19193d] border-[#ffd700]/35'
                            : 'bg-[#141736] border-slate-700/70'
                      }`}
                    >
                      {/* Car preview swatch */}
                      <div
                        className="w-8 h-11 rounded-md shrink-0 flex items-center justify-center border border-white/25"
                        style={{
                          background: `linear-gradient(180deg, ${car.highlightColor} 0%, ${car.color} 55%, ${car.secondaryColor} 100%)`,
                          boxShadow: `0 0 12px ${car.color}88`,
                        }}
                      >
                        <div className="w-3 h-4 rounded-xs bg-[#090a15]/75" />
                      </div>

                      <div className="flex-1 text-left min-w-0">
                        <div className="text-sm font-semibold text-slate-100 truncate">
                          {car.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {car.tierLabel}
                        </div>
                        <div className="text-xs font-mono-tabular text-[#ffd700]">
                          {isUnlocked ? 'Owned' : `${car.price.toLocaleString()} Coins`}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleShopAction(car.id)}
                        className={`px-3.5 py-2 rounded-full text-xs font-bold tracking-wide whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-transform flex items-center gap-1 ${
                          isEquipped
                            ? 'bg-[#00e676] text-[#04120c]'
                            : isUnlocked
                              ? 'bg-[#00f3ff] text-[#060913]'
                              : totalCoins >= car.price
                                ? 'bg-[#ffd700] text-[#090a15]'
                                : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {isEquipped ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            EQUIPPED
                          </>
                        ) : isUnlocked ? (
                          'EQUIP'
                        ) : (
                          `Buy (${car.price >= 1000 ? `${car.price / 1000}k` : car.price})`
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="w-full max-w-[260px] flex flex-col gap-2 pt-3">
              <button
                type="button"
                onClick={watchAd}
                className="w-full py-2.5 rounded-full font-display text-base font-bold tracking-wide text-[#04120c] bg-gradient-to-r from-[#00e676] to-[#38bdf8] hover:brightness-110 active:scale-95 transition-transform cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
              >
                <Tv className="w-4 h-4" />
                FREE +{AD_REWARD_COINS} COINS (AD)
              </button>
              <button
                type="button"
                onClick={quitToHome}
                className="w-full py-2.5 rounded-full text-sm font-semibold text-slate-200 bg-[#181c3f] border border-slate-600/80 hover:border-[#00f3ff] hover:text-[#00f3ff] active:scale-95 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" />
                HOME
              </button>
            </div>
          </div>
        )}

        {/* 2B. LEADERBOARD SCREEN */}
        {gameState === 'LEADERBOARD' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-between p-5 pt-16 text-center bg-[#090b1a]/94 backdrop-blur-xs">
            <div className="w-full flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-center gap-2">
                <Trophy className="w-6 h-6 text-[#ffd700]" />
                <h2 className="font-display text-3xl font-extrabold tracking-wide text-[#00f3ff]">
                  LEADERBOARD
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 mb-3">
                Top runs aur driver records
              </p>

              {/* Editable Racer Name */}
              <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-xl bg-[#141736] border border-slate-700/70">
                <label htmlFor="racer-name" className="text-xs text-slate-400 shrink-0">
                  Driver:
                </label>
                <input
                  id="racer-name"
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => handlePlayerNameChange(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full bg-transparent text-sm font-semibold text-slate-100 focus:outline-none placeholder:text-slate-500"
                />
              </div>

              {/* Ranked Runs List */}
              {leaderboard.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 rounded-xl bg-[#141736]/75 border border-slate-700/60">
                  <Trophy className="w-9 h-9 text-slate-600 mb-2" />
                  <p className="text-sm font-medium text-slate-300">Abhi tak koi record nahi hai</p>
                  <p className="text-xs text-slate-400 mt-1 mb-4">
                    Race khelein aur apna pehla high score banayein!
                  </p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="px-6 py-2.5 rounded-full font-display text-base font-bold tracking-wide text-[#060913] bg-gradient-to-r from-[#00f3ff] to-[#38bdf8] hover:brightness-110 active:scale-95 transition-transform cursor-pointer"
                  >
                    PLAY NOW
                  </button>
                </div>
              ) : (
                <div className="space-y-2 overflow-y-auto pr-1 max-h-[300px]">
                  {leaderboard.map((entry, idx) => {
                    const rank = idx + 1;
                    const car = getCarById(entry.carId);
                    const isLatest = entry.id === lastRunId;
                    const rankColor =
                      rank === 1
                        ? 'text-[#ffd700]'
                        : rank === 2
                          ? 'text-slate-200'
                          : rank === 3
                            ? 'text-amber-400'
                            : 'text-slate-400';

                    return (
                      <div
                        key={entry.id}
                        className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border ${
                          isLatest
                            ? 'bg-[#1a224a] border-[#00f3ff]/80'
                            : rank === 1
                              ? 'bg-[#1a183b] border-[#ffd700]/45'
                              : 'bg-[#141736] border-slate-700/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`font-mono-tabular text-sm font-bold w-6 text-left shrink-0 ${rankColor}`}
                          >
                            #{rank}
                          </span>
                          <span
                            className="w-2.5 h-5 rounded-xs shrink-0"
                            style={{
                              backgroundColor: car.color,
                              boxShadow: `0 0 8px ${car.color}88`,
                            }}
                            title={car.name}
                          />
                          <div className="text-left min-w-0">
                            <div className="text-sm font-semibold text-slate-100 truncate">
                              {entry.name}
                              {isLatest && (
                                <span className="ml-1.5 text-[10px] font-bold text-[#00f3ff]">
                                  NEW
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {car.name} · +{entry.coins} coins
                            </div>
                          </div>
                        </div>

                        <div className="font-mono-tabular text-sm font-bold text-[#00f3ff] shrink-0">
                          {entry.score.toLocaleString()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="w-full max-w-[280px] flex flex-col gap-2 pt-3">
              {leaderboard.length > 0 &&
                (confirmClear ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleClearLeaderboard}
                      className="py-2 rounded-full text-xs font-bold text-white bg-[#ff2a55] hover:brightness-110 active:scale-95 transition-transform cursor-pointer"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="py-2 rounded-full text-xs font-semibold text-slate-200 bg-[#181c3f] border border-slate-600/80 hover:border-slate-400 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="w-full py-2 rounded-full text-xs font-semibold text-slate-300 bg-[#181c3f] border border-slate-700 hover:border-[#ff2a55] hover:text-[#ff6b8b] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Records
                  </button>
                ))}
              <button
                type="button"
                onClick={quitToHome}
                className="w-full py-2.5 rounded-full text-sm font-semibold text-slate-200 bg-[#181c3f] border border-slate-600/80 hover:border-[#00f3ff] hover:text-[#00f3ff] active:scale-95 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" />
                HOME
              </button>
            </div>
          </div>
        )}

        {/* 3. PAUSE OVERLAY */}
        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-[#090b1a]/82 backdrop-blur-xs">
            <h2 className="font-display text-4xl font-extrabold tracking-wide text-slate-100 mb-6">
              PAUSED
            </h2>
            <div className="flex flex-col gap-3 w-full max-w-[220px]">
              <button
                type="button"
                onClick={togglePause}
                className="w-full py-3 rounded-full font-display text-lg font-bold tracking-wide text-[#060913] bg-gradient-to-r from-[#00f3ff] to-[#38bdf8] hover:brightness-110 active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={startGame}
                className="w-full py-2.5 rounded-full text-sm font-semibold text-slate-200 bg-[#181c3f] border border-slate-600/80 hover:border-[#00f3ff] hover:text-[#00f3ff] active:scale-95 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={quitToHome}
                className="w-full py-2.5 rounded-full text-sm font-semibold text-[#ff6b8b] bg-[#181c3f] border border-slate-600/80 hover:border-[#ff2a55] hover:text-[#ff2a55] active:scale-95 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Quit Game
              </button>
            </div>
          </div>
        )}

        {/* 4. GAME OVER OVERLAY */}
        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 pt-12 text-center bg-[#090b1a]/90 backdrop-blur-xs">
            <h2
              className="font-display italic font-extrabold text-5xl tracking-tight text-[#ff2a55] mb-1"
              style={{ textShadow: '0 0 20px rgba(255, 42, 85, 0.55)' }}
            >
              CRASHED!
            </h2>

            {stats.isNewBest ? (
              <p className="text-xs font-bold tracking-widest text-[#ffd700] mb-4">
                NEW HIGH SCORE{lastRunRank > 0 ? ` · RANK #${lastRunRank}` : ''}
              </p>
            ) : (
              <p className="text-sm text-slate-400 mb-4">
                {lastRunRank > 0
                  ? `Leaderboard Rank #${lastRunRank}`
                  : 'Red block se takkar ho gayi!'}
              </p>
            )}

            <div className="w-full max-w-[260px] rounded-xl bg-[#141736]/95 border border-slate-700/70 p-4 mb-5 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Final Score</span>
                <span className="font-mono-tabular text-lg font-bold text-[#00f3ff]">
                  {stats.score.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Run Coins</span>
                <span className="font-mono-tabular text-lg font-bold text-[#ffd700]">
                  +{stats.runCoins}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between text-xs">
                <span className="text-slate-400">Best Score</span>
                <span className="font-mono-tabular font-semibold text-slate-200">
                  {stats.bestScore.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2.5 w-full max-w-[260px]">
              <button
                type="button"
                onClick={startGame}
                className="w-full py-3 rounded-full font-display text-xl font-bold tracking-wide text-[#060913] bg-gradient-to-r from-[#00f3ff] to-[#38bdf8] hover:brightness-110 active:scale-95 transition-transform cursor-pointer whitespace-nowrap flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-white"
                style={{ boxShadow: '0 0 20px rgba(0, 243, 255, 0.5)' }}
              >
                <RotateCcw className="w-5 h-5" />
                PLAY AGAIN
              </button>

              <button
                type="button"
                onClick={watchAd}
                className="w-full py-2.5 rounded-full font-display text-base font-bold tracking-wide text-[#04120c] bg-gradient-to-r from-[#00e676] to-[#38bdf8] hover:brightness-110 active:scale-95 transition-transform cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
              >
                <Tv className="w-4 h-4" />
                WATCH AD (+{AD_REWARD_COINS} COINS)
              </button>

              <div className="grid grid-cols-3 gap-2 w-full">
                <button
                  type="button"
                  onClick={openShop}
                  className="py-2.5 rounded-full text-xs font-bold text-[#ffd700] bg-[#181c3f] border border-slate-600/80 hover:border-[#ffd700] active:scale-95 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  SHOP
                </button>
                <button
                  type="button"
                  onClick={openLeaderboard}
                  className="py-2.5 rounded-full text-xs font-bold text-slate-100 bg-[#181c3f] border border-slate-600/80 hover:border-[#00f3ff] hover:text-[#00f3ff] active:scale-95 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
                >
                  <Trophy className="w-3.5 h-3.5 text-[#ffd700]" />
                  RANKS
                </button>
                <button
                  type="button"
                  onClick={quitToHome}
                  className="py-2.5 rounded-full text-xs font-bold text-slate-200 bg-[#181c3f] border border-slate-600/80 hover:border-[#00f3ff] hover:text-[#00f3ff] active:scale-95 transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
                >
                  <Home className="w-3.5 h-3.5" />
                  HOME
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 5. SIMULATED REWARDED AD SCREEN */}
        {adActive && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center bg-[#04050c]/96">
            <h2 className="font-display text-3xl font-extrabold tracking-wider text-[#00e676]">
              SPONSORED AD
            </h2>
            <div className="w-12 h-12 my-6 rounded-full border-4 border-[#1f244d] border-t-[#00e676] animate-spin" />
            <p className="text-base font-medium text-slate-200">
              Reward milne mein{' '}
              <span className="font-mono-tabular font-bold text-[#ffd700]">{adSecondsLeft}</span>{' '}
              seconds...
            </p>
            <p className="text-xs text-slate-400 mt-2">
              Complete hone par +{AD_REWARD_COINS} Coins wallet mein add honge
            </p>
          </div>
        )}
      </div>

      {/* Tactile Steering + Fire Gun Controls (Only shown during active gameplay) */}
      {isPlayActive && (
        <div className="grid grid-cols-3 gap-2.5 w-full mt-3">
          <button
            type="button"
            onPointerDown={handleLeftDown}
            onPointerUp={handleLeftUp}
            onPointerLeave={handleLeftUp}
            onPointerCancel={handleLeftUp}
            aria-label="Steer Left"
            className="flex items-center justify-center gap-1.5 h-14 rounded-xl bg-[#151838] border-2 border-[#00f3ff]/75 text-[#00f3ff] font-display text-lg font-bold tracking-wider hover:bg-[#1c214d] active:scale-[0.97] active:bg-[#00f3ff]/15 transition-all cursor-pointer touch-none select-none focus-visible:outline-2 focus-visible:outline-white"
          >
            <ArrowLeft className="w-5 h-5" />
            LEFT
          </button>
          <button
            type="button"
            onClick={toggleAutoFire}
            aria-label={autoFire ? 'Turn off automatic fire' : 'Turn on automatic fire'}
            aria-pressed={autoFire}
            className={`flex items-center justify-center gap-1.5 h-14 rounded-xl border-2 font-display text-base font-bold tracking-wider transition-all cursor-pointer touch-none select-none focus-visible:outline-2 focus-visible:outline-white ${
              autoFire && stats.ammo > 0
                ? 'bg-[#2a1219] border-[#ff7b00] text-[#ff9f1c] hover:bg-[#3b1922] active:scale-[0.97]'
                : autoFire
                  ? 'bg-[#231526] border-[#ff9f1c]/50 text-[#ff9f1c]/80 hover:bg-[#2d1a30]'
                  : 'bg-[#1a1626] border-slate-600/70 text-slate-400 hover:border-slate-400'
            }`}
            style={
              autoFire && stats.ammo > 0
                ? { boxShadow: '0 0 14px rgba(255, 123, 0, 0.28)' }
                : undefined
            }
          >
            <Flame className="w-4 h-4 shrink-0" />
            <span>
              {autoFire
                ? stats.ammo > 0
                  ? `AUTO (${stats.ammo})`
                  : 'AUTO · 0'
                : 'AUTO OFF'}
            </span>
          </button>
          <button
            type="button"
            onPointerDown={handleRightDown}
            onPointerUp={handleRightUp}
            onPointerLeave={handleRightUp}
            onPointerCancel={handleRightUp}
            aria-label="Steer Right"
            className="flex items-center justify-center gap-1.5 h-14 rounded-xl bg-[#151838] border-2 border-[#00f3ff]/75 text-[#00f3ff] font-display text-lg font-bold tracking-wider hover:bg-[#1c214d] active:scale-[0.97] active:bg-[#00f3ff]/15 transition-all cursor-pointer touch-none select-none focus-visible:outline-2 focus-visible:outline-white"
          >
            RIGHT
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
};
