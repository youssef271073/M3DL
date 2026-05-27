const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { successWithClientFields } = require('../utils/clientResponse');

const JWT_SECRET = process.env.JWT_SECRET || 'gymbro_secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const RESET_TOKEN_EXPIRES_IN = process.env.RESET_TOKEN_EXPIRES_IN || '15m';
const OTP_EXPIRES_MINUTES = Number(process.env.OTP_EXPIRES_MINUTES || 10);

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

const createResetToken = (user) => {
  return jwt.sign({ id: user.id, purpose: 'password_reset' }, JWT_SECRET, { expiresIn: RESET_TOKEN_EXPIRES_IN });
};

const generateOtp = () => String(crypto.randomInt(100000, 999999));

const normalizeEmail = (email) => String(email).trim().toLowerCase();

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

const forgotPassword = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body.email || '');

  if (!email || !email.includes('@')) {
    throw new AppError('Valid email is required', 400, 'VALIDATION_ERROR');
  }

  const user = await prisma.user.findUnique({ where: { email } });

  if (user) {
    const otp = generateOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + OTP_EXPIRES_MINUTES * 60 * 1000);

    await prisma.passwordResetOtp.deleteMany({ where: { email } });

    await prisma.passwordResetOtp.create({
      data: {
        email,
        otpHash,
        expiresAt,
        userId: user.id,
      },
    });

    if (process.env.NODE_ENV !== 'production') {
      console.log(`[Password Reset OTP] ${email}: ${otp}`);
    }
  }

  success(res, { email }, 'If the email exists, a verification code has been sent');
});

const verifyOtp = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body.email || '');
  const otp = String(req.body.otp || '').trim();

  if (!email || !/^\d{6}$/.test(otp)) {
    throw new AppError('Valid email and 6-digit OTP are required', 400, 'VALIDATION_ERROR');
  }

  const record = await prisma.passwordResetOtp.findFirst({
    where: { email, verified: false },
    orderBy: { createdAt: 'desc' },
  });

  if (!record || record.expiresAt < new Date()) {
    throw new AppError('Invalid or expired verification code', 400, 'INVALID_OTP');
  }

  const isMatch = await bcrypt.compare(otp, record.otpHash);
  if (!isMatch) {
    throw new AppError('Invalid or expired verification code', 400, 'INVALID_OTP');
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  await prisma.passwordResetOtp.update({
    where: { id: record.id },
    data: { verified: true },
  });

  const resetToken = createResetToken(user);

  successWithClientFields(res, { resetToken, email }, 'OTP verified');
});

const resetPassword = asyncHandler(async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    throw new AppError('Reset token is required', 401, 'NO_TOKEN');
  }

  const parts = authHeader.split(' ');
  const token = parts.length === 2 && parts[0].toLowerCase() === 'bearer' ? parts[1] : parts[0];

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    throw new AppError('Invalid or expired reset token', 401, 'INVALID_TOKEN');
  }

  if (decoded.purpose !== 'password_reset' || !decoded.id) {
    throw new AppError('Invalid reset token', 401, 'INVALID_TOKEN');
  }

  const newPassword = String(req.body.newPassword || '');
  if (newPassword.length < 6) {
    throw new AppError('Password must be at least 6 characters', 400, 'VALIDATION_ERROR');
  }

  const user = await prisma.user.findUnique({ where: { id: decoded.id } });
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);

  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashedPassword },
  });

  await prisma.passwordResetOtp.deleteMany({ where: { email: user.email } });

  success(res, null, 'Password updated successfully');
});

module.exports = {
  register,
  login,
  getMe,
  forgotPassword,
  verifyOtp,
  resetPassword,
  safeUser,
  createToken,
};