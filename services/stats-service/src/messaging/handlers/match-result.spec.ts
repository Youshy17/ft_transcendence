import { describe, expect, it } from 'vitest';
import { matchResult, resultChange } from './match-result.js';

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

  it('an awarded win counts whatever the score', () => {
    const { home, away } = play(2, 1, 'away');
    expect(home).toMatchObject({ won: 0, lost: 1, goalsFor: 2, goalsAgainst: 1 });
    expect(away).toMatchObject({ won: 1, lost: 0, goalsFor: 1, goalsAgainst: 2 });
  });
});

describe('resultChange', () => {
  const result = (homeScore: number, awayScore: number, winnerTeamId: string | null = null) =>
    ({ homeTeamId: 'home', awayTeamId: 'away', homeScore, awayScore, winnerTeamId });

  it('moves a win from one team to the other, and played stays the same', () => {
    const { home, away } = resultChange(result(2, 1, 'home'), result(2, 3, 'away'));
    expect(home).toEqual({ played: 0, won: -1, drawn: 0, lost: 1, goalsFor: 0, goalsAgainst: 2, cleanSheets: 0 });
    expect(away).toEqual({ played: 0, won: 1, drawn: 0, lost: -1, goalsFor: 2, goalsAgainst: 0, cleanSheets: 0 });
  });

  it('a win that becomes a draw, and a clean sheet that is lost', () => {
    const { home, away } = resultChange(result(1, 0, 'home'), result(1, 1));
    expect(home).toMatchObject({ won: -1, drawn: 1, goalsAgainst: 1, cleanSheets: -1 });
    expect(away).toMatchObject({ lost: -1, drawn: 1, goalsFor: 1 });
  });

  it('the same result changes nothing', () => {
    const { home, away } = resultChange(result(0, 2, 'away'), result(0, 2, 'away'));
    expect(Object.values(home).every((n) => n === 0) && Object.values(away).every((n) => n === 0)).toBe(true);
  });
});
