import Phaser from 'phaser';
import { AudioService, snapshotAudio } from '../audio/AudioService';
import { bootTitle, handleCommand } from '../commands/parser';
import { GameState } from '../game/GameState';
import { SidePanel } from '../ui/SidePanel';

const FONT = '16px "Courier New", Courier, monospace';
const COLOR = '#33ff66';
const DIM = '#1a8f3a';
const BG = '#050805';
const MAX_LINES = 500;
const LINE_H = 20;
const PAD = 16;
const TERM_RATIO = 0.65;

export class TerminalScene extends Phaser.Scene {
  private gameState = new GameState(1);
  private lines: string[] = [];
  private commandLine = '';
  private history: string[] = [];
  private historyIndex = -1;
  private cursorVisible = true;
  private textObject!: Phaser.GameObjects.Text;
  private promptObject!: Phaser.GameObjects.Text;
  private scanline!: Phaser.GameObjects.Rectangle;
  private sidePanel!: SidePanel;
  private audio!: AudioService;
  private keyHandler?: (e: KeyboardEvent) => void;
  /** Lines waiting to scroll into the buffer for a short cascade reveal. */
  private revealQueue: string[] = [];
  private revealTimer?: Phaser.Time.TimerEvent;
  /** Number of lines the viewport is offset from the newest output. */
  private scrollOffset = 0;
  private wheelHandler?: (
    pointer: Phaser.Input.Pointer,
    over: Phaser.GameObjects.GameObject[],
    deltaX: number,
    deltaY: number,
  ) => void;

  constructor() {
    super('TerminalScene');
  }

  preload(): void {
    AudioService.preload(this);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BG);
    this.gameState.mode = 'title';
    this.audio = new AudioService(this);

    this.sidePanel = new SidePanel(this, (command) => this.executeCommand(command));

    this.textObject = this.add
      .text(PAD, PAD, '', {
        font: FONT,
        color: COLOR,
        lineSpacing: 4,
      })
      .setOrigin(0, 0);

    this.promptObject = this.add
      .text(PAD, this.scale.height - PAD - LINE_H, '', {
        font: FONT,
        color: COLOR,
      })
      .setOrigin(0, 0);

    this.scanline = this.add
      .rectangle(0, 0, this.scale.width, 2, 0x33ff66, 0.08)
      .setOrigin(0, 0);

    this.appendLines(bootTitle());
    this.relayout();
    this.refresh();
    this.sidePanel.sync(this.gameState);

    this.time.addEvent({
      delay: 530,
      loop: true,
      callback: () => {
        this.cursorVisible = !this.cursorVisible;
        this.refreshPrompt();
      },
    });

    this.tweens.add({
      targets: this.scanline,
      y: this.scale.height,
      duration: 4000,
      repeat: -1,
    });

    this.keyHandler = (e: KeyboardEvent) => {
      this.audio.unlock(this.gameState);
      this.onKey(e);
    };
    window.addEventListener('keydown', this.keyHandler);
    this.input.on('pointerdown', () => this.audio.unlock(this.gameState));

    this.wheelHandler = (pointer, _over, _deltaX, deltaY) => {
      if (pointer.x >= this.termWidth()) return;
      this.scrollBy(Math.sign(deltaY) * -3);
    };
    this.input.on('wheel', this.wheelHandler);

