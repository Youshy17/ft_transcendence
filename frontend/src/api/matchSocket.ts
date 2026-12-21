import { useEffect, useEffectEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { matchKeys } from './matchQueries';
import type { Lineup, Lineups, Match, MatchEvent } from './matchTypes';

const PATH = '/ws/matches/socket.io';
const ANSWER_MS = 5_000;
// The service accepts 100 rooms per socket. The others are refreshed by the list's interval.
const MAX_TOURNAMENTS = 50;

export function sortEvents(events: readonly MatchEvent[]): MatchEvent[] {
  return [...events].sort((a, b) => a.minute - b.minute || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

type Live = { matchId?: string; tournamentIds?: readonly string[]; onEvent?: (event: MatchEvent) => void };

// Follows one match (goals, cards, substitutions, lineups, score) or the scores of some tournaments, and writes what
// arrives into the query cache. Visitors may watch too: the socket sends no token.
export function useLiveMatches({ matchId, tournamentIds = [], onEvent }: Live) {
  const queryClient = useQueryClient();
  const notify = useEffectEvent((event: MatchEvent) => onEvent?.(event));
  const tournaments = [...new Set(tournamentIds)].slice(0, MAX_TOURNAMENTS).join(',');

  useEffect(() => {
    const rooms: [string, Record<string, string>][] = tournaments.split(',').filter(Boolean)
      .map((tournamentId) => ['tournament:watch', { tournamentId }]);
    if (matchId) rooms.push(['match:watch', { matchId }]);
    if (rooms.length === 0) return;

    let active = true;
    const socket = io({ path: PATH, transports: ['websocket', 'polling'] });
    const refresh = () => queryClient.invalidateQueries({ queryKey: matchKeys.all });
    // A read that started before this change could bring the old score back: read again.
    const settle = () => { if (queryClient.isFetching({ queryKey: matchKeys.all })) void refresh(); };

    // Also after a lost connection: the rooms are gone and changes may have been missed.
    socket.on('connect', async () => {
      // one at a time: the service refuses a socket with too many waiting requests
      for (const [name, body] of rooms) {
        await socket.timeout(ANSWER_MS).emitWithAck(name, body).catch(() => null);
        if (!active) return;
      }
      void refresh();
    });

    socket.on('match:updated', ({ match }: { match: Match }) => {
      queryClient.setQueryData<Match>(matchKeys.one(match.id), match);
      for (const queryKey of [matchKeys.list, matchKeys.ofTournament(match.tournamentId)]) {
        queryClient.setQueryData<Match[]>(queryKey, (list) => list && (
          list.some((item) => item.id === match.id) ? list.map((item) => (item.id === match.id ? match : item)) : [...list, match]
        ));
      }
      settle();
    });
    socket.on('match:event_added', ({ matchId: id, event }: { matchId: string; event: MatchEvent }) => {
      queryClient.setQueryData<MatchEvent[]>(matchKeys.events(id), (events) => events && sortEvents([
        ...events.filter((item) => item.id !== event.id), event,
      ]));
      settle();
      notify(event);
    });
    socket.on('match:event_removed', ({ matchId: id, eventId }: { matchId: string; eventId: string }) => {
      queryClient.setQueryData<MatchEvent[]>(matchKeys.events(id), (events) => events?.filter((item) => item.id !== eventId));
      settle();
    });
    socket.on('match:lineup_updated', ({ matchId: id, teamId, starters, bench }: Lineup & { matchId: string }) => {
      queryClient.setQueryData<Lineups>(matchKeys.lineups(id), (lineups) => lineups && {
        home: lineups.home.teamId === teamId ? { teamId, starters, bench } : lineups.home,
        away: lineups.away.teamId === teamId ? { teamId, starters, bench } : lineups.away,
      });
      settle();
    });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [matchId, queryClient, tournaments]);
}
