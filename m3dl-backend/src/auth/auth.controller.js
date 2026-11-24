const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { safeUser } = require('../utils/safeUser');
const { extractBearerToken } = require('./auth.helpers');
const authService = require('./auth.service');
const cacheService = require('../services/cache.service');
const emailService = require('../services/email.service');
const {
  pushSystemMessage,
  notifySuperOwners,
  notifyUsers,
  getGymOwnerIds,
} = require('../utils/systemInbox');

/**
 * Decode the exp claim from a JWT without verification.
 * Safe to use here because the middleware already verified the token.
 * @param {string} token - JWT access token
 * @returns {number|null} Unix timestamp in seconds, or null
 */
function extractExpFromToken(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return payload.exp || null;
  } catch {
    return null;
  }
}

/**
 * POST /auth/complete-registration
 * Completes user registration after email verification.
 * Fully idempotent — safe to retry.
 *
 * Flow:
 *   Client calls supabase.auth.signUp() directly
 *   → User verifies email via Supabase
 *   → Client sends access_token to this endpoint
 *   → Backend verifies token, checks email_confirmed_at
 *   → Creates Prisma User + role defaults (if not exists)
 *   → Returns user
 */
const completeRegistration = asyncHandler(async (req, res) => {
  // 1. Extract and verify the access token
  const token = extractBearerToken(req);
  if (!token) {
    throw new AppError('Access token is required', 401, 'NO_TOKEN');
  }

  const supabaseUser = await authService.verifySession(token);

  // 2. Ensure email is verified
  if (!supabaseUser.email_confirmed_at) {
    throw new AppError(
      'Email not verified. Please verify your email before completing registration.',
      400,
      'EMAIL_NOT_VERIFIED'
    );
  }

  const supabaseId = supabaseUser.id;
  const email = supabaseUser.email;
  const userMetadata = supabaseUser.user_metadata || {};

  // 3. Check if Prisma User already exists (idempotent)
  const existingUser = await prisma.user.findUnique({
    where: { supabaseId },
  });

  if (existingUser) {
    // Idempotent: return existing user without creating duplicate
    const response = {
      user: safeUser(existingUser),
      sessionExpiresAt: extractExpFromToken(token)
        ? new Date(extractExpFromToken(token) * 1000).toISOString()
        : null,
    };
    return success(res, response, 'Registration already completed');
  }

  // 4. Create Prisma User with role defaults
  const role = userMetadata.role || 'trainee';
  const name = userMetadata.name || email.split('@')[0];
  const acceptedTerms = userMetadata.acceptedTerms === 'true' || userMetadata.acceptedTerms === true;

  const newUser = await prisma.$transaction(async (tx) => {
    // Create the user
    // NOTE: password is required by the Prisma schema but Supabase is the
    // source of truth for authentication. We store a placeholder hash.
    const created = await tx.user.create({
      data: {
        supabaseId,
        name,
        email,
        password: 'supabase-managed',
        role,
        acceptedTerms,
        acceptedTermsAt: acceptedTerms ? new Date() : undefined,
        acceptedTermsVersion: userMetadata.acceptedTermsVersion || '1.0',
      },
    });

    // Auto-create role-specific profiles
    if (role === 'coach') {
      await tx.coachProfile.create({
        data: { userId: created.id },
      });
    } else if (role === 'trainee') {
      // "خطتك" self-builder choice carried in Supabase metadata at signup
      const validGymTypes = ['partner', 'nonpartner', 'advanced'];
      const profile = await tx.traineeProfile.create({
        data: {
          userId: created.id,
          gymType: validGymTypes.includes(userMetadata.gymType) ? userMetadata.gymType : null,
        },
      });
      await tx.traineeSettings.create({
        data: { traineeId: profile.id },
      });
    }
    // Owner and Super Owner: no auto-created profiles

    return created;
  });

  const response = {
    user: safeUser(newUser),
    sessionExpiresAt: extractExpFromToken(token)
      ? new Date(extractExpFromToken(token) * 1000).toISOString()
      : null,
  };

  success(res, response, 'Registration completed successfully', 201);
});

/**
 * Claim an owner-issued coach invite code: activates the pre-created coach
 * account (signupStatus pending_invite → active), secures it with the coach's
 * own password + confirms the email, and signs him in.
 * Shared by POST /auth/register (code + matching email) and
 * POST /auth/coach/claim (code + password, no email needed).
 */
