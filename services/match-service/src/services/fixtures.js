'use strict';

const { Match } = require('../models');

async function createMatchFromFixture(fixture, transaction) {
  const [match, created] = await Match.findOrCreate({
    where: {
      id: fixture.fixtureId,
    },

    defaults: {
      tournamentId: fixture.tournamentId,
      homeTeamId: fixture.homeTeamId,
      awayTeamId: fixture.awayTeamId,
      round: fixture.round ?? null,
      knockout: fixture.knockout,
      scheduledAt: fixture.scheduledAt ?? null,
      status: 'scheduled',
      homeScore: 0,
      awayScore: 0,
    },

    transaction,
  });

  return { match, created };
}

module.exports = { createMatchFromFixture };