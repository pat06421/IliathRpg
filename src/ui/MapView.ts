import Phaser from 'phaser';
import type { GameState } from '../game/GameState';
import { UI, shortLabel } from './theme';

export class MapView {
  readonly root: Phaser.GameObjects.Container;
  private graphics: Phaser.GameObjects.Graphics;
  private lines: Phaser.GameObjects.Text[] = [];
  private nodeTargets: Phaser.GameObjects.Arc[] = [];
  private width = 200;
  private height = 200;

  constructor(
    private scene: Phaser.Scene,
    private onCommand: (command: string) => void,
  ) {
    this.root = scene.add.container(0, 0);
    this.graphics = scene.add.graphics();
    this.root.add(this.graphics);
  }

  layout(w: number, h: number): void {
    this.width = w;
    this.height = h;
  }

  sync(game: GameState): void {
    this.clearTexts();
    this.clearTargets();
    this.graphics.clear();

    const pad = 8;
    this.addText(pad, 4, 'MAP', UI.color, UI.font);

    if (game.mode === 'title') {
      this.addText(pad, 28, 'Enter the world', UI.dim, UI.fontSmall);
      this.addText(pad, 44, "to see your map.", UI.dim, UI.fontSmall);
      return;
    }

    const place = game.place;
    if (!place) {
      this.addText(pad, 28, 'Unknown location', UI.dim, UI.fontSmall);
      return;
    }

    const youLabel = shortLabel(place.name, 22);
    this.addText(pad, 22, `* ${youLabel}`, UI.color, UI.fontSmall);

    if (place.floor) {
      this.addText(pad, 38, `Floor ${place.floor}`, UI.dim, UI.fontTiny);
    }

    const exitY0 = place.floor ? 54 : 40;
    let y = exitY0;
    const exits = Object.entries(place.exits);
    this.addText(pad, y, 'Exits:', UI.dim, UI.fontTiny);
    y += 14;

    for (const [label, exit] of exits) {
      if (y > this.height - 36) break;
      const dest = game.world.places[exit.placeId];
      const shortDest = dest ? shortRoomName(dest.name) : '?';
      const lock = exit.locked ? '*' : '';
      const line = ` ${label}${lock} → ${shortDest}`;
      const exitText = this.addText(
        pad,
        y,
        shortLabel(line, 28),
        exit.locked ? UI.dim : UI.color,
        UI.fontTiny,
      );
      this.makeExitInteractive(exitText, label);
      y += 13;
    }

    // Roads to other settlements, when standing somewhere you can take the road.
    if (this.canTravel(game) && y < this.height - 30) {
      const here = game.settlement;
      const neighbors = here ? here.connectedSettlementIds : [];
      if (neighbors.length) {
        y += 4;
        this.addText(pad, y, 'Roads:', UI.dim, UI.fontTiny);
        y += 13;
        for (const id of neighbors) {
          if (y > this.height - 16) break;
          const s = game.world.settlements[id];
          if (!s) continue;
          const line = ` → ${shortLabel(s.name, 16)} ~${s.threat}`;
          const t = this.addText(pad, y, line, UI.color, UI.fontTiny);
          this.makeTravelInteractive(t, s.name);
          y += 13;
        }
      }
    }

    // Visited neighbors in same dungeon / settlement (beyond current exits list header)
    const visitedExtra = this.collectVisitedContext(game).filter((id) => id !== place.id);
    if (visitedExtra.length && y < this.height - 20) {
      y += 4;
      this.addText(pad, y, 'Explored:', UI.dim, UI.fontTiny);
      y += 13;
      for (const id of visitedExtra) {
        if (y > this.height - 14) break;
        const p = game.world.places[id];
        if (!p) continue;
        const mark = Object.values(place.exits).some((e) => e.placeId === id) ? '-' : '·';
        this.addText(pad, y, ` ${mark} ${shortRoomName(p.name)}`, UI.dimmer, UI.fontTiny);
        y += 12;
      }
    }

    // Simple node sketch at bottom of map area if room
    this.drawNodeSketch(game, pad);
  }

  private collectVisitedContext(game: GameState): string[] {
    const here = game.place;
    const visited = game.player.visitedPlaceIds ?? [];
    if (here.dungeonId) {
      return visited.filter((id) => game.world.places[id]?.dungeonId === here.dungeonId);
    }
    if (here.settlementId) {
      return visited.filter((id) => {
        const p = game.world.places[id];
        return p && p.settlementId === here.settlementId && !p.dungeonId;
      });
    }
    return visited.filter((id) => id === here.id);
  }

