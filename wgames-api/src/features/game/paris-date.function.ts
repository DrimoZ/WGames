/** Calendar day in Paris as YYYY-MM-DD. The day rolls over at midnight Paris time for every player. */
export function parisDateKey(date: Date = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(date);
}

/** The date key `days` days after (or before) another one. */
export function addDays(dateKey: string, days: number): string {
    // Noon UTC keeps the arithmetic on the right calendar day.
    return new Date(Date.parse(`${dateKey}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
