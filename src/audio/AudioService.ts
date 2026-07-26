import type Phaser from 'phaser';
import type { GameState } from '../game/GameState';

import battleUrl from './music/Battle.mp3';
import castleUrl from './music/Castle.mp3';
import deathUrl from './music/Death.mp3';
import dungeonUrl from './music/Dungeon.mp3';
import finalBattleUrl from './music/FinalBattle.mp3';
import openingUrl from './music/Opening.mp3';
import titleUrl from './music/TitleScreen.mp3';
import villageUrl from './music/Village.mp3';

import clickUrl from './sfx/click.mp3';
import enemyAttackUrl from './sfx/EnemyAttack.mp3';
import heroAttackUrl from './sfx/HeroAttack.mp3';
import lockedDoorUrl from './sfx/LockedDoor.mp3';
import lvlupUrl from './sfx/lvlup.mp3';
import openDoorUrl from './sfx/OpenDoor.mp3';
import pickUpUrl from './sfx/PickUpItem.mp3';
import sleepUrl from './sfx/sleep.mp3';

export type MusicKey =
  | 'title'
  | 'opening'
  | 'village'
  | 'castle'
  | 'dungeon'
  | 'battle'
  | 'finalBattle'
  | 'death';

export type SfxKey =
  | 'click'
  | 'heroAttack'
  | 'enemyAttack'
  | 'openDoor'
  | 'lockedDoor'
  | 'pickUp'
  | 'sleep'
  | 'lvlup';

const MUSIC_URLS: Record<MusicKey, string> = {
  title: titleUrl,
  opening: openingUrl,
  village: villageUrl,
  castle: castleUrl,
  dungeon: dungeonUrl,
  battle: battleUrl,
  finalBattle: finalBattleUrl,
  death: deathUrl,
};

const SFX_URLS: Record<SfxKey, string> = {
  click: clickUrl,
  heroAttack: heroAttackUrl,
  enemyAttack: enemyAttackUrl,
  openDoor: openDoorUrl,
  lockedDoor: lockedDoorUrl,
  pickUp: pickUpUrl,
  sleep: sleepUrl,
  lvlup: lvlupUrl,
};

const MUSIC_VOL = 0.38;
const FADE_MS = 700;

export interface AudioSnapshot {
  placeId: string;
  hp: number;
  foeHp: number | null;
  inCombat: boolean;
  mode: GameState['mode'];
  hasChargen: boolean;
}

export function snapshotAudio(game: GameState): AudioSnapshot {
  return {
    placeId: game.player.placeId,
    hp: game.player.hp,
    foeHp: game.player.combat?.hp ?? null,
    inCombat: !!game.player.combat,
    mode: game.mode,
    hasChargen: !!game.chargen,
  };
}

export class AudioService {
  private currentKey: MusicKey | null = null;
  private music: Phaser.Sound.BaseSound | null = null;
  private unlocked = false;
  private holdingDeath = false;
  private fading = false;

  constructor(private scene: Phaser.Scene) {}

  static preload(scene: Phaser.Scene): void {
    for (const [key, url] of Object.entries(MUSIC_URLS) as [MusicKey, string][]) {
      scene.load.audio(`music_${key}`, url);
    }
    for (const [key, url] of Object.entries(SFX_URLS) as [SfxKey, string][]) {
      scene.load.audio(`sfx_${key}`, url);
    }
  }