  private drawNodeSketch(game: GameState, pad: number): void {
    const place = game.place;
    if (!place || game.mode === 'title') return;

    const cx = this.width / 2;
    const cy = Math.min(this.height - 28, 168);
    if (cy < 100) return;

    const exits = Object.entries(place.exits);
    const n = exits.length;
    const r = Math.min(36, this.width / 3);

    this.graphics.lineStyle(1, UI.border, 0.8);
    this.graphics.fillStyle(UI.highlight, 0.15);
    this.graphics.fillCircle(cx, cy, 10);
    this.graphics.strokeCircle(cx, cy, 10);

    exits.forEach(([label, exit], i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(n, 1);
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      this.graphics.lineStyle(1, exit.locked ? UI.border : UI.highlight, 0.5);
      this.graphics.lineBetween(cx, cy, x, y);
      this.graphics.fillStyle(exit.locked ? UI.border : UI.highlight, 0.35);
      this.graphics.fillCircle(x, y, 5);
      this.graphics.strokeCircle(x, y, 5);
      const target = this.scene.add
        .circle(x, y, 9, UI.highlight, 0.001)
        .setInteractive({ useHandCursor: true });
      target.on('pointerover', () => target.setFillStyle(UI.highlight, 0.25));
      target.on('pointerout', () => target.setFillStyle(UI.highlight, 0.001));
      target.on('pointerdown', () => this.onCommand(`go ${label}`));
      this.nodeTargets.push(target);
      this.root.add(target);
      this.addText(x - 14, y + 6, shortLabel(label, 8), UI.dim, UI.fontTiny);
    });
  }

  private canTravel(game: GameState): boolean {
    const place = game.place;
    const settlement = game.settlement;
    if (!settlement || !place) return false;
    if (place.tags.includes('outskirts') || place.tags.includes('road_access')) return true;
    return settlement.tier === 'hamlet' && place.id === settlement.squareId;
  }

  private makeTravelInteractive(text: Phaser.GameObjects.Text, name: string): void {
    text
      .setFixedSize(Math.max(1, this.width - 16), 13)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => text.setBackgroundColor('#12351b'))
      .on('pointerout', () => text.setBackgroundColor(''))
      .on('pointerdown', () => this.onCommand(`travel ${name}`));
  }

  private makeExitInteractive(text: Phaser.GameObjects.Text, label: string): void {
    text
      .setFixedSize(Math.max(1, this.width - 16), 13)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => text.setBackgroundColor('#12351b'))
      .on('pointerout', () => text.setBackgroundColor(''))
      .on('pointerdown', () => this.onCommand(`go ${label}`));
  }

  private addText(x: number, y: number, text: string, color: string, font: string): Phaser.GameObjects.Text {
    const t = this.scene.add
      .text(x, y, text, { font, color })
      .setOrigin(0, 0);
    this.lines.push(t);
    this.root.add(t);
    return t;
  }

  private clearTexts(): void {
    for (const t of this.lines) t.destroy();
    this.lines = [];
  }

  private clearTargets(): void {
    for (const target of this.nodeTargets) target.destroy();
    this.nodeTargets = [];
  }

  destroy(): void {
    this.clearTexts();
    this.clearTargets();
    this.graphics.destroy();
    this.root.destroy();
  }
}

function shortRoomName(full: string): string {
  const lower = full.toLowerCase();
  const keys = [
    'burned wing',
    'residential lane',
    'house foyer',
    'castle gate',
    'throne room',
    'inner sanctum',
    'foreman vault',
    'burial hall',
    'deep vault',
    'far gallery',
    'left passage',
    'right passage',
    'upper shaft',
    'lower shaft',
    'side chapel',
    'side drift',
    'side cistern',
    'side chamber',
    'backroom',
    'blacksmith',
    'general store',
    'guild hall',
    'charter hall',
    'outskirts',
    'graveyard',
    'antechamber',
    'stairwell',
    'lower hall',
    'store room',
    'tool cache',
    'pump room',
    'grave niche',
    'reliquary',
    'storeroom',
    'bedroom',
    'sanctum',
    'corridor',
    'haulage way',
    'flooded hall',
    'entrance',
    'gallery',
    'junction',
    'cellar',
    'market',
    'temple',
    'square',
    'chapel',
    'crypt',
    'cistern',
    'barrow',
    'store',
    'stairs',
    'shaft',
    'hall',
    'hub',
    'loft',
    'nave',
    'foyer',
    'vestry',
    'inn',
  ];
  for (const k of keys) {
    if (lower.endsWith(k) || lower.includes(` ${k}`)) return k;
  }
  return shortLabel(full, 14);
}
