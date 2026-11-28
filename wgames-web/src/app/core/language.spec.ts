import { detectLanguage } from './language';

describe('detectLanguage', () => {
  it('follows the browser when nothing was chosen', () => {
    expect(detectLanguage(null, null, ['fr-FR', 'en'])).toBe('fr');
    expect(detectLanguage(null, null, ['de-DE', 'en-GB'])).toBe('en');
  });

  it('prefers the saved choice over the browser', () => {
    expect(detectLanguage(null, 'en', ['fr-FR'])).toBe('en');
  });

  it('prefers ?lang= over everything', () => {
    expect(detectLanguage('fr', 'en', ['en-US'])).toBe('fr');
  });

  it('falls back on English for unsupported languages', () => {
    expect(detectLanguage('de', 'xx', ['es-ES'])).toBe('en');
  });
});
