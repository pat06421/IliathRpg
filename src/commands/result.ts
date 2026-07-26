import type { CommandResult } from '../game/GameState';

export function ok(lines: string | string[]): CommandResult {
  return { lines: Array.isArray(lines) ? lines : [lines] };
}
