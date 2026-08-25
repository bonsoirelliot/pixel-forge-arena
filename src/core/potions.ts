export type PotionId = 'heal' | 'rage' | 'stone_skin';

export interface PotionDef {
  id: PotionId;
  name: string;
  description: string;
  price: number;
  /** Effect duration in ms (0 = instant). */
  durationMs: number;
}

export const POTIONS: PotionDef[] = [
  {
    id: 'heal',
    name: 'Склейка',
    description: 'Восстанавливает 25% пикселей',
    price: 30,
    durationMs: 0,
  },
  {
    id: 'rage',
    name: 'Ярость',
    description: '+50% урона на 10 сек',
    price: 35,
    durationMs: 10_000,
  },
  {
    id: 'stone_skin',
    name: 'Каменная кожа',
    description: '−30% урона на 10 сек',
    price: 25,
    durationMs: 10_000,
  },
];

export const POTION_BY_ID = Object.fromEntries(POTIONS.map((p) => [p.id, p])) as Record<
  PotionId,
  PotionDef
>;

export function potionLabel(id: PotionId): string {
  const key = {
    heal: 'potionHealName',
    rage: 'potionRageName',
    stone_skin: 'potionStoneSkinName',
  } as const;
  return t(key[id]) as string;
}

export function potionDescription(id: PotionId): string {
  const key = {
    heal: 'potionHealDesc',
    rage: 'potionRageDesc',
    stone_skin: 'potionStoneSkinDesc',
  } as const;
  return t(key[id]) as string;
}

export function potionTooltip(id: PotionId): string {
  return `${potionLabel(id)}\n${potionDescription(id)}`;
}

/** @deprecated Use potionTooltip */
export function getPotionTooltip(id: PotionId): string {
  return potionTooltip(id);
}

export const MAX_POTION_SLOTS = 2;

export function listPotionIds(): PotionId[] {
  return POTIONS.map((p) => p.id);
}
import { t } from '@/i18n';
