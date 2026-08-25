import { MaterialRegistry } from '@/core/MaterialRegistry';
import type { CollisionRulesFile, MaterialsFile, PhysicsBalance } from '@/core/types';

import balanceData from '../../data/balance.json';
import collisionRulesData from '../../data/collisionRules.json';
import materialsData from '../../data/materials.json';

export function createMaterialRegistry(): MaterialRegistry {
  return new MaterialRegistry(
    materialsData as MaterialsFile,
    balanceData as PhysicsBalance,
    collisionRulesData as CollisionRulesFile,
  );
}
