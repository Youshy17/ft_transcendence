import { randomUUID } from 'node:crypto';
import { FixtureStatus, NextSlot, PlannedFixture } from '../fixture.types.js';

/**
 * Seeds in bracket order for a bracket of `size` (a power of 2): 8 -> [1,8,4,5,2,7,3,6].
 * Neighbours meet in round 1 (1 v 8, 4 v 5...), and seeds 1 and 2 can only meet in the final.
 */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    order = order.flatMap((s) => [s, sum - s]);
  }
  return order;
}

/**
 * Every round of a knockout, created up front. teamIds[0] is seed 1.
 * When the number of teams isn't a power of 2, the top seeds get a bye and are already in round 2.
 */
export function singleElimination(teamIds: string[]): PlannedFixture[] {
  if (teamIds.length < 2) throw new Error('a knockout needs at least 2 teams');
  const size = 2 ** Math.ceil(Math.log2(teamIds.length));
  const rounds: PlannedFixture[][] = [];
  for (let count = size / 2, round = 1; count >= 1; count /= 2, round++) {
    rounds.push(
      Array.from({ length: count }, (_, position) => ({
        id: randomUUID(),
        round,
        position,
        leg: 1,
        homeTeamId: null,
        awayTeamId: null,
        status: FixtureStatus.WAITING,
        winnerTeamId: null,
        nextFixtureId: null,
        nextSlot: null,
      })),
    );
  }

  // fixture i feeds fixture floor(i / 2) of the next round: home if i is even, otherwise away
  rounds.slice(0, -1).forEach((fixtures, r) =>
    fixtures.forEach((f, i) => {
      f.nextFixtureId = rounds[r + 1][Math.floor(i / 2)].id;
      f.nextSlot = i % 2 === 0 ? NextSlot.HOME : NextSlot.AWAY;
    }),
  );

  const order = seedOrder(size);
  rounds[0].forEach((f, i) => {
    f.homeTeamId = teamIds[order[2 * i] - 1] ?? null;
    f.awayTeamId = teamIds[order[2 * i + 1] - 1] ?? null;
    if (f.homeTeamId && f.awayTeamId) {
      f.status = FixtureStatus.SCHEDULED;
      return;
    }
    // bye: the team moves forward at once
    f.status = FixtureStatus.BYE;
    f.winnerTeamId = f.homeTeamId ?? f.awayTeamId;
    const next = rounds[1][Math.floor(i / 2)];
    if (f.nextSlot === NextSlot.HOME) next.homeTeamId = f.winnerTeamId;
    else next.awayTeamId = f.winnerTeamId;
    if (next.homeTeamId && next.awayTeamId) next.status = FixtureStatus.SCHEDULED;
  });
  return rounds.flat();
}

/** "Final", "Semi-finals", "Quarter-finals", "Round of 16"... */
export function knockoutRoundName(round: number, totalRounds: number): string {
  const teams = 2 ** (totalRounds - round + 1);
  return { 2: 'Final', 4: 'Semi-finals', 8: 'Quarter-finals' }[teams] ?? `Round of ${teams}`;
}
