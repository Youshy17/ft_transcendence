import { describe, expect, it } from 'vitest';
import { matchResult } from './match-result.js';

const play = (homeScore: number, awayScore: number, winnerTeamId: string | null = null) =>
  matchResult({ homeTeamId: 'home', awayTeamId: 'away', homeScore, awayScore, winnerTeamId });

describe('matchResult', () => {
  it('the higher score wins', () => {
    const { home, away } = play(1, 3, 'away');
    expect(home).toEqual({ played: 1, won: 0, drawn: 0, lost: 1, goalsFor: 1, goalsAgainst: 3, cleanSheets: 0 });
    expect(away).toEqual({ played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 3, goalsAgainst: 1, cleanSheets: 0 });
  });

  it('works without winnerTeamId', () => {
    expect(play(2, 0).home).toMatchObject({ won: 1, cleanSheets: 1 });
  });

  it('a league draw: no winner, and 0-0 is a clean sheet for both', () => {
    const { home, away } = play(0, 0);
    expect(home).toMatchObject({ won: 0, drawn: 1, lost: 0, cleanSheets: 1 });
    expect(away).toEqual(home);
  });

  it('a penalty shoot-out is a win and a loss, and adds no goals', () => {
    const { home, away } = play(1, 1, 'away');
    expect(home).toMatchObject({ won: 0, drawn: 0, lost: 1, goalsFor: 1, goalsAgainst: 1 });
    expect(away).toMatchObject({ won: 1, drawn: 0, lost: 0, goalsFor: 1, goalsAgainst: 1 });
  });
});
