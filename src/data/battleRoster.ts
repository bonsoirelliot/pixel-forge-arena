import type { FighterLoadout } from '@/core/fighterTemplate';
import type { BuildCounterRule } from '@/core/battle/mobilityCombat';
import type { MaterialId } from '@/core/types';
import type { FaceCosmetics } from '@/render/faceCosmetics';

export interface BossTheme {
  skyTop: number;
  skyBottom: number;
  ground: number;
  horizonGlow: number;
  accent: number;
}

export interface EnemyDef {
  name: string;
  loadout: FighterLoadout;
  /** Decorative appearance shared by previews, battle intro and live combat. */
  cosmetics: FaceCosmetics;
  /** Minimum player level to face this boss in the arena. */
  minPlayerLevel: number;
  /** Materials permanently unlocked when this boss is first defeated. */
  unlocks: MaterialId[];
  theme: BossTheme;
  /** Filename slug for optional PNG in public/assets/backgrounds/<slug>.png */
  background?: string;
  /** Boss punishes player builds heavy in this material family. */
  countersPlayer?: BuildCounterRule;
  /** Player builds heavy in this family deal extra damage to this boss. */
  favorsPlayer?: BuildCounterRule;
}

/** Arena bosses in progression order. */
export const ENEMY_ROSTER: EnemyDef[] = [
  {
    name: 'Деревянный Джо',
    loadout: { head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' },
    cosmetics: {
      eyes: 'angry',
      mouth: 'grin',
      hair: 'horns',
      hairColor: 0x8b1a1a,
      outfit: 'armor',
      shoes: 'boots',
      accessory: 'none',
    },
    minPlayerLevel: 1,
    unlocks: ['bone', 'rubber', 'slate'],
    theme: {
      skyTop: 0x87ceeb,
      skyBottom: 0xf5d76e,
      ground: 0xc7a04a,
      horizonGlow: 0xfff3b0,
      accent: 0x5f8f3a,
    },
    // This arena is intentionally the same image as the forge; reuse it rather
    // than shipping and decoding a duplicate background.
    background: 'forge',
  },
  {
    name: 'Костяной страж',
    loadout: { head: 'bone', torso: 'leather', arms: 'stone', legs: 'coral' },
    cosmetics: {
      eyes: 'angry',
      mouth: 'frown',
      hair: 'horns',
      hairColor: 0xe8e8e8,
      outfit: 'armor',
      shoes: 'boots',
      accessory: 'eyepatch',
    },
    minPlayerLevel: 2,
    unlocks: ['ice', 'leather', 'coral', 'copper'],
    theme: {
      skyTop: 0x4a5568,
      skyBottom: 0x2d3748,
      ground: 0x4a5550,
      horizonGlow: 0x5eead4,
      accent: 0x14b8a6,
    },
    background: 'bone_guard',
    countersPlayer: {
      materialFlag: 'brittle',
      threshold: 0.28,
      incomingDamageMul: 1.32,
      hint: 'Хрупкие материалы (кость, стекло) ломаются у стража быстрее!',
    },
  },
  {
    name: 'Железный кулак',
    loadout: { head: 'slate', torso: 'iron', arms: 'bronze', legs: 'steel' },
    cosmetics: {
      eyes: 'angry',
      mouth: 'grin',
      hair: 'mohawk',
      hairColor: 0x3b2a1a,
      outfit: 'armor',
      shoes: 'boots',
      accessory: 'none',
    },
    minPlayerLevel: 3,
    unlocks: ['iron', 'bronze', 'glass', 'marble'],
    theme: {
      skyTop: 0x374151,
      skyBottom: 0x1f2937,
      ground: 0x6b7280,
      horizonGlow: 0xf97316,
      accent: 0xea580c,
    },
    background: 'iron_fist',
    countersPlayer: {
      materialFlag: 'porous',
      threshold: 0.3,
      incomingDamageMul: 1.38,
      hint: 'Железный кулак продавливает пористое дерево, кожу и коралл — смешивай их с камнем, резиной или металлом!',
    },
  },
  {
    name: 'Хрустальный лорд',
    loadout: { head: 'amethyst', torso: 'crystal', arms: 'sapphire', legs: 'frostglass' },
    cosmetics: {
      eyes: 'round',
      mouth: 'neutral',
      hair: 'none',
      hairColor: 0x5566c9,
      outfit: 'cape',
      shoes: 'boots',
      accessory: 'crown',
    },
    minPlayerLevel: 4,
    unlocks: ['crystal', 'frostglass', 'amethyst', 'sapphire'],
    theme: {
      skyTop: 0x312e81,
      skyBottom: 0x1e1b4b,
      ground: 0x5b21b6,
      horizonGlow: 0xa78bfa,
      accent: 0x8b5cf6,
    },
    background: 'crystal_lord',
    countersPlayer: {
      materialFlag: 'conductive',
      threshold: 0.3,
      incomingDamageMul: 1.42,
      hint: 'Хрустальный лорд усиливает удары по проводящему металлу — сочетай металл с камнем, резиной или кожей!',
    },
  },
  {
    name: 'Голем',
    loadout: { head: 'obsidian', torso: 'marble', arms: 'magnetite', legs: 'gold' },
    cosmetics: {
      eyes: 'angry',
      mouth: 'frown',
      hair: 'horns',
      hairColor: 0xb5651d,
      outfit: 'armor',
      shoes: 'boots',
      accessory: 'none',
    },
    minPlayerLevel: 5,
    unlocks: ['gold', 'steel', 'obsidian', 'magnetite', 'ember', 'void_crystal'],
    theme: {
      skyTop: 0x450a0a,
      skyBottom: 0x1c1917,
      ground: 0x292524,
      horizonGlow: 0xfbbf24,
      accent: 0xdc2626,
    },
    background: 'golem',
    countersPlayer: {
      materialFlag: 'flammable',
      threshold: 0.25,
      incomingDamageMul: 1.48,
      hint: 'Голем усиливает удары по горючему дереву, резине, коже и кости — смешивай их с камнем, кораллом или металлом!',
    },
  },
];
