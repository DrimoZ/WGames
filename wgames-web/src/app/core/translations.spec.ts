import source from '../../locale/messages.json';
import fr from '../../../public/i18n/fr.json';

// messages.json comes from `npm run i18n:extract`: run it after changing an English string.
const placeholders = (text: string) =>
  [...text.matchAll(/\{\$\w+\}/g)].map((match) => match[0]).sort();

describe('French translations', () => {
  it('translate every message, and only those', () => {
    expect(Object.keys(fr.translations).sort()).toEqual(Object.keys(source.translations).sort());
  });

  it('keep the placeholders of the English text', () => {
    const english = source.translations as Record<string, string>;
    for (const [id, text] of Object.entries(fr.translations as Record<string, string>)) {
      expect(placeholders(text), id).toEqual(placeholders(english[id]!));
    }
  });
});