async function claimCoachInvite({ code, password, gymId, io, otp }) {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) throw new AppError('كود الدعوة مطلوب', 400, 'VALIDATION_ERROR');
  if (!password || String(password).length < 6) {
    throw new AppError('كلمة المرور لازم تكون 6 أحرف على الأقل', 400, 'VALIDATION_ERROR');
  }

  const invite = await prisma.coachProfile.findUnique({
    where: { inviteCode: cleanCode },
    include: {
      user: true,
      gymLinks: { include: { gym: { select: { id: true, name: true } } } },
    },
  });
  if (!invite || invite.signupStatus !== 'pending_invite') {
    throw new AppError('كود الدعوة غير صحيح أو تم استخدامه بالفعل', 400, 'INVALID_INVITE_CODE');
  }

  const inviteGymId = invite.pendingGymId || (invite.gymLinks[0] && invite.gymLinks[0].gymId) || null;
  if (gymId && inviteGymId && String(gymId) !== String(inviteGymId)) {
    throw new AppError('كود الدعوة لا ينطبق على هذا الجيم المختار', 400, 'INVALID_INVITE_GYM');
  }
  const gymName = (invite.gymLinks[0] && invite.gymLinks[0].gym && invite.gymLinks[0].gym.name) || '';

  // An owner-issued invitation is not proof of mailbox ownership.
  const otpService = require('../services/otp.service');
  if (!otp) {
    const issued = await otpService.issueCode({ email: invite.user.email, userId: invite.user.id,
      purpose: 'coach_invite', title: 'كود تأكيد دعوة الكوتش' });
    if (!issued.ok && !issued.retryable) {
      throw new AppError('تعذر إرسال كود التأكيد — حاول تاني بعد شوية', 503, 'OTP_DELIVERY_FAILED');
    }
    throw new AppError('اكتب كود التأكيد اللي وصلك على بريد الدعوة', 403, 'EMAIL_OTP_REQUIRED');
  }
  const verified = await otpService.verifyCode({ email: invite.user.email, code: otp, purpose: 'coach_invite' });
  if (!verified.ok) throw new AppError(verified.reason, 400, 'OTP_INVALID');

  // The coach secures the account himself: his own password + confirmed email
  await authService.adminUpdateUser(invite.user.supabaseId, {
    password: String(password),
    email_confirm: true,
  });

  const user = await prisma.user.update({
    where: { id: invite.user.id },
    data: { isEmailVerified: true },
  });
  const profile = await prisma.coachProfile.update({
    where: { id: invite.id },
    data: { signupStatus: 'active', inviteCode: null, invitedById: invite.invitedById || null },
  });

  await pushSystemMessage(
    io,
    user.id,
    user.id,
    '🎉 **معضل**\nأهلاً ' + (user.name || 'يا كابتن') + '! حسابك اتفعّل' +
      (gymName ? ' في جيم ' + gymName : '') + ' — تقدر تبدأ على طول.',
    'coach_welcome',
    { gymId: inviteGymId, gymName },
    '🎉',
  );
  await notifySuperOwners(
    io,
    user.id,
    '🤝 الكابتن ' + (user.name || user.email) + ' فعّل حسابه بكود الدعوة' +
      (gymName ? ' في جيم ' + gymName : '') + ' — بقى كوتش نشط.',
    'coach_activated',
    { coachUserId: user.id, email: user.email, gymId: inviteGymId, gymName },
    undefined,
    '🤝',
  );

  const { accessToken, refreshToken, expiresIn } = await authService.signInWithPassword(user.email, String(password));
  return { accessToken, refreshToken, expiresIn, user, profile, gymName, gymId: inviteGymId };
}

/**
 * Login gate for coach signup statuses (INVITE_REQUIRED / PENDING_*_APPROVAL /
 * SIGNUP_REJECTED). Owner-created-but-unclaimed and self-signup coaches can't
 * enter the app until approved.
 */
function assertCoachLoginAllowed(profile) {
  const st = (profile && profile.signupStatus) || 'active';
  if (st === 'active') return;
  const reason = profile.rejectionReason ? ' — السبب: ' + profile.rejectionReason : '';
  const map = {
    pending_invite: [
      'حسابك لسه غير مفعل — فعّله بكود الدعوة اللي بعتها ليك مالك الجيم',
      'INVITE_REQUIRED',
    ],
    pending_gym: [
      'حسابك في انتظار موافقة مالك الجيم — هيصلك إشعار فور الموافقة',
      'PENDING_GYM_APPROVAL',
    ],
    pending_super: [
      'حسابك في انتظار موافقة معضل — هيصلك إشعار فور الموافقة',
      'PENDING_SUPER_APPROVAL',
    ],
    rejected: ['للأسف طلب انضمامك اترفض' + reason, 'SIGNUP_REJECTED'],
  };
  const hit = map[st];
  if (hit) throw new AppError(hit[0], 403, hit[1]);
}

/**
 * POST /auth/register
 * Creates a new user in Supabase (source of truth) and the Prisma User.
 * Compatible with the frontend which sends { name, email, phone, password, role, ... }.
 *
 * Flow:
 *   Client sends { name, email, phone, password, role }
 *   → Backend creates the user in Supabase Auth (email unconfirmed)
 *   → Backend creates the Prisma User + role-specific profiles
 *   → Client requests an email code; no session until verification
 */
