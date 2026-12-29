import type { Tier } from '@gahan/schema';

export const TIER_POINTS: Readonly<Record<Tier, number>> = { 1: 10, 2: 25, 3: 50, 4: 75, 5: 100 };

/** Total for a game. `null` is a prompt with no valid answer. */
export function scoreGame(tiers: readonly (Tier | null)[]): number {
  return tiers.reduce<number>((total, tier) => total + (tier === null ? 0 : TIER_POINTS[tier]), 0);
}
