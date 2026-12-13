import { randomInt } from 'node:crypto';

/** fair shuffle (Fisher-Yates with a cryptographic random) */
export function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** team ids in bracket order: random, or by seed with the unseeded teams shuffled behind */
export function orderTeams(teams: { id: string; seed: number | null }[], manual: boolean): string[] {
  if (!manual) return shuffle(teams).map((t) => t.id);
  const seeded = teams.filter((t) => t.seed !== null).sort((a, b) => a.seed - b.seed);
  return [...seeded, ...shuffle(teams.filter((t) => t.seed === null))].map((t) => t.id);
}
