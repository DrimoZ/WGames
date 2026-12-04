import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import type { ReturnDto } from '@wgames/shared';
import { apiUrl, send } from './api';
import { Auth } from './auth';

const CONSENT_KEY = 'wgames.adConsent';
/** The answer is kept 6 months, then asked again: the CNIL's good practice (deliberation 2020-092). */
const CONSENT_MS = 182 * 24 * 60 * 60 * 1000;

export type AdConsent = 'granted' | 'refused';

/**
 * Whether ads show, and the visitor's answer about ad cookies. The site switch comes from the API
 * (off by default) and a signed in player can turn ads off for free. Ads are never personalised: with
 * consent the network may use cookies to cap repetition and fight fraud, without it none at all.
 */
@Injectable({ providedIn: 'root' })
export class Ads {
  private readonly auth = inject(Auth);

  /** The site shows ads at all. */
  readonly enabled = signal(false);
  readonly consent = signal<AdConsent | null>(readConsent());
  readonly show = computed(() => this.enabled() && !this.auth.user()?.adsOff);
  readonly askConsent = computed(() => this.show() && this.consent() === null);

  constructor() {
    send(inject(HttpClient).get<ReturnDto<{ enabled: boolean }>>(apiUrl('/ads')))
      .then((ads) => this.enabled.set(ads.enabled))
      .catch(() => undefined);
  }

  setConsent(consent: AdConsent): void {
    this.consent.set(consent);
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify({ consent, at: Date.now() }));
    } catch {
      // Private mode: the answer holds until the page is closed.
    }
  }

  setAdsOff(adsOff: boolean): Promise<void> {
    return this.auth.updateProfile({ adsOff });
  }
}

function readConsent(): AdConsent | null {
  try {
    const stored = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null') as {
      consent?: unknown;
      at?: unknown;
    } | null;
    const fresh = typeof stored?.at === 'number' && Date.now() - stored.at < CONSENT_MS;
    return fresh && (stored.consent === 'granted' || stored.consent === 'refused')
      ? stored.consent
      : null;
  } catch {
    return null;
  }
}