const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    phone,
    password,
    role = 'trainee',
    acceptedTerms,
    gymType,
    // ===== Coach signup (create-account-coach.html) =====
    flow, // partner | volunteer  (trainees keep gymType)
    gender,
    dob,
    experience,
    specialization,
    bio,
    instagram,
    tiktok,
    gymId,
    gymInvitationCode,
    revenueShare,
  } = req.body;

  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required', 400, 'VALIDATION_ERROR');
  }
  if (password.length < 6) {
    throw new AppError('Password must be at least 6 characters', 400, 'VALIDATION_ERROR');
  }
  if (!['trainee', 'coach', 'owner'].includes(role)) {
    throw new AppError('Invalid role', 400, 'VALIDATION_ERROR');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const cleanCode = role === 'coach' ? String(gymInvitationCode || '').trim().toUpperCase() : '';

  // ===== INVITE-CODE CLAIM =====
  // The owner already created this coach's account (pending_invite). The
  // coach just fills his data here with the SAME email the owner invited →
  // activate directly, no second confirmation.
  if (role === 'coach' && cleanCode) {
    const invite = await prisma.coachProfile.findUnique({
      where: { inviteCode: cleanCode },
      include: { user: { select: { email: true } } },
    });
    if (!invite || invite.signupStatus !== 'pending_invite') {
      throw new AppError('كود الدعوة غير صحيح أو تم استخدامه بالفعل', 400, 'INVALID_INVITE_CODE');
    }
    if (String(invite.user.email).toLowerCase() !== normalizedEmail) {
      throw new AppError(
        'البريد الإلكتروني لا يطابق الدعوة — استخدم البريد اللي بعته ليك مالك الجيم أو فعّل الحساب من صفحة تسجيل الدخول',
        400,
        'INVITE_EMAIL_MISMATCH'
      );
    }
    const claimed = await claimCoachInvite({ code: cleanCode, password, gymId, io: req.io, otp: req.body.otp });
    return success(
      res,
      {
        token: claimed.accessToken,
        refreshToken: claimed.refreshToken || null,
        expiresIn: claimed.expiresIn || null,
        user: safeUser(claimed.user),
        coachStatus: 'active',
        claimedInvite: true,
        sessionExpiresAt: extractExpFromToken(claimed.accessToken)
          ? new Date(extractExpFromToken(claimed.accessToken) * 1000).toISOString()
          : null,
      },
      'Account activated — welcome aboard',
      201
    );
  }

  // 1. Check if user already exists in Prisma
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  // ===== Coach signup intent (self-signup, no invite code) =====
  // partner + gymId → pending_gym (gym owner approves, 7d → معضل)
  // volunteer        → pending_super (معضل approves)
  let coachSignup = null;
  if (role === 'coach') {
    if (flow === 'partner') {
      if (!gymId) throw new AppError('اختر الجيم اللي هتشتغل فيه', 400, 'VALIDATION_ERROR');
      const gym = await prisma.gym.findUnique({ where: { id: String(gymId) }, select: { id: true, name: true } });
      if (!gym) throw new AppError('الجيم غير موجود', 404, 'NOT_FOUND');
      coachSignup = { status: 'pending_gym', pendingGymId: gym.id, gymName: gym.name };
    } else if (flow === 'volunteer') {
      coachSignup = { status: 'pending_super', gymName: '' };
    } else {
      throw new AppError('اختر نوع الحساب (كوتش جيم / متطوع)', 400, 'VALIDATION_ERROR');
    }
  }

  // 2. Create the user in Supabase Auth (source of truth)
  //    Email ownership must be verified before opening a session — UNLESS no
  //    e-mail provider is configured (SMTP2GO/Resend both need a paid/verified
  //    sender). In that case an OTP would be a dead end: the code can never be
  //    delivered, so every signup would hang on the verification modal. We
  //    confirm the e-mail at creation instead and open the session right away.
  const otpRequired = emailService.activeProviders().length > 0;
  const supabaseUser = await authService.adminCreateUser(
    normalizedEmail,
    password,
    { name, role, acceptedTerms: acceptedTerms === true || acceptedTerms === 'true' },
    !otpRequired // emailConfirm: true when no OTP can ever be delivered
  );

  // 3. Create the Prisma User + role profiles
  // NOTE: password is required by the Prisma schema but Supabase is the
  // source of truth for authentication. We store a placeholder hash.
  let coachProfileId = null;
  const newUser = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        supabaseId: supabaseUser.id,
        name,
        email: normalizedEmail,
        phone: phone || null,
        password: 'supabase-managed',
        role,
        gender: gender === 'female' ? 'female' : gender === 'male' ? 'male' : undefined,
        isEmailVerified: !otpRequired,
        acceptedTerms: acceptedTerms === true || acceptedTerms === 'true',
        acceptedTermsAt: acceptedTerms ? new Date() : undefined,
        acceptedTermsVersion: '1.0',
      },
    });

    if (role === 'coach') {
      const profileData = {
        gender: gender === 'female' ? 'female' : 'male',
        birthDate: dob ? new Date(dob) : undefined,
        yearsOfExperience:
          experience !== undefined && experience !== '' && experience !== null
            ? Math.min(Math.max(Number(experience) || 0, 0), 60)
            : undefined,
        specialization: specialization ? String(specialization).slice(0, 120) : undefined,
        biography: bio ? String(bio).slice(0, 1000) : undefined,
        coachType: flow === 'volunteer' ? 'volunteer' : 'gym_coach',
        signupStatus: coachSignup.status,
        requestedAt: new Date(),
      };
      if (coachSignup.pendingGymId) profileData.pendingGymId = coachSignup.pendingGymId;
      const links = {
        instagram: instagram ? String(instagram).slice(0, 200) : null,
        tiktok: tiktok ? String(tiktok).slice(0, 200) : null,
        revenueShare: revenueShare !== undefined && revenueShare !== '' ? Number(revenueShare) || null : null,
      };
      if (links.instagram || links.tiktok || links.revenueShare !== null) profileData.socialLinks = links;
      const profile = await tx.coachProfile.create({ data: { userId: created.id, ...profileData } });
      coachProfileId = profile.id;
    } else if (role === 'trainee') {
      // "خطتك" self-builder choice from registration (partner | nonpartner | advanced)
      const validGymTypes = ['partner', 'nonpartner', 'advanced'];
      const profile = await tx.traineeProfile.create({
        data: {
          userId: created.id,
          gymType: validGymTypes.includes(gymType) ? gymType : null,
        },
      });
      await tx.traineeSettings.create({ data: { traineeId: profile.id } });
    }

    return created;
  });

  // 3b. Route the signup request to whoever must approve it
  if (role === 'coach' && coachSignup) {
    const requestedAt = new Date();
    const cardPayload = {
      coachProfileId,
      coachUserId: newUser.id,
      name,
      email: normalizedEmail,
      phone: phone || null,
      flow,
      experience: experience !== undefined && experience !== '' ? Number(experience) || null : null,
      specialization: specialization || null,
      gymId: coachSignup.pendingGymId || null,
      gymName: coachSignup.gymName || null,
      requestedAt: requestedAt.toISOString(),
    };
    if (coachSignup.status === 'pending_gym') {
      const ownerIds = await getGymOwnerIds([coachSignup.pendingGymId]);
      await notifyUsers(
        req.io,
        ownerIds,
        newUser.id,
        '📋 **معضل**\nكوتش جديد طلب الانضمام لجيم ' + coachSignup.gymName + ':\n' +
          '• الاسم: ' + name + '\n• البريد: ' + normalizedEmail +
          (phone ? '\n• الهاتف: ' + phone : '') +
          '\n• الخبرة: ' + (cardPayload.experience !== null ? cardPayload.experience + ' سنة' : '—') +
          '\n\nوافق أو ارفض من كارت الطلب — بعد 7 أيام يتحول تلقائياً لمعضل.',
        'coach_signup_request',
        cardPayload,
        '📋'
      );
    } else if (coachSignup.status === 'pending_super') {
      await notifySuperOwners(
        req.io,
        newUser.id,
        '📋 **معضل**\nكوتش متطوع جديد طلب الانضمام للمنصة:\n' +
          '• الاسم: ' + name + '\n• البريد: ' + normalizedEmail + (phone ? '\n• الهاتف: ' + phone : '') +
          '\n• الخبرة: ' + (cardPayload.experience !== null ? cardPayload.experience + ' سنة' : '—') +
          '\n• التخصص: ' + (specialization || '—') +
          '\n\nراجع البيانات ووافق أو ارفض من كارت الطلب.',
        'coach_signup_request',
        cardPayload,
        undefined,
        '📋'
      );
    }
  }

  // 4. Pending coach signups don't get a session — they wait for approval
  //    (login enforces the same gate). Everyone else signs in normally.
  if (role === 'coach' && coachSignup) {
    return success(
      res,
      {
        user: safeUser(newUser),
        coachStatus: coachSignup.status,
        pendingApproval: true,
        requiresEmailVerification: true,
        gymName: coachSignup.gymName || null,
        message:
          coachSignup.status === 'pending_gym'
            ? 'حسابك اتعمل وراحل مالك الجيم ' + coachSignup.gymName + ' — لحظة موافقته تقدر تسجل دخول'
            : 'حسابك اتعمل وراحل معضل — لحظة موافقته تقدر تسجل دخول',
      },
      'Registration successful — pending approval',
      201
    );
  }

  // 5. Sign in to get an access token.
  //    A brand-new account has an unconfirmed email, and Supabase refuses to
  //    sign in unconfirmed users ("Email not confirmed"). That used to fail the
  //    whole registration with 401, so nobody could get past the first step.
  //    Now we return "verification required" and the session is issued right
  //    after the email is confirmed (POST /auth/verify-email).
  //    When no e-mail provider is configured (see step 2) there is no OTP to
  //    wait for — issue the session immediately so signup never dead-ends.
  let accessToken = null;
  let refreshToken = null;
  let expiresIn = null;
  const requiresEmailVerification = otpRequired;
  if (!otpRequired) {
    try {
      const signedIn = await authService.signInWithPassword(normalizedEmail, password);
      accessToken = signedIn.accessToken || null;
      refreshToken = signedIn.refreshToken || null;
      expiresIn = signedIn.expiresIn || null;
    } catch (signInErr) {
      console.error('[auth] sign-in after registration failed:', signInErr.message);
    }
  }

  const response = {
    token: accessToken,
    refreshToken,
    expiresIn,
    requiresEmailVerification,
    user: safeUser(newUser),
    sessionExpiresAt: extractExpFromToken(accessToken)
      ? new Date(extractExpFromToken(accessToken) * 1000).toISOString()
      : null,
  };

  success(
    res,
    response,
    requiresEmailVerification ? 'Account created — confirm your email to continue' : 'Registration successful',
    201
  );
});

