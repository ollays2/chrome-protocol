// Sauvegarde : localStorage, export/import base64, versions et migrations.
import { createMeta, META_VERSION, type MetaSave } from '../meta/meta';
import { RUN_VERSION, type RunState } from '../run/runState';

export const META_KEY = 'chrome-protocol/meta';
export const RUN_KEY = 'chrome-protocol/run';

/** Interface minimale de stockage (localStorage ou stockage en mémoire pour les tests). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStore implements KeyValueStore {
  private data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

type AnyRecord = Record<string, unknown>;

/**
 * Migrations successives : MIGRATIONS[n] transforme une sauvegarde de version n en version n+1.
 * v1 → v2 : « noyaux » renommé en « cores », ajout des utilitaires et du niveau d'alerte max.
 */
export const MIGRATIONS: Record<number, (d: AnyRecord) => AnyRecord> = {
  1: (d) => {
    const out: AnyRecord = { ...d };
    if ('noyaux' in out) {
      out.cores = out.noyaux;
      delete out.noyaux;
    }
    out.utilities ??= {};
    out.maxAlertLevel ??= 0;
    out.version = 2;
    return out;
  },
};

export function migrateMeta(raw: AnyRecord): MetaSave {
  let d = { ...raw };
  let v = typeof d.version === 'number' ? d.version : 1;
  while (v < META_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Aucune migration depuis la version ${v}`);
    d = m(d);
    v = d.version as number;
  }
  if (v > META_VERSION) throw new Error(`Sauvegarde trop récente (v${v})`);
  // Complète les champs manquants avec les valeurs par défaut (robustesse)
  const base = createMeta();
  const merged = { ...base, ...d } as MetaSave;
  merged.codex = { ...base.codex, ...(d.codex as object) };
  merged.stats = { ...base.stats, ...(d.stats as object) };
  return merged;
}

export function loadMeta(store: KeyValueStore): MetaSave {
  try {
    const raw = store.getItem(META_KEY);
    if (!raw) return createMeta();
    return migrateMeta(JSON.parse(raw));
  } catch {
    return createMeta();
  }
}

export function saveMeta(store: KeyValueStore, meta: MetaSave): void {
  store.setItem(META_KEY, JSON.stringify(meta));
}

export function loadRun(store: KeyValueStore): RunState | null {
  try {
    const raw = store.getItem(RUN_KEY);
    if (!raw) return null;
    const run = JSON.parse(raw) as RunState;
    if (run.version !== RUN_VERSION || run.over) return null;
    return run;
  } catch {
    return null;
  }
}

export function saveRun(store: KeyValueStore, run: RunState | null): void {
  if (!run) store.removeItem(RUN_KEY);
  else store.setItem(RUN_KEY, JSON.stringify(run));
}

// --- Export / import -----------------------------------------------------------

function toBase64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Somme de contrôle simple pour détecter les copier-coller tronqués. */
function checksum(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function exportSave(meta: MetaSave, run: RunState | null): string {
  const json = JSON.stringify({ meta, run });
  return `CP1.${checksum(json)}.${toBase64(json)}`;
}

export function importSave(code: string): { meta: MetaSave; run: RunState | null } {
  const parts = code.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'CP1') throw new Error('Format de sauvegarde invalide');
  const json = fromBase64(parts[2]);
  if (checksum(json) !== parts[1]) throw new Error('Sauvegarde corrompue (somme de contrôle)');
  const data = JSON.parse(json) as { meta: AnyRecord; run: RunState | null };
  return { meta: migrateMeta(data.meta), run: data.run && data.run.version === RUN_VERSION ? data.run : null };
}
