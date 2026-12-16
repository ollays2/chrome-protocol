// Construction d'une salle : décor néon, murs, couvertures destructibles, pièges,
// ligne de vue et champ de flux pour la navigation des ennemis.
import Phaser from 'phaser';
import { TILE, Tile, tileAt, trapState, type RoomLayout, type TrapDef } from '../../core/map/roomGen';
import type { SectorDef } from '../../data/sectors';
import type { Rng } from '../../core/rng';

export interface Cover {
  col: number;
  row: number;
  hp: number;
  img: Phaser.Physics.Arcade.Image;
}

export class Arena {
  walls: Phaser.Physics.Arcade.StaticGroup;
  covers: Phaser.Physics.Arcade.StaticGroup;
  coverMap = new Map<number, Cover>();
  width: number;
  height: number;
  private flow: Int32Array;
  private flowAge = 99;
  private trapGfx: Phaser.GameObjects.Graphics;
  /** Dégâts infligés récemment par les pièges (anti-spam par cible). */
  trapHits = new WeakMap<object, number>();

  constructor(private scene: Phaser.Scene, public layout: RoomLayout, public sector: SectorDef, rng: Rng) {
    this.width = layout.cols * TILE;
    this.height = layout.rows * TILE;
    this.walls = scene.physics.add.staticGroup();
    this.covers = scene.physics.add.staticGroup();
    this.flow = new Int32Array(layout.cols * layout.rows).fill(-1);
    this.drawBackground(rng);
    this.buildWalls();
    this.buildCovers();
    this.trapGfx = scene.add.graphics().setDepth(1.5).setBlendMode(Phaser.BlendModes.ADD);
    scene.physics.world.setBounds(0, 0, this.width, this.height);
  }

