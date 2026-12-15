'use strict';

// The only account roles. Every service reads them from the token's role array.
const ROLES = ['admin', 'player', 'organizer'];
const DEFAULT_ROLE = 'player';

module.exports = { ROLES, DEFAULT_ROLE };
