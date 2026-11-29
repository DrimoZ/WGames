import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'play/lexiq-daily-5' },
  {
    path: 'play/:slug',
    title: 'Lexiq - WGames',
    loadComponent: () => import('./game/game-page').then((m) => m.GamePage),
  },
  {
    path: 'design',
    title: 'Design system - WGames',
    loadComponent: () => import('./design/design-page').then((m) => m.DesignPage),
  },
  {
    path: 'credits',
    // A function, so the title is read once the translations are loaded.
    title: () => $localize`:@@credits.pageTitle:Credits - WGames`,
    loadComponent: () => import('./credits/credits-page').then((m) => m.CreditsPage),
  },
];
