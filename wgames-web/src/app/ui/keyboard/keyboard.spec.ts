import { TestBed } from '@angular/core/testing';
import { Keyboard, KeyboardKey, keyStatesFrom } from './keyboard';

describe('Keyboard', () => {
  it('emits the key that was clicked', () => {
    const fixture = TestBed.createComponent(Keyboard);
    const pressed: KeyboardKey[] = [];
    fixture.componentInstance.pressed.subscribe((key) => pressed.push(key));
    fixture.detectChanges();

    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    buttons.find((button) => button.textContent?.trim() === 'G')!.click();
    buttons.find((button) => button.textContent?.trim() === 'Enter')!.click();
    buttons.find((button) => button.getAttribute('aria-label') === 'Delete')!.click();

    expect(pressed).toEqual(['G', 'enter', 'backspace']);
  });

  it('puts Enter and Delete at both ends of the last row', () => {
    const fixture = TestBed.createComponent(Keyboard);
    fixture.detectChanges();

    const lastRow = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.row')].at(-1)!;
    const keys = [...lastRow.querySelectorAll('button')];
    expect(keys[0]!.textContent?.trim()).toBe('Enter');
    expect(keys.at(-1)!.getAttribute('aria-label')).toBe('Delete');
  });
});

describe('keyStatesFrom', () => {
  it('keeps the best state found for each letter', () => {
    const states = keyStatesFrom([
      { guess: 'VOILE', result: ['present', 'absent', 'present', 'present', 'correct'] },
      { guess: 'LEVRE', result: ['correct', 'absent', 'correct', 'correct', 'correct'] },
    ]);

    expect(states['L']).toBe('correct');
    expect(states['E']).toBe('correct');
    expect(states['O']).toBe('absent');
    expect(states['Z']).toBeUndefined();
  });
});
