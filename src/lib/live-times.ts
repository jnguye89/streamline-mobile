/** The evening hours a live can be planned for, on the Live tab's Later. */
export const PlannedHours: readonly number[] = [18, 19, 20, 21];
/** Picked to start with, when it hasn't passed. */
const DEFAULT_HOUR = 20;
/** Today, Tomorrow and the two days after. */
const DAYS = 4;

export type PlannedDay = { label: string; date: Date };

const startOfDay = (date: Date, add = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + add);

/** Today, Tomorrow, then the next two by weekday ("Sat", "Sun"). */
export function plannedDays(now: Date): PlannedDay[] {
  return Array.from({ length: DAYS }, (_, i) => {
    const date = startOfDay(now, i);
    const label =
      i === 0
        ? 'Today'
        : i === 1
          ? 'Tomorrow'
          : date.toLocaleDateString('en-US', { weekday: 'short' });
    return { label, date };
  });
}

/** That day at that hour, in the phone's time zone. */
export function plannedStart(day: Date, hour: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour);
}

/** "8 PM". */
export function formatHour(hour: number): string {
  const h = hour % 12 || 12;
  return `${h} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Where Later starts: today at 8 PM, or the first evening hour still ahead (else tomorrow). */
export function firstPlannedSlot(now: Date): { day: number; hour: number } {
  const open = PlannedHours.filter((h) => plannedStart(now, h) > now);
  if (open.length === 0) return { day: 1, hour: DEFAULT_HOUR };
  return { day: 0, hour: open.includes(DEFAULT_HOUR) ? DEFAULT_HOUR : open[0] };
}

/** "Today 8 PM", "Tomorrow 8 PM", "Sat 8 PM", or "Dec 12, 8 PM" when it's further off. */
export function formatPlanned(startsAt: Date, now: Date): string {
  const days = Math.round((startOfDay(startsAt).getTime() - startOfDay(now).getTime()) / 864e5);
  const time =
    startsAt.getMinutes() === 0
      ? formatHour(startsAt.getHours())
      : startsAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Tomorrow ${time}`;
  if (days > 1 && days < 7) {
    return `${startsAt.toLocaleDateString('en-US', { weekday: 'short' })} ${time}`;
  }
  return `${startsAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
}
