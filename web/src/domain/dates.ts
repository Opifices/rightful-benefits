const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export type DateRange = { start: string; end: string };

const parts = (iso: string) => ({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)), day: Number(iso.slice(8, 10)) });

const lastDayOfMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

export const formatDate = (iso: string): string => {
  const { year, month, day } = parts(iso);
  return `${day} ${MONTHS[month - 1]} ${year}`;
};

/** "October 2026", "the calendar year 2025", or "1 March 2026 to 31 October 2026". */
export const formatRange = ({ start, end }: DateRange): string => {
  const s = parts(start);
  const e = parts(end);
  if (s.year === e.year && s.month === 1 && s.day === 1 && e.month === 12 && e.day === 31) {
    return `the calendar year ${s.year}`;
  }
  if (s.year === e.year && s.month === e.month && s.day === 1 && e.day === lastDayOfMonth(e.year, e.month)) {
    return `${MONTHS[s.month - 1]} ${s.year}`;
  }
  return `${formatDate(start)} to ${formatDate(end)}`;
};

export const yearOf = (iso: string): number => Number(iso.slice(0, 4));

export const isIsoDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export const todayIso = (now: Date = new Date()): string => now.toISOString().slice(0, 10);
