export type GameState =
  | 'TITLE_MENU'
  | 'SHOP'
  | 'LEADERBOARD'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER';

export type CarId =
  | 'cyan'
  | 'gold'
  | 'green'
  | 'purple'
  | 'turbo10k'
  | 'hyper15k'
  | 'apex20k'
  | 'titan30k'
  | 'vortex40k'
  | 'nova60k'
  | 'quantum100k'
  | 'godspeed250k';

export interface CarSkin {
  id: CarId;
  name: string;
  tierLabel: string;
  color: string;
  secondaryColor: string;
  highlightColor: string;
  price: number;
  coinMultiplier: number;
  speedBonus: number;
}

export interface Player {
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  tilt: number;
  shieldTimer: number;
  invulnTimer: number;
  muzzleFlash: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vy: number;
  radius: number;
  color: string;
}

export interface Obstacle {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  speedMultiplier: number;
  nearMissed: boolean;
  pulsePhase: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
}

export interface Coin {
  id: number;
  x: number;
  y: number;
  radius: number;
  spinPhase: number;
  collected: boolean;
}

export interface ShieldOrb {
  id: number;
  x: number;
  y: number;
  radius: number;
  phase: number;
}

export interface FireGunPickup {
  id: number;
  x: number;
  y: number;
  radius: number;
  phase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  alpha: number;
}

export interface SpeedLine {
  x: number;
  y: number;
  length: number;
  speed: number;
  alpha: number;
}

export interface GameStats {
  score: number;
  runCoins: number;
  ammo: number;
  bestScore: number;
  speedLevel: number;
  combo: number;
  isNewBest: boolean;
}
