'use strict';
const { isUUID } = require('./jwt');

// Which ft.events messages become notifications, with the text and the page to open.
// An event that is not listed here is ignored. To add one: add a line, nothing else.
// `title` and `link` get the event payload (the fields the publishing service sent).
// Links are front-end routes (frontend/src/App.tsx).
const team = (e) => (e.teamId ? `/account/teams/${e.teamId}` : '/account/teams');
const tournament = (e) => (e.tournamentId ? `/account/tournaments/${e.tournamentId}` : '/account/tournaments');
const match = (e) => (e.matchId ? `/matches/${e.matchId}` : '/matches');

const requestAnswer = (e) => {
  const what = e.type === 'invite' ? 'team invite' : 'request to join a team';
  return `Your ${what} was ${e.status || 'answered'}`;
};

const CATALOG = {
  // ---- user-service
  'user.friend_request_sent':      { title: () => 'You have a new friend request', link: () => '/account/friends' },
  'user.friend_request_accepted':  { title: () => 'Your friend request was accepted', link: () => '/account/friends' },
  'user.roles_changed':            { title: () => 'Your roles were changed by an admin', link: () => '/account/settings' },
  'user.user_restored':            { title: () => 'Your account was restored', link: () => '/account/settings' },

  // ---- competition-service
  'competition.team_request_created': {
    title: (e) => (e.type === 'invite' ? 'You were invited to join a team' : 'A player asked to join your team'),
    link: team,
  },
  'competition.team_request_answered': { title: requestAnswer, link: team },
  'competition.team_member_joined':    { title: () => 'A player joined your team', link: team },
  'competition.team_member_left':      { title: () => 'A player left your team', link: team },
  'competition.team_updated':          { title: () => 'Your team was updated', link: team },
  'competition.team_deleted':          { title: () => 'Your team was deleted', link: () => '/account/teams' },
  'competition.team_registered':       { title: () => 'Your team is registered in the tournament', link: tournament },
  'competition.team_rejected':         { title: (e) => (e.reason ? `Your team was rejected: ${e.reason}` : 'Your team was rejected'), link: team },
  'competition.team_withdrawn':        { title: () => 'Your team was withdrawn from the tournament', link: tournament },
  'competition.moderator_assigned':    { title: () => 'You are now a moderator of a tournament', link: tournament },
  'competition.moderator_removed':     { title: () => 'You are no longer a moderator of a tournament', link: tournament },
  'competition.tournament_started':    { title: () => 'Your tournament has started', link: tournament },
  'competition.tournament_completed':  { title: () => 'Your tournament is over', link: tournament },
  'competition.tournament_cancelled':  { title: () => 'Your tournament was cancelled', link: tournament },
  'competition.fixture_ready':         { title: () => 'Your next match is ready', link: tournament },
  'competition.fixture_scheduled':     { title: () => 'Your next match has a date', link: tournament },
  'competition.fixture_teams_changed': { title: () => 'The teams of your next match changed', link: tournament },
  'competition.tournament_winner_changed': { title: () => 'Your tournament has a new champion', link: tournament },

  // ---- match-service
  'match.lineup_set':  { title: () => 'You are in the lineup for a match', link: match },
  'match.started':     { title: () => 'Your match has started', link: match },
  'match.finished':    { title: () => 'Your match is finished', link: match },
  'match.cancelled':   { title: () => 'Your match was cancelled', link: match },
  'match.goal_scored': {
    title: (e) => {
      if (e.correction) return 'Your match record was corrected';
      return e.ownGoal ? 'You were credited with an own goal' : 'You were credited with a goal or an assist';
    },
    link: match,
  },
  'match.card_given': {
    title: (e) => {
      if (e.correction) return 'Your match record was corrected';
      if (e.sentOff) return 'You were sent off';
      return e.card ? `You got a ${e.card} card` : 'You got a card';
    },
    link: match,
  },
  'match.result_corrected': { title: () => 'The result of your match was changed', link: match },
  'match.substitution':{ title: () => 'You were part of a substitution', link: match },
};

// Turns one event into { userIds, notification } or null when nobody is to be told.
// The person who did the action is never notified about their own action.
function build(routingKey, event) {
  const entry = CATALOG[routingKey];
  if (!entry || !event || !Array.isArray(event.notify)) return null;
  const actorId = typeof event.actorId === 'string' ? event.actorId.toLowerCase() : null;
  const userIds = [...new Set(event.notify.filter(isUUID).map((id) => id.toLowerCase()))]
    .filter((id) => id !== actorId);
  if (userIds.length === 0) return null;

  // keep the payload minus the envelope fields
  const { eventId, v, occurredAt, notify, actorId: _a, ...data } = event;
  return {
    userIds,
    notification: {
      eventId,
      type: routingKey,
      actorId,
      title: entry.title(event),
      link: entry.link(event),
      data,
      createdAt: occurredAt || new Date().toISOString(),
    },
  };
}

module.exports = { CATALOG, build };
