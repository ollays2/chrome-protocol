// Génération des salles à partir des modèles ASCII (logique pure, déterministe).
import { ROOM_TEMPLATES, type RoomTemplate } from '../../data/roomTemplates';
import type { Rng } from '../rng';

export const TILE = 48;

export enum Tile {
  Floor = 0,
  Wall = 1,
  Cover = 2,
  Shock = 3,
}

export interface TrapDef {
  type: 'laser' | 'shock';
  /** Laser : rangée de la barrière ; choc : liste de cases. */
  row?: number;
  colStart?: number;
  colEnd?: number;
  cells?: { col: number; row: number }[];
  period: number;
  phase: number;
  /** Fraction de la période pendant laquelle le piège est actif. */
  duty: number;
}

export interface RoomLayout {
  templateId: string;
  cols: number;
  rows: number;
  tiles: Tile[];
  spawns: { col: number; row: number }[];
  playerStart: { col: number; row: number };
  traps: TrapDef[];
}

export function tileAt(layout: RoomLayout, col: number, row: number): Tile {
  if (col < 0 || row < 0 || col >= layout.cols || row >= layout.rows) return Tile.Wall;
  return layout.tiles[row * layout.cols + col];
}

function mirror(rows: string[], h: boolean, v: boolean): string[] {
  let out = rows.slice();
  if (v) out = out.reverse();
  if (h) out = out.map((r) => r.split('').reverse().join(''));
  return out;
}

export function buildRoom(template: RoomTemplate, rng: Rng): RoomLayout {
  // Le départ joueur est à gauche dans les modèles : on ne retourne que verticalement
  // pour les salles de combat, horizontalement aussi pour varier (le joueur arrive alors à droite).
  const rows = mirror(template.rows, template.kind === 'combat' && rng.chance(0.5), rng.chance(0.5));
  const nRows = rows.length;
  const nCols = rows[0].length;
  const tiles: Tile[] = new Array(nRows * nCols).fill(Tile.Floor);
  const spawns: { col: number; row: number }[] = [];
  let playerStart = { col: 1, row: Math.floor(nRows / 2) };
  const shockCells: { col: number; row: number }[] = [];
  const laserRows: { row: number; col: number }[] = [];

  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const ch = rows[r][c] ?? '#';
      let t = Tile.Floor;
      switch (ch) {
        case '#': t = Tile.Wall; break;
        case 'C': t = Tile.Cover; break;
        case 'c': t = rng.chance(0.5) ? Tile.Cover : Tile.Floor; break;
        case 'o': t = rng.chance(0.4) ? Tile.Wall : Tile.Floor; break;
        case 'E': t = Tile.Shock; shockCells.push({ col: c, row: r }); break;
        case 'S': spawns.push({ col: c, row: r }); break;
        case 'P': playerStart = { col: c, row: r }; break;
        case 'L': laserRows.push({ row: r, col: c }); break;
      }
      tiles[r * nCols + c] = t;
    }
  }

  const traps: TrapDef[] = [];
  if (shockCells.length > 0) {
    traps.push({ type: 'shock', cells: shockCells, period: rng.range(4, 6), phase: rng.range(0, 3), duty: 0.4 });
  }
  for (const l of laserRows) {
    // La barrière va de l'émetteur jusqu'au premier mur rencontré
    let end = l.col + 1;
    const dir = l.col < nCols / 2 ? 1 : -1;
    end = l.col + dir;
    while (end > 0 && end < nCols - 1 && tiles[l.row * nCols + end] !== Tile.Wall) end += dir;
    traps.push({
      type: 'laser',
      row: l.row,
      colStart: Math.min(l.col, end - dir),
      colEnd: Math.max(l.col, end - dir),
      period: rng.range(3.5, 5),
      phase: rng.range(0, 2),
      duty: 0.35,
    });
  }
  return { templateId: template.id, cols: nCols, rows: nRows, tiles, spawns, playerStart, traps };
}

export function generateRoom(kind: RoomTemplate['kind'], rng: Rng): RoomLayout {
  const pool = ROOM_TEMPLATES.filter((t) => t.kind === kind);
  return buildRoom(rng.pick(pool), rng);
}

/** État d'un piège à un instant donné : 'off', 'warn' (signal) ou 'on'. */
export function trapState(trap: TrapDef, time: number): 'off' | 'warn' | 'on' {
  const p = (((time + trap.phase) % trap.period) + trap.period) % trap.period / trap.period;
  const onStart = 1 - trap.duty;
  const warnStart = onStart - 0.8 / trap.period;
  if (p >= onStart) return 'on';
  if (p >= warnStart) return 'warn';
  return 'off';
}
