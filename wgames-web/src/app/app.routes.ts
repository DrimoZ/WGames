import { Routes, UrlSegment } from '@angular/router';

const LEXIQ_SLUG = /^lexiq-(daily|free|hardcore|archive)-[57]$/;

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'WGames',
    loadComponent: () => import('./home/home-page').then((m) => m.HomePage),
  },
  {
    path: 'play/alveo-daily',
    title: 'Alveo - WGames',
    loadComponent: () => import('./alveo/alveo-page').then((m) => m.AlveoPage),
  },
  {
    path: 'play/tandem-daily',
    title: 'Tandem - WGames',
    loadComponent: () => import('./tandem/tandem-page').then((m) => m.TandemPage),
  },
  {
    path: 'play/:slug',
    // Any other slug falls through to the not found page.
    canMatch: [
      (_route: unknown, segments: UrlSegment[]) => LEXIQ_SLUG.test(segments[1]?.path ?? ''),
    ],
    title: 'Lexiq - WGames',
    loadComponent: () => import('./game/game-page').then((m) => m.GamePage),
  },
  {
    path: 'login',
    title: () => $localize`:@@login.pageTitle:Sign in - WGames`,
    loadComponent: () => import('./account/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    title: () => $localize`:@@register.pageTitle:Create an account - WGames`,
    loadComponent: () => import('./account/register-page').then((m) => m.RegisterPage),
  },
  {
    path: 'forgot-password',
    title: () => $localize`:@@forgot.pageTitle:Forgot password - WGames`,
    loadComponent: () => import('./account/forgot-password-page').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'reset-password',
    title: () => $localize`:@@reset.pageTitle:New password - WGames`,
    loadComponent: () => import('./account/reset-password-page').then((m) => m.ResetPasswordPage),
  },
  {
    path: 'verify-email',
    title: () => $localize`:@@verify.pageTitle:Confirm your email - WGames`,
    loadComponent: () => import('./account/verify-email-page').then((m) => m.VerifyEmailPage),
  },
  {
    path: 'archive',
    title: () => $localize`:@@archive.pageTitle:Archive - WGames`,
    loadComponent: () => import('./archive/archive-page').then((m) => m.ArchivePage),
  },
  {
    path: 'ranking',
    title: () => $localize`:@@ranking.pageTitle:Rankings - WGames`,
    loadComponent: () => import('./ranking/ranking-page').then((m) => m.RankingPage),
  },
  {
    path: 'profile',
    title: () => $localize`:@@profile.pageTitle:Profile - WGames`,
    loadComponent: () => import('./profile/profile-page').then((m) => m.ProfilePage),
  },
  {
    path: 'admin/words',
    title: () => $localize`:@@adminWords.pageTitle:Words to come - WGames`,
    loadComponent: () => import('./admin/words-page').then((m) => m.WordsPage),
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
  {
    path: 'status',
    title: () => $localize`:@@status.pageTitle:Status - WGames`,
    loadComponent: () => import('./status/status-page').then((m) => m.StatusPage),
  },
  {
    path: 'privacy',
    title: () => $localize`:@@privacy.pageTitle:Privacy - WGames`,
    loadComponent: () => import('./privacy/privacy-page').then((m) => m.PrivacyPage),
  },
  {
    path: 'legal',
    title: () => $localize`:@@legal.pageTitle:Legal notice - WGames`,
    loadComponent: () => import('./legal/legal-notice-page').then((m) => m.LegalNoticePage),
  },
  {
    path: 'terms',
    title: () => $localize`:@@terms.pageTitle:Terms of use - WGames`,
    loadComponent: () => import('./legal/terms-page').then((m) => m.TermsPage),
  },
  {
    path: '**',
    title: () => $localize`:@@notFound.pageTitle:Page not found - WGames`,
    loadComponent: () => import('./not-found/not-found-page').then((m) => m.NotFoundPage),
  },
];
