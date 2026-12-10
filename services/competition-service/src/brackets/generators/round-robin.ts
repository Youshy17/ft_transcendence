import { randomUUID } from 'node:crypto';
import { FixtureStatus, PlannedFixture } from '../fixture.types.js';

/**
 * League with the circle method: one team stays, the others rotate one place each round.
 * An odd number of teams gets a "rest" placeholder, so one team rests each round.
 * legs = 2 adds the same rounds again with home and away swapped.
 */
export function roundRobin(teamIds: string[], legs = 1): PlannedFixture[] {
  if (teamIds.length < 2) throw new Error('a league needs at least 2 teams');
  const ring: (string | null)[] = [...teamIds];
  // rest goes first: it is the one that stays, which gives every real team as many home as away matches
  if (ring.length % 2) ring.unshift(null);
  const n = ring.length;

  const firstLeg: PlannedFixture[] = [];
  for (let round = 1; round < n; round++) {
    let position = 0;
    for (let i = 0; i < n / 2; i++) {
      let home = ring[i];
      let away = ring[n - 1 - i];
      // the fixed team (i = 0) changes side every round, the other pairs by their place: balanced home/away
      if (i === 0 ? round % 2 === 0 : i % 2 === 1) [home, away] = [away, home];
      if (home && away) firstLeg.push(fixture(round, position++, 1, home, away));
    }
    ring.splice(1, 0, ring.pop()); // rotate everyone but the first
  }
  if (legs === 1) return firstLeg;
  return [
    ...firstLeg,
    ...firstLeg.map((f) => fixture(f.round + n - 1, f.position, 2, f.awayTeamId, f.homeTeamId)),
  ];
}

const fixture = (round: number, position: number, leg: number, homeTeamId: string, awayTeamId: string): PlannedFixture => ({
  id: randomUUID(),
  round,
  position,
  leg,
  homeTeamId,
  awayTeamId,
  status: FixtureStatus.SCHEDULED,
  winnerTeamId: null,
  nextFixtureId: null,
  nextSlot: null,
});
