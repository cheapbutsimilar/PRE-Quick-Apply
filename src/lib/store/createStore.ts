import { useSyncExternalStore } from 'react';

export interface Store<T> {
  get(): T;
  set(next: T | ((prev: T) => T)): void;
  subscribe(listener: () => void): () => void;
  reset(): void;
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** Tiny external store. With `key`, state is persisted to localStorage and synced across windows (panel ↔ palette). */
export function createStore<T>(initial: T, key?: string, sanitize: (raw: unknown) => T = (r) => r as T): Store<T> {
  const storageKey = key ? `pqa:${key}` : null;
  const listeners = new Set<() => void>();

  const read = (): T => {
    if (!storageKey) return initial;
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? sanitize(JSON.parse(raw)) : initial;
    } catch {
      return initial;
    }
  };

  let state = read();
  const emit = () => listeners.forEach((l) => l());

  if (storageKey && typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== storageKey) return;
      state = read();
      emit();
    });
  }

  return {
    get: () => state,
    set(next) {
      state = typeof next === 'function' ? (next as (p: T) => T)(state) : next;
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(state));
        } catch {
          /* quota / private mode */
        }
      }
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reset() {
      state = initial;
      if (storageKey) localStorage.removeItem(storageKey);
      emit();
    },
  };
}