/**
 * POST /auth/login
 * Accepts email + password (or a Supabase access token) and returns the Prisma User.
 *
 * Flow (email/password):
 *   Client sends { email, password }
 *   → Backend signs in via Supabase (source of truth)
 *   → Backend loads Prisma User by supabaseId
 *   → Returns { token, user }
 *
 * Flow (token):
 *   Client sends a Bearer access token
 *   → Backend verifies token, loads Prisma User
 *   → Returns { user, sessionExpiresAt }
 */
const login = asyncHandler(async (req, res) => {
  // Support both email/password and Bearer token login
  const { email, password } = req.body || {};
  const bearerToken = extractBearerToken(req);

  let supabaseUser;
  let accessToken = bearerToken;
  // Captured from the password branch so the response can hand the client a
  // refresh token (Bearer logins already have their own session).
  let passwordSession = null;

  if (email && password) {
    // Email/password login via Supabase
    const result = await authService.signInWithPassword(email, password);
    supabaseUser = result.user;
    accessToken = result.accessToken;
    passwordSession = result;
  } else if (bearerToken) {
    // Token login
    supabaseUser = await authService.verifySession(bearerToken);
  } else {
    throw new AppError('Email and password are required', 400, 'VALIDATION_ERROR');
  }

  // Enforce email verification
  if (!supabaseUser.email_confirmed_at) {
    throw new AppError(
      'Email not verified. Please verify your email before logging in.',
      403,
      'EMAIL_NOT_VERIFIED'
    );
  }

  const supabaseId = supabaseUser.id;

  // Load Prisma User by supabaseId
  const prismaUser = await prisma.user.findUnique({
    where: { supabaseId },
  });

  if (!prismaUser) {
    throw new AppError(
      'User not found. Please complete registration first.',
      404,
      'USER_NOT_FOUND'
    );
  }

  // Coach signup gate: unclaimed / unapproved coaches can't enter
  if (prismaUser.role === 'coach') {
    const coachProfile = await prisma.coachProfile.findUnique({
      where: { userId: prismaUser.id },
      select: { signupStatus: true, rejectionReason: true },
    });
    assertCoachLoginAllowed(coachProfile);
  }

  // Update last login timestamp
  await prisma.user.update({
    where: { id: prismaUser.id },
    data: { lastLoginAt: new Date() },
  });

  const response = {
    token: accessToken,
    user: safeUser(prismaUser),
    // Sent so login-*.html can persist it and refresh the session proactively
    // instead of logging the user out when the ~1h access token lapses.
    refreshToken: passwordSession && passwordSession.refreshToken ? passwordSession.refreshToken : null,
    expiresIn: passwordSession && passwordSession.expiresIn ? passwordSession.expiresIn : null,
    sessionExpiresAt: extractExpFromToken(accessToken)
      ? new Date(extractExpFromToken(accessToken) * 1000).toISOString()
      : null,
  };

  // First-open gift popup for accounts created by the super owner.
  // The AppSettings row exists only while the popup is still undismissed.
  try {
    const giftRow = await prisma.appSettings.findUnique({ where: { key: `user.gift:${prismaUser.id}` } });
    if (giftRow) response.welcomeGift = JSON.parse(giftRow.value);
  } catch (giftErr) {
    console.warn('[auth] welcomeGift read failed:', giftErr.message);
  }

  success(res, response, 'Login successful');
});

