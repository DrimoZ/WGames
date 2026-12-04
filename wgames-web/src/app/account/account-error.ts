import { ApiError } from '../core/api';

/** What to tell the player when signing in or creating an account fails. */
export function accountMessage(error: unknown): string {
  switch (error instanceof ApiError ? error.code : 'UNKNOWN') {
    case 'INVALID_CREDENTIALS':
      return $localize`:@@account.invalidCredentials:Wrong email or password`;
    case 'CONFLICT':
      return $localize`:@@account.emailTaken:An account already uses this email. Sign in instead`;
    case 'INVALID_EMAIL':
      return $localize`:@@account.invalidEmail:This email address doesn't look right`;
    case 'INVALID_DISPLAY_NAME':
      return $localize`:@@account.invalidName:Your name needs 2 to 80 characters`;
    case 'DISPLAY_NAME_TAKEN':
      return $localize`:@@account.nameTaken:Another player already uses this name`;
    case 'DISPLAY_NAME_NOT_ALLOWED':
      return $localize`:@@account.nameNotAllowed:This name is not allowed, pick another one`;
    case 'PASSWORD_POLICY_LENGTH':
    case 'PASSWORD_POLICY_COMPLEXITY':
      return $localize`:@@account.weakPassword:Use at least 12 characters with a lowercase letter, an uppercase letter and a digit`;
    case 'PASSWORD_INVALID':
    case 'PASSWORD_REQUIRED':
      return $localize`:@@account.wrongPassword:Wrong password`;
    case 'SKIN_LOCKED':
      return $localize`:@@account.skinLocked:Keep your streak going to earn this skin`;
    case 'INVALID_LINK':
      return $localize`:@@account.invalidLink:This link has expired or was already used. Ask for a new one`;
    case 'ACCOUNT_LOCKED':
      return $localize`:@@account.locked:Too many failed attempts on this account. Wait 15 minutes, then try again`;
    case 'RATE_LIMITED':
      return $localize`:@@error.rateLimited:Slow down a little, then try again`;
    case 'NETWORK':
      return $localize`:@@error.network:Can't reach the server. Check your connection and try again`;
    default:
      return $localize`:@@error.unknown:Something went wrong, try again`;
  }
}
