import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'design',
    title: 'Design system - WGames',
    loadComponent: () => import('./design/design-page').then((m) => m.DesignPage),
  },
];
