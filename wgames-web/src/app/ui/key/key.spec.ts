import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Key, KeyState } from './key';

@Component({
  imports: [Key],
  template: `<button wgKey [letter]="letter()" [state]="state()">{{ letter() }}</button>`,
})
class Host {
  readonly letter = input('');
  readonly state = input<KeyState>('unused');
}

function render(letter: string, state: KeyState) {
  const fixture = TestBed.createComponent(Host);
  fixture.componentRef.setInput('letter', letter);
  fixture.componentRef.setInput('state', state);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('button')!;
}

describe('Key', () => {
  it('is a plain button that never submits a form', () => {
    expect(render('a', 'unused').getAttribute('type')).toBe('button');
  });

  it('announces the letter with its state once known', () => {
    expect(render('a', 'unused').getAttribute('aria-label')).toBe('A');
    expect(render('e', 'present').getAttribute('aria-label')).toBe('E, in the word, wrong spot');
  });
});
