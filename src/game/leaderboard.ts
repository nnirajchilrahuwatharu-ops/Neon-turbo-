import { CarId } from './types';

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  coins: number;
  carId: CarId;
  createdAt: number;
}

const STORAGE_LEADERBOARD = 'neon_turbo_leaderboard';
const STORAGE_PLAYER_NAME = 'neon_turbo_player_name';
const MAX_ENTRIES = 25;

export function loadPlayerName(): string {
  try {
    const saved = localStorage.getItem(STORAGE_PLAYER_NAME);
    if (saved && saved.trim().length > 0) {
      return saved.trim().slice(0, 18);
    }
  } catch {
    // Ignore storage errors
  }
  return 'Turbo Racer';
}

export function savePlayerName(name: string): string {
  const cleaned = name.trim().slice(0, 18) || 'Turbo Racer';
  try {
    localStorage.setItem(STORAGE_PLAYER_NAME, cleaned);
  } catch {
    // Ignore storage errors
  }
  return cleaned;
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_LEADERBOARD);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is LeaderboardEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.score === 'number' &&
          typeof item.coins === 'number' &&
          typeof item.carId === 'string' &&
          typeof item.createdAt === 'number'
      )
      .sort((a, b) => b.score - a.score || b.coins - a.coins)
      .slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function recordLeaderboardRun(
  entry: Omit<LeaderboardEntry, 'id' | 'createdAt'>
): { entries: LeaderboardEntry[]; newEntryId: string; rank: number } {
  const existing = loadLeaderboard();
  const newEntry: LeaderboardEntry = {
    ...entry,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };

  const next = [...existing, newEntry]
    .sort((a, b) => b.score - a.score || b.coins - a.coins)
    .slice(0, MAX_ENTRIES);

  try {
    localStorage.setItem(STORAGE_LEADERBOARD, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }

  const rankIndex = next.findIndex((item) => item.id === newEntry.id);
  return {
    entries: next,
    newEntryId: newEntry.id,
    rank: rankIndex >= 0 ? rankIndex + 1 : 0,
  };
}

export function clearLeaderboard(): LeaderboardEntry[] {
  try {
    localStorage.removeItem(STORAGE_LEADERBOARD);
  } catch {
    // Ignore storage errors
  }
  return [];
}
