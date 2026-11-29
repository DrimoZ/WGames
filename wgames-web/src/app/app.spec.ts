import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { APP_LANGUAGE } from './core/language';

@Component({ template: '' })
class Blank {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_LANGUAGE, useValue: 'en' },
        provideRouter([
          { path: '', component: Blank },
          { path: 'play/:slug', component: Blank },
        ]),
      ],
    }).compileComponents();
  });

  it('hides the phone tab bar during a game only', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/');
    await fixture.whenStable();
    expect(fixture.nativeElement.hasAttribute('data-playing')).toBe(false);

    await router.navigateByUrl('/play/lexiq-daily-5');
    await fixture.whenStable();
    expect(fixture.nativeElement.hasAttribute('data-playing')).toBe(true);
  });
});
