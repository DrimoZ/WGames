import { Injectable, signal } from '@angular/core';
import type { LetterResult } from '@wgames/shared';

const SOUND_KEY = 'wgames.sound';
// A major arpeggio: each letter in the right place sounds a step higher.
const STEPS = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5];

/**
 * Soft synthesized sounds, off until the player turns them on, and a light vibration on phones.
 * Nothing plays when the system asks for reduced motion.
 */
@Injectable({ providedIn: 'root' })
export class Sound {
  readonly enabled = signal(readEnabled());
  private context: AudioContext | null = null;

  toggle(): void {
    this.enabled.update((on) => !on);
    try {
      localStorage.setItem(SOUND_KEY, this.enabled() ? 'on' : 'off');
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
  }

  key(): void {
    this.tone(420, 0.035, 0.025);
  }

  /** One note per letter, in step with the tiles turning over. */
  reveal(result: LetterResult[], stagger: number): void {
    result.forEach((mark, i) => {
      const frequency =
        mark === 'correct' ? STEPS[i % STEPS.length]! : mark === 'present' ? 392 : 196;
      this.tone(frequency, 0.12, mark === 'absent' ? 0.025 : 0.045, (i * stagger + 150) / 1000);
    });
  }

  win(delay: number): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, i) =>
      this.tone(frequency, 0.22, 0.05, delay / 1000 + i * 0.09),
    );
    this.vibrate([18, 60, 18]);
  }

  refuse(): void {
    this.tone(150, 0.12, 0.04);
    this.vibrate([30, 40, 30]);
  }

  private tone(frequency: number, duration: number, volume: number, delay = 0): void {
    if (!this.enabled() || reducedMotion()) return;
    try {
      this.context ??= new AudioContext();
      const start = this.context.currentTime + delay;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    } catch {
      // No Web Audio: the game goes on silently.
    }
  }

  private vibrate(pattern: number[]): void {
    if (!reducedMotion()) navigator.vibrate?.(pattern);
  }
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
}

function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}