    this.scale.on('resize', () => {
      this.relayout();
      this.refresh();
      this.sidePanel.sync(this.gameState);
    });
  }

  shutdown(): void {
    if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler);
    if (this.wheelHandler) this.input.off('wheel', this.wheelHandler);
    this.revealTimer?.remove(false);
    this.sidePanel?.destroy();
  }

  private termWidth(): number {
    return Math.floor(this.scale.width * TERM_RATIO);
  }

  private relayout(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.sidePanel.layout(w, h, TERM_RATIO);
    this.promptObject.setY(h - PAD - LINE_H);
    this.scanline.width = w;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      // First Enter skips a running reveal so the player can catch up.
      if (this.revealQueue.length) {
        this.flushReveal();
        return;
      }
      this.submit();
      return;
    }
    if (e.key === ' ' && this.revealQueue.length && !this.commandLine) {
      e.preventDefault();
      this.flushReveal();
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      this.commandLine = this.commandLine.slice(0, -1);
      this.refreshPrompt();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.history.length) return;
      this.historyIndex = Math.min(this.history.length - 1, this.historyIndex + 1);
      this.commandLine = this.history[this.history.length - 1 - this.historyIndex] ?? '';
      this.refreshPrompt();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (this.historyIndex <= 0) {
        this.historyIndex = -1;
        this.commandLine = '';
      } else {
        this.historyIndex -= 1;
        this.commandLine = this.history[this.history.length - 1 - this.historyIndex] ?? '';
      }
      this.refreshPrompt();
      return;
    }
    if (e.key === 'PageUp') {
      e.preventDefault();
      this.scrollBy(this.visibleLineCount() - 2);
      return;
    }
    if (e.key === 'PageDown') {
      e.preventDefault();
      this.scrollBy(-(this.visibleLineCount() - 2));
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      this.scrollOffset = this.maxScrollOffset();
      this.refresh();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      this.scrollOffset = 0;
      this.refresh();
      return;
    }
    if (e.key.length === 1) {
      e.preventDefault();
      if (this.commandLine.length < 160) {
        this.commandLine += e.key;
        this.refreshPrompt();
      }
    }
  }

  private submit(): void {
    const cmd = this.commandLine;
    this.historyIndex = -1;
    this.commandLine = '';
    this.executeCommand(cmd);
  }

  private executeCommand(cmd: string): void {
    // Finish any prior reveal so command echo stays in order.
    this.flushReveal();
    this.appendLines([`> ${cmd}`], { instant: true });
    if (cmd.trim()) {
      this.history.push(cmd);
      if (this.history.length > 50) this.history.shift();
    }
    const prev = snapshotAudio(this.gameState);
    const result = handleCommand(this.gameState, cmd);
    const outgoing = result.lines.length ? [...result.lines, ''] : [''];
    this.appendLines(outgoing);
    this.sidePanel.sync(this.gameState);
    this.audio.afterCommand(prev, this.gameState, cmd, result.lines);
  }

  private wrapLines(newLines: string[]): string[] {
    const widthChars = Math.max(32, Math.floor((this.termWidth() - PAD * 2) / 9.6));
    const out: string[] = [];
    for (const line of newLines) {
      if (line.length <= widthChars) {
        out.push(line);
      } else {
        let rest = line;
        while (rest.length > widthChars) {
          out.push(rest.slice(0, widthChars));
          rest = rest.slice(widthChars);
        }
        if (rest.length) out.push(rest);
      }
    }
    return out;
  }

  private commitLines(wrapped: string[]): void {
    const wasScrolled = this.scrollOffset > 0;
    this.lines.push(...wrapped);
    if (wasScrolled) this.scrollOffset += wrapped.length;
    if (this.lines.length > MAX_LINES) {
      this.lines = this.lines.slice(this.lines.length - MAX_LINES);
    }
    this.scrollOffset = Math.min(this.scrollOffset, this.maxScrollOffset());
    this.refresh();
  }

  private appendLines(newLines: string[], opts?: { instant?: boolean }): void {
    const wrapped = this.wrapLines(newLines);
    if (!wrapped.length) return;
    if (opts?.instant || wrapped.length <= 1) {
      this.commitLines(wrapped);
      return;
    }
    this.revealQueue.push(...wrapped);
    this.ensureReveal();
  }

  private ensureReveal(): void {
    if (this.revealTimer || !this.revealQueue.length) return;
    // First line lands immediately; the rest cascade so the eye catches motion.
    const first = this.revealQueue.shift()!;
    this.commitLines([first]);
    if (!this.revealQueue.length) return;
    // Keep the whole burst snappy: ~12–28ms/line, capped around 0.4s.
    const delay = Math.max(12, Math.min(28, Math.floor(400 / this.revealQueue.length)));
    this.revealTimer = this.time.addEvent({
      delay,
      loop: true,
      callback: () => {
        const next = this.revealQueue.shift();
        if (next === undefined) {
          this.revealTimer?.remove(false);
          this.revealTimer = undefined;
          return;
        }
        this.commitLines([next]);
        if (!this.revealQueue.length) {
          this.revealTimer?.remove(false);
          this.revealTimer = undefined;
        }
      },
    });
  }

  private flushReveal(): void {
    if (!this.revealQueue.length && !this.revealTimer) return;
    this.revealTimer?.remove(false);
    this.revealTimer = undefined;
    if (this.revealQueue.length) {
      const rest = this.revealQueue;
      this.revealQueue = [];
      this.commitLines(rest);
    }
  }

  private refresh(): void {
    const maxVisible = this.visibleLineCount();
    this.scrollOffset = Math.min(this.scrollOffset, this.maxScrollOffset());
    const end = this.lines.length - this.scrollOffset;
    const start = Math.max(0, end - maxVisible);
    const visible = this.lines.slice(start, end);
    this.textObject.setText(visible.join('\n'));
    // Keep terminal text from overlapping the panel
    this.textObject.setWordWrapWidth(this.termWidth() - PAD * 2, true);
    this.refreshPrompt();
  }

  private refreshPrompt(): void {
    const cursor = this.cursorVisible ? '█' : ' ';
    const prefix = this.gameState.mode === 'title' ? 'iliath' : this.shortPlace();
    const scroll = this.scrollOffset ? ` [scroll +${this.scrollOffset}]` : '';
    this.promptObject.setText(`${prefix}> ${this.commandLine}${cursor}${scroll}`);
    this.promptObject.setColor(this.cursorVisible ? COLOR : DIM);
  }

  private visibleLineCount(): number {
    const promptY = this.scale.height - PAD - LINE_H;
    const available = promptY - PAD - 8;
    return Math.max(5, Math.floor(available / LINE_H));
  }

  private maxScrollOffset(): number {
    return Math.max(0, this.lines.length - this.visibleLineCount());
  }

  private scrollBy(lines: number): void {
    this.scrollOffset = Phaser.Math.Clamp(
      this.scrollOffset + lines,
      0,
      this.maxScrollOffset(),
    );
    this.refresh();
  }

  private shortPlace(): string {
    const name = this.gameState.place?.name ?? 'void';
    return name.length > 18 ? name.slice(0, 16) + '..' : name;
  }
}
