/** Calendar day in Paris as YYYY-MM-DD. The day rolls over at midnight Paris time for every player. */
export function parisDateKey(date: Date = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(date);
}
