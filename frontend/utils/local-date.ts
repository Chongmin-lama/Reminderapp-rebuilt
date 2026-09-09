/**
 * Date helpers that never drift with the device/UTC clock.
 *
 * MongoDB stores UTC instants; a date-only string like "2026-09-10" is
 * meaningful only in the person's own timezone. Every "today" in this app must
 * therefore be computed in the zone of the person whose data it is, and the
 * reversed budget — `new Date().toISOString().slice(0,10)` — silently produces
 * yesterday anywhere east of UTC (e.g. Kathmandu). Centralise the conversion
 * here so one implementation is used everywhere.
 */

/** Today's date ("YYYY-MM-DD") in a specific IANA timezone. */
export function todayLocalDate(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Date arithmetic on a date-only string without crossing timezone edges. */
export function shiftLocalDate(localDate: string, days: number): string {
  const [year, month, day] = localDate.split("-").map(Number);
  const asUtc = new Date(Date.UTC(year, month - 1, day));
  asUtc.setUTCDate(asUtc.getUTCDate() + days);
  return asUtc.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" shifted backwards `daysBack` from today in a timezone. */
export function localDateDaysBack(timeZone: string, daysBack: number): string {
  return shiftLocalDate(todayLocalDate(timeZone), -daysBack);
}

/** True when the stored date is today in the given zone. */
export function isTodayLocalDate(localDate: string, timeZone: string): boolean {
  return localDate === todayLocalDate(timeZone);
}