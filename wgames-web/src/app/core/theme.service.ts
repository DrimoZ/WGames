import { DOCUMENT, Injectable, effect, inject, signal } from '@angular/core';

export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_KEY = 'wgames.theme';
const CONTRAST_KEY = 'wgames.contrast';

/**
 * Applies the theme and contrast preferences on `<html>` and remembers them on this device.
 * `index.html` reads the same keys before the first paint to avoid a flash of the wrong theme.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;

  readonly theme = signal<ThemePreference>(readTheme());
  readonly highContrast = signal(readItem(CONTRAST_KEY) === 'true');

  constructor() {
    effect(() => {
      const theme = this.theme();
      if (theme === 'system') delete this.root.dataset['theme'];
      else this.root.dataset['theme'] = theme;
      writeItem(THEME_KEY, theme);
    });

    effect(() => {
      const high = this.highContrast();
      if (high) this.root.dataset['contrast'] = 'more';
      else delete this.root.dataset['contrast'];
      writeItem(CONTRAST_KEY, String(high));
    });
  }
}

function readTheme(): ThemePreference {
  const value = readItem(THEME_KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

function readItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: the preference only lasts for this visit.
  }
}
