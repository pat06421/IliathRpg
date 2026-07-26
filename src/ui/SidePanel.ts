import Phaser from 'phaser';
import type { GameState } from '../game/GameState';
import { CommandsView } from './CommandsView';
import { InventoryView } from './InventoryView';
import { MapView } from './MapView';
import { UI } from './theme';

export class SidePanel {
  readonly root: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Graphics;
  private divider: Phaser.GameObjects.Graphics;
  private mapView: MapView;
  private invView: InventoryView;
  private cmdView: CommandsView;
  private panelX = 0;
  private panelW = 280;
  private height = 600;
  private promptH = 36;

  constructor(
    private scene: Phaser.Scene,
    onCommand: (command: string) => void,
  ) {
    this.root = scene.add.container(0, 0);
    this.bg = scene.add.graphics();
    this.divider = scene.add.graphics();
    this.root.add(this.bg);
    this.root.add(this.divider);

    this.mapView = new MapView(scene, onCommand);
    this.invView = new InventoryView(scene);
    this.cmdView = new CommandsView(scene, onCommand);
    this.root.add(this.mapView.root);
    this.root.add(this.invView.root);
    this.root.add(this.cmdView.root);
  }

  /** Full canvas size; panel occupies right slice. */
  layout(width: number, height: number, termRatio = 0.65): void {
    this.height = height;
    this.panelX = Math.floor(width * termRatio);
    this.panelW = width - this.panelX;
    this.root.setPosition(this.panelX, 0);

    const usableH = height - this.promptH - 8;
    const mapH = Math.floor(usableH * 0.42);
    const invH = Math.floor(usableH * 0.30);
    const cmdH = usableH - mapH - invH;

    this.bg.clear();
    this.bg.fillStyle(UI.panelBg, 0.92);
    this.bg.fillRect(0, 0, this.panelW, usableH);

    this.divider.clear();
    this.divider.lineStyle(1, UI.border, 0.9);
    this.divider.lineBetween(0, 0, 0, usableH);
    // section dividers
    this.divider.lineBetween(8, mapH, this.panelW - 8, mapH);
    this.divider.lineBetween(8, mapH + invH, this.panelW - 8, mapH + invH);

    this.mapView.root.setPosition(0, 0);
    this.mapView.layout(this.panelW, mapH);
    this.invView.root.setPosition(0, mapH);
    this.invView.layout(this.panelW, invH);
    this.cmdView.root.setPosition(0, mapH + invH);
    this.cmdView.layout(this.panelW, cmdH);
  }

  get termWidth(): number {
    return this.panelX;
  }

  sync(game: GameState): void {
    this.mapView.sync(game);
    this.invView.sync(game);
    this.cmdView.sync(game);
  }

  destroy(): void {
    this.mapView.destroy();
    this.invView.destroy();
    this.cmdView.destroy();
    this.root.destroy();
  }
}
