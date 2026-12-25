const ROLES = ['admin', 'player', 'organizer'];
const DEFAULT_ROLE = ['player'];

// Checks that the roles are a non-empty list of known roles without duplicates.
function validRoles(roles) {
  return Array.isArray(roles) && roles.length > 0 && new Set(roles).size === roles.length && roles.every(r => ROLES.includes(r));
}
module.exports = { ROLES, DEFAULT_ROLE, validRoles };