  unlock(game?: GameState): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.scene.sound.unlock();
    if (game) this.syncMusic(game);
  }

  playSfx(key: SfxKey, volume = 0.55): void {
    if (!this.unlocked) return;
    try {
      this.scene.sound.play(`sfx_${key}`, { volume });
    } catch {
      /* missing / decode failure — ignore */
    }
  }

  /** Pick ambient / combat bed from current game state. */
  desiredMusic(game: GameState): MusicKey {
    if (game.mode === 'title' && !game.chargen) return 'title';
    if (game.chargen) return 'opening';
    if (game.player.combat) {
      return this.isFinalBattle(game) ? 'finalBattle' : 'battle';
    }
    const tags = game.place?.tags ?? [];
    if (tags.includes('castle')) return 'castle';
    if (tags.includes('dungeon_room') || tags.includes('dungeon_entrance')) return 'dungeon';
    return 'village';
  }

  syncMusic(game: GameState): void {
    if (!this.unlocked || this.holdingDeath || this.fading) return;
    this.crossfadeTo(this.desiredMusic(game), true);
  }

  /**
   * After a command resolves: unlock, play SFX from deltas/lines, sync music.
   */
  afterCommand(prev: AudioSnapshot, game: GameState, cmd: string, lines: string[]): void {
    this.unlock(game);
    const text = lines.join('\n');
    const verb = cmd.trim().toLowerCase().split(/\s+/)[0] ?? '';

    if (cmd.trim()) this.playSfx('click', 0.22);

    if (/Darkness takes you/i.test(text)) {
      this.playDeathThenSync(game);
      return;
    }

    if (/Level \d+!/i.test(text)) this.playSfx('lvlup', 0.7);
    if (/You sleep deeply/i.test(text)) this.playSfx('sleep', 0.55);
    if (/^You take the /m.test(text) || /You find /m.test(text)) this.playSfx('pickUp', 0.5);

    if (
      /is locked|is barred|Still locked|That way is locked|That way is barred/i.test(text)
    ) {
      this.playSfx('lockedDoor', 0.55);
    } else if (
      prev.placeId !== game.player.placeId &&
      (verb === 'go' || verb === 'enter' || verb === 'move' || verb === 'north' || verb === 'south' ||
        verb === 'east' || verb === 'west' || verb === 'n' || verb === 's' || verb === 'e' || verb === 'w')
    ) {
      this.playSfx('openDoor', 0.45);
    }

    if (prev.inCombat || game.player.combat) {
      const foeNow = game.player.combat?.hp ?? null;
      if (
        prev.foeHp != null &&
        (foeNow == null || foeNow < prev.foeHp) &&
        /strike|scoring|feint works|press hard|scrapes through|falls!|breaks and runs/i.test(text)
      ) {
        this.playSfx('heroAttack', 0.6);
      }
      if (prev.hp > game.player.hp || /hits you for|blow lands|spring —|chant bites|feint lands|feint punishes|crushing blow/i.test(text)) {
        if (!/Darkness takes you/i.test(text)) this.playSfx('enemyAttack', 0.6);
      }
    }

    this.syncMusic(game);
  }

  private isFinalBattle(game: GameState): boolean {
    const enc = game.player.combat;
    if (!enc) return false;
    if (enc.tag === 'boss') return true;
    const npcId = game.player.flags.combatNpcId;
    if (typeof npcId !== 'string') return false;
    const npc = game.world.npcs[npcId];
    if (npc?.storyRole === 'king') return true;
    for (const d of Object.values(game.world.dungeons)) {
      if (d.bossNpcId === npcId) return true;
    }
    return !!npc?.storyRole?.startsWith('rune_warden');
  }

  private playDeathThenSync(game: GameState): void {
    this.holdingDeath = true;
    this.crossfadeTo('death', false, () => {
      this.holdingDeath = false;
      this.syncMusic(game);
    });
  }

  private crossfadeTo(key: MusicKey, loop: boolean, onEnded?: () => void): void {
    if (this.currentKey === key && this.music?.isPlaying) {
      if (onEnded && !loop) {
        this.music.once('complete', onEnded);
      }
      return;
    }

    const startNew = () => {
      this.music = null;
      try {
        const snd = this.scene.sound.add(`music_${key}`, {
          loop,
          volume: 0,
        });
        this.music = snd;
        this.currentKey = key;
        snd.play();
        this.scene.tweens.add({
          targets: snd,
          volume: MUSIC_VOL,
          duration: FADE_MS,
        });
        if (onEnded && !loop) {
          snd.once('complete', () => {
            onEnded();
          });
        }
      } catch {
        this.currentKey = null;
        onEnded?.();
      }
    };

    if (this.music?.isPlaying) {
      this.fading = true;
      const prev = this.music;
      this.scene.tweens.add({
        targets: prev,
        volume: 0,
        duration: FADE_MS,
        onComplete: () => {
          prev.stop();
          prev.destroy();
          this.fading = false;
          startNew();
        },
      });
    } else {
      this.music?.destroy();
      startNew();
    }
  }
}
