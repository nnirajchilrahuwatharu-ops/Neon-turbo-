import { CarId, CarSkin } from './types';

export const SHOP_CARS: CarSkin[] = [
  {
    id: 'cyan',
    name: 'Cyber Cyan',
    tierLabel: 'Starter · 1x Coins',
    color: '#00f3ff',
    secondaryColor: '#0284c7',
    highlightColor: '#cffafe',
    price: 0,
    coinMultiplier: 1,
    speedBonus: 1,
  },
  {
    id: 'gold',
    name: 'Golden Beast',
    tierLabel: 'Sport · 1x Coins',
    color: '#ffd700',
    secondaryColor: '#d97706',
    highlightColor: '#fef9c3',
    price: 100,
    coinMultiplier: 1,
    speedBonus: 1.04,
  },
  {
    id: 'green',
    name: 'Toxic Viper',
    tierLabel: 'Street · 1.5x Coins',
    color: '#00e676',
    secondaryColor: '#059669',
    highlightColor: '#bbf7d0',
    price: 250,
    coinMultiplier: 1.5,
    speedBonus: 1.07,
  },
  {
    id: 'purple',
    name: 'Phantom Purple',
    tierLabel: 'Pro · 2x Coins',
    color: '#d500f9',
    secondaryColor: '#7e22ce',
    highlightColor: '#f3e8ff',
    price: 500,
    coinMultiplier: 2,
    speedBonus: 1.1,
  },
  {
    id: 'turbo10k',
    name: 'Inferno 10K Turbo',
    tierLabel: '10K Turbo · 3x Coins',
    color: '#ff5e1a',
    secondaryColor: '#b91c1c',
    highlightColor: '#fed7aa',
    price: 10000,
    coinMultiplier: 3,
    speedBonus: 1.15,
  },
  {
    id: 'hyper15k',
    name: 'Plasma 15K Hyper',
    tierLabel: '15K Turbo · 4x Coins',
    color: '#e879f9',
    secondaryColor: '#2563eb',
    highlightColor: '#fae8ff',
    price: 15000,
    coinMultiplier: 4,
    speedBonus: 1.2,
  },
  {
    id: 'apex20k',
    name: 'Omega 20K Apex',
    tierLabel: '20K Turbo · 5x Coins',
    color: '#ffffff',
    secondaryColor: '#00f3ff',
    highlightColor: '#ffd700',
    price: 20000,
    coinMultiplier: 5,
    speedBonus: 1.25,
  },
  {
    id: 'titan30k',
    name: 'Titan 30K Nova',
    tierLabel: '30K Turbo · 6x Coins',
    color: '#ff2a85',
    secondaryColor: '#9d174d',
    highlightColor: '#fde047',
    price: 30000,
    coinMultiplier: 6,
    speedBonus: 1.3,
  },
  {
    id: 'vortex40k',
    name: 'Vortex 40K Bolt',
    tierLabel: '40K Turbo · 7x Coins',
    color: '#38bdf8',
    secondaryColor: '#4338ca',
    highlightColor: '#e0f2fe',
    price: 40000,
    coinMultiplier: 7,
    speedBonus: 1.35,
  },
  {
    id: 'nova60k',
    name: 'Solaris 60K Blaze',
    tierLabel: '60K Tri-Gun · 8x Coins',
    color: '#facc15',
    secondaryColor: '#dc2626',
    highlightColor: '#fef9c3',
    price: 60000,
    coinMultiplier: 8,
    speedBonus: 1.4,
  },
  {
    id: 'quantum100k',
    name: 'Quantum 100K Reactor',
    tierLabel: '100K Tri-Gun · 10x Coins',
    color: '#2dd4bf',
    secondaryColor: '#7e22ce',
    highlightColor: '#f0fdfa',
    price: 100000,
    coinMultiplier: 10,
    speedBonus: 1.45,
  },
  {
    id: 'godspeed250k',
    name: 'Eclipse 250K Godspeed',
    tierLabel: '250K Ultimate · 15x Coins',
    color: '#fde047',
    secondaryColor: '#be123c',
    highlightColor: '#ffffff',
    price: 250000,
    coinMultiplier: 15,
    speedBonus: 1.52,
  },
];

const STORAGE_WALLET_COINS = 'neon_coins';
const STORAGE_UNLOCKED_CARS = 'neon_unlocked';
const STORAGE_EQUIPPED_CAR = 'neon_equipped';

export interface WalletData {
  totalCoins: number;
  unlockedCars: CarId[];
  equippedCar: CarId;
}

export function loadWalletData(): WalletData {
  let totalCoins = 50;
  let unlockedCars: CarId[] = ['cyan'];
  let equippedCar: CarId = 'cyan';

  try {
    const rawCoins = localStorage.getItem(STORAGE_WALLET_COINS);
    if (rawCoins !== null) {
      const parsed = parseInt(rawCoins, 10);
      if (Number.isFinite(parsed) && parsed >= 0) {
        totalCoins = parsed;
      }
    }

    const rawUnlocked = localStorage.getItem(STORAGE_UNLOCKED_CARS);
    if (rawUnlocked) {
      const parsed = JSON.parse(rawUnlocked);
      if (Array.isArray(parsed) && parsed.length > 0) {
        unlockedCars = parsed.filter((id): id is CarId =>
          SHOP_CARS.some((c) => c.id === id)
        );
        if (!unlockedCars.includes('cyan')) {
          unlockedCars.unshift('cyan');
        }
      }
    }

    const rawEquipped = localStorage.getItem(STORAGE_EQUIPPED_CAR) as CarId | null;
    if (rawEquipped && unlockedCars.includes(rawEquipped)) {
      equippedCar = rawEquipped;
    }
  } catch {
    // Fallback to defaults if storage is unavailable
  }

  return { totalCoins, unlockedCars, equippedCar };
}

export function saveWalletData(data: WalletData): void {
  try {
    localStorage.setItem(STORAGE_WALLET_COINS, String(data.totalCoins));
    localStorage.setItem(STORAGE_UNLOCKED_CARS, JSON.stringify(data.unlockedCars));
    localStorage.setItem(STORAGE_EQUIPPED_CAR, data.equippedCar);
  } catch {
    // Ignore storage errors
  }
}

export function getCarById(id: CarId): CarSkin {
  return SHOP_CARS.find((c) => c.id === id) || SHOP_CARS[0];
}
