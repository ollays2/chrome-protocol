// Carte de secteur à embranchements (façon Slay the Spire), déterministe.
import type { Rng } from '../rng';

export type NodeType = 'combat' | 'elite' | 'shop' | 'workshop' | 'event' | 'chest' | 'boss';

export interface MapNode {
  id: string;
  row: number;
  /** Position horizontale normalisée (0..1). */
  x: number;
  type: NodeType;
  next: string[];
}

export interface SectorMap {
  sector: number;
  rows: number;
  nodes: MapNode[];
  /** Chemin parcouru (ids). */
  visited: string[];
}

export const MAP_ROWS = 6;

export const NODE_WEIGHTS: Record<Exclude<NodeType, 'boss'>, number> = {
  combat: 45,
  elite: 12,
  event: 13,
  shop: 12,
  workshop: 10,
  chest: 8,
};

export const NODE_LABELS: Record<NodeType, string> = {
  combat: 'Combat',
  elite: 'Élite',
  shop: 'Marchand',
  workshop: 'Atelier',
  event: 'Événement',
  chest: 'Coffre',
  boss: 'Boss',
};

function pickType(rng: Rng, row: number, prevTypes: Set<NodeType>, eliteBonus = 0): NodeType {
  if (row === 0) return 'combat';
  if (row === MAP_ROWS - 1) return rng.chance(0.5) ? 'shop' : 'workshop';
  const entries = (Object.entries(NODE_WEIGHTS) as [Exclude<NodeType, 'boss'>, number][]).filter(([t]) => {
    if (t === 'elite' && row < 2) return false;
    // Pas de marchand/atelier juste après un autre
    if ((t === 'shop' || t === 'workshop') && prevTypes.has(t)) return false;
    return true;
  });
  return rng.weighted(entries, ([t, w]) => (t === 'elite' ? w * (1 + eliteBonus) : w))[0];
}

export function generateSectorMap(sector: number, rng: Rng, opts: { eliteBonus?: number } = {}): SectorMap {
  const nodes: MapNode[] = [];
  const rows: MapNode[][] = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    const width = r === 0 ? rng.int(2, 3) : rng.int(2, 4);
    const row: MapNode[] = [];
    for (let i = 0; i < width; i++) {
      const x = (i + 1) / (width + 1) + rng.range(-0.04, 0.04);
      row.push({ id: `s${sector}r${r}n${i}`, row: r, x, type: 'combat', next: [] });
    }
    rows.push(row);
  }
  const boss: MapNode = { id: `s${sector}boss`, row: MAP_ROWS, x: 0.5, type: 'boss', next: [] };

  // Liens sans croisement : chaque nœud va vers les nœuds proches de la rangée suivante
  for (let r = 0; r < MAP_ROWS - 1; r++) {
    const a = rows[r];
    const b = rows[r + 1];
    for (let i = 0; i < a.length; i++) {
      const lo = Math.floor((i * b.length) / a.length);
      const hi = Math.max(lo, Math.ceil(((i + 1) * b.length) / a.length) - 1);
      for (let j = lo; j <= hi; j++) a[i].next.push(b[j].id);
      // Embranchement supplémentaire occasionnel
      if (rng.chance(0.35) && hi + 1 < b.length && i === a.length - 1) a[i].next.push(b[hi + 1].id);
    }
    // Chaque nœud de la rangée suivante doit être atteignable
    for (let j = 0; j < b.length; j++) {
      if (!a.some((n) => n.next.includes(b[j].id))) {
        const nearest = a.reduce((best, n) => (Math.abs(n.x - b[j].x) < Math.abs(best.x - b[j].x) ? n : best), a[0]);
        nearest.next.push(b[j].id);
      }
    }
  }
  for (const n of rows[MAP_ROWS - 1]) n.next.push(boss.id);

  // Types de salles
  for (let r = 0; r < MAP_ROWS; r++) {
    for (const n of rows[r]) {
      const prev = new Set<NodeType>(rows[r - 1]?.filter((p) => p.next.includes(n.id)).map((p) => p.type) ?? []);
      n.type = pickType(rng, r, prev, opts.eliteBonus);
    }
    // Garantir au moins un combat dans les premières rangées
    if (r <= 2 && !rows[r].some((n) => n.type === 'combat')) rows[r][0].type = 'combat';
  }
  // Au moins une élite dans le secteur (récompense en Noyaux)
  const mid = rows.slice(2, MAP_ROWS - 1).flat();
  if (!mid.some((n) => n.type === 'elite') && mid.length > 0) rng.pick(mid).type = 'elite';

  for (const row of rows) nodes.push(...row);
  nodes.push(boss);
  return { sector, rows: MAP_ROWS + 1, nodes, visited: [] };
}

export function getNode(map: SectorMap, id: string): MapNode | undefined {
  return map.nodes.find((n) => n.id === id);
}

/** Nœuds accessibles depuis la position actuelle. */
export function availableNodes(map: SectorMap, currentId: string | null): MapNode[] {
  if (!currentId) return map.nodes.filter((n) => n.row === 0);
  const cur = getNode(map, currentId);
  return cur ? cur.next.map((id) => getNode(map, id)!).filter(Boolean) : [];
}

/** Vérifie que tous les nœuds sont atteignables depuis la rangée 0 et mènent au boss. */
export function isMapConnected(map: SectorMap): boolean {
  const reach = new Set<string>(map.nodes.filter((n) => n.row === 0).map((n) => n.id));
  for (let r = 0; r < map.rows; r++) {
    for (const n of map.nodes.filter((x) => x.row === r && reach.has(x.id))) for (const id of n.next) reach.add(id);
  }
  return map.nodes.every((n) => reach.has(n.id)) && map.nodes.filter((n) => n.row < MAP_ROWS).every((n) => n.next.length > 0);
}
