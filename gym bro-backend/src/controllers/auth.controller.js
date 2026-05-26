const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

const JWT_SECRET = process.env.JWT_SECRET || 'gymbro_secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

const safeUser = (user) => {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
};

const createToken = (user) => {
  return jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};

const register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;
  const allowedRoles = ['trainee', 'coach', 'owner', 'super_owner'];

  if (!allowedRoles.includes(role)) {
    throw new AppError('Invalid role', 400, 'INVALID_ROLE');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (existing) {
    throw new AppError('Email already registered', 409, 'EMAIL_EXISTS');
  }

  const hashedPassword = await bcrypt.hash(String(password), 12);

  const user = await prisma.user.create({
    data: {
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role,
      coachProfile: role === 'coach' ? { create: {} } : undefined,
      traineeProfile: role === 'trainee' ? { create: {} } : undefined,
    },
    include: {
      coachProfile: role === 'coach',
      traineeProfile: role === 'trainee',
    },
  });

  const token = createToken(user);

  success(res, {
    token,
    user: safeUser(user),
    coachProfile: user.coachProfile,
    traineeProfile: user.traineeProfile,
  }, 'User created successfully', 201);
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = String(email).trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      coachProfile: true,
      traineeProfile: true,
    },
  });

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(String(password), user.password);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const token = createToken(user);

  success(res, {
    token,
    user: safeUser(user),
    coachProfile: user.coachProfile,
    traineeProfile: user.traineeProfile,
  }, 'Login successful');
});

const getMe = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: {
      coachProfile: true,
      traineeProfile: true,
    },
  });

  success(res, {
    user: safeUser(user),
    coachProfile: user?.coachProfile,
    traineeProfile: user?.traineeProfile,
  }, 'Profile loaded');
});

module.exports = { register, login, getMe, safeUser, createToken };