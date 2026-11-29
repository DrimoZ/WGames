import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { GameStatsDto } from '@wgames/shared';
import { APP_LANGUAGE } from '../core/language';
import { GameApi } from '../game/game-api';
import { modeName } from '../game/modes';
import { NextWordCountdown } from '../game/next-word-countdown';
import { Button } from '../ui/button/button';
import { Tile, TileState } from '../ui/tile/tile';

type Mode = { link: string; name: string; about: string; tiles: TileState[] };

const MODES: Mode[] = [
  {
    link: '/play/lexiq-daily-7',
    name: modeName('lexiq-daily-7'),
    about: $localize`:@@home.daily7About:Same rules, a longer word.`,
    tiles: ['absent', 'correct', 'absent', 'present', 'absent', 'absent', 'correct'],
  },
  {
    link: '/play/lexiq-free-5',
    name: modeName('lexiq-free-5'),
    about: $localize`:@@home.free5About:As many words as you like.`,
    tiles: ['present', 'absent', 'correct', 'absent', 'absent'],
  },
  {
    link: '/play/lexiq-hardcore-5',
    name: modeName('lexiq-hardcore-5'),
    about: $localize`:@@home.hard5About:Found letters must be used again, and only your last guess stays on the board.`,
    tiles: ['absent', 'absent', 'present', 'absent', 'correct'],
  },
  {
    link: '/play/lexiq-free-7',
    name: modeName('lexiq-free-7'),
    about: $localize`:@@home.free7About:Longer words, no limit.`,
    tiles: ['correct', 'absent', 'absent', 'present', 'absent', 'present', 'absent'],
  },
  {
    link: '/archive',
    name: modeName('lexiq-archive-5'),
    about: $localize`:@@home.archiveAbout:Missed a day? Its word is still here.`,
    tiles: ['correct', 'correct', 'present', 'absent', 'correct'],
  },
];

const HERO: { letter: string; state: TileState }[] = [
  { letter: 'L', state: 'correct' },
  { letter: 'E', state: 'absent' },
  { letter: 'X', state: 'present' },
  { letter: 'I', state: 'correct' },
  { letter: 'Q', state: 'correct' },
];

@Component({
  selector: 'wg-home-page',
  imports: [Button, NextWordCountdown, RouterLink, Tile],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  protected readonly modes = MODES;
  protected readonly hero = HERO;
  protected readonly stats = signal<GameStatsDto | null>(null);

  constructor() {
    inject(GameApi)
      .stats('lexiq-daily-5', inject(APP_LANGUAGE))
      .then((stats) => this.stats.set(stats))
      .catch(() => undefined);
  }
}
