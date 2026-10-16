const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

/**
 * Food catalog for the self-built diet plan ("خطتك الغذائية").
 * - Macros are stored per `basisG` grams (usually 100) so quantities in grams
 *   scale linearly: macros(grams) = macros * grams / basisG.
 * - Trainees can submit custom meals (name + components with grams, no macros).
 *   They stay private until a super owner reviews them, fills in the macros
 *   per component, and publishes them to the global catalog for everyone.
 * - Approval/rejection flows through the SYSTEM_CHAT ("سيستم ماسيدج").
 */

const foodPicker = {
  select: {
    id: true,
    name: true,
    nameAr: true,
    category: true,
    calories: true,
    protein: true,
    carbs: true,
    fat: true,
    basisG: true,
    status: true,
    isGlobal: true,
    components: true,
  },
};

const round1 = (n) => Math.round(n * 10) / 10;
const visibleToUser = (userId) => ({ OR: [{ isGlobal: true }, { submittedById: userId }] });

const searchFoods = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const includeMine = String(req.query.includeMine || '1') !== '0';
  const limit = Math.min(parseInt(req.query.limit) || 15, 50);

  const where = includeMine ? visibleToUser(req.user.id) : { isGlobal: true };
  if (q) {
    where.AND = [
      {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { nameAr: { contains: q, mode: 'insensitive' } },
        ],
      },
    ];
  }
  if (category && category !== 'all') {
    (where.AND = where.AND || []).push({ category: { equals: category, mode: 'insensitive' } });
  }

  const foods = await prisma.food.findMany({ where, select: foodPicker.select, orderBy: { name: 'asc' }, take: limit });
  success(res, foods, 'Foods loaded');
});

// Fresh food data for opened plans — single source of truth for macros/status.
const getBatch = asyncHandler(async (req, res) => {
  const raw = req.body && req.body.ids;
  const ids = Array.isArray(raw) ? [...new Set(raw.map(String))].slice(0, 200) : [];
  if (!ids.length) return success(res, [], 'Foods loaded');
  const foods = await prisma.food.findMany({
    where: { id: { in: ids }, ...visibleToUser(req.user.id) },
    select: foodPicker.select,
  });
  success(res, foods, 'Foods loaded');
});

const getFavorites = asyncHandler(async (req, res) => {
  const favs = await prisma.userFoodFavorite.findMany({
    where: { userId: req.user.id },
    select: { foodId: true },
  });
  success(res, favs.map((f) => f.foodId), 'Favorites loaded');
});

const toggleFavorite = asyncHandler(async (req, res) => {
  const { foodId, favorite } = req.body || {};
  if (!foodId) throw new AppError('foodId is required', 400, 'VALIDATION_ERROR');

  const food = await prisma.food.findUnique({ where: { id: foodId }, select: { id: true } });
  if (!food) throw new AppError('Food not found', 404, 'NOT_FOUND');

  if (favorite) {
    await prisma.userFoodFavorite.upsert({
      where: { userId_foodId: { userId: req.user.id, foodId } },
      update: {},
      create: { userId: req.user.id, foodId },
    });
  } else {
    await prisma.userFoodFavorite.deleteMany({ where: { userId: req.user.id, foodId } });
  }
  success(res, { foodId, favorite: !!favorite }, 'Favorites updated');
});

const getRecent = asyncHandler(async (req, res) => {
  const recents = await prisma.userFoodRecent.findMany({
    where: { userId: req.user.id },
    include: { food: { select: foodPicker.select } },
    orderBy: { usedAt: 'desc' },
    take: 15,
  });
  success(res, recents.map((r) => r.food).filter(Boolean), 'Recent foods loaded');
});

const useFood = asyncHandler(async (req, res) => {
  const { foodId } = req.body || {};
  if (!foodId) throw new AppError('foodId is required', 400, 'VALIDATION_ERROR');

  const food = await prisma.food.findUnique({ where: { id: foodId }, select: { id: true } });
  if (!food) throw new AppError('Food not found', 404, 'NOT_FOUND');

  await prisma.userFoodRecent.upsert({
    where: { userId_foodId: { userId: req.user.id, foodId } },
    update: { usedAt: new Date() },
    create: { userId: req.user.id, foodId },
  });
  success(res, { foodId }, 'Usage recorded');
});