/**
 * POST /auth/verify-email
 * Verifies the email OTP against the EmailVerificationOtp table.
 * On success, marks the Supabase user's email as confirmed.
 */
const verifyEmail = asyncHandler(async (req, res) => {
  const { email, otp, password } = req.body || {};
  if (!email) {
    throw new AppError('Email is required', 400, 'VALIDATION_ERROR');
  }
  if (!otp || !/^\d{6}$/.test(String(otp))) {
    throw new AppError('Valid 6-digit OTP is required', 400, 'VALIDATION_ERROR');
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  // Find the Prisma user by email
  const prismaUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!prismaUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  // Verify the code with the shared rules (hash, expiry, attempt limit).
  const { verifyCode } = require('../services/otp.service');
  const verified = await verifyCode({ email: normalizedEmail, code: otp });
  if (!verified.ok) {
    throw new AppError(verified.reason, 400, 'OTP_INVALID');
  }

  // Mark email as confirmed in Supabase (source of truth)
  try {
    await authService.adminUpdateUser(prismaUser.supabaseId, {
      email_confirm: true,
    });
  } catch (err) {
    console.error('[auth] email confirmation failed');
    throw new AppError('تعذر تأكيد البريد — اطلب كود جديد وحاول تاني', 503, 'EMAIL_CONFIRMATION_FAILED');
  }

  // Update Prisma user
  await prisma.user.update({
    where: { id: prismaUser.id },
    data: { isEmailVerified: true },
  });

  // Issue the session now that the email is confirmed. The client sends the
  // password it already has (it just created the account with it), so we can
  // sign in on its behalf and hand the token straight back.
  let token = null;
  let sessionExpiresAt = null;
  let refreshToken = null;
  let expiresIn = null;
  let canSignIn = true;
  if (prismaUser.role === 'coach') {
    const profile = await prisma.coachProfile.findUnique({ where: { userId: prismaUser.id } });
    canSignIn = profile?.signupStatus === 'active';
  }
  if (password && canSignIn) {
    try {
      const signedIn = await authService.signInWithPassword(normalizedEmail, password);
      token = signedIn.accessToken || null;
      refreshToken = signedIn.refreshToken || null;
      expiresIn = signedIn.expiresIn || null;
      sessionExpiresAt = extractExpFromToken(token)
        ? new Date(extractExpFromToken(token) * 1000).toISOString()
        : null;
    } catch (signInErr) {
      console.error('[auth] sign-in after verification failed');
    }
  }

  success(res, { email: normalizedEmail, verified: true, token, refreshToken, expiresIn, sessionExpiresAt }, 'Email verified successfully');
});

/**
 * POST /auth/send-verification
 * Generates a 6-digit OTP, stores it (hashed) and delivers it by e-mail.
 * The code itself is never returned to the client in production.
 */
const sendVerification = asyncHandler(async (req, res) => {
  const { email } = req.body || {};
  if (!email) {
    throw new AppError('Email is required', 400, 'VALIDATION_ERROR');
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  // Check if user exists
  const prismaUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!prismaUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  // Check if already verified
  if (prismaUser.isEmailVerified) {
    success(res, { email: normalizedEmail, sent: true, message: 'Email already verified' });
    return;
  }

  // Create the code (hashed, 10 min TTL) and deliver it by e-mail.
  const { issueCode } = require('../services/otp.service');
  const issued = await issueCode({
    email: normalizedEmail,
    userId: prismaUser.id,
    title: 'كود تأكيد بريدك الإلكتروني',
  });

  if (!issued.ok) {
    if (issued.retryable) {
      throw new AppError('استنى شوية وجرب تاني', 429, 'OTP_ALREADY_SENT');
    }
    throw new AppError(
      'مقدرناش نبعت الكود دلوقتي — جرب تاني بعد شوية',
      503,
      'OTP_DELIVERY_FAILED'
    );
  }

  success(res, {
    email: normalizedEmail,
    sent: true,
    deliveredByEmail: true,
    message: 'Verification code sent to your email',
  });
});

/**
 * POST /auth/forgot-password
 * Sends a password reset email via Supabase.
 */
const forgotPassword = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();

  if (!email || !email.includes('@')) {
    throw new AppError('Valid email is required', 400, 'VALIDATION_ERROR');
  }

  // Use Supabase to send password reset email
  try {
    await authService.resetPassword(email);
  } catch (error) {
    console.error(`Password reset failed for ${email}:`, error.message);
  }

  // Always return generic success (email enumeration protection)
  success(res, { email }, 'If the account exists, a password reset email has been sent');
});

