import type { Attempt, ReviewComment, Settings } from '../types';

const PREFIX = 'crp:';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode / quota) - ignore */
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  model: 'claude-opus-5-5',
  effort: 'high',
  allowHints: false,
  enforceTimer: true,
};

export const loadSettings = (): Settings => ({ ...DEFAULT_SETTINGS, ...read<Partial<Settings>>('settings', {}) });
export const saveSettings = (s: Settings) => write('settings', s);

export interface Draft {
  startedAt: number;
  comments: ReviewComment[];
}

export const loadDraft = (assessmentId: string): Draft | null => read<Draft | null>(`draft:${assessmentId}`, null);
export const saveDraft = (assessmentId: string, draft: Draft) => write(`draft:${assessmentId}`, draft);
export const clearDraft = (assessmentId: string) => remove(`draft:${assessmentId}`);

export const loadAttempts = (): Attempt[] => read<Attempt[]>('attempts', []);
export function saveAttempt(attempt: Attempt): void {
  const all = loadAttempts().filter((a) => a.id !== attempt.id);
  all.push(attempt);
  write('attempts', all);
}
export const getAttempt = (id: string) => loadAttempts().find((a) => a.id === id);
export function deleteAttempt(id: string): void {
  write('attempts', loadAttempts().filter((a) => a.id !== id));
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