// ---------- custom meals (trainee submits → super-owner approval) ----------

async function getOrCreateSystemConversation(userId) {
  let conversation = await prisma.conversation.findFirst({
    where: { type: 'SYSTEM_CHAT', participants: { some: { userId } } },
  });
  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: { type: 'SYSTEM_CHAT', participants: { create: [{ userId, permission: 'READ' }] } },
    });
  }
  return conversation;
}

async function pushSystemMessage(req, inboxUserId, senderId, message, messageType, payload) {
  const conv = await getOrCreateSystemConversation(inboxUserId);
  // SYSTEM_CHAT conversations render from the legacy SystemMessage table
  // (owner-chat controller bridges it), while ChatMessage carries the
  // conversation-list preview + unread badge. Write both.
  await prisma.systemMessage.create({
    data: {
      userId: inboxUserId,
      message,
      type: messageType,
      payload: payload || undefined,
      isRead: false,
    },
  });
  const msg = await prisma.chatMessage.create({
    data: {
      conversationId: conv.id,
      senderId,
      receiverId: inboxUserId,
      message,
      messageType,
      payload: payload || undefined,
      isRead: false,
      isDelivered: true,
      deliveredAt: new Date(),
    },
  });
  await prisma.conversation.update({ where: { id: conv.id }, data: { lastMessageAt: msg.createdAt } });
  try {
    if (req.io && typeof req.io.to === 'function') {
      req.io.to(inboxUserId).emit('message:new', {
        id: msg.id,
        conversationId: conv.id,
        senderId,
        receiverId: inboxUserId,
        message,
        messageType,
        payload,
        createdAt: msg.createdAt,
      });
    }
  } catch (err) {
    // real-time is best-effort; refresh covers it
  }
  return msg;
}

async function notifySuperOwners(req, senderId, message, messageType, payload, excludeUserId) {
  const supers = await prisma.user.findMany({
    where: { role: 'super_owner', deletedAt: null },
    select: { id: true },
  });
  for (const s of supers) {
    if (excludeUserId && s.id === excludeUserId) continue;
    await pushSystemMessage(req, s.id, senderId, message, messageType, payload);
  }
  return supers.length;
}

