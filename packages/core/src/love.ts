import { addDays, type DateStr } from './dates';

/** A streak is alive if the last heart was today or yesterday. Totals and the garden never go down. */
export function liveStreak(current: number, last: DateStr | null, today: DateStr): number {
  return last !== null && last >= addDays(today, -1) ? current : 0;
}

export const PLANT_STAGES = [
  { from: 0, name: 'Seed' },
  { from: 1, name: 'Sprout' },
  { from: 7, name: 'Leafy plant' },
  { from: 14, name: 'In flower' },
  { from: 30, name: 'First strawberry' },
  { from: 60, name: 'Strawberry patch' },
] as const;

/** Grows with total hearts, not with the streak, so a missed day costs nothing. */
export function plantStage(total: number): { index: number; name: string; next: number | null } {
  let index = 0;
  PLANT_STAGES.forEach((s, i) => { if (total >= s.from) index = i; });
  return { index, name: PLANT_STAGES[index]!.name, next: PLANT_STAGES[index + 1]?.from ?? null };
}
