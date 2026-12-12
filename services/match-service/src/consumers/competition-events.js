'use strict';

const rabbit = require('../lib/rabbit');

const QUEUE = 'matches.competition_events';

async function registerCompetitionConsumer(channel) {
  await channel.assertQueue(QUEUE, {
    durable: true,
  });

  await channel.bindQueue(
    QUEUE,
    rabbit.EXCHANGE,
    'competition.fixture_ready'
  );

  await channel.prefetch(1);

  console.log('Competition consumer registered');
}

module.exports = { registerCompetitionConsumer };