/**
 * POST /auth/logout
 * Stateless logout — returns success.
 * The frontend is responsible for calling supabase.auth.signOut() to invalidate the session.
 * This endpoint exists for API consistency and future server-side session tracking.
 */
const logout = asyncHandler(async (req, res) => {
  // Logout is client-driven: the frontend calls supabase.auth.signOut() directly.
  // This endpoint exists for API consistency and any server-side cleanup hooks.
  // No Supabase API call needed here — the service role client cannot sign out
  // individual sessions by access token alone.

  // FIX 1: purge this token's cached JWT verification so the next request for
  // this token must re-validate against Supabase (logout is immediate).
  const token = extractBearerToken(req);
  if (token) {
    await authService.invalidateSession(token);
  }

  success(res, null, 'Logged out successfully');
});

/**
 * GET /auth/me
 * Single bootstrap endpoint — returns everything the frontend needs after login.
 */
const getMe = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  // Load full Prisma User with all related profiles
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      coachProfile: true,
      traineeProfile: {
        include: {
          traineeSettings: true,
        },
      },
      gyms: {
        where: { isActive: true },
        take: 1,
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found',
    });
  }

  // Extract session expiration
  let sessionExpiresAt = null;
  const token = extractBearerToken(req);
  const expTimestamp = extractExpFromToken(token);
  if (expTimestamp) {
    sessionExpiresAt = new Date(expTimestamp * 1000).toISOString();
  }

  // Compute profile completion status
  const profileCompleted = computeProfileCompleted(user);

  // Compute permissions based on role
  const permissions = computePermissions(user.role);

  // Build response
  const response = {
    user: safeUser(user),
    permissions,
    profileCompleted,
    activeGym: user.gyms?.[0] || null,
    coachProfile: user.coachProfile || null,
    traineeProfile: user.traineeProfile || null,
    ownerProfile: null,
    sessionExpiresAt,
  };

  // First-open gift popup (super-owner created account) - present only while
  // the user has not dismissed it yet.
  try {
    const giftRow = await prisma.appSettings.findUnique({ where: { key: `user.gift:${user.id}` } });
    if (giftRow) response.welcomeGift = JSON.parse(giftRow.value);
  } catch (giftErr) {
    console.warn('[auth] welcomeGift read failed:', giftErr.message);
  }

  success(res, response, 'User profile loaded');
});

