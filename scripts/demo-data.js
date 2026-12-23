// Used by demo-data.sh, which runs it inside the auth-service container:
//   node - accounts      creates the demo accounts
//   node - tournaments   creates the demo tournaments and plays their matches
//   node - goal          adds one goal to a live demo match
// Everything goes through the real services, like a user of the website, except creating the logins: /register
// emails a confirmation code, so the demo accounts are made here, already confirmed, and no email is sent.
if (process.env.NODE_ENV === 'production') throw new Error('Demo data is for development only.');

const bcrypt = require('bcryptjs');
const authStore = require('./src/lib/authStore');
const { generateAccessToken } = require('./src/lib/jwt'); // no /login: it allows 5 attempts a minute

const SERVICES = {
  auth: process.env.AUTH_SERVICE_URL,
  users: process.env.USER_SERVICE_URL,
  competitions: process.env.COMPETITION_SERVICE_URL,
  matches: process.env.MATCH_SERVICE_URL,
};
const PASSWORD = 'demo-pitch-2026';
const ORGANIZER = 'organizer@demo.example';
const HOUR = 3600_000;

// 8 teams of 7: the first is the goalkeeper and team leader, the last 2 start on the bench.
const TEAMS = [
  { name: 'Atlas FC', short: 'ATL', country: 'Morocco', players: ['Walid Naciri', 'Karim Tazi', 'Hamza Idrissi', 'Amine Saidi', 'Youssef Raji', 'Mehdi Lahlou', 'Ilyas Bennis'] },
  { name: 'Harbor United', short: 'HAR', country: 'Portugal', players: ['Tiago Moura', 'Rui Salgado', 'Nuno Farias', 'Diogo Teles', 'Bruno Cardal', 'Paulo Reis', 'Ivo Matias'] },
  { name: 'Northside Rovers', short: 'NOR', country: 'England', players: ['Owen Hartley', 'Jack Mercer', 'Liam Ashdown', 'Callum Price', 'Harry Whitlow', 'Ben Sutter', 'Noah Kerridge'] },
  { name: 'Oasis Athletic', short: 'OAS', country: 'Tunisia', players: ['Sami Haddad', 'Nader Jaziri', 'Omar Belaid', 'Firas Mansour', 'Aziz Karoui', 'Rami Gharbi', 'Zied Trabel'] },
  { name: 'Riverside FC', short: 'RIV', country: 'France', players: ['Hugo Petit', 'Adam Colin', 'Lucas Morel', 'Theo Garnier', 'Enzo Faure', 'Jules Lambert', 'Nathan Roche'] },
  { name: 'Iron Valley', short: 'IRN', country: 'Germany', players: ['Jonas Keller', 'Felix Brandt', 'Lukas Vogt', 'Emil Sommer', 'Max Richter', 'Paul Winkel', 'Till Baumann'] },
  { name: 'Costa Verde', short: 'COS', country: 'Spain', players: ['Pablo Rueda', 'Sergio Llanos', 'Mario Ibarra', 'Hector Solis', 'Dani Robles', 'Ivan Cuesta', 'Raul Merino'] },
  { name: 'Phoenix Eleven', short: 'PHX', country: 'Belgium', players: ['Arne Claes', 'Milan Peeters', 'Wout Jansen', 'Senne Maes', 'Robbe Wouters', 'Jef Goossens', 'Lars Hendrik'] },
];
const username = (fullName) => `demo_${fullName.toLowerCase().replace(' ', '_')}`;
const emailOf = (fullName) => `${username(fullName).slice(5)}@demo.example`;

// The same "random" numbers every time, so everyone gets the same kind of matches.
let seed = 7;
const random = (max) => { seed = (seed * 16807) % 2147483647; return seed % max; };
const pick = (list) => list[random(list.length)];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const accounts = new Map();
async function account(email) {
  if (!accounts.has(email)) {
    const user = await authStore.findByEmail(email);
    if (!user) throw new Error(`Demo account missing: ${email}`);
    accounts.set(email, user);
  }
  return accounts.get(email);
}

