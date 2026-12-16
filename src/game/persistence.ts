// Accès à la sauvegarde du navigateur (localStorage), avec repli en mémoire.
import { MemoryStore, loadMeta, loadRun, saveMeta, saveRun, type KeyValueStore } from '../core/save/save';
import type { MetaSave } from '../core/meta/meta';
import type { RunState } from '../core/run/runState';

function storage(): KeyValueStore {
  try {
    const k = '__cp_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return new MemoryStore();
  }
}

export const store: KeyValueStore = storage();

export function readMeta(): MetaSave {
  return loadMeta(store);
}

export function writeMeta(meta: MetaSave): void {
  saveMeta(store, meta);
}

export function readRun(): RunState | null {
  return loadRun(store);
}

export function writeRun(run: RunState | null): void {
  saveRun(store, run);
}
