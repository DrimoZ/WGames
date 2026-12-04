/** Every game, in the order they are listed. */
export const SLUGS = [
  'lexiq-daily-5',
  'lexiq-daily-7',
  'lexiq-free-5',
  'lexiq-hardcore-5',
  'lexiq-free-7',
] as const;

/** What a player calls a game, wherever it is listed. */
export function modeName(slug: string): string {
  switch (slug) {
    case 'alveo-daily':
      return 'Alveo';
    case 'tandem-daily':
      return 'Tandem';
    case 'lexiq-daily-5':
      return $localize`:@@mode.daily5:Word of the day`;
    case 'lexiq-daily-7':
      return $localize`:@@mode.daily7:Word of the day, 7 letters`;
    case 'lexiq-free-5':
      return $localize`:@@mode.free5:Free play`;
    case 'lexiq-hardcore-5':
      return $localize`:@@mode.hard5:Hard mode`;
    case 'lexiq-free-7':
      return $localize`:@@mode.free7:Free play, 7 letters`;
    case 'lexiq-archive-5':
      return $localize`:@@mode.archive5:Archive`;
    case 'lexiq-archive-7':
      return $localize`:@@mode.archive7:Archive, 7 letters`;
    default:
      return slug;
  }
}
