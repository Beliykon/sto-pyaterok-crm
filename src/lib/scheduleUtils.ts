import { Tutor } from './types';

export const SCHEDULE_HOURS = [
  '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00',
  '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00',
] as const;

export const WEEKDAY_LABELS: { dow: number; short: string; full: string }[] = [
  { dow: 1, short: 'Пн', full: 'Понедельник' },
  { dow: 2, short: 'Вт', full: 'Вторник' },
  { dow: 3, short: 'Ср', full: 'Среда' },
  { dow: 4, short: 'Чт', full: 'Четверг' },
  { dow: 5, short: 'Пт', full: 'Пятница' },
  { dow: 6, short: 'Сб', full: 'Суббота' },
  { dow: 7, short: 'Вс', full: 'Воскресенье' },
];

export type EffectiveSlotState = 'open_recurring' | 'open_once' | 'closed';

/**
 * Returns ISO day of week (1 = Mon ... 7 = Sun) from a YYYY-MM-DD date string in local calendar.
 */
export function getIsoDayOfWeek(dateStr: string): number {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return 1;
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day);
  const jsDay = d.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  return jsDay === 0 ? 7 : jsDay;
}

export function makeRecurringKey(dow: number, hour: string): string {
  return `${dow}_${hour}`;
}

export function makeSlotKey(tutorId: string, dateStr: string, hour: string): string {
  return `${tutorId}_${dateStr}_${hour}`;
}

export function parseSlotKey(key: string): { tutorId: string; date: string; time: string } | null {
  const lastUnderscore = key.lastIndexOf('_');
  if (lastUnderscore === -1) return null;
  const time = key.slice(lastUnderscore + 1);
  const remaining = key.slice(0, lastUnderscore);
  const secondLastUnderscore = remaining.lastIndexOf('_');
  if (secondLastUnderscore === -1) return null;
  const date = remaining.slice(secondLastUnderscore + 1);
  const tutorId = remaining.slice(0, secondLastUnderscore);
  if (!tutorId || !date || !time) return null;
  return { tutorId, date, time };
}

/**
 * Determines whether a slot is open permanently, open once, or closed on a specific date.
 * Precedence:
 * 1. Explicit single-date exception in closedSlots -> 'closed'
 * 2. Explicit single-date opening in openSlots -> 'open_once'
 * 3. Permanent weekly template on tutor.recurringSchedule -> 'open_recurring'
 * 4. Otherwise -> 'closed'
 */
export function getEffectiveSlotState(
  tutor: Pick<Tutor, 'id' | 'recurringSchedule'> | undefined,
  dateStr: string,
  hour: string,
  openSlots: Record<string, boolean>,
  closedSlots: Record<string, boolean>
): EffectiveSlotState {
  if (!tutor) return 'closed';
  const key = makeSlotKey(tutor.id, dateStr, hour);

  if (closedSlots[key] === true) {
    return 'closed';
  }
  if (openSlots[key] === true) {
    return 'open_once';
  }
  const dow = getIsoDayOfWeek(dateStr);
  const recKey = makeRecurringKey(dow, hour);
  if (tutor.recurringSchedule && tutor.recurringSchedule[recKey] === true) {
    return 'open_recurring';
  }
  return 'closed';
}

export function isTutorSlotAvailable(
  tutor: Pick<Tutor, 'id' | 'recurringSchedule'> | undefined,
  dateStr: string,
  hour: string,
  openSlots: Record<string, boolean>,
  closedSlots: Record<string, boolean>
): boolean {
  return getEffectiveSlotState(tutor, dateStr, hour, openSlots, closedSlots) !== 'closed';
}

/**
 * Computes next openSlots and closedSlots when toggling a single date/hour slot.
 * Preserves the permanent weekly schedule while creating a single-date exception if needed.
 */
export function toggleDateSlot(
  tutor: Pick<Tutor, 'id' | 'recurringSchedule'>,
  dateStr: string,
  hour: string,
  openSlots: Record<string, boolean>,
  closedSlots: Record<string, boolean>
): {
  nextOpenSlots: Record<string, boolean>;
  nextClosedSlots: Record<string, boolean>;
  becameOpen: boolean;
  wasRecurring: boolean;
} {
  const key = makeSlotKey(tutor.id, dateStr, hour);
  const dow = getIsoDayOfWeek(dateStr);
  const recKey = makeRecurringKey(dow, hour);
  const isRecurring = Boolean(tutor.recurringSchedule && tutor.recurringSchedule[recKey] === true);
  const currentState = getEffectiveSlotState(tutor, dateStr, hour, openSlots, closedSlots);

  const nextOpenSlots = { ...openSlots };
  const nextClosedSlots = { ...closedSlots };

  if (currentState !== 'closed') {
    // Turn OFF for this specific date
    delete nextOpenSlots[key];
    if (isRecurring) {
      nextClosedSlots[key] = true;
    } else {
      delete nextClosedSlots[key];
    }
    return { nextOpenSlots, nextClosedSlots, becameOpen: false, wasRecurring: isRecurring };
  } else {
    // Turn ON for this specific date
    delete nextClosedSlots[key];
    if (!isRecurring) {
      nextOpenSlots[key] = true;
    } else {
      // Removing from closedSlots automatically restores the recurring slot
      delete nextOpenSlots[key];
    }
    return { nextOpenSlots, nextClosedSlots, becameOpen: true, wasRecurring: isRecurring };
  }
}

export function filterMapByTutorId(
  source: Record<string, boolean>,
  tutorId: string
): Record<string, boolean> {
  const prefix = `${tutorId}_`;
  const result: Record<string, boolean> = {};
  Object.entries(source).forEach(([k, v]) => {
    if (v === true && k.startsWith(prefix)) {
      result[k] = true;
    }
  });
  return result;
}

export function replaceTutorEntriesInMap(
  source: Record<string, boolean>,
  tutorId: string,
  tutorMap: Record<string, boolean>
): Record<string, boolean> {
  const prefix = `${tutorId}_`;
  const next: Record<string, boolean> = {};
  Object.entries(source).forEach(([k, v]) => {
    if (v === true && !k.startsWith(prefix)) {
      next[k] = true;
    }
  });
  Object.entries(tutorMap).forEach(([k, v]) => {
    if (v === true && k.startsWith(prefix)) {
      next[k] = true;
    }
  });
  return next;
}
