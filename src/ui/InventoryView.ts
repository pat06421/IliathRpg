import Phaser from 'phaser';
import type { GameState } from '../game/GameState';
import { RACES } from '../world/races';
import { LEVEL_CAP, xpToNext } from '../game/progression';
import { UI, shortLabel } from './theme';

export class InventoryView {
  readonly root: Phaser.GameObjects.Container;
  private lines: Phaser.GameObjects.Text[] = [];
  private scrollZone: Phaser.GameObjects.Rectangle;
  private scrollOffset = 0;
  private visibleCount = 1;
  private game: GameState | null = null;
  private width = 200;
  private height = 180;

  constructor(private scene: Phaser.Scene) {
    this.root = scene.add.container(0, 0);
    this.scrollZone = scene.add
      .rectangle(0, 0, 1, 1, 0x000000, 0.001)
      .setOrigin(0, 0)
      .setInteractive();
    this.scrollZone.on(
      'wheel',
      (_pointer: Phaser.Input.Pointer, _deltaX: number, deltaY: number) => {
        if (!this.game || deltaY === 0) return;
        const direction = deltaY > 0 ? 1 : -1;
        const next = Phaser.Math.Clamp(this.scrollOffset + direction, 0, this.maxScroll(this.game));
        if (next !== this.scrollOffset) {
          this.scrollOffset = next;
          this.sync(this.game);
        }
      },
    );
    this.root.add(this.scrollZone);
  }

  layout(w: number, h: number): void {
    this.width = w;
    this.height = h;
  }

  sync(game: GameState): void {
    this.game = game;
    this.clear();
    const pad = 8;
    this.add(pad, 4, 'GEAR', UI.color, UI.font);

    if (game.mode === 'title') {
      this.add(pad, 28, '—', UI.dim, UI.fontSmall);
      return;
    }

    const p = game.player;
    const sk = p.skills;
    let y = 22;
    this.add(pad, y, shortLabel(`${p.name} the ${p.className}`, 26), UI.color, UI.fontSmall);
    y += 14;
    this.add(pad, y, shortLabel(`${RACES[p.race]?.name ?? '—'}`, 26), UI.dim, UI.fontTiny);
    y += 13;
    const xp = p.level >= LEVEL_CAP ? 'MAX' : `${p.xp}/${xpToNext(p.level)}`;
    this.add(pad, y, `Lv ${p.level}  XP ${xp}`, UI.dim, UI.fontTiny);
    y += 13;
    this.add(pad, y, `HP ${p.hp}/${p.maxHp}  ${p.gold}g`, UI.color, UI.fontSmall);
    y += 14;
    this.add(
      pad,
      y,
      `M${sk.might} G${sk.guile} L${sk.lore} S${sk.survival}`,
      UI.dim,
      UI.fontTiny,
    );
    y += 14;

    this.add(pad, y, `Wpn ${equippedLabel(game, 'weapon')}`, UI.dim, UI.fontTiny);
    y += 12;
    this.add(pad, y, `Arm ${equippedLabel(game, 'armor')}`, UI.dim, UI.fontTiny);
    y += 16;
    const listY = y + 13;
    this.visibleCount = Math.max(1, Math.floor((this.height - listY - 8) / 12));
    const items = p.inventory;
    this.scrollOffset = Phaser.Math.Clamp(
      this.scrollOffset,
      0,
      Math.max(0, items.length - this.visibleCount),
    );
    const range =
      items.length > this.visibleCount
        ? ` [${this.scrollOffset + 1}-${Math.min(items.length, this.scrollOffset + this.visibleCount)}/${items.length}]`
        : '';
    this.add(pad, y, `Pack:${range}`, UI.dim, UI.fontTiny);
    y += 13;

    this.scrollZone
      .setPosition(0, y)
      .setSize(this.width, Math.max(1, this.height - y))
      .setDisplaySize(this.width, Math.max(1, this.height - y));

    const show = items.slice(this.scrollOffset, this.scrollOffset + this.visibleCount);
    for (const inst of show) {
      const def = game.resolveItem(inst);
      const eq =
        inst.uid === p.equippedWeaponUid || inst.uid === p.equippedArmorUid ? '*' : '·';
      this.add(
        pad,
        y,
        `${eq} ${shortLabel(def?.name ?? inst.defId, 24)}`,
        UI.color,
        UI.fontTiny,
      );
      y += 12;
    }
    if (!items.length) {
      this.add(pad, y, '· empty', UI.dimmer, UI.fontTiny);
    }
  }

  private maxScroll(game: GameState): number {
    return Math.max(0, game.player.inventory.length - this.visibleCount);
  }

  private add(x: number, y: number, text: string, color: string, font: string): void {
    const t = this.scene.add.text(x, y, text, { font, color }).setOrigin(0, 0);
    this.lines.push(t);
    this.root.add(t);
  }

  private clear(): void {
    for (const t of this.lines) t.destroy();
    this.lines = [];
  }

  destroy(): void {
    this.clear();
    this.scrollZone.destroy();
    this.root.destroy();
  }
}

function equippedLabel(game: GameState, kind: 'weapon' | 'armor'): string {
  const inst = kind === 'weapon' ? game.equippedWeapon() : game.equippedArmor();
  if (!inst) {
    return kind === 'weapon' ? `fists (${game.weaponDamage()})` : 'none';
  }
  const def = game.resolveItem(inst);
  const score = kind === 'weapon' ? (def?.damage ?? 0) : (def?.armor ?? 0);
  return `${shortLabel(def?.name ?? inst.defId, 12)} (${score})`;
}
