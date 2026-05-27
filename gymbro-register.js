const GYMBRO_CURRENT_USER_KEY = "gymbro_user";

function initGymBroDB() {
  if (!localStorage.getItem('gymbro_db')) {
    localStorage.setItem('gymbro_db', JSON.stringify({
      gyms: {},
      owners: {},
      coaches: {},
      trainees: {},
      paymentRequests: []
    }));
  }
}

function getGymBroDB() {
  try {
    return JSON.parse(localStorage.getItem('gymbro_db') || '{}');
  } catch (e) {
    return {};
  }
}

function saveGymBroDB(db) {
  try {
    localStorage.setItem('gymbro_db', JSON.stringify(db));
  } catch (e) {}
}

function setCurrentUser(user) {
  if (typeof GYMBRO_CURRENT_USER_KEY === "undefined") {
    console.error("GYMBRO_CURRENT_USER_KEY is not defined.");
    return;
  }

  localStorage.setItem(GYMBRO_CURRENT_USER_KEY, JSON.stringify(user));
}

function getCurrentUser() {
  if (typeof GYMBRO_CURRENT_USER_KEY === "undefined") {
    return null;
  }

  const raw = localStorage.getItem(GYMBRO_CURRENT_USER_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

function clearCurrentUser() {
  if (typeof GYMBRO_CURRENT_USER_KEY === "undefined") {
    return;
  }

  localStorage.removeItem(GYMBRO_CURRENT_USER_KEY);
}

function logoutGymBroUser() {
  clearCurrentUser();
}

function getCurrentCoachSlug() {
  const user = getCurrentUser();
  if (!user || user.role !== "coach") return "";
  return user.slug || "";
}

function getCurrentOwnerSlug() {
  const user = getCurrentUser();
  if (!user || user.role !== "owner") return "";
  return user.slug || "";
}

function getCurrentTraineeSlug() {
  const user = getCurrentUser();
  if (!user || user.role !== "trainee") return "";
  return user.slug || "";
}

function getGymById(gymId) {
  const db = getGymBroDB();
  return db.gyms?.[gymId] || null;
}

function getOwnerBySlug(ownerSlug) {
  const db = getGymBroDB();
  return db.owners?.[ownerSlug] || null;
}

function getCoachBySlug(coachSlug) {
  const db = getGymBroDB();
  return db.coaches?.[coachSlug] || null;
}

function getTraineeBySlug(traineeSlug) {
  const db = getGymBroDB();
  return db.trainees?.[traineeSlug] || null;
}

function getAllGyms() {
  const db = getGymBroDB();
  return Object.values(db.gyms || {});
}

function getAllOwners() {
  const db = getGymBroDB();
  return Object.values(db.owners || {});
}

function getAllCoaches() {
  const db = getGymBroDB();
  return Object.values(db.coaches || {});
}

function getAllTrainees() {
  const db = getGymBroDB();
  return Object.values(db.trainees || {});
}

function getOwnerGym(ownerSlug) {
  const owner = getOwnerBySlug(ownerSlug);
  if (!owner || !owner.gymId) return null;
  return getGymById(owner.gymId);
}

function getCoachesByGymId(gymId) {
  const db = getGymBroDB();
  return Object.values(db.coaches || {}).filter(function (coach) {
    return coach.gymId === gymId;
  });
}

function getTraineesByGymId(gymId) {
  const db = getGymBroDB();
  return Object.values(db.trainees || {}).filter(function (trainee) {
    return trainee.gymId === gymId;
  });
}

function getCoachTrainees(coachSlug) {
  const db = getGymBroDB();
  return Object.values(db.trainees || {}).filter(function (trainee) {
    return trainee.coachSlug === coachSlug;
  });
}

function getOwnerCoaches(ownerSlug) {
  const owner = getOwnerBySlug(ownerSlug);
  if (!owner) return [];
  return getCoachesByGymId(owner.gymId);
}

function getOwnerTrainees(ownerSlug) {
  const owner = getOwnerBySlug(ownerSlug);
  if (!owner) return [];
  return getTraineesByGymId(owner.gymId);
}

function getTraineesWithoutCoach() {
  const db = getGymBroDB();
  return Object.values(db.trainees || {}).filter(function (trainee) {
    return !trainee.coachSlug;
  });
}

function verifyGymAccessCode(gymId, code) {
  const gym = getGymById(gymId);
  if (!gym) {
    return {
      ok: false,
      message: "الجيم غير موجود."
    };
  }

  if (String(gym.accessCode || "").trim() !== String(code || "").trim()) {
    return {
      ok: false,
      message: "كود الجيم غير صحيح."
    };
  }

  return {
    ok: true,
    gym: gym
  };
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizePhone(value) {
  return String(value || "").replace(/\s+/g, "").trim();
}

function getSafeDB() {
  if (typeof initGymBroDB === "function") {
    initGymBroDB();
  }

  const db = getGymBroDB();

  if (!db.owners || typeof db.owners !== "object") db.owners = {};
  if (!db.coaches || typeof db.coaches !== "object") db.coaches = {};
  if (!db.trainees || typeof db.trainees !== "object") db.trainees = {};
  if (!db.gyms || typeof db.gyms !== "object") db.gyms = {};

  return db;
}

function ensureSaveDB(db) {
  if (typeof saveGymBroDB === "function") {
    saveGymBroDB(db);
  }
}

function slugifyFallback(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9\-]/g, "");
}

function makeUniqueSlug(baseText, collection) {
  if (typeof createUniqueSlug === "function") {
    return createUniqueSlug(baseText, collection);
  }

  const base = slugifyFallback(baseText) || "user";
  let slug = base;
  let i = 1;

  while (collection && collection[slug]) {
    slug = base + "-" + i;
    i += 1;
  }

  return slug;
}

function makeNextCoachId() {
  if (typeof createNextCoachId === "function") {
    return createNextCoachId();
  }

  const db = getSafeDB();
  const nextNumber = Object.keys(db.coaches || {}).length + 1;
  return "COA" + String(nextNumber).padStart(3, "0");
}

function makeNextOwnerId() {
  if (typeof createNextOwnerId === "function") {
    return createNextOwnerId();
  }

  const db = getSafeDB();
  const nextNumber = Object.keys(db.owners || {}).length + 1;
  return "OWN" + String(nextNumber).padStart(3, "0");
}

function emailExistsInCollection(collection, email, excludeSlug) {
  const normalizedEmail = normalizeEmail(email);

  return Object.values(collection || {}).some(function (item) {
    if (!item) return false;
    if (excludeSlug && item.slug === excludeSlug) return false;
    return normalizeEmail(item.email) === normalizedEmail;
  });
}

function phoneExistsInCollection(collection, phone, excludeSlug) {
  const normalizedPhone = normalizePhone(phone);

  if (!normalizedPhone) return false;

  return Object.values(collection || {}).some(function (item) {
    if (!item) return false;
    if (excludeSlug && item.slug === excludeSlug) return false;
    return normalizePhone(item.phone) === normalizedPhone;
  });
}

function idExistsInCollection(collection, idValue, excludeSlug) {
  const normalizedId = normalizeText(idValue).toLowerCase();

  if (!normalizedId) return false;

  return Object.values(collection || {}).some(function (item) {
    if (!item) return false;
    if (excludeSlug && item.slug === excludeSlug) return false;
    return normalizeText(item.id).toLowerCase() === normalizedId;
  });
}

function buildFallbackWorkoutPlanByMode(mode, goal, daysPerWeek, level) {
  if (mode === "fitness") {
    if (typeof buildHomeFitnessPlan === "function") {
      return buildHomeFitnessPlan();
    }

    if (typeof buildFullBodyPlan === "function") {
      return buildFullBodyPlan();
    }

    return {
      title: "Home Fitness",
      type: "smart",
      currentDayIndex: 0,
      days: [
        {
          id: "fitness-day-1",
          title: "Fitness Day",
          subtitle: "لياقة عامة",
          isRestDay: false,
          estimatedDuration: "40 دقيقة",
          exercises: [
            {
              id: "fitness-ex-1",
              name: "Bodyweight Squat",
              sets: 3,
              reps: "12-15",
              rest: "45 ثانية",
              baseWeight: 0,
              needsWarmup: false,
              allowBreakWeight: false,
              normalRestSeconds: 45,
              breakRestSeconds: 60,
              warmupRestSeconds: 30
            },
            {
              id: "fitness-ex-2",
              name: "Push-Up",
              sets: 3,
              reps: "10-15",
              rest: "45 ثانية",
              baseWeight: 0,
              needsWarmup: false,
              allowBreakWeight: false,
              normalRestSeconds: 45,
              breakRestSeconds: 60,
              warmupRestSeconds: 30
            },
            {
              id: "fitness-ex-3",
              name: "Plank",
              sets: 3,
              reps: "30-45 sec",
              rest: "30 ثانية",
              baseWeight: 0,
              needsWarmup: false,
              allowBreakWeight: false,
              normalRestSeconds: 30,
              breakRestSeconds: 45,
              warmupRestSeconds: 20
            }
          ]
        }
      ]
    };
  }

  if (goal === "fatloss" && typeof buildFatLossCircuitPlan === "function") {
    return buildFatLossCircuitPlan();
  }

  if (goal === "strength" && typeof buildScienceBasedUpperLowerPlan === "function") {
    return buildScienceBasedUpperLowerPlan();
  }

  if (Number(daysPerWeek || 0) <= 3 && typeof buildFullBodyPlan === "function") {
    return buildFullBodyPlan();
  }

  if (typeof buildScienceBasedUpperLowerPlan === "function") {
    return buildScienceBasedUpperLowerPlan();
  }

  if (typeof buildUpperLowerPlan === "function") {
    return buildUpperLowerPlan();
  }

  if (typeof buildPPLWorkoutPlan === "function") {
    return buildPPLWorkoutPlan();
  }

  return {
    title: "Push Pull Legs",
    type: "smart",
    currentDayIndex: 0,
    days: [
      {
        id: "default-day-1",
        title: "Workout Day",
        subtitle: "خطة افتراضية",
        isRestDay: false,
        estimatedDuration: "45 دقيقة",
        exercises: []
      }
    ]
  };
}

function buildFallbackWorkoutTracker(plan) {
  if (typeof getDefaultWorkoutTracker === "function") {
    return getDefaultWorkoutTracker(plan);
  }

  return {
    currentDayIndex: 0,
    completedDayIds: [],
    dayStates: {}
  };
}

function buildFallbackDietTracker(plan) {
  if (typeof getDefaultDietTracker === "function") {
    return getDefaultDietTracker(plan);
  }

  return {
    currentDayIndex: 0,
    completedMeals: {}
  };
}

function buildFallbackProgress(weightValue) {
  if (typeof buildDefaultProgress === "function") {
    return buildDefaultProgress(weightValue);
  }

  const cleanWeight = String(weightValue || "").trim();
  const weightText = cleanWeight ? cleanWeight + " kg" : "--";

  return {
    lastUpdate: "اليوم",
    progressPercent: "0%",
    visualProgress: "بداية",
    startWeight: weightText,
    currentWeight: weightText,
    commitmentDays: "0 يوم",
    summaryGoal: "الالتزام بالخطة",
    topCommitment: "في البداية",
    achievements: [
      "تم إنشاء الحساب",
      "تم تفعيل ملف التطور",
      "جاهز لتسجيل أول تحديث"
    ],
    measurements: [
      { label: "الوزن", start: weightText, current: weightText }
    ],
    notes: [
      {
        title: "ابدأ بالتدريج",
        text: "ابدأ بخطوات ثابتة وسجل كل تقدمك داخل التطبيق."
      }
    ]
  };
}

function getArabicGoalTextSafe(goal) {
  if (typeof getGoalArabicText === "function") {
    return getGoalArabicText(goal);
  }

  if (goal === "muscle") return "زيادة كتلة عضلية";
  if (goal === "fatloss") return "خسارة دهون";
  if (goal === "recomp") return "شد الجسم";
  if (goal === "strength") return "زيادة قوة";
  return "تحسين اللياقة";
}

function buildTraineePlanLabel(payload) {
  const mode = payload.preferredMode || "gym";
  const goal = payload.goal || "fitness";
  const daysPerWeek = payload.daysPerWeek || "3";
  const level = payload.level || "beginner";

  if (mode === "fitness") {
    if (goal === "fatloss") return "Fat Loss Fitness Circuit";
    if (goal === "fitness" && level === "beginner") return "Full Body Fitness Beginner";
    if (Number(daysPerWeek) >= 4) return "Home Fitness";
    return "Home Fitness";
  }

  if (goal === "fatloss") return "Fat Loss Circuit";
  if (goal === "strength") return "Science Based Upper Lower";
  if (goal === "recomp") return "Science Based Upper Lower";
  if (goal === "fitness") return "Science Based Upper Lower";
  if (Number(daysPerWeek) <= 3) return "Full Body";
  return "Science Based Upper Lower";
}

function createBirthDateFromAge(ageValue) {
  const ageNumber = Number(ageValue || 0);

  if (!ageNumber || ageNumber <= 0) {
    return "";
  }

  const today = new Date();
  const year = today.getFullYear() - ageNumber;
  return year + "-01-01";
}

function addDaysToIso(startDate, numberOfDays) {
  const date = startDate ? new Date(startDate) : new Date();
  const safeDays = Number(numberOfDays || 0);

  if (safeDays > 0) {
    date.setDate(date.getDate() + safeDays);
  }

  return date.toISOString();
}

function buildSubscriptionForTrainee(payload, gym, coach) {
  const isPartner = !!payload.isFromPartnerGym;
  const monthsCount = Number(payload.monthsCount || 0);
  const startedAt = new Date().toISOString();

  if (!isPartner) {
    return {
      type: "trial",
      label: "Free Trial",
      isTrial: true,
      isActive: true,
      startedAt: startedAt,
      endsAt: addDaysToIso(startedAt, 45),
      monthsCount: 0,
      hasCoach: false,
      gymName: "No Partner Gym",
      coachName: "بدون كوتش"
    };
  }

  const packageLabel = coach ? "Partner With Coach" : "Partner Without Coach";

  return {
    type: "partner",
    label: packageLabel,
    isTrial: false,
    isActive: true,
    startedAt: startedAt,
    endsAt: addDaysToIso(startedAt, monthsCount * 30),
    monthsCount: monthsCount,
    hasCoach: !!coach,
    gymName: gym ? gym.name : "Partner Gym",
    coachName: coach ? coach.name : "بدون كوتش"
  };
}

function buildSmartHeadline(payload, subscription, currentPlanLabel) {
  const modeText = payload.preferredMode === "fitness" ? "Fitness Track" : "Gym Track";

  if (subscription.isTrial) {
    return "أنت على " + modeText + " في فترة مجانية، وخطتك الحالية: " + currentPlanLabel + ".";
  }

  if (subscription.hasCoach) {
    return "أنت مشترك مع جيم شريك وكوتش، وخطتك الحالية: " + currentPlanLabel + ".";
  }

  return "أنت مشترك مع جيم شريك بدون كوتش، وخطتك الحالية: " + currentPlanLabel + ".";
}

function buildSmartHomeSummaryNote(payload, subscription, currentPlanLabel) {
  if (subscription.isTrial && payload.preferredMode === "fitness") {
    return "ابدأ بخطة " + currentPlanLabel + " وسجل تقدمك باستمرار، ومع الوقت هنقدر نطور المستوى حسب أدائك.";
  }

  if (subscription.isTrial && payload.preferredMode === "gym") {
    return "أنت حاليًا على تجربة مجانية داخل مسار الجيم، والخطة الحالية " + currentPlanLabel + " مناسبة جدًا كبداية.";
  }

  if (subscription.hasCoach) {
    return "متابع مع كوتش داخل الجيم الشريك، ويفضل تراجع ملاحظاته بعد كل تمرين وتلتزم بالخطة الحالية.";
  }

  return "أنت داخل جيم شريك بدون كوتش، فالتطبيق هيعتمد على اختياراتك الحالية والخطة الحالية " + currentPlanLabel + ".";
}

function buildTraineeRecordFromPayload(payload) {
  const db = getSafeDB();
  const firstName = normalizeText(payload.firstName);
  const lastName = normalizeText(payload.lastName);
  const fullName = (firstName + " " + lastName).trim();
  const slug = makeUniqueSlug(fullName, db.trainees);
  const gym = payload.gymId ? getGymById(payload.gymId) : null;
  const coach = payload.coachSlug ? getCoachBySlug(payload.coachSlug) : null;

  const workoutPlan = buildFallbackWorkoutPlanByMode(
    payload.preferredMode,
    payload.goal,
    payload.daysPerWeek,
    payload.level
  );

  const workoutTracker = buildFallbackWorkoutTracker(workoutPlan);
  const progress = buildFallbackProgress(payload.weight);

  const currentPlanLabel =
    workoutPlan?.title ||
    buildTraineePlanLabel(payload) ||
    "No Plan";

  const subscription = buildSubscriptionForTrainee(payload, gym, coach);
  const isGymMember = !!gym;
  const hasCoach = !!coach;
  const accountStatus = "active";
  const headline = buildSmartHeadline(payload, subscription, currentPlanLabel);
  const homeSummaryNote = buildSmartHomeSummaryNote(payload, subscription, currentPlanLabel);

  return {
    slug: slug,
    fullName: fullName,
    firstName: firstName,
    lastName: lastName,
    name: fullName,

    email: normalizeEmail(payload.email),
    phone: normalizePhone(payload.phone),
    password: normalizeText(payload.password),

    age: Number(payload.age || 0),
    birthDate: createBirthDateFromAge(payload.age),
    height: Number(payload.height || 0),
    weight: Number(payload.weight || 0),
    currentWeightDisplay: Number(payload.weight || 0),

    goal: payload.goal || "fitness",
    goalText: getArabicGoalTextSafe(payload.goal || "fitness"),
    level: payload.level || "beginner",
    daysPerWeek: Number(payload.daysPerWeek || 3),

    preferredMode: payload.preferredMode || "gym",
    isFromPartnerGym: !!payload.isFromPartnerGym,
    isGymMember: isGymMember,
    hasCoach: hasCoach,

    gymId: gym ? gym.id : null,
    gymName: gym ? gym.name : "No Partner Gym",
    gymAccessCodeUsed: payload.isFromPartnerGym ? normalizeText(payload.gymAccessCode) : "",
    gymUserId: "MEM-" + slug.toUpperCase().replace(/-/g, "_"),

    coachSlug: coach ? coach.slug : null,
    coachName: coach ? coach.name : "بدون كوتش",

    workoutType: workoutPlan?.title || currentPlanLabel,
    currentPlan: workoutPlan?.title || currentPlanLabel,
    currentPlanId: slugifyFallback(workoutPlan?.title || currentPlanLabel),

    coachNote: "",
    extraCoachNote: "",
    homeSummaryNote: homeSummaryNote,
    headline: headline,

    dietEnabled: false,
    dietPlan: null,
    dietTracker: null,

    progressStarted: false,
    breakWeightEnabled: true,

    workoutPlan: workoutPlan,
    workoutTracker: workoutTracker,
    progress: progress,
    exerciseHistory: {},

    subscription: subscription,
    partnerFlow: payload.isFromPartnerGym ? "partner" : "free",
    subscriptionMonths: payload.isFromPartnerGym ? Number(payload.monthsCount || 0) : 0,

    status: "نشط",
    accountStatus: accountStatus,
    createdAt: new Date().toISOString()
  };
}

function updateCoachTraineesCount(coachSlug) {
  if (!coachSlug) return;

  const db = getSafeDB();
  const coach = db.coaches?.[coachSlug];
  if (!coach) return;

  coach.traineesCount = getCoachTrainees(coachSlug).length;
  ensureSaveDB(db);
}

function registerOwner(data) {
  const db = getSafeDB();

  const name = normalizeText(data?.name);
  const email = normalizeEmail(data?.email);
  const password = normalizeText(data?.password);
  const gymId = normalizeText(data?.gymId);

  if (!name || !email || !password || !gymId) {
    return {
      ok: false,
      message: "من فضلك أكمل جميع البيانات."
    };
  }

  const gym = getGymById(gymId);
  if (!gym) {
    return {
      ok: false,
      message: "الجيم غير موجود."
    };
  }

  if (emailExistsInCollection(db.owners, email)) {
    return {
      ok: false,
      message: "البريد الإلكتروني مستخدم بالفعل."
    };
  }

  if (Object.values(db.owners || {}).some(function (owner) {
    return owner.gymId === gymId;
  })) {
    return {
      ok: false,
      message: "هذا الجيم له مالك بالفعل."
    };
  }

  const slug = makeUniqueSlug(name, db.owners);
  const ownerId = makeNextOwnerId();

  const ownerRecord = {
    slug: slug,
    id: ownerId,
    name: name,
    gymId: gym.id,
    gymName: gym.name,
    email: email,
    password: password,
    createdAt: new Date().toISOString()
  };

  db.owners[slug] = ownerRecord;

  if (db.gyms[gym.id]) {
    db.gyms[gym.id].ownerSlug = slug;
  }

  ensureSaveDB(db);

  return {
    ok: true,
    owner: ownerRecord,
    message: "تم إنشاء حساب المالك بنجاح."
  };
}

function registerCoach(data) {
  const db = getSafeDB();

  const name = normalizeText(data?.name);
  const email = normalizeEmail(data?.email);
  const phone = normalizePhone(data?.phone);
  const password = normalizeText(data?.password);
  const gymId = normalizeText(data?.gymId);
  const isVolunteer = !!data?.isVolunteer;

  if (!name || !email || !phone || !password) {
    return {
      ok: false,
      message: "من فضلك أكمل جميع البيانات."
    };
  }

  if (emailExistsInCollection(db.coaches, email)) {
    return {
      ok: false,
      message: "البريد الإلكتروني مستخدم بالفعل."
    };
  }

  if (phoneExistsInCollection(db.coaches, phone)) {
    return {
      ok: false,
      message: "رقم الموبايل مستخدم بالفعل."
    };
  }

  if (!isVolunteer && !gymId) {
    return {
      ok: false,
      message: "يجب اختيار الجيم للكوتش غير المتطوع."
    };
  }

  let gym = null;
  if (!isVolunteer) {
    gym = getGymById(gymId);

    if (!gym) {
      return {
        ok: false,
        message: "الجيم غير موجود."
      };
    }
  }

  const slug = makeUniqueSlug(name, db.coaches);
  const coachId = makeNextCoachId();

  if (idExistsInCollection(db.coaches, coachId)) {
    return {
      ok: false,
      message: "تعذر إنشاء Coach ID فريد. حاول مرة أخرى."
    };
  }

  const coachRecord = {
    slug: slug,
    id: coachId,
    name: name,
    fullName: name,
    email: email,
    phone: phone,
    password: password,
    age: data?.age ? Number(data.age) : 0,
    rating: data?.rating || "5.0",
    gymId: gym ? gym.id : null,
    gymName: gym ? gym.name : "Volunteer",
    isVolunteer: isVolunteer,
    traineesCount: 0,
    todayReviews: 0,
    activePlansCount: 0,
    status: "نشط",
    createdAt: new Date().toISOString()
  };

  db.coaches[slug] = coachRecord;
  ensureSaveDB(db);

  return {
    ok: true,
    coach: coachRecord,
    message: "تم إنشاء حساب الكوتش بنجاح."
  };
}

function registerSmartTrainee(payload) {
  const db = getSafeDB();

  const firstName = normalizeText(payload?.firstName);
  const lastName = normalizeText(payload?.lastName);
  const email = normalizeEmail(payload?.email);
  const phone = normalizePhone(payload?.phone);
  const password = normalizeText(payload?.password);
  const age = Number(payload?.age || 0);
  const height = Number(payload?.height || 0);
  const weight = Number(payload?.weight || 0);
  const goal = payload?.goal || "fitness";
  const level = payload?.level || "beginner";
  const daysPerWeek = Number(payload?.daysPerWeek || 0);
  const preferredMode = payload?.preferredMode || "gym";
  const isFromPartnerGym = !!payload?.isFromPartnerGym;
  const gymId = normalizeText(payload?.gymId);
  const gymAccessCode = normalizeText(payload?.gymAccessCode);
  const coachChoice = normalizeText(payload?.coachChoice);
  const coachSlug = normalizeText(payload?.coachSlug);
  const monthsCount = Number(payload?.monthsCount || 0);

  if (!firstName || !lastName || !email || !phone || !password) {
    return {
      ok: false,
      message: "من فضلك أكمل البيانات الأساسية."
    };
  }

  if (emailExistsInCollection(db.trainees, email)) {
    return {
      ok: false,
      message: "البريد الإلكتروني مستخدم بالفعل."
    };
  }

  if (phoneExistsInCollection(db.trainees, phone)) {
    return {
      ok: false,
      message: "رقم الموبايل مستخدم بالفعل."
    };
  }

  if (!age || age <= 0) {
    return {
      ok: false,
      message: "السن غير صحيح."
    };
  }

  if (!height || height <= 0) {
    return {
      ok: false,
      message: "الطول غير صحيح."
    };
  }

  if (!weight || weight <= 0) {
    return {
      ok: false,
      message: "الوزن غير صحيح."
    };
  }

  if (!daysPerWeek || daysPerWeek <= 0) {
    return {
      ok: false,
      message: "عدد أيام التمرين غير صحيح."
    };
  }

  if (isFromPartnerGym) {
    if (!gymId) {
      return {
        ok: false,
        message: "اختر الجيم أولًا."
      };
    }

    const accessCheck = verifyGymAccessCode(gymId, gymAccessCode);
    if (!accessCheck.ok) {
      return {
        ok: false,
        message: accessCheck.message
      };
    }

    if (!coachChoice) {
      return {
        ok: false,
        message: "اختر الكوتش أو بدون كوتش."
      };
    }

    if (!monthsCount || monthsCount <= 0) {
      return {
        ok: false,
        message: "اختر مدة الاشتراك."
      };
    }

    if (coachChoice !== "no-coach") {
      const coach = getCoachBySlug(coachSlug);

      if (!coach) {
        return {
          ok: false,
          message: "الكوتش المختار غير موجود."
        };
      }

      if (coach.gymId !== gymId) {
        return {
          ok: false,
          message: "الكوتش المختار لا ينتمي إلى هذا الجيم."
        };
      }
    }
  }

  const traineeRecord = buildTraineeRecordFromPayload({
    firstName: firstName,
    lastName: lastName,
    email: email,
    phone: phone,
    password: password,
    age: age,
    height: height,
    weight: weight,
    goal: goal,
    level: level,
    daysPerWeek: daysPerWeek,
    preferredMode: preferredMode,
    isFromPartnerGym: isFromPartnerGym,
    gymId: isFromPartnerGym ? gymId : null,
    gymAccessCode: isFromPartnerGym ? gymAccessCode : "",
    coachChoice: isFromPartnerGym ? coachChoice : null,
    coachSlug: isFromPartnerGym && coachChoice !== "no-coach" ? coachSlug : null,
    monthsCount: isFromPartnerGym ? monthsCount : 0
  });

  db.trainees[traineeRecord.slug] = traineeRecord;
  ensureSaveDB(db);

  if (traineeRecord.coachSlug) {
    updateCoachTraineesCount(traineeRecord.coachSlug);
  }

  return {
    ok: true,
    trainee: traineeRecord,
    message: "تم إنشاء حساب المتدرب بنجاح."
  };
}

function findUserByEmailAndPassword(role, email, password) {
  const db = getSafeDB();
  const normalizedEmail = normalizeEmail(email);
  const normalizedPassword = normalizeText(password);

  let collection = {};
  if (role === "owner") collection = db.owners || {};
  if (role === "coach") collection = db.coaches || {};
  if (role === "trainee") collection = db.trainees || {};

  return (
    Object.values(collection).find(function (item) {
      return (
        normalizeEmail(item.email) === normalizedEmail &&
        normalizeText(item.password) === normalizedPassword
      );
    }) || null
  );
}

function findUserByIdOrEmailAndPassword(role, identifier, password) {
  const db = getSafeDB();
  const normalizedIdentifier = normalizeText(identifier).toLowerCase();
  const normalizedPassword = normalizeText(password);

  let collection = {};
  if (role === "owner") collection = db.owners || {};
  if (role === "coach") collection = db.coaches || {};
  if (role === "trainee") collection = db.trainees || {};

  return (
    Object.values(collection).find(function (item) {
      const itemEmail = normalizeEmail(item.email);
      const itemId = normalizeText(item.id).toLowerCase();
      const itemPassword = normalizeText(item.password);

      return (
        (itemEmail === normalizedIdentifier || itemId === normalizedIdentifier) &&
        itemPassword === normalizedPassword
      );
    }) || null
  );
}

function loginOwner(identifier, password) {
  const owner = findUserByIdOrEmailAndPassword("owner", identifier, password);
  if (!owner) {
    return {
      ok: false,
      message: "بيانات دخول المالك غير صحيحة."
    };
  }

  setCurrentUser({
    role: "owner",
    slug: owner.slug,
    name: owner.name,
    gymId: owner.gymId,
    gymName: owner.gymName
  });

  return {
    ok: true,
    owner: owner
  };
}

function loginCoach(identifier, password) {
  const coach = findUserByIdOrEmailAndPassword("coach", identifier, password);
  if (!coach) {
    return {
      ok: false,
      message: "بيانات دخول الكوتش غير صحيحة."
    };
  }

  setCurrentUser({
    role: "coach",
    slug: coach.slug,
    name: coach.name,
    gymId: coach.gymId,
    gymName: coach.gymName
  });

  return {
    ok: true,
    coach: coach
  };
}

function loginTrainee(email, password) {
  const trainee = findUserByEmailAndPassword("trainee", email, password);
  if (!trainee) {
    return {
      ok: false,
      message: "بيانات دخول المتدرب غير صحيحة."
    };
  }

  setCurrentUser({
    role: "trainee",
    slug: trainee.slug,
    name: trainee.fullName,
    gymId: trainee.gymId || null,
    gymName: trainee.gymName || "No Partner Gym"
  });

  return {
    ok: true,
    trainee: trainee
  };
}

/* =========================================================
   COMPATIBILITY HELPERS
========================================================= */

function authenticateOwner(identifier, password) {
  const result = loginOwner(identifier, password);
  return result.ok ? result.owner : null;
}

function authenticateCoach(identifier, password) {
  const result = loginCoach(identifier, password);
  return result.ok ? result.coach : null;
}

function authenticateTrainee(email, password) {
  const result = loginTrainee(email, password);
  return result.ok ? result.trainee : null;
}

function getCurrentWorkoutDay(trainee) {
  if (!trainee || !trainee.workoutPlan || !Array.isArray(trainee.workoutPlan.days)) {
    return null;
  }

  const trackerIndex = Number(trainee.workoutTracker?.currentDayIndex || 0);
  return trainee.workoutPlan.days[trackerIndex] || trainee.workoutPlan.days[0] || null;
}

function getCurrentWorkoutDayIndex(trainee) {
  return Number(trainee?.workoutTracker?.currentDayIndex || 0);
}

function getCurrentDietDay(trainee) {
  if (!trainee || !trainee.dietPlan || !Array.isArray(trainee.dietPlan.days)) {
    return null;
  }

  const trackerIndex = Number(trainee.dietTracker?.currentDayIndex || 0);
  return trainee.dietPlan.days[trackerIndex] || trainee.dietPlan.days[0] || null;
}

function getCurrentDietDayIndex(trainee) {
  return Number(trainee?.dietTracker?.currentDayIndex || 0);
}

function getWorkoutDayState(trainee, dayId) {
  if (!trainee?.workoutTracker?.dayStates) return null;
  return trainee.workoutTracker.dayStates[dayId] || null;
}

function ensureWorkoutDayState(trainee, dayId) {
  if (!trainee.workoutTracker) {
    trainee.workoutTracker = getDefaultWorkoutTracker(trainee.workoutPlan);
  }

  if (!trainee.workoutTracker.dayStates || typeof trainee.workoutTracker.dayStates !== "object") {
    trainee.workoutTracker.dayStates = {};
  }

  if (!trainee.workoutTracker.dayStates[dayId]) {
    trainee.workoutTracker.dayStates[dayId] = {
      exercises: {},
      breakWeightUsedInDay: false,
      breakWeightExerciseId: null
    };
  }

  return trainee.workoutTracker.dayStates[dayId];
}

function getExerciseState(trainee, dayId, exerciseId) {
  const dayState = ensureWorkoutDayState(trainee, dayId);

  if (!dayState.exercises[exerciseId]) {
    dayState.exercises[exerciseId] = {
      warmupCompleted: [],
      currentWarmupIndex: 0,
      currentWorkingSetIndex: 0,
      completedWorkingSets: [],
      logs: [],
      breakWeightUsed: false,
      breakWeightAccepted: false,
      breakWeightSuggested: null,
      lastRestSeconds: 0,
      extraRestClicks: 0,
      activeTimerEndsAt: null,
      activeTimerDuration: 0,
      currentPhase: "warmup",
      finished: false,
      lastPerformedWeight: 0,
      lastPerformedReps: 0,
      coachSummary: ""
    };
  }

  return dayState.exercises[exerciseId];
}

function getTodayWorkoutSummary(trainee) {
  const currentDay = getCurrentWorkoutDay(trainee);

  if (!currentDay) {
    return {
      title: "لا توجد خطة تمرين",
      subtitle: "--",
      exercisesCount: 0,
      estimatedDuration: "--"
    };
  }

  return {
    title: currentDay.title || "Workout Day",
    subtitle: currentDay.subtitle || "--",
    exercisesCount: Array.isArray(currentDay.exercises) ? currentDay.exercises.length : 0,
    estimatedDuration: currentDay.estimatedDuration || "--"
  };
}

function getTodayDietSummary(trainee) {
  const currentDay = getCurrentDietDay(trainee);

  if (!currentDay) {
    return {
      title: "لا توجد خطة دايت",
      type: "--",
      mealsCount: 0,
      coachNote: "لا يوجد نظام غذائي مفعل حاليًا."
    };
  }

  return {
    title: currentDay.title || "Diet Day",
    type: currentDay.type || "regular",
    mealsCount: Array.isArray(currentDay.meals) ? currentDay.meals.length : 0,
    coachNote: currentDay.coachNote || ""
  };
}

function saveTraineeRecord(updatedTrainee) {
  const db = getSafeDB();
  db.trainees[updatedTrainee.slug] = updatedTrainee;
  ensureSaveDB(db);
  return updatedTrainee;
}

function saveCoachRecord(updatedCoach) {
  const db = getSafeDB();
  db.coaches[updatedCoach.slug] = updatedCoach;
  ensureSaveDB(db);
  return updatedCoach;
}

function saveOwnerRecord(updatedOwner) {
  const db = getSafeDB();
  db.owners[updatedOwner.slug] = updatedOwner;
  ensureSaveDB(db);
  return updatedOwner;
}

function refreshCurrentUserFromDB() {
  const currentUser = getCurrentUser();
  if (!currentUser) return null;

  if (currentUser.role === "owner") {
    const owner = getOwnerBySlug(currentUser.slug);
    if (!owner) {
      clearCurrentUser();
      return null;
    }

    setCurrentUser({
      role: "owner",
      slug: owner.slug,
      name: owner.name,
      gymId: owner.gymId,
      gymName: owner.gymName
    });
    return owner;
  }

  if (currentUser.role === "coach") {
    const coach = getCoachBySlug(currentUser.slug);
    if (!coach) {
      clearCurrentUser();
      return null;
    }

    setCurrentUser({
      role: "coach",
      slug: coach.slug,
      name: coach.name,
      gymId: coach.gymId,
      gymName: coach.gymName
    });
    return coach;
  }

  if (currentUser.role === "trainee") {
    const trainee = getTraineeBySlug(currentUser.slug);
    if (!trainee) {
      clearCurrentUser();
      return null;
    }

    setCurrentUser({
      role: "trainee",
      slug: trainee.slug,
      name: trainee.fullName,
      gymId: trainee.gymId || null,
      gymName: trainee.gymName || "No Partner Gym"
    });
    return trainee;
  }

  clearCurrentUser();
  return null;
}
/* ===== GymBro Discount Codes Patch =====
   25 discount codes
   each gives 80% off
   works on trainee / coach / owner registration
*/

(function () {
  const GYMBRO_DISCOUNT_PERCENT = 80;
  const GYMBRO_DISCOUNT_CODES = Array.from({ length: 25 }, function (_, index) {
    return {
      code: `GYMBRO80-${String(index + 1).padStart(2, "0")}`,
      percent: GYMBRO_DISCOUNT_PERCENT,
      used: false,
      usedAt: null,
      usedByRole: null,
      usedBySlug: null
    };
  });

  function getDiscountsDB() {
    const db = getSafeDB();

    if (!db.discountCodes || typeof db.discountCodes !== "object") {
      db.discountCodes = {};
    }

    GYMBRO_DISCOUNT_CODES.forEach(function (item) {
      if (!db.discountCodes[item.code]) {
        db.discountCodes[item.code] = JSON.parse(JSON.stringify(item));
      }
    });

    ensureSaveDB(db);
    return db;
  }

  function normalizeDiscountCode(code) {
    return String(code || "").trim().toUpperCase();
  }

  function getDiscountCodeRecord(code) {
    const db = getDiscountsDB();
    const normalized = normalizeDiscountCode(code);
    if (!normalized) return null;
    return db.discountCodes?.[normalized] || null;
  }

  function validateDiscountCodeForRegistration(code) {
    const normalized = normalizeDiscountCode(code);

    if (!normalized) {
      return {
        ok: true,
        hasDiscount: false,
        percent: 0,
        code: ""
      };
    }

    const record = getDiscountCodeRecord(normalized);

    if (!record) {
      return {
        ok: false,
        message: "كود الخصم غير صحيح."
      };
    }

    if (record.used) {
      return {
        ok: false,
        message: "كود الخصم تم استخدامه بالفعل."
      };
    }

    return {
      ok: true,
      hasDiscount: true,
      percent: Number(record.percent || 0),
      code: normalized
    };
  }

  function consumeDiscountCodeForRegistration(code, role, slug) {
    const normalized = normalizeDiscountCode(code);
    if (!normalized) return;

    const db = getDiscountsDB();
    const record = db.discountCodes?.[normalized];
    if (!record) return;

    record.used = true;
    record.usedAt = new Date().toISOString();
    record.usedByRole = role || null;
    record.usedBySlug = slug || null;

    ensureSaveDB(db);
  }

  function applyDiscountToSubscriptionIfExists(userRecord, discountInfo) {
    if (!userRecord || !discountInfo?.hasDiscount) return;

    userRecord.registrationDiscount = {
      code: discountInfo.code,
      percent: discountInfo.percent,
      appliedAt: new Date().toISOString()
    };

    if (!userRecord.subscription || typeof userRecord.subscription !== "object") {
      return;
    }

    const sub = userRecord.subscription;

    const originalMonthly = Number(sub.monthlyPrice || 0);
    const originalTotal = Number(sub.totalPrice || 0);

    sub.originalMonthlyPrice = originalMonthly;
    sub.originalTotalPrice = originalTotal;

    if (originalMonthly > 0) {
      sub.monthlyPrice = Number((originalMonthly * (1 - discountInfo.percent / 100)).toFixed(2));
    }

    if (originalTotal > 0) {
      sub.totalPrice = Number((originalTotal * (1 - discountInfo.percent / 100)).toFixed(2));
    }

    if (sub.totalPrice > 0) {
      sub.price = `${sub.totalPrice} EGP بعد الخصم ${discountInfo.percent}%`;
    }
  }

  window.getAvailableDiscountCodes = function () {
    const db = getDiscountsDB();
    return Object.values(db.discountCodes || {});
  };

  const oldRegisterCoach =
    typeof registerCoach === "function" ? registerCoach : null;

  if (oldRegisterCoach) {
    registerCoach = function (payload) {
      const discountCheck = validateDiscountCodeForRegistration(payload?.discountCode || "");
      if (!discountCheck.ok) return discountCheck;

      const result = oldRegisterCoach(payload);
      if (!result?.ok || !result.coach) return result;

      const db = getSafeDB();
      const coach = db.coaches?.[result.coach.slug];
      if (coach) {
        coach.registrationDiscount = discountCheck.hasDiscount
          ? {
              code: discountCheck.code,
              percent: discountCheck.percent,
              appliedAt: new Date().toISOString()
            }
          : null;

        ensureSaveDB(db);

        if (discountCheck.hasDiscount) {
          consumeDiscountCodeForRegistration(discountCheck.code, "coach", coach.slug);
        }
      }

      return result;
    };
  }

  const oldRegisterOwner =
    typeof registerOwner === "function" ? registerOwner : null;

  if (oldRegisterOwner) {
    registerOwner = function (payload) {
      const discountCheck = validateDiscountCodeForRegistration(payload?.discountCode || "");
      if (!discountCheck.ok) return discountCheck;

      const result = oldRegisterOwner(payload);
      if (!result?.ok || !result.owner) return result;

      const db = getSafeDB();
      const owner = db.owners?.[result.owner.slug];
      if (owner) {
        owner.registrationDiscount = discountCheck.hasDiscount
          ? {
              code: discountCheck.code,
              percent: discountCheck.percent,
              appliedAt: new Date().toISOString()
            }
          : null;

        ensureSaveDB(db);

        if (discountCheck.hasDiscount) {
          consumeDiscountCodeForRegistration(discountCheck.code, "owner", owner.slug);
        }
      }

      return result;
    };
  }

  const oldRegisterSmartTrainee =
    typeof registerSmartTrainee === "function" ? registerSmartTrainee : null;

  if (oldRegisterSmartTrainee) {
    registerSmartTrainee = function (payload) {
      const discountCheck = validateDiscountCodeForRegistration(payload?.discountCode || "");
      if (!discountCheck.ok) return discountCheck;

      const result = oldRegisterSmartTrainee(payload);
      if (!result?.ok || !result.trainee) return result;

      const db = getSafeDB();
      const trainee = db.trainees?.[result.trainee.slug];
      if (trainee) {
        applyDiscountToSubscriptionIfExists(trainee, discountCheck);
        ensureSaveDB(db);

        if (discountCheck.hasDiscount) {
          consumeDiscountCodeForRegistration(discountCheck.code, "trainee", trainee.slug);
        }
      }

      return result;
    };
  }
})();
/* ===== GymBro Owner Discount Codes ===== */

(function () {
  const OWNER_MONTHLY_LIMIT = 5;

  function normalizeOwnerDiscountCode(code) {
    return String(code || "").trim().toUpperCase();
  }

  function getOwnerDiscountMonthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  function cleanOwnerDiscountGymName(name) {
    return String(name || "")
      .toUpperCase()
      .replace(/\s+/g, "")
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 12);
  }

  function getOwnerDiscountsDB() {
    const db = getSafeDB();

    if (!db.ownerDiscountCodes || typeof db.ownerDiscountCodes !== "object") {
      db.ownerDiscountCodes = {};
    }

    return db;
  }

  function getAllDiscountCodesSet(db) {
    const globalCodes = Object.keys(db.discountCodes || {});
    const ownerCodes = Object.values(db.ownerDiscountCodes || {})
      .flat()
      .map(function (item) {
        return normalizeOwnerDiscountCode(item.code);
      });

    return new Set(globalCodes.concat(ownerCodes));
  }

  function generateOwnerDiscountCodeText(gymName, existingSet) {
    let code = "";

    do {
      const digits = Math.floor(10000 + Math.random() * 90000);
      code = `GYMBRO${digits}${cleanOwnerDiscountGymName(gymName)}`;
    } while (existingSet.has(code));

    return code;
  }

  function findOwnerDiscountCodeRecord(rawCode) {
    const db = getOwnerDiscountsDB();
    const code = normalizeOwnerDiscountCode(rawCode);

    const allOwnerCodes = Object.values(db.ownerDiscountCodes || {}).flat();
    return allOwnerCodes.find(function (item) {
      return normalizeOwnerDiscountCode(item.code) === code;
    }) || null;
  }

  window.getOwnerDiscountCodes = function (ownerSlug) {
    const db = getOwnerDiscountsDB();
    return Array.isArray(db.ownerDiscountCodes?.[ownerSlug])
      ? db.ownerDiscountCodes[ownerSlug]
      : [];
  };

  window.getOwnerMonthlyStats = function (ownerSlug) {
    const monthKey = getOwnerDiscountMonthKey();
    const codes = window.getOwnerDiscountCodes(ownerSlug);

    const thisMonthCodes = codes.filter(function (item) {
      return item.monthKey === monthKey;
    });

    const usedCount = thisMonthCodes.filter(function (item) {
      return !!item.isUsed;
    }).length;

    return {
      total: thisMonthCodes.length,
      used: usedCount,
      remaining: Math.max(0, OWNER_MONTHLY_LIMIT - thisMonthCodes.length),
      monthKey: monthKey
    };
  };

  window.generateOwnerDiscountCode = function (ownerSlug, discountPercent) {
    const db = getOwnerDiscountsDB();
    const owner = typeof getOwnerBySlug === "function" ? getOwnerBySlug(ownerSlug) : null;

    if (!owner) {
      return {
        ok: false,
        message: "المالك غير موجود."
      };
    }

    const gym = typeof getOwnerGym === "function" ? getOwnerGym(ownerSlug) : null;
    const gymName = gym?.name || owner.gymName || "GYM";
    const percent = Number(discountPercent || 0);

    if (!percent || percent <= 0 || percent > 100) {
      return {
        ok: false,
        message: "اكتب نسبة خصم صحيحة من 1 إلى 100."
      };
    }

    if (!db.ownerDiscountCodes[ownerSlug]) {
      db.ownerDiscountCodes[ownerSlug] = [];
    }

    const monthKey = getOwnerDiscountMonthKey();
    const thisMonthCount = db.ownerDiscountCodes[ownerSlug].filter(function (item) {
      return item.monthKey === monthKey;
    }).length;

    if (thisMonthCount >= OWNER_MONTHLY_LIMIT) {
      return {
        ok: false,
        message: "لقد استهلكت 5 أكواد هذا الشهر. لو عايز أكتر كلم الإدارة."
      };
    }

    const existingSet = getAllDiscountCodesSet(db);
    const newCodeText = generateOwnerDiscountCodeText(gymName, existingSet);

    const newCode = {
      code: newCodeText,
      gymName: gymName,
      ownerSlug: ownerSlug,
      discountPercent: percent,
      monthKey: monthKey,
      isUsed: false,
      usedByTraineeSlug: "",
      usedByTraineeName: "",
      usedAt: null,
      createdAt: new Date().toISOString()
    };

    db.ownerDiscountCodes[ownerSlug].push(newCode);
    ensureSaveDB(db);

    return {
      ok: true,
      code: newCode
    };
  };

  function validateOwnerDiscountForTrainee(code) {
    const record = findOwnerDiscountCodeRecord(code);

    if (!record) {
      return null;
    }

    if (record.isUsed) {
      return {
        ok: false,
        message: "تم استخدام كود المالك بالفعل."
      };
    }

    return {
      ok: true,
      record: record
    };
  }

  function consumeOwnerDiscountCode(record, trainee) {
    record.isUsed = true;
    record.usedByTraineeSlug = trainee.slug || "";
    record.usedByTraineeName = trainee.fullName || trainee.name || "";
    record.usedAt = new Date().toISOString();
  }

  const previousRegisterSmartTrainee =
    typeof registerSmartTrainee === "function" ? registerSmartTrainee : null;

  if (previousRegisterSmartTrainee) {
    registerSmartTrainee = function (payload) {
      const rawCode = normalizeOwnerDiscountCode(payload?.discountCode || "");
      const ownerDiscountCheck = rawCode
        ? validateOwnerDiscountForTrainee(rawCode)
        : null;

      if (ownerDiscountCheck && !ownerDiscountCheck.ok) {
        return ownerDiscountCheck;
      }

      const usingOwnerDiscount = !!(ownerDiscountCheck && ownerDiscountCheck.ok);
      const safePayload = usingOwnerDiscount
        ? Object.assign({}, payload, { discountCode: "" })
        : payload;

      const result = previousRegisterSmartTrainee(safePayload);
      if (!result?.ok || !result.trainee || !usingOwnerDiscount) {
        return result;
      }

      const db = getOwnerDiscountsDB();
      const trainee = db.trainees?.[result.trainee.slug];

      if (trainee) {
        trainee.registrationDiscount = {
          code: ownerDiscountCheck.record.code,
          percent: ownerDiscountCheck.record.discountPercent,
          appliedAt: new Date().toISOString(),
          source: "owner"
        };

        if (trainee.subscription && typeof trainee.subscription === "object") {
          const sub = trainee.subscription;
          const originalMonthly = Number(sub.monthlyPrice || 0);
          const originalTotal = Number(sub.totalPrice || 0);

          sub.originalMonthlyPrice = originalMonthly;
          sub.originalTotalPrice = originalTotal;

          if (originalMonthly > 0) {
            sub.monthlyPrice = Number(
              (originalMonthly * (1 - ownerDiscountCheck.record.discountPercent / 100)).toFixed(2)
            );
          }

          if (originalTotal > 0) {
            sub.totalPrice = Number(
              (originalTotal * (1 - ownerDiscountCheck.record.discountPercent / 100)).toFixed(2)
            );
          }

          if (sub.totalPrice > 0) {
            sub.price = `${sub.totalPrice} EGP بعد الخصم ${ownerDiscountCheck.record.discountPercent}%`;
          }
        }

        consumeOwnerDiscountCode(ownerDiscountCheck.record, trainee);
        ensureSaveDB(db);
      }

      return result;
    };
  }
})();