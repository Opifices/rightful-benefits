import type { DocumentFacts } from './documents';
import type { EvidenceNeed } from './pack';
import { validDocument, requiredPeriod } from './evidence';
import { isIsoDate, type DateRange } from './dates';

const DAY = 86_400_000;
const toDay = (iso: string) => Date.parse(iso) / DAY;
const iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
const range = (start: number, end: number): DateRange => ({ start: iso(start), end: iso(end) });

/** Calendar coverage only: union accepted document intervals, clipped to the
 * requested period. Never sums money or infers eligibility, authenticity or
 * completeness across household members. Overlaps/duplicates count once. */
export const calendarCoverage = (need: EvidenceNeed, documents: readonly DocumentFacts[], date: string) => {
  if (!isIsoDate(date)) return null;
  const required = requiredPeriod(need.period, date);
  if (!required) return null;
  const start = toDay(required.start), end = toDay(required.end);
  const intervals = documents.filter(d => validDocument(d) && d.periodEnd <= date && need.accepts.includes(d.type))
    .map(d => [Math.max(start, toDay(d.periodStart)), Math.min(end, toDay(d.periodEnd))] as const)
    .filter(([a,b]) => a <= b).sort((a,b) => a[0]-b[0]);
  const merged: [number,number][] = [];
  for (const [a,b] of intervals) {
    const last = merged[merged.length-1];
    if (last && a <= last[1]+1) last[1] = Math.max(last[1],b);
    else merged.push([a,b]);
  }
  const gaps: DateRange[] = [];
  let cursor = start;
  for (const [a,b] of merged) { if (cursor < a) gaps.push(range(cursor,a-1)); cursor=b+1; }
  if (cursor <= end) gaps.push(range(cursor,end));
  return { required, covered: merged.map(([a,b])=>range(a,b)), gaps,
    totalDays: end-start+1, coveredDays: merged.reduce((n,[a,b])=>n+b-a+1,0) };
};
