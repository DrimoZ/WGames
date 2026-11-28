import { InjectionToken } from '@angular/core';
import type { Language } from '@wgames/shared';

const STORAGE_KEY = 'wgames.language';
const SUPPORTED: readonly Language[] = ['fr', 'en'];

/** Interface, words and keyboard language, fixed for the page: changing it reloads. */
export const APP_LANGUAGE = new InjectionToken<Language>('APP_LANGUAGE');

/** Each language in its own words, so a lost player still finds theirs. */
export const LANGUAGE_NAMES: Record<Language, string> = { fr: 'Français', en: 'English' };

/** `?lang=` first, then the saved choice, then the first supported browser language, then English. */
export function detectLanguage(
  fromUrl: string | null = new URLSearchParams(location.search).get('lang'),
  saved: string | null = readSaved(),
  browser: readonly string[] = navigator.languages,
): Language {
  if (isSupported(fromUrl)) return fromUrl;
  if (isSupported(saved)) return saved;
  return browser.map((tag) => tag.slice(0, 2).toLowerCase()).find(isSupported) ?? 'en';
}

/** Saves the choice and reloads. The URL carries it too, in case storage is blocked. */
export function chooseLanguage(language: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Private mode or blocked storage: ?lang= is enough for this visit.
  }
  const url = new URL(location.href);
  url.searchParams.set('lang', language);
  location.assign(url);
}

function readSaved(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function isSupported(value: string | null | undefined): value is Language {
  return SUPPORTED.includes(value as Language);
}