/**
 * POST /auth/welcome-seen
 * Dismisses the first-open gift popup (removes the pending gift row).
 */
const markWelcomeSeen = asyncHandler(async (req, res) => {
  await prisma.appSettings.deleteMany({ where: { key: `user.gift:${req.user.id}` } });
  success(res, { ok: true }, 'تم');
});

/**
 * GET /auth/profile
 * Returns the full profile for the authenticated user including:
 * - Basic info (name, email, phone, role, avatar, verification)
 * - Account dates (created, last login)
 * - Role-specific stats (gyms, coaches, trainees, revenue, memberships)
 * - Active sessions / recent login devices
 */
const getProfile = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const role = req.user.role;

  // Load user with gyms
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      gyms: {
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  // Role-specific stats
  let stats = {};

  if (role === 'owner') {
    const gymIds = user.gyms.map(g => g.id);
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const [totalGyms, totalCoaches, totalTrainees, revenueThisMonth, activeMemberships] = await Promise.all([
      prisma.gym.count({ where: { ownerId: userId } }),
      prisma.coachProfile.count({ where: { gymLinks: { some: { gymId: { in: gymIds } } } } }),
      prisma.traineeProfile.count({ where: { gymLinks: { some: { gymId: { in: gymIds } } } } }),
      prisma.financialRecord.aggregate({
        where: { gymId: { in: gymIds }, type: 'income', recordedAt: { gte: startOfMonth, lt: startOfNextMonth } },
        _sum: { amount: true },
      }),
      prisma.subscription.count({
        where: { isActive: true, endsAt: { gte: now }, trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } },
      }),
    ]);

    stats = {
      totalGyms,
      totalCoaches,
      totalTrainees,
      revenueThisMonth: revenueThisMonth._sum.amount || 0,
      activeMemberships,
    };
  } else if (role === 'super_owner') {
    const [totalGyms, totalOwners, totalCoaches, totalTrainees, totalRevenue, activePlatformUsers] = await Promise.all([
      prisma.gym.count(),
      prisma.user.count({ where: { role: 'owner' } }),
      prisma.user.count({ where: { role: 'coach' } }),
      prisma.user.count({ where: { role: 'trainee' } }),
      prisma.financialRecord.aggregate({ where: { type: 'income' }, _sum: { amount: true } }),
      prisma.subscription.count({ where: { isActive: true } }),
    ]);

    stats = {
      totalGyms,
      totalOwners,
      totalCoaches,
      totalTrainees,
      totalRevenue: totalRevenue._sum.amount || 0,
      activePlatformUsers,
    };
  }

  // Recent login devices (from activity logs / audit logs)
  const recentLogins = await prisma.auditLog.findMany({
    where: { userId, action: { contains: 'login', mode: 'insensitive' } },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  // Active sessions count (push tokens as proxy for active devices)
  const activeSessions = await prisma.pushToken.count({ where: { userId } });

  const profile = {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      avatarUrl: user.avatarUrl,
      gender: user.gender,
      isEmailVerified: user.isEmailVerified,
      ownerApproved: user.ownerApproved,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      lastSeenAt: user.lastSeenAt,
    },
    gyms: user.gyms.map(g => ({ id: g.id, name: g.name, code: g.code, address: g.address })),
    stats,
    security: {
      emailVerified: user.isEmailVerified,
      twoFactorEnabled: false,
      activeSessions,
      recentLogins: recentLogins.map(l => ({
        action: l.action,
        createdAt: l.createdAt,
      })),
    },
  };

  success(res, profile, 'Profile loaded');
});

/**
 * PUT /auth/profile
 * Updates the authenticated user's profile.
 * Supports: name, phone, password (with currentPassword verification), notification settings, preferences.
 */
const updateProfile = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { name, phone, currentPassword, password, avatarUrl, ...rest } = req.body;

  const updateData = {};

  // Update name
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) {
      throw new AppError('Name is required', 400, 'VALIDATION_ERROR');
    }
    updateData.name = name.trim();
  }

  // Update phone
  if (phone !== undefined) {
    if (phone && !/^01[0-9]{9}$/.test(phone)) {
      throw new AppError('Phone must be a valid Egyptian number (01xxxxxxxxx)', 400, 'VALIDATION_ERROR');
    }
    updateData.phone = phone || null;
  }

  // Update avatar URL (nullable to support photo removal)
  if (avatarUrl !== undefined) {
    updateData.avatarUrl = avatarUrl || null;
  }

  // Change password
  if (password !== undefined) {
    if (!currentPassword) {
      throw new AppError('Current password is required to change password', 400, 'VALIDATION_ERROR');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new AppError('New password must be at least 6 characters', 400, 'VALIDATION_ERROR');
    }

    // Verify current password via Supabase
    const supabaseUser = await authService.verifySession(extractBearerToken(req));
    const email = supabaseUser.email;

    try {
      await authService.signInWithPassword(email, currentPassword);
    } catch (err) {
      throw new AppError('Current password is incorrect', 401, 'INVALID_PASSWORD');
    }

    // Update password in Supabase (source of truth)
    await authService.adminUpdateUser(supabaseUser.id, { password });

    // Invalidate all other sessions by incrementing tokenVersion
    await prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });

    // FIX 1: purge every cached JWT session after a password change — the old
    // tokens must be re-validated against Supabase immediately.
    await authService.invalidateAllUserSessions(supabaseUser.id);
  }

  // Apply updates
  if (Object.keys(updateData).length > 0) {
    await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });
  }

  // Phase 5 — name/avatarUrl are part of the cached leaderboard payload for
  // trainees. Invalidate AFTER the DB commit; a cache failure must never break
  // the profile update.
  if (updateData.name !== undefined || updateData.avatarUrl !== undefined) {
    try {
      await cacheService.invalidateLeaderboardForUser(userId);
    } catch (cacheErr) {
      console.error('[Phase 5] leaderboard invalidation failed:', cacheErr.message);
    }
  }

  // Reload updated user
  const updatedUser = await prisma.user.findUnique({ where: { id: userId } });

  success(res, { user: safeUser(updatedUser) }, 'Profile updated successfully');
});