const submitCustomMeal = asyncHandler(async (req, res) => {
  const { name, components, note } = req.body || {};
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 60) {
    throw new AppError('اسم الوجبة لازم يكون بين 2 و 60 حرف', 400, 'VALIDATION_ERROR');
  }
  const raw = Array.isArray(components) ? components : [];
  if (!raw.length || raw.length > 15) {
    throw new AppError('اكتب مكونات الوجبة (من 1 لـ 15 مكون)', 400, 'VALIDATION_ERROR');
  }
  const clean = raw
    .map((c) => ({
      name: String((c && c.name) || '').trim(),
      grams: Math.min(Math.max(Number(c && c.grams) || 0, 1), 3000),
    }))
    .filter((c) => c.name);
  if (!clean.length) throw new AppError('اكتب اسم كل مكون ووزنه بالجرام', 400, 'VALIDATION_ERROR');
  const totalGrams = clean.reduce((s, c) => s + c.grams, 0);

  // Keep catalog names unique (append a numeric suffix on collision).
  let finalName = cleanName;
  for (let i = 2; i <= 8; i++) {
    const clash = await prisma.food.findFirst({ where: { name: finalName }, select: { id: true } });
    if (!clash) break;
    finalName = cleanName + ' #' + i;
  }

  const food = await prisma.food.create({
    data: {
      name: finalName,
      nameAr: cleanName,
      category: 'وجبات المستخدمين',
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      isGlobal: false,
      basisG: totalGrams,
      components: clean,
      submittedById: req.user.id,
      status: 'pending_approval',
    },
  });
  const request = await prisma.customMealRequest.create({
    data: {
      userId: req.user.id,
      foodId: food.id,
      name: cleanName,
      components: clean,
      note: note ? String(note).slice(0, 300) : null,
    },
  });

  const traineeName = req.user.name || 'متدرب';
  const compLines = clean.map((c) => '• ' + c.name + ' — ' + c.grams + ' جم').join('\n');
  await notifySuperOwners(
    req,
    req.user.id,
    '🍽️ **سيستم ماسيدج**\nالمتدرب ' + traineeName + ' أضاف وجبة "' + cleanName + '" بـ ' + clean.length +
      ' مكونات (المجموع ' + totalGrams + ' جم):\n' + compLines + '\nبانتظار اعتمادك وإضافة المكروز.',
    'food_meal_request',
    {
      customMealId: request.id,
      foodId: food.id,
      name: cleanName,
      components: clean,
      note: request.note,
      traineeName,
    },
  );
  await pushSystemMessage(
    req,
    req.user.id,
    req.user.id,
    '📨 **سيستم ماسيدج**\nاستلمنا وجبتك "' + cleanName + '" (' + totalGrams +
      ' جم) وهي الآن بانتظار اعتماد الماكروز من المشرف — هتلاقيها بمكروز كاملة فور الاعتماد.',
    'food_meal_status',
    { customMealId: request.id, foodId: food.id, name: cleanName, status: 'pending' },
  );

  success(res, { foodId: food.id, requestId: request.id, status: 'pending' }, 'Custom meal submitted for approval', 201);
});

const getMyCustomMeals = asyncHandler(async (req, res) => {
  const requests = await prisma.customMealRequest.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const foods = await prisma.food.findMany({
    where: { id: { in: requests.map((r) => r.foodId) } },
    select: { id: true, status: true, isGlobal: true, calories: true, protein: true, carbs: true, fat: true, basisG: true },
  });
  const foodMap = new Map(foods.map((f) => [f.id, f]));
  success(res, requests.map((r) => ({ ...r, food: foodMap.get(r.foodId) || null })), 'Custom meals loaded');
});

const listCustomMeals = asyncHandler(async (req, res) => {
  const status = String(req.query.status || 'pending');
  const where = ['pending', 'approved', 'rejected'].includes(status) ? { status } : {};
  const requests = await prisma.customMealRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { user: { select: { name: true, email: true } } },
  });
  success(res, requests, 'Custom meal requests loaded');
});

