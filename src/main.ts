import Phaser from 'phaser';
import { TerminalScene } from './terminal/TerminalScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#050805',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [TerminalScene],
  banner: false,
};

new Phaser.Game(config);
