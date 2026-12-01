import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import type { ReturnDto } from '@wgames/shared';
import { apiUrl, send } from './api';
import { Auth } from './auth';

const CONSENT_KEY = 'wgames.adConsent';

export type AdConsent = 'granted' | 'refused';

/**
 * Whether ads show, and the visitor's answer about ad cookies. The site switch comes from the API
 * (off by default), a signed in player can turn ads off for free, and without consent an ad network
 * may only show ads picked from the page, with no tracker.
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
      localStorage.setItem(CONSENT_KEY, consent);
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
    const stored = localStorage.getItem(CONSENT_KEY);
    return stored === 'granted' || stored === 'refused' ? stored : null;
  } catch {
    return null;
  }
}