async function api(method, service, path, { as, body, allow = [] } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (as) headers.Authorization = `Bearer ${generateAccessToken(await account(as))}`;
  const response = await fetch(`${SERVICES[service]}/api/${service}${path}`, { method, headers, body: body && JSON.stringify(body) });
  const text = await response.text();
  if (allow.includes(response.status)) return null;
  if (!response.ok) throw new Error(`${method} /api/${service}${path} -> ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

// Services tell each other about changes through RabbitMQ: wait until the news has arrived.
async function waitFor(what, check) {
  for (let i = 0; i < 120; i++) {
    const found = await check();
    if (found) return found;
    await sleep(250);
  }
  throw new Error(`Still waiting for ${what} after 30 seconds. Is everything healthy? (make ps)`);
}

// ---------- accounts ----------

async function createAccount(fullName, email, nationality, player) {
  const [firstName, lastName] = fullName.split(' ');
  const login = await authStore.createUser({ email, passwordHash: await bcrypt.hash(PASSWORD, 10) });
  await login.update({ emailVerifiedAt: new Date() });
  const dateOfBirth = `${1994 + random(11)}-0${1 + random(9)}-1${random(10)}`;
  await api('POST', 'users', '/me', { as: email, body: { firstName, lastName, username: username(fullName), dateOfBirth, nationality, bio: 'Demo account' } });
  if (player) await api('POST', 'users', '/players/me', { as: email, body: player });
}

async function createAccounts() {
  await createAccount('Demo Organizer', ORGANIZER, 'Morocco');
  for (const team of TEAMS) {
    for (const [i, name] of team.players.entries()) {
      await createAccount(name, emailOf(name), team.country, {
        position: ['goalkeeper', 'defender', 'defender', 'midfielder', 'forward', 'forward', 'midfielder'][i],
        preferredFoot: pick(['right', 'right', 'left', 'both']),
        height: 168 + random(25),
        weight: 62 + random(24),
        jerseyNumber: [1, 4, 5, 8, 9, 11, 14][i],
        gender: 'male', // the demo teams are men's teams
      });
    }
    console.log(`  ${team.name}: ${team.players.length} players`);
  }
}

// ---------- tournaments ----------

async function createTournament(body) {
  const tournament = await api('POST', 'competitions', '/tournaments', { as: ORGANIZER, body: { minPlayersPerTeam: 5, maxPlayersPerTeam: 7, ...body } });
  await api('POST', 'competitions', `/tournaments/${tournament.id}/open`, { as: ORGANIZER });
  return tournament.id;
}

// until: 'forming' (players can still ask to join), 'pending' (waits for the organizer) or 'approved'
async function enterTeam(tournamentId, team, until = 'approved', size = 7) {
  const players = team.players.slice(0, size);
  const [leader, ...others] = players.map(emailOf);
  const inviteUserIds = await Promise.all(others.map(async (email) => (await account(email)).id));
  const { id } = await api('POST', 'competitions', `/tournaments/${tournamentId}/teams`, { as: leader, body: { name: team.name, shortName: team.short, inviteUserIds } });
  const invites = await api('GET', 'competitions', `/teams/${id}/requests?status=pending`, { as: leader });
  for (const email of others) {
    const userId = (await account(email)).id;
    await api('POST', 'competitions', `/requests/${invites.find((invite) => invite.userId === userId).id}/accept`, { as: email });
  }
  await api('PATCH', 'competitions', `/teams/${id}`, { as: leader, body: { captainId: inviteUserIds[2] } });
  if (until !== 'forming') await api('POST', 'competitions', `/teams/${id}/submit`, { as: leader });
  if (until === 'approved') await api('POST', 'competitions', `/teams/${id}/approve`, { as: ORGANIZER });
}

async function startTournament(tournamentId, teams) {
  for (const team of teams) await enterTeam(tournamentId, team);
  await api('POST', 'competitions', `/tournaments/${tournamentId}/close-registration`, { as: ORGANIZER });
  await api('POST', 'competitions', `/tournaments/${tournamentId}/start`, { as: ORGANIZER });
}

const roundOf = async (tournamentId, round) => (await api('GET', 'competitions', `/tournaments/${tournamentId}/bracket`)).rounds[round - 1].fixtures;

const schedule = (fixture, date) => api('PATCH', 'competitions', `/fixtures/${fixture.id}/schedule`, { as: ORGANIZER, body: { scheduledAt: date.toISOString() } });

// A day from today at a given hour (UTC)
function day(offset, hour) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  date.setUTCHours(hour, 0, 0, 0);
  return date;
}

// ---------- matches ----------

const userIdsOf = async (team) => Promise.all(TEAMS.find(({ name }) => name === team.name).players.map(async (name) => (await account(emailOf(name))).id));

// Plays a match up to a minute. score: [home, away]. penalties: [home, away], for a drawn knockout match.
async function play(fixture, score, { until = 90, penalties, red = false } = {}) {
  const path = `/${fixture.id}`;
  const post = (action, body = {}) => api('POST', 'matches', `${path}/${action}`, { as: ORGANIZER, body });
  await waitFor('a new match', () => api('GET', 'matches', path, { allow: [404] }));

  const sides = [];
  for (const team of [fixture.homeTeam, fixture.awayTeam]) {
    const players = await userIdsOf(team);
    sides.push({ teamId: team.id, players });
    await api('PUT', 'matches', `${path}/lineups/${team.id}`, { as: ORGANIZER, body: { starters: players.slice(0, 5), bench: players.slice(5) } });
  }
  await post('start');

  const SUBSTITUTION = 62;
  const actions = [];
  sides.forEach(({ teamId, players }, side) => {
    for (let n = 0; n < score[side]; n++) {
      const minute = 6 + random(until - 8);
      // the forward leaves at the 62nd minute, the first substitute comes in
      const attackers = minute < SUBSTITUTION ? [players[3], players[4]] : [players[3], players[5]];
      const playerId = pick(attackers);
      const assistPlayerId = pick([null, players[2], attackers.find((id) => id !== playerId)]);
      actions.push({ minute, action: 'goals', body: { teamId, playerId, minute, ...(assistPlayerId && { assistPlayerId }) } });
    }
    if (random(3) > 0) {
      const minute = 12 + random(until - 14);
      actions.push({ minute, action: 'cards', body: { teamId, playerId: players[2], card: 'yellow', minute } });
    }
    if (until > SUBSTITUTION) {
      actions.push({ minute: SUBSTITUTION, action: 'substitutions', body: { teamId, playerOutId: players[4], playerInId: players[5], minute: SUBSTITUTION } });
    }
  });
  if (red) actions.push({ minute: until - 3, action: 'cards', body: { teamId: sides[1].teamId, playerId: sides[1].players[1], card: 'red', minute: until - 3 } });
  actions.sort((a, b) => a.minute - b.minute);
  for (const { action, body } of actions) await post(action, body);

  if (until < 90) return;
  await post('finish', penalties ? { decidedBy: 'penalties', penaltiesHome: penalties[0], penaltiesAway: penalties[1] } : {});
}

const roundReady = (tournamentId, round) => waitFor('the next round', async () => {
  const fixtures = await roundOf(tournamentId, round);
  return fixtures.every((fixture) => fixture.homeTeam && fixture.awayTeam) && fixtures;
});

async function createTournaments() {
  const soon = new Date(Date.now() + HOUR).toISOString();

  const winter = await createTournament({ name: 'Demo Winter Cup', description: 'Demo data: a finished knockout with four teams.', format: 'single_elimination', gender: 'men', startDate: soon, registrationDeadline: soon, maxTeams: 4 });
  await startTournament(winter, [TEAMS[0], TEAMS[2], TEAMS[4], TEAMS[6]]);
  const [semi1, semi2] = await roundOf(winter, 1);
  await play(semi1, [2, 1]);
  await play(semi2, [1, 3]);
  await play((await roundReady(winter, 2))[0], [2, 2], { penalties: [4, 3] });
  console.log('  Demo Winter Cup: finished');

  const league = await createTournament({ name: 'Demo League', description: 'Demo data: six teams, everyone plays everyone once.', format: 'round_robin', gender: 'mixed', startDate: soon, registrationDeadline: soon, maxTeams: 6 });
  await startTournament(league, TEAMS.slice(0, 6));
  const results = [[[2, 1], [0, 0], [3, 1]], [[1, 1], [2, 0], [1, 2]]];
  for (const [i, scores] of results.entries()) {
    for (const [n, fixture] of (await roundOf(league, i + 1)).entries()) await play(fixture, scores[n], { red: i === 1 && n === 1 });
  }
  const [played, live, tonight] = await roundOf(league, 3);
  await play(played, [1, 0]);
  await play(live, [2, 1], { until: 72 });
  await schedule(tonight, new Date(Date.now() + 2 * HOUR));
  for (const [n, fixture] of (await roundOf(league, 4)).entries()) await schedule(fixture, day(2, 16 + 2 * n));
  for (const [n, fixture] of (await roundOf(league, 5)).entries()) await schedule(fixture, day(5, 16 + 2 * n));
  console.log('  Demo League: two rounds played, one match live');

  const cup = await createTournament({ name: 'Demo Cup', description: 'Demo data: a knockout with eight teams.', format: 'single_elimination', gender: 'men', startDate: soon, registrationDeadline: soon, maxTeams: 8 });
  await startTournament(cup, TEAMS);
  const quarters = await roundOf(cup, 1);
  await play(quarters[0], [2, 0]);
  await play(quarters[1], [1, 1], { penalties: [4, 2] });
  await play(quarters[2], [3, 2]);
  await play(quarters[3], [0, 1]);
  const semis = await roundReady(cup, 2);
  await play(semis[0], [1, 0], { until: 34 });
  await waitFor('a new match', () => api('GET', 'matches', `/${semis[1].id}`, { allow: [404] }));
  await schedule(semis[1], day(1, 19));
  console.log('  Demo Cup: first semi-final live');

  const open = await createTournament({ name: 'Demo Open Cup', description: 'Demo data: registration is open. Create a team or ask to join one.', format: 'single_elimination', gender: 'mixed', startDate: day(21, 15).toISOString(), endDate: day(28, 15).toISOString(), registrationDeadline: day(14, 20).toISOString(), maxTeams: 16 });
  await enterTeam(open, TEAMS[1]);
  await enterTeam(open, TEAMS[3]);
  await enterTeam(open, TEAMS[5], 'pending');
  await enterTeam(open, TEAMS[7], 'forming', 4);
  console.log('  Demo Open Cup: registration open');
}

// ---------- one more goal ----------

async function addGoal() {
  const organizerId = (await account(ORGANIZER)).id;
  const { items } = await api('GET', 'competitions', '/tournaments?limit=50&status=in_progress');
  const demos = items.filter((tournament) => tournament.createdById === organizerId);
  const live = (await Promise.all(demos.map(({ id }) => api('GET', 'matches', `/?status=live&tournamentId=${id}`)))).flatMap((page) => page.items);
  if (!live.length) throw new Error('No demo match is live. Remove the demo data and add it again.');
  const match = live[Math.floor(Math.random() * live.length)];
  const [events, lineups] = await Promise.all([api('GET', 'matches', `/${match.id}/events`), api('GET', 'matches', `/${match.id}/lineups`)]);
  const minute = Math.max(0, ...events.map((event) => event.minute)) + 1 + Math.floor(Math.random() * 3);
  if (minute > 120) throw new Error('This demo match is over 120 minutes. Remove the demo data and add it again.');
  const side = Math.random() < 0.5 ? lineups.home : lineups.away;
  const gone = new Set(events.filter((event) => event.type === 'substitution' || event.card === 'red').map((event) => event.playerId));
  const players = side.starters.filter((id) => !gone.has(id));
  await api('POST', 'matches', `/${match.id}/goals`, { as: ORGANIZER, body: { teamId: side.teamId, playerId: players[Math.floor(Math.random() * players.length)], minute } });
  const now = await api('GET', 'matches', `/${match.id}`);
  console.log(`Goal in minute ${minute}! Now ${now.homeScore}-${now.awayScore}: /matches/${match.id}`);
}

const steps = { accounts: createAccounts, tournaments: createTournaments, goal: addGoal };
steps[process.argv[2]]().then(() => process.exit(0), (error) => { console.error(`demo-data: ${error.message}`); process.exit(1); });
