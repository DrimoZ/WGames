import { TestBed } from '@angular/core/testing';
import { Tile, TileState } from './tile';

function render(letter: string, state: TileState) {
  const fixture = TestBed.createComponent(Tile);
  fixture.componentRef.setInput('letter', letter);
  fixture.componentRef.setInput('state', state);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Tile', () => {
  it('announces the letter and its result', () => {
    expect(render('r', 'correct').getAttribute('aria-label')).toBe('r, correct');
    expect(render('a', 'present').getAttribute('aria-label')).toBe('a, in the word, wrong spot');
    expect(render('u', 'absent').getAttribute('aria-label')).toBe('u, not in the word');
  });

  it('announces an empty tile', () => {
    expect(render('', 'empty').getAttribute('aria-label')).toBe('empty');
  });

  it('draws a mark for present and absent letters only', () => {
    expect(render('a', 'present').querySelector('svg')).not.toBeNull();
    expect(render('u', 'absent').querySelector('svg')).not.toBeNull();
    expect(render('r', 'correct').querySelector('svg')).toBeNull();
  });
});