/**
 * POST /auth/logout-all
 * Logs out the user from all devices by incrementing tokenVersion.
 * The frontend must also clear local tokens.
 */
const logoutAll = asyncHandler(async (req, res) => {
  await prisma.user.update({
    where: { id: req.user.id },
    data: { tokenVersion: { increment: 1 } },
  });

  // Clear push tokens (device registrations)
  await prisma.pushToken.deleteMany({ where: { userId: req.user.id } });

  // FIX 1: purge every cached JWT session of this user (not just the presented
  // token) so all devices are forced back to Supabase verification.
  await authService.invalidateAllUserSessions(req.user.supabaseId);

  success(res, null, 'Logged out from all devices');
});

/**
 * DELETE /auth/profile
 * Permanently deletes the user's account.
 * Requires confirmation via { confirm: true }.
 */
const deleteAccount = asyncHandler(async (req, res) => {
  const { confirm } = req.body || {};

  if (confirm !== true && confirm !== 'true') {
    throw new AppError('Account deletion requires confirmation', 400, 'CONFIRMATION_REQUIRED');
  }

  const userId = req.user.id;
  const supabaseId = req.user.supabaseId;

  // FIX 1: purge any cached JWT sessions before the account disappears.
  await authService.invalidateAllUserSessions(supabaseId);

  // Delete from Supabase Auth (source of truth)
  if (supabaseId) {
    try {
      await authService.adminDeleteUser(supabaseId);
    } catch (err) {
      // Continue even if Supabase deletion fails — Prisma cascade will clean up
      console.error('Supabase user deletion failed:', err.message);
    }
  }

  // Delete from Prisma (cascades to all related records)
  await prisma.user.delete({ where: { id: userId } });

  success(res, null, 'Account deleted successfully');
});

/**
 * Compute profile completion status based on role.
 * Returns true/false — never stored in DB, always computed dynamically.
 */
function computeProfileCompleted(user) {
  switch (user.role) {
    case 'trainee':
      return !!(user.traineeProfile && user.name);
    case 'coach':
      return !!(user.coachProfile && user.name);
    case 'owner':
      return !!(user.name && user.ownerApproved);
    case 'super_owner':
      return !!user.name;
    default:
      return true;
  }
}

/**
 * Compute permissions based on role.
 * Returns an array of permission strings.
 */
function computePermissions(role) {
  const base = ['authenticated'];
  switch (role) {
    case 'super_owner':
      return [...base, 'super_owner', 'owner', 'coach', 'trainee'];
    case 'owner':
      return [...base, 'owner', 'coach', 'trainee'];
    case 'coach':
      return [...base, 'coach', 'trainee'];
    case 'trainee':
      return [...base, 'trainee'];
    default:
      return base;
  }
}

/**
 * POST /auth/coach/claim
 * Login-page claim: { gymInvitationCode, gymId?, password } → activate the
 * owner-created coach account and sign in. No other data needed.
 */
const claimInvite = asyncHandler(async (req, res) => {
  const { gymInvitationCode, gymId, password, otp } = req.body || {};
  const claimed = await claimCoachInvite({
    code: gymInvitationCode,
    password,
    gymId,
    otp,
    io: req.io,
  });

  success(
    res,
    {
      token: claimed.accessToken,
      refreshToken: claimed.refreshToken || null,
      expiresIn: claimed.expiresIn || null,
      user: safeUser(claimed.user),
      coachStatus: 'active',
      gymName: claimed.gymName || null,
      sessionExpiresAt: extractExpFromToken(claimed.accessToken)
        ? new Date(extractExpFromToken(claimed.accessToken) * 1000).toISOString()
        : null,
    },
    'Account activated — welcome aboard'
  );
});

module.exports = {
  completeRegistration,
  register,
  login,
  claimInvite,
  verifyEmail,
  sendVerification,
  forgotPassword,
  logout,
  getMe,
  markWelcomeSeen,
  getProfile,
  updateProfile,
  logoutAll,
  deleteAccount,
};