  private drawBackground(rng: Rng): void {
    const { layout, sector } = this;
    const key = 'room_bg';
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    const g = this.scene.make.graphics({}, false);
    g.fillStyle(sector.floor, 1);
    g.fillRect(0, 0, this.width, this.height);
    // Grille fine + grille majeure
    g.lineStyle(1, sector.color, 0.06);
    for (let c = 0; c <= layout.cols; c++) g.lineBetween(c * TILE, 0, c * TILE, this.height);
    for (let r = 0; r <= layout.rows; r++) g.lineBetween(0, r * TILE, this.width, r * TILE);
    g.lineStyle(1, sector.color, 0.12);
    for (let c = 0; c <= layout.cols; c += 5) g.lineBetween(c * TILE, 0, c * TILE, this.height);
    for (let r = 0; r <= layout.rows; r += 5) g.lineBetween(0, r * TILE, this.width, r * TILE);
    // Décor au sol : plaques, flaques luminescentes, inscriptions
    for (let i = 0; i < 26; i++) {
      const c = rng.int(1, layout.cols - 2);
      const r = rng.int(1, layout.rows - 2);
      if (tileAt(layout, c, r) !== Tile.Floor) continue;
      const x = c * TILE;
      const y = r * TILE;
      const kind = rng.int(0, 3);
      if (kind === 0) {
        g.fillStyle(sector.accent, 0.05);
        g.fillCircle(x + TILE / 2, y + TILE / 2, rng.range(20, 50));
      } else if (kind === 1) {
        g.lineStyle(1, sector.color, 0.15);
        g.strokeRect(x + 6, y + 6, TILE - 12, TILE - 12);
        g.lineBetween(x + 6, y + 6, x + TILE - 6, y + TILE - 6);
      } else if (kind === 2) {
        g.fillStyle(sector.color, 0.12);
        for (let k = 0; k < 4; k++) g.fillRect(x + 8 + k * 9, y + 20, 5, 8);
      } else {
        g.lineStyle(2, sector.accent, 0.1);
        g.strokeCircle(x + TILE / 2, y + TILE / 2, 16);
      }
    }
    // Murs : fusion en rectangles par rangée, remplissage sombre et contour lumineux
    for (const rect of this.wallRects()) {
      g.fillStyle(0x000000, 1);
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
      g.fillStyle(sector.color, 0.06);
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        if (tileAt(layout, c, r) !== Tile.Wall) continue;
        const x = c * TILE;
        const y = r * TILE;
        // Contour uniquement sur les faces exposées
        const edges: [boolean, number, number, number, number][] = [
          [tileAt(layout, c, r - 1) !== Tile.Wall, x, y, x + TILE, y],
          [tileAt(layout, c, r + 1) !== Tile.Wall, x, y + TILE, x + TILE, y + TILE],
          [tileAt(layout, c - 1, r) !== Tile.Wall, x, y, x, y + TILE],
          [tileAt(layout, c + 1, r) !== Tile.Wall, x + TILE, y, x + TILE, y + TILE],
        ];
        for (const [exposed, x1, y1, x2, y2] of edges) {
          if (!exposed) continue;
          for (let i = 3; i >= 1; i--) {
            g.lineStyle(2 + i * 3, sector.color, 0.06);
            g.lineBetween(x1, y1, x2, y2);
          }
          g.lineStyle(2, sector.color, 0.9);
          g.lineBetween(x1, y1, x2, y2);
        }
      }
    }
    g.generateTexture(key, this.width, this.height);
    g.destroy();
    this.scene.add.image(0, 0, key).setOrigin(0).setDepth(0);
  }

  /** Rectangles de murs fusionnés horizontalement. */
  wallRects(): { x: number; y: number; w: number; h: number }[] {
    const out: { x: number; y: number; w: number; h: number }[] = [];
    const { layout } = this;
    for (let r = 0; r < layout.rows; r++) {
      let c = 0;
      while (c < layout.cols) {
        if (tileAt(layout, c, r) === Tile.Wall) {
          const start = c;
          while (c < layout.cols && tileAt(layout, c, r) === Tile.Wall) c++;
          out.push({ x: start * TILE, y: r * TILE, w: (c - start) * TILE, h: TILE });
        } else c++;
      }
    }
    return out;
  }

  private buildWalls(): void {
    for (const r of this.wallRects()) {
      const img = this.walls.create(r.x + r.w / 2, r.y + r.h / 2, 'pixel') as Phaser.Physics.Arcade.Image;
      img.setDisplaySize(r.w, r.h).setVisible(false);
      img.refreshBody();
    }
  }

  private coverTexture(): string {
    const key = `cover_${this.sector.id}`;
    if (!this.scene.textures.exists(key)) {
      const g = this.scene.make.graphics({}, false);
      const col = this.sector.accent;
      g.fillStyle(0x000000, 0.9);
      g.fillRect(4, 4, TILE - 8, TILE - 8);
      g.fillStyle(col, 0.12);
      g.fillRect(4, 4, TILE - 8, TILE - 8);
      g.lineStyle(6, col, 0.12);
      g.strokeRect(4, 4, TILE - 8, TILE - 8);
      g.lineStyle(2, col, 0.9);
      g.strokeRect(4, 4, TILE - 8, TILE - 8);
      g.lineStyle(1, col, 0.4);
      g.lineBetween(8, 8, TILE - 8, TILE - 8);
      g.lineBetween(TILE - 8, 8, 8, TILE - 8);
      g.generateTexture(key, TILE, TILE);
      g.destroy();
    }
    return key;
  }

  private buildCovers(): void {
    const key = this.coverTexture();
    const { layout } = this;
    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        if (tileAt(layout, c, r) !== Tile.Cover) continue;
        const img = this.covers.create(c * TILE + TILE / 2, r * TILE + TILE / 2, key) as Phaser.Physics.Arcade.Image;
        img.setDepth(3);
        img.refreshBody();
        const cover: Cover = { col: c, row: r, hp: 60 * this.sector.hpMult, img };
        img.setData('cover', cover);
        this.coverMap.set(r * layout.cols + c, cover);
      }
    }
  }

  /** Inflige des dégâts à une couverture ; renvoie true si elle est détruite. */
  damageCover(cover: Cover, amount: number, onDestroy: (x: number, y: number) => void): boolean {
    cover.hp -= amount;
    cover.img.setTintFill(0xffffff);
    this.scene.time.delayedCall(50, () => cover.img.active && cover.img.clearTint());
    if (cover.hp > 0) {
      cover.img.setAlpha(0.5 + 0.5 * Math.min(1, cover.hp / (60 * this.sector.hpMult)));
      return false;
    }
    const { layout } = this;
    layout.tiles[cover.row * layout.cols + cover.col] = Tile.Floor;
    this.coverMap.delete(cover.row * layout.cols + cover.col);
    onDestroy(cover.img.x, cover.img.y);
    cover.img.destroy();
    this.flowAge = 99;
    return true;
  }

  isSolidAt(x: number, y: number): boolean {
    const t = tileAt(this.layout, Math.floor(x / TILE), Math.floor(y / TILE));
    return t === Tile.Wall || t === Tile.Cover;
  }

  isWalkable(x: number, y: number): boolean {
    return !this.isSolidAt(x, y);
  }

  hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.ceil(d / 14);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.isSolidAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return false;
    }
    return true;
  }

  /** Recalcule le champ de flux (BFS) vers la cible, au plus toutes les 0,25 s. */
  updateFlow(dt: number, tx: number, ty: number): void {
    this.flowAge += dt;
    if (this.flowAge < 0.25) return;
    this.flowAge = 0;
    const { layout } = this;
    const { cols, rows } = layout;
    this.flow.fill(-1);
    const sc = Math.floor(tx / TILE);
    const sr = Math.floor(ty / TILE);
    if (sc < 0 || sr < 0 || sc >= cols || sr >= rows) return;
    const queue = new Int32Array(cols * rows);
    let head = 0;
    let tail = 0;
    const start = sr * cols + sc;
    this.flow[start] = 0;
    queue[tail++] = start;
    while (head < tail) {
      const idx = queue[head++];
      const c = idx % cols;
      const r = (idx / cols) | 0;
      const nd = this.flow[idx] + 1;
      const n4 = [idx - 1, idx + 1, idx - cols, idx + cols];
      const ok = [c > 0, c < cols - 1, r > 0, r < rows - 1];
      for (let k = 0; k < 4; k++) {
        if (!ok[k]) continue;
        const ni = n4[k];
        if (this.flow[ni] !== -1) continue;
        const t = layout.tiles[ni];
        if (t === Tile.Wall || t === Tile.Cover) continue;
        this.flow[ni] = nd;
        queue[tail++] = ni;
      }
    }
  }

  flowDirection(x: number, y: number): { x: number; y: number } | null {
    const { cols, rows } = this.layout;
    const c = Math.floor(x / TILE);
    const r = Math.floor(y / TILE);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return null;
    let best = -1;
    let bestD = this.flow[r * cols + c];
    if (bestD < 0) bestD = 1e9;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const d = this.flow[nr * cols + nc];
        if (d < 0) continue;
        // Diagonale seulement si les deux cases adjacentes sont libres (pas de coupe de coin)
        if (dr && dc && (this.flow[r * cols + nc] < 0 || this.flow[nr * cols + c] < 0)) continue;
        if (d < bestD) {
          bestD = d;
          best = nr * cols + nc;
        }
      }
    }
    if (best < 0) return null;
    const bx = (best % cols) * TILE + TILE / 2;
    const by = ((best / cols) | 0) * TILE + TILE / 2;
    const dx = bx - x;
    const dy = by - y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  }

  /** Dessine les pièges et renvoie la liste des zones actives (pour les dégâts). */
  updateTraps(time: number): { rect: Phaser.Geom.Rectangle; trap: TrapDef }[] {
    const g = this.trapGfx;
    g.clear();
    const active: { rect: Phaser.Geom.Rectangle; trap: TrapDef }[] = [];
    for (const trap of this.layout.traps) {
      const st = trapState(trap, time);
      if (trap.type === 'shock') {
        for (const cell of trap.cells ?? []) {
          if (tileAt(this.layout, cell.col, cell.row) !== Tile.Shock) continue;
          const x = cell.col * TILE;
          const y = cell.row * TILE;
          if (st === 'on') {
            g.fillStyle(0x48c8ff, 0.25 + Math.random() * 0.15);
            g.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
            g.lineStyle(2, 0xffffff, 0.8);
            const zx = x + Math.random() * TILE;
            g.lineBetween(zx, y + 4, x + Math.random() * TILE, y + TILE - 4);
            active.push({ rect: new Phaser.Geom.Rectangle(x, y, TILE, TILE), trap });
          } else if (st === 'warn') {
            g.fillStyle(0x48c8ff, Math.floor(time * 12) % 2 === 0 ? 0.18 : 0.05);
            g.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
          } else {
            g.lineStyle(1, 0x48c8ff, 0.25);
            g.strokeRect(x + 6, y + 6, TILE - 12, TILE - 12);
          }
        }
      } else {
        const y = (trap.row ?? 0) * TILE + TILE / 2;
        const x1 = (trap.colStart ?? 0) * TILE;
        const x2 = ((trap.colEnd ?? 0) + 1) * TILE;
        // Émetteurs aux extrémités
        g.fillStyle(0xff3b3b, 0.9);
        g.fillRect(x1 + 2, y - 8, 8, 16);
        g.fillRect(x2 - 10, y - 8, 8, 16);
        if (st === 'on') {
          g.lineStyle(14, 0xff3b3b, 0.15);
          g.lineBetween(x1, y, x2, y);
          g.lineStyle(4, 0xff3b3b, 0.9);
          g.lineBetween(x1, y, x2, y);
          g.lineStyle(1.5, 0xffffff, 1);
          g.lineBetween(x1, y, x2, y);
          active.push({ rect: new Phaser.Geom.Rectangle(x1, y - 7, x2 - x1, 14), trap });
        } else if (st === 'warn') {
          g.lineStyle(1, 0xff3b3b, Math.floor(time * 14) % 2 === 0 ? 0.7 : 0.2);
          g.lineBetween(x1, y, x2, y);
        }
      }
    }
    return active;
  }

  tileCenter(col: number, row: number): { x: number; y: number } {
    return { x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 };
  }
}
