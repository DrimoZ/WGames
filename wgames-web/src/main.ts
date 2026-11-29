/// <reference types="@angular/localize" />

import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { loadTranslations } from '@angular/localize';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { APP_LANGUAGE, detectLanguage } from './app/core/language';

async function start(): Promise<void> {
  let language = detectLanguage();

  // Source strings are English: other languages are loaded before the first render.
  if (language !== 'en') {
    try {
      const response = await fetch(`/i18n/${language}.json`);
      loadTranslations((await response.json()).translations);
    } catch {
      language = 'en';
    }
  }

  document.documentElement.lang = language;
  await bootstrapApplication(App, {
    ...appConfig,
    providers: [...appConfig.providers, { provide: APP_LANGUAGE, useValue: language }],
  });
}

start().catch((err) => console.error(err));

// Not in development: a cached shell would hide every code change.
if (!isDevMode() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((err) => console.error(err));
}
