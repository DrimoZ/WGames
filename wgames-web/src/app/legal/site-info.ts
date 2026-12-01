/**
 * What the legal pages say about who runs WGames. Fill it in before the site goes live (#84):
 * the publisher stays anonymous as a private individual (LCEN art. 1-1 II), so the host is the one named.
 */
export const SITE_INFO: {
  /** Name and postal address of the hosting provider. */
  host: { name: string; address: string } | null;
  /** Address for data requests, legal notices and reports. */
  contactEmail: string | null;
  /** Date of the last change to the terms and the privacy policy, YYYY-MM-DD. */
  updated: string;
} = {
  host: null,
  contactEmail: null,
  updated: '2026-12-01',
};

export const SOURCE_URL = 'https://github.com/DrimoZ/WGames';
