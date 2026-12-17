'use strict';

const { DataTypes, UniqueConstraintError } = require('sequelize');
const { DEFAULT_ROLE, validRoles } = require('./roles');
const { sequelize } = require('./db');
const { AppError } = require('./errors');

// An ORM model describes the table once. Sequelize uses this description to
// generate SQL for create/find/update operations and validates values in JS.
const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: false,
    unique: true,
    set(value) { this.setDataValue('email', normalizeEmail(value)); },
  },
  passwordHash: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'password_hash',
  },
  role: {
    type: DataTypes.ARRAY(DataTypes.TEXT),
    allowNull: false,
    defaultValue: DEFAULT_ROLE,
    // admin | manager | player. Every account starts as a player.
    validate: {
      valid(value) {
        if (!validRoles(value)) throw new Error('Invalid roles');
      },
    },
  },
  googleId: {
    type: DataTypes.STRING(255),
    allowNull: true,
    unique: true,
    field: 'google_id',
  },
  twoFactorEnabled: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'two_factor_enabled',
  },
  disabledAt: { type: DataTypes.DATE, 
    allowNull: true, 
    field: 'disabled_at',
 },
  lastLoginAt: { type: DataTypes.DATE, 
    allowNull: true, 
    field: 'last_login_at' ,
},
  updatedAt: { type: DataTypes.DATE,
     allowNull: false, 
     defaultValue: DataTypes.NOW, 
     field: 'updated_at' },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'users',
  schema: 'auth',
  timestamps: true,
  freezeTableName: true,
});

const ProcessedEvent = sequelize.define('ProcessedEvent', {
  eventId: { type: DataTypes.UUID, primaryKey: true, field: 'event_id' },
  processedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'processed_at' },
}, { tableName: 'processed_events', schema: 'auth', timestamps: false });

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

async function findByEmail(email) {
  return User.findOne({
    where: { email: normalizeEmail(email) },
  });
}

async function findById(id) {
  return User.findByPk(id);
}

async function findByIds(ids) {
  return ids.length ? User.findAll({ where: { id: ids } }) : [];
}

async function createUser({ email, passwordHash }) {
  const normalizedEmail = normalizeEmail(email);

  try {
    return await User.create({
      email: normalizedEmail,
      passwordHash,
      role: DEFAULT_ROLE,
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const duplicate = new Error('email already exists');
      duplicate.code = 'EMAIL_EXISTS';
      throw duplicate;
    }
    throw error;
  }
}

async function setRole(id, role, actorId) {
  if (id === actorId && !role.includes('admin')) {
    throw new AppError(409, 'cannot_remove_own_admin', 'Cannot remove your own admin role.');
  }
  return sequelize.transaction(async (transaction) => {
    const users = await User.findAll({
      where: { id: [...new Set([id, actorId])] },
      order: [['id', 'ASC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const actor = users.find((user) => user.id === actorId);
    if (!actor || actor.disabledAt || !actor.role.includes('admin')) {
      throw new AppError(403, 'forbidden', 'Admin permission required.');
    }
    const user = users.find((user) => user.id === id);
    if (!user) return null;
    user.role = role;
    await user.save({ transaction });
    return user;
  });
}

async function withAccount(id, operation) {
  return sequelize.transaction(async (transaction) => {
    const user = await User.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user) throw new AppError(404, 'user_not_found', 'Account not found.');
    if (user.disabledAt) throw new AppError(403, 'account_disabled', 'Account is disabled.');
    return operation(user, transaction);
  });
}

// The stable Google subject is the identity, not a mutable email address.
// Existing local accounts require explicit proof of an authenticated session.
async function findOrCreateGoogle(profile, linkProof, verifyProof) {
  const email = normalizeEmail(profile.email);
  try {
    return await sequelize.transaction(async (transaction) => {
      const options = { transaction, lock: transaction.LOCK.UPDATE };
      let user = await User.findOne({ where: { googleId: profile.googleId }, ...options });
      if (user) {
        if (user.disabledAt) throw new AppError(403, 'account_disabled', 'Account is disabled.');
        if (linkProof && (user.id !== linkProof.userId || !await verifyProof(linkProof))) {
          throw new AppError(400, 'oauth_failed', 'Cannot link this Google account.');
        }
        return { user, created: false };
      }
      user = await User.findOne({ where: { email }, ...options });
      if (user) {
        if (user.disabledAt) throw new AppError(403, 'account_disabled', 'Account is disabled.');
        if (user.googleId || !linkProof || linkProof.userId !== user.id || !await verifyProof(linkProof)) {
          throw new AppError(409, 'oauth_link_required', 'Sign in to the existing account and link Google explicitly.');
        }
        await user.update({ googleId: profile.googleId }, { transaction });
        return { user, created: false };
      }
      if (linkProof) throw new AppError(400, 'oauth_failed', 'Google email must match your account.');
      user = await User.create({ email, googleId: profile.googleId, passwordHash: null, role: DEFAULT_ROLE }, { transaction });
      return { user, created: true };
    });
  } catch (error) {
    // A concurrent registration/link may win the unique constraint race.
    // Do not guess the account or overwrite a different Google identity.
    if (error instanceof UniqueConstraintError) throw new AppError(409, 'oauth_link_required', 'Account already exists. Retry or link explicitly.');
    throw error;
  }
}

module.exports = {
  findOrCreateGoogle,
  createUser,
  findByEmail,
  findById,
  findByIds,
  normalizeEmail,
  setRole,
  User,
  ProcessedEvent,
  withAccount,
};
