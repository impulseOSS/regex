import type { Row } from './util.ts';
import { DAY } from './util.ts';

const NAMES: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const number = (value: string) => NAMES[value.toLowerCase()] ?? Number(value);

function matches(field: string, value: number, min: number, max: number): boolean {
  return field.split(',').some((part) => {
    const [range, step] = part.split('/');
    let [start, end] = [min, max];
    if (range !== '*' && range !== '?') {
      const [from, to] = range.split('-').map(number);
      start = from;
      end = to ?? (step ? max : from);
    }
    return value >= start && value <= end && (value - start) % (Number(step) || 1) === 0;
  });
}

/** Whether a cron expression with 5 to 7 fields fires in the given second. */
export function cronMatches(expression: string, date: Date, timezone = 'UTC'): boolean {
  const fields = expression.trim().split(/\s+/);
  if (fields.length === 5) fields.unshift('0');
  if (fields.length === 6) fields.push('*');
  if (fields.length !== 7) return false;

  const parts: Row = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  const weekday = number(parts.weekday);
  const [second, minute, hour, day, month, dayOfWeek, year] = fields;
  const dayMatches = matches(day, Number(parts.day), 1, 31);
  const weekdayMatches = matches(dayOfWeek, weekday, 0, 7) || (weekday === 0 && matches(dayOfWeek, 7, 0, 7));
  const either = !/^[*?]/.test(day) && !/^[*?]/.test(dayOfWeek);

  return (
    matches(second, Number(parts.second), 0, 59) &&
    matches(minute, Number(parts.minute), 0, 59) &&
    matches(hour, Number(parts.hour), 0, 23) &&
    matches(month, Number(parts.month), 1, 12) &&
    matches(year, Number(parts.year), 1970, 2199) &&
    (either ? dayMatches || weekdayMatches : dayMatches && weekdayMatches)
  );
}

/** Every `weekInterval` weeks counted from the week of the anchor. */
export function weekMatches(date: Date, weekInterval = 1, anchor: string | null = null): boolean {
  if (weekInterval <= 1) return true;
  // the epoch was a thursday, shifting by three days makes weeks start on monday
  const week = (value: number) => Math.floor((value / DAY + 3) / 7);
  return (week(date.getTime()) - week(anchor ? Date.parse(anchor) : 0)) % weekInterval === 0;
}