const approveCustomMeal = asyncHandler(async (req, res) => {
  const { components, note } = req.body || {};
  const request = await prisma.customMealRequest.findUnique({ where: { id: req.params.id } });
  if (!request) throw new AppError('Request not found', 404, 'NOT_FOUND');
  if (request.status !== 'pending') throw new AppError('This request was already reviewed', 400, 'ALREADY_REVIEWED');

  const base = Array.isArray(request.components) ? request.components : [];
  const list = Array.isArray(components) ? components : [];
  if (list.length !== base.length || !base.length) {
    throw new AppError('عدد المكونات لازم يطابق مكونات الوجبة المرسلة', 400, 'VALIDATION_ERROR');
  }
  const approved = [];
  for (let i = 0; i < base.length; i++) {
    const c = list[i] || {};
    approved.push({
      name: String(base[i].name),
      grams: Math.min(Math.max(Number(c.grams != null ? c.grams : base[i].grams) || 0, 1), 3000),
      calories: round1(Math.max(Number(c.calories) || 0, 0)),
      protein: round1(Math.max(Number(c.protein) || 0, 0)),
      carbs: round1(Math.max(Number(c.carbs) || 0, 0)),
      fat: round1(Math.max(Number(c.fat) || 0, 0)),
    });
  }
  const totals = approved.reduce(
    (a, c) => ({
      grams: a.grams + c.grams,
      calories: a.calories + c.calories,
      protein: a.protein + c.protein,
      carbs: a.carbs + c.carbs,
      fat: a.fat + c.fat,
    }),
    { grams: 0, calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
  if (totals.grams <= 0) throw new AppError('مجموع وزن المكونات لازم يكون أكبر من صفر', 400, 'VALIDATION_ERROR');

  // Per-100g so the food scales like every other catalog entry.
  const per100 = {
    calories: round1((totals.calories * 100) / totals.grams),
    protein: round1((totals.protein * 100) / totals.grams),
    carbs: round1((totals.carbs * 100) / totals.grams),
    fat: round1((totals.fat * 100) / totals.grams),
  };
  const reviewNote = note ? String(note).slice(0, 300) : null;

  const food = await prisma.food.update({
    where: { id: request.foodId },
    data: {
      ...per100,
      basisG: 100,
      components: approved,
      isGlobal: true,
      status: 'active',
      approvedById: req.user.id,
      reviewNote,
    },
  });
  await prisma.customMealRequest.update({
    where: { id: request.id },
    data: { status: 'approved', reviewedById: req.user.id, reviewNote },
  });

  await pushSystemMessage(
    req,
    request.userId,
    req.user.id,
    '✅ **سيستم ماسيدج**\nاعتمدنا وجبتك "' + request.name + '" وأصبحت متاحة لكل المستخدمين — المكروز جاهزة لكل 100 جم: ' +
      per100.calories + ' سعرة · بروتين ' + per100.protein + ' · كربس ' + per100.carbs + ' · دهون ' + per100.fat + '.',
    'food_meal_status',
    { customMealId: request.id, foodId: request.foodId, name: request.name, status: 'approved' },
  );
  await notifySuperOwners(
    req,
    req.user.id,
    '✅ اعتمد ' + (req.user.name || 'المشرف') + ' وجبة "' + request.name + '" وأضافها للكتالوج العام.',
    'food_meal_update',
    { customMealId: request.id, foodId: request.foodId, name: request.name, status: 'approved' },
    req.user.id,
  );

  success(res, { id: request.id, status: 'approved', food }, 'Meal approved and published to everyone');
});

const rejectCustomMeal = asyncHandler(async (req, res) => {
  const { note } = req.body || {};
  const request = await prisma.customMealRequest.findUnique({ where: { id: req.params.id } });
  if (!request) throw new AppError('Request not found', 404, 'NOT_FOUND');
  if (request.status !== 'pending') throw new AppError('This request was already reviewed', 400, 'ALREADY_REVIEWED');
  const reviewNote = note ? String(note).slice(0, 300) : null;

  await prisma.food.update({
    where: { id: request.foodId },
    data: { status: 'rejected', reviewNote, isGlobal: false },
  });
  await prisma.customMealRequest.update({
    where: { id: request.id },
    data: { status: 'rejected', reviewedById: req.user.id, reviewNote },
  });

  await pushSystemMessage(
    req,
    request.userId,
    req.user.id,
    '❌ **سيستم ماسيدج**\nللأسف مانقدرش نعتمد وجبة "' + request.name + '"' + (reviewNote ? ' — السبب: ' + reviewNote : '') +
      '. هتفضل وجبة خاصة بيك بدون مكروز، وتقدر تعدّلها وترسلها تاني.',
    'food_meal_status',
    { customMealId: request.id, foodId: request.foodId, name: request.name, status: 'rejected' },
  );
  await notifySuperOwners(
    req,
    req.user.id,
    '❌ رفض ' + (req.user.name || 'المشرف') + ' وجبة "' + request.name + '".',
    'food_meal_update',
    { customMealId: request.id, foodId: request.foodId, name: request.name, status: 'rejected' },
    req.user.id,
  );

  success(res, { id: request.id, status: 'rejected' }, 'Meal rejected — stays private for the trainee');
});

module.exports = {
  searchFoods,
  getBatch,
  getFavorites,
  toggleFavorite,
  getRecent,
  useFood,
  submitCustomMeal,
  getMyCustomMeals,
  listCustomMeals,
  approveCustomMeal,
  rejectCustomMeal,
};
