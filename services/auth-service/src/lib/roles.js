'use strict';
const ROLES = ['admin', 'moderator', 'player'];
const DEFAULT_ROLE = ['player'];
function validRoles(roles) {
  return Array.isArray(roles) && roles.length > 0 && new Set(roles).size === roles.length && roles.every(r => ROLES.includes(r));
}
module.exports = { ROLES, DEFAULT_ROLE, validRoles };
