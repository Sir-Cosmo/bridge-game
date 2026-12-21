/**
 * Progress, saved bridges and settings, kept in the browser (localStorage).
 * Storage can be full, switched off or throw in private windows: every access is wrapped,
 * and the game simply forgets when it can't remember.
 */
const PREFIX = 'bridge-game:v1:';

export interface LevelProgress {
  passed: boolean;
  /** cheapest bridge that got everyone across */
  bestCost: number | null;
}

export interface Settings {
  muted: boolean;
  stressView: boolean;
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // full or blocked: nothing to do
  }
}

export function loadProgress(): Record<string, LevelProgress> {
  return read<Record<string, LevelProgress>>('progress') ?? {};
}

/** Records a passed level; returns true when this is the cheapest bridge so far. */
export function recordPass(levelId: string, cost: number): boolean {
  const all = loadProgress();
  const prev = all[levelId];
  const best = prev?.bestCost === null || prev?.bestCost === undefined || cost < prev.bestCost;
  all[levelId] = { passed: true, bestCost: best ? cost : prev!.bestCost };
  write('progress', all);
  return best;
}

export function loadDesign(levelId: string): unknown {
  return read<unknown>(`design:${levelId}`);
}

export function saveDesign(levelId: string, design: unknown): void {
  write(`design:${levelId}`, design);
}

export function loadSettings(): Settings {
  return { muted: false, stressView: true, ...(read<Partial<Settings>>('settings') ?? {}) };
}

export function saveSettings(settings: Settings): void {
  write('settings', settings);
}

export function hintSeen(levelId: string): boolean {
  return read<boolean>(`hint:${levelId}`) === true;
}

export function markHintSeen(levelId: string): void {
  write(`hint:${levelId}`, true);
}
