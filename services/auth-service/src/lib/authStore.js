'use strict';

const { DataTypes, UniqueConstraintError } = require('sequelize');
const { sequelize } = require('./db');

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
  },
  passwordHash: {
    type: DataTypes.STRING(255),
    allowNull: false,
    field: 'password_hash',
  },
  role: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'user',
    validate: { isIn: [['user', 'admin', 'moderator']] },
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'users',
  schema: 'auth',
  timestamps: false,
  freezeTableName: true,
});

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

async function createUser({ email, passwordHash }) {
  const normalizedEmail = normalizeEmail(email);

  try {
    return await User.create({
      email: normalizedEmail,
      passwordHash,
      role: 'user',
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

async function setRole(id, role) {
  const user = await findById(id);
  if (!user) return null;

  user.role = role;
  await user.save();
  return user;
}

module.exports = {
  createUser,
  findByEmail,
  findById,
  normalizeEmail,
  setRole,
  User,
};
