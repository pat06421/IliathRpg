import type { GameState } from '../game/GameState';
import type { SaveData } from '../world/types';

const SAVE_KEY = 'iliath_save_v10';

export function saveGame(game: GameState): string {
  const data = game.toSave();
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  return 'Game saved.';
}

export function loadSave(): SaveData | null {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as SaveData;
    if (data.version !== 10 || typeof data.seed !== 'number') return null;
    return data;
  } catch {
    return null;
  }
}

export function hasSave(): boolean {
  return loadSave() !== null;
}
