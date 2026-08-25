import type { BuildCounterRule } from '@/core/battle/mobilityCombat';

export type DailyArenaId = 'scorched_floor' | 'shatter_zone' | 'bog_ground';

export interface DailyArenaModifier {
  id: DailyArenaId;
  title: string;
  description: string;
  color: number;
  bonusCoins: number;
  rule: BuildCounterRule;
}

const MODIFIERS: DailyArenaModifier[] = [
  {
    id: 'scorched_floor',
    title: 'Раскалённый пол',
    description: 'Горючие материалы получают больше урона.',
    color: 0xdc5b32,
    bonusCoins: 25,
    rule: { materialFlag: 'flammable', threshold: 0.22, incomingDamageMul: 1.42, hint: '' },
  },
  {
    id: 'shatter_zone',
    title: 'Зона осколков',
    description: 'Хрупкие материалы легче разрушаются.',
    color: 0x8b5cf6,
    bonusCoins: 25,
    rule: { materialFlag: 'brittle', threshold: 0.2, incomingDamageMul: 1.38, hint: '' },
  },
  {
    id: 'bog_ground',
    title: 'Топкая арена',
    description: 'Пористые материалы быстрее теряют прочность.',
    color: 0x6f8f55,
    bonusCoins: 25,
    rule: { materialFlag: 'porous', threshold: 0.28, incomingDamageMul: 1.34, hint: '' },
  },
];

export function dailyArenaDate(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Same local date always produces the same arena, without a backend dependency. */
export function getDailyArenaModifier(date = new Date()): DailyArenaModifier {
  const key = dailyArenaDate(date);
  let hash = 0;
  for (const char of key) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return MODIFIERS[hash % MODIFIERS.length];
}

export function weeklyArenaKey(date = new Date()): string {
  const weekStart = new Date(date);
  const day = weekStart.getDay() || 7;
  weekStart.setDate(weekStart.getDate() - day + 1);
  return dailyArenaDate(weekStart);
}

/** Two stable weekly rules combine with today's rule to make a 2–3 rule arena. */
export function getWeeklyArenaModifiers(date = new Date()): DailyArenaModifier[] {
  const key = weeklyArenaKey(date);
  let hash = 0;
  for (const char of key) {
    hash = (hash * 37 + char.charCodeAt(0)) >>> 0;
  }
  const first = hash % MODIFIERS.length;
  const second = (first + 1 + ((hash >>> 3) % (MODIFIERS.length - 1))) % MODIFIERS.length;
  return [MODIFIERS[first], MODIFIERS[second]];
}
