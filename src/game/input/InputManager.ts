// Entrées clavier/souris/manette.
// Le clavier est lu par `KeyboardEvent.code` (position physique de la touche) : ZQSD sur AZERTY
// et WASD sur QWERTY correspondent aux mêmes codes KeyW/KeyA/KeyS/KeyD. Aucune détection n'est
// nécessaire pour jouer ; la disposition sert uniquement à afficher les bons libellés.
import Phaser from 'phaser';

export type KeyboardLayout = 'auto' | 'azerty' | 'qwerty';

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  /** Direction de visée (normalisée) et position monde du viseur. */
  aimX: number;
  aimY: number;
  aimWorldX: number;
  aimWorldY: number;
  firePrimary: boolean;
  fireSecondary: boolean;
  dashPressed: boolean;
  skillPressed: boolean;
  interactPressed: boolean;
  pausePressed: boolean;
  swapPressed: boolean;
  usingGamepad: boolean;
}

const BINDINGS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  dash: ['Space', 'ShiftLeft'],
  skill: ['KeyE'],
  interact: ['KeyF'],
  pause: ['Escape', 'KeyP'],
  swap: ['KeyR', 'KeyQ'],
} as const;

let detectedLayout: 'azerty' | 'qwerty' = 'qwerty';

/** Tente de détecter la disposition (Chrome/Edge via l'API Keyboard, sinon langue du navigateur). */
export async function detectKeyboardLayout(): Promise<'azerty' | 'qwerty'> {
  try {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
    if (kb?.getLayoutMap) {
      const map = await kb.getLayoutMap();
      detectedLayout = map.get('KeyW') === 'z' ? 'azerty' : 'qwerty';
      return detectedLayout;
    }
  } catch {
    /* API indisponible */
  }
  detectedLayout = (navigator.language || '').toLowerCase().startsWith('fr') ? 'azerty' : 'qwerty';
  return detectedLayout;
}

/** Libellé affiché d'une touche selon la disposition choisie. */
export function keyLabel(code: string, layout: KeyboardLayout = 'auto'): string {
  const l = layout === 'auto' ? detectedLayout : layout;
  const azerty: Record<string, string> = { KeyW: 'Z', KeyA: 'Q', KeyQ: 'A', KeyZ: 'W', KeyM: ',' };
  if (code === 'Space') return 'Espace';
  if (code === 'Escape') return 'Échap';
  if (l === 'azerty' && azerty[code]) return azerty[code];
  if (code.startsWith('Key')) return code.slice(3);
  return code;
}

export function movementLabel(layout: KeyboardLayout = 'auto'): string {
  return ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map((c) => keyLabel(c, layout)).join('');
}

export class InputManager {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private mouseLeft = false;
  private mouseRight = false;
  private prevPad = { dash: false, skill: false, interact: false, pause: false, swap: false };
  private padEdge = { dash: false, skill: false, interact: false, pause: false, swap: false };
  private padActive = false;
  private lastAim = { x: 1, y: 0 };
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!this.down.has(e.code)) this.pressed.add(e.code);
    this.down.add(e.code);
    this.padActive = false;
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.down.delete(e.code);
  };
  private onBlur = () => {
    this.down.clear();
    this.mouseLeft = this.mouseRight = false;
  };

  constructor(private scene: Phaser.Scene) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    scene.input.mouse?.disableContextMenu();
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.leftButtonDown()) this.mouseLeft = true;
      if (p.rightButtonDown()) this.mouseRight = true;
      this.padActive = false;
    });
    scene.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!p.leftButtonDown()) this.mouseLeft = false;
      if (!p.rightButtonDown()) this.mouseRight = false;
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  private any(codes: readonly string[], set: Set<string>): boolean {
    return codes.some((c) => set.has(c));
  }

  private readGamepad(): Gamepad | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  /** Lit l'état des entrées pour cette frame. `originX/Y` = position monde du joueur. */
  poll(originX: number, originY: number): InputSnapshot {
    let mx = 0;
    let my = 0;
    if (this.any(BINDINGS.left, this.down)) mx -= 1;
    if (this.any(BINDINGS.right, this.down)) mx += 1;
    if (this.any(BINDINGS.up, this.down)) my -= 1;
    if (this.any(BINDINGS.down, this.down)) my += 1;

    const cam = this.scene.cameras.main;
    const ptr = this.scene.input.activePointer;
    const wp = cam.getWorldPoint(ptr.x, ptr.y);
    let ax = wp.x - originX;
    let ay = wp.y - originY;
    let aimWorldX = wp.x;
    let aimWorldY = wp.y;
    let fireP = this.mouseLeft;
    let fireS = this.mouseRight;

    // Manette (mapping standard)
    const pad = this.readGamepad();
    const edge = { dash: false, skill: false, interact: false, pause: false, swap: false };
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.2 ? 0 : v);
      const lx = dz(pad.axes[0] ?? 0);
      const ly = dz(pad.axes[1] ?? 0);
      const rx = dz(pad.axes[2] ?? 0);
      const ry = dz(pad.axes[3] ?? 0);
      const b = (i: number) => !!pad.buttons[i]?.pressed;
      const cur = { dash: b(0) || b(4), skill: b(1) || b(5), interact: b(2), pause: b(9), swap: b(3) };
      for (const k of Object.keys(cur) as (keyof typeof cur)[]) {
        edge[k] = cur[k] && !this.prevPad[k];
        this.prevPad[k] = cur[k];
      }
      if (lx || ly || rx || ry || b(7) || b(6) || Object.values(cur).some(Boolean)) this.padActive = true;
      if (this.padActive) {
        mx = lx || mx;
        my = ly || my;
        if (rx || ry) {
          this.lastAim = { x: rx, y: ry };
        } else if (lx || ly) {
          this.lastAim = { x: lx, y: ly };
        }
        ax = this.lastAim.x;
        ay = this.lastAim.y;
        const len0 = Math.hypot(ax, ay) || 1;
        aimWorldX = originX + (ax / len0) * 220;
        aimWorldY = originY + (ay / len0) * 220;
        fireP = fireP || b(7);
        fireS = fireS || b(6);
      }
    }
    this.padEdge = edge;

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const alen = Math.hypot(ax, ay) || 1;
    const snap: InputSnapshot = {
      moveX: mx,
      moveY: my,
      aimX: ax / alen,
      aimY: ay / alen,
      aimWorldX,
      aimWorldY,
      firePrimary: fireP,
      fireSecondary: fireS,
      dashPressed: this.any(BINDINGS.dash, this.pressed) || this.padEdge.dash,
      skillPressed: this.any(BINDINGS.skill, this.pressed) || this.padEdge.skill,
      interactPressed: this.any(BINDINGS.interact, this.pressed) || this.padEdge.interact,
      pausePressed: this.any(BINDINGS.pause, this.pressed) || this.padEdge.pause,
      swapPressed: this.any(BINDINGS.swap, this.pressed) || this.padEdge.swap,
      usingGamepad: this.padActive,
    };
    this.pressed.clear();
    return snap;
  }

  /** Vide les appuis en attente (après une pause, un menu…). */
  flush(): void {
    this.pressed.clear();
    this.mouseLeft = false;
    this.mouseRight = false;
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }
}
