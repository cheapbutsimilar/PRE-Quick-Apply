import { createStore } from '../store/createStore';
import type { ReleaseInfo } from './release';

/** Persisted update-check state (shared by the panel and the palette window). */
export interface UpdateState {
  /** Last check attempt (success or failure) — drives the 12 h rate limit. */
  lastCheckedAt: number | null;
  /** Latest published release seen on the last successful check. */
  latest: ReleaseInfo | null;
  /** Version the user dismissed in the banner (still shown in Settings). */
  dismissed: string | null;
  /** Error message of the last failed check. */
  error: string | null;
}

export const INITIAL_UPDATE_STATE: UpdateState = { lastCheckedAt: null, latest: null, dismissed: null, error: null };

export const updateStore = createStore<UpdateState>(INITIAL_UPDATE_STATE, 'update', (raw) => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<UpdateState>;
  return {
    lastCheckedAt: typeof r.lastCheckedAt === 'number' ? r.lastCheckedAt : null,
    latest: r.latest && typeof r.latest === 'object' && typeof r.latest.version === 'string' ? r.latest : null,
    dismissed: typeof r.dismissed === 'string' ? r.dismissed : null,
    error: typeof r.error === 'string' ? r.error : null,
  };
});

export type UpdatePhase = 'idle' | 'checking' | 'downloading' | 'installing' | 'installed' | 'error';

/** Live progress of the check / 1-click update (not persisted). */
export interface UpdateRun {
  phase: UpdatePhase;
  /** 0–1 while downloading when the size is known, else null. */
  progress: number | null;
  /** Version being installed / installed. */
  version: string | null;
  message: string | null;
}

export const IDLE_RUN: UpdateRun = { phase: 'idle', progress: null, version: null, message: null };

export const updateRunStore = createStore<UpdateRun>(IDLE_RUN);
