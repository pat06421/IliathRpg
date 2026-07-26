import Phaser from 'phaser';
import { uiCommands, type CommandOption, type UiCommand } from '../commands/available';
import type { GameState } from '../game/GameState';
import { UI, shortLabel } from './theme';

type Row =
  | { kind: 'command'; cmd: UiCommand }
  | { kind: 'option'; option: CommandOption }
  | { kind: 'back' }
  | { kind: 'empty'; text: string };

export class CommandsView {
  readonly root: Phaser.GameObjects.Container;
  private lines: Phaser.GameObjects.Text[] = [];
  private scrollZone: Phaser.GameObjects.Rectangle;
  private scrollOffset = 0;
  private visibleCount = 3;
  private game: GameState | null = null;
  private width = 200;
  private height = 180;
  /** When set, panel shows options for this command id. */
  private pickingId: string | null = null;
  private pickingLabel = '';
  /** Clears the picker when conversation / combat / place changes. */
  private contextKey = '';

  constructor(
    private scene: Phaser.Scene,
    private onCommand: (command: string) => void,
  ) {
    this.root = scene.add.container(0, 0);
    this.scrollZone = scene.add
      .rectangle(0, 22, 1, 1, 0x000000, 0.001)
      .setOrigin(0, 0)
      .setInteractive();
    this.attachWheel(this.scrollZone);
    this.root.add(this.scrollZone);
  }

  layout(w: number, h: number): void {
    this.width = w;
    this.height = h;
    this.scrollZone.setSize(w, Math.max(1, h - 22)).setDisplaySize(w, Math.max(1, h - 22));
  }

  sync(game: GameState): void {
    this.game = game;
    const key = contextKey(game);
    if (key !== this.contextKey) {
      this.contextKey = key;
      this.pickingId = null;
      this.pickingLabel = '';
      this.scrollOffset = 0;
    }
    this.clear();
    const pad = 8;
    const rows = this.buildRows(game);
    const lineH = 13;
    let y = 22;
    this.visibleCount = Math.max(3, Math.floor((this.height - y - 6) / lineH));
    this.scrollOffset = Phaser.Math.Clamp(
      this.scrollOffset,
      0,
      Math.max(0, rows.length - this.visibleCount),
    );
    const range =
      rows.length > this.visibleCount
        ? ` ${this.scrollOffset + 1}-${Math.min(rows.length, this.scrollOffset + this.visibleCount)}/${rows.length}`
        : '';
    const title = this.pickingId ? `> ${shortLabel(this.pickingLabel, 14)}` : 'COMMANDS';
    this.add(pad, 4, `${title}${range}`, UI.color, UI.font, false);

    const show = rows.slice(this.scrollOffset, this.scrollOffset + this.visibleCount);
    for (const row of show) {
      if (row.kind === 'command') {
        const needsPick = !row.cmd.run && (!!row.cmd.options || !!row.cmd.verb);
        const label = needsPick ? `${row.cmd.label}…` : row.cmd.label;
        const t = this.add(pad, y, shortLabel(label, 28), UI.color, UI.fontTiny, true);
        t.on('pointerdown', () => this.onCommandClick(row.cmd));
      } else if (row.kind === 'option') {
        const t = this.add(
          pad,
          y,
          shortLabel(`· ${row.option.label}`, 28),
          UI.color,
          UI.fontTiny,
          true,
        );
        t.on('pointerdown', () => {
          this.pickingId = null;
          this.pickingLabel = '';
          this.scrollOffset = 0;
          this.onCommand(row.option.run);
        });
      } else if (row.kind === 'back') {
        const t = this.add(pad, y, '← back', UI.dim, UI.fontTiny, true);
        t.on('pointerdown', () => {
          this.pickingId = null;
          this.pickingLabel = '';
          this.scrollOffset = 0;
          if (this.game) this.sync(this.game);
        });
      } else {
        this.add(pad, y, shortLabel(row.text, 28), UI.dimmer, UI.fontTiny, false);
      }
      y += lineH;
    }
  }

  private buildRows(game: GameState): Row[] {
    const cmds = uiCommands(game);
    if (this.pickingId) {
      const cmd = cmds.find((c) => c.id === this.pickingId);
      if (!cmd) {
        this.pickingId = null;
        this.pickingLabel = '';
        return cmds.map((c) => ({ kind: 'command', cmd: c }));
      }
      const opts = cmd.options ? cmd.options(game) : [];
      const rows: Row[] = [{ kind: 'back' }];
      if (!opts.length) {
        rows.push({ kind: 'empty', text: '(none available)' });
        if (cmd.verb) {
          rows.push({
            kind: 'option',
            option: { label: `run "${cmd.verb}"`, run: cmd.verb },
          });
        }
      } else {
        for (const option of opts) rows.push({ kind: 'option', option });
      }
      return rows;
    }
    return cmds.map((cmd) => ({ kind: 'command', cmd }));
  }

  private onCommandClick(cmd: UiCommand): void {
    if (cmd.run) {
      this.pickingId = null;
      this.pickingLabel = '';
      this.scrollOffset = 0;
      this.onCommand(cmd.run);
      return;
    }
    // Parameterized: open options (even if empty, so the player sees why).
    this.pickingId = cmd.id;
    this.pickingLabel = cmd.verb ?? cmd.label;
    this.scrollOffset = 0;
    if (this.game) this.sync(this.game);
  }

  private maxScroll(): number {
    if (!this.game) return 0;
    return Math.max(0, this.buildRows(this.game).length - this.visibleCount);
  }

  /**
   * Interactive rows sit above the scroll zone and would otherwise swallow
   * wheel input, so every interactive object forwards to the same handler.
   */
  private attachWheel(obj: Phaser.GameObjects.GameObject): void {
    obj.on(
      'wheel',
      (_pointer: Phaser.Input.Pointer, _deltaX: number, deltaY: number) => {
        if (!this.game || deltaY === 0) return;
        const direction = deltaY > 0 ? 1 : -1;
        const next = Phaser.Math.Clamp(this.scrollOffset + direction, 0, this.maxScroll());
        if (next !== this.scrollOffset) {
          this.scrollOffset = next;
          // Redrawing destroys the row that is emitting this event, so defer.
          this.scene.time.delayedCall(0, () => {
            if (this.game) this.sync(this.game);
          });
        }
      },
    );
  }

  private add(
    x: number,
    y: number,
    text: string,
    color: string,
    font: string,
    interactive: boolean,
  ): Phaser.GameObjects.Text {
    const t = this.scene.add.text(x, y, text, { font, color }).setOrigin(0, 0);
    if (interactive) {
      t.setFixedSize(Math.max(1, this.width - 16), 13)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => t.setBackgroundColor('#12351b'))
        .on('pointerout', () => t.setBackgroundColor(''));
      this.attachWheel(t);
    }
    this.lines.push(t);
    this.root.add(t);
    return t;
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

function contextKey(game: GameState): string {
  return [
    game.mode,
    game.player.placeId,
    game.player.talkingToNpcId ?? '',
    game.player.combat ? 'c' : '',
    game.player.travelEvent?.id ?? '',
  ].join('|');
}
