const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getCoachProfileForUser } = require('../utils/access');

// Types shown on coach-calendar.html (dot colors + labels live in the page).
const TASK_TYPES = ['workout', 'diet', 'reminder', 'call', 'checkin', 'custom'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// The calendar compares `date` with string equality and renders `scheduledAt`
// with new Date(...). toLocaleTimeString, so keep the plain day string and
// derive the ISO-ish local timestamp on read (never store a UTC instant —
// the timezone shift used to push tasks onto the wrong day).
const serializeTask = (task) => ({
  id: task.id,
  traineeId: task.traineeId,
  coachId: task.coachId,
  type: task.type,
  title: task.title,
  date: task.date,
  time: task.time || null,
  notes: task.notes || null,
  status: task.status,
  scheduledAt: task.time ? `${task.date}T${task.time}:00` : null,
  createdAt: task.createdAt,
});

async function requireCoachProfile(req) {
  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }
  return coachProfile;
}

/**
 * GET /coach/tasks?year=YYYY&month=M
 * The coach's own calendar tasks for the requested month (no month filter =
 * every task). Scoped to the signed-in coach — no cross-coach reads.
 */
const listTasks = asyncHandler(async (req, res) => {
  const coachProfile = await requireCoachProfile(req);

  const where = { coachId: coachProfile.id };
  const year = Number(req.query.year);
  const month = Number(req.query.month);
  if (Number.isInteger(year) && year > 1970 && year < 2200) {
    if (Number.isInteger(month) && month >= 1 && month <= 12) {
      // `date` is a zero-padded YYYY-MM-DD string -> prefix match is exact.
      where.date = { startsWith: `${year}-${String(month).padStart(2, '0')}-` };
    } else {
      where.date = { startsWith: `${year}-` };
    }
  }

  const tasks = await prisma.coachTask.findMany({
    where,
    orderBy: [{ date: 'asc' }, { time: 'asc' }, { createdAt: 'asc' }],
  });

  success(res, tasks.map(serializeTask), 'Tasks loaded');
});

/**
 * POST /coach/tasks
 * body: { traineeId, type, title, date, time?, notes? }
 * The trainee must be actively linked to this coach.
 */
const createTask = asyncHandler(async (req, res) => {
  const coachProfile = await requireCoachProfile(req);

  const { traineeId, type, title, date, time, notes } = req.body || {};

  if (!traineeId || typeof traineeId !== 'string') {
    throw new AppError('الرجاء اختيار المتدرب', 400, 'VALIDATION');
  }
  if (!title || !String(title).trim()) {
    throw new AppError('الرجاء إدخال عنوان المهمة', 400, 'VALIDATION');
  }
  if (!date || !DATE_RE.test(String(date))) {
    throw new AppError('الرجاء اختيار تاريخ صحيح', 400, 'VALIDATION');
  }
  const cleanType = TASK_TYPES.includes(type) ? type : 'custom';
  const cleanTime = time && /^\d{2}:\d{2}$/.test(String(time)) ? String(time) : null;

  const link = await prisma.coachTrainee.findFirst({
    where: { coachId: coachProfile.id, traineeId, status: 'active' },
  });
  if (!link) {
    throw new AppError('هذا المتدرب غير مرتبط بحسابك', 403, 'FORBIDDEN');
  }

  const task = await prisma.coachTask.create({
    data: {
      coachId: coachProfile.id,
      traineeId,
      type: cleanType,
      title: String(title).trim().slice(0, 200),
      date: String(date),
      time: cleanTime,
      notes: notes ? String(notes).trim().slice(0, 1000) : null,
    },
  });

  success(res, serializeTask(task), 'Task created', 201);
});

/**
 * DELETE /coach/tasks/:id
 * Owners of the task only (a coach deleting another coach's task = 404).
 */
const deleteTask = asyncHandler(async (req, res) => {
  const coachProfile = await requireCoachProfile(req);

  const task = await prisma.coachTask.findUnique({ where: { id: req.params.id } });
  if (!task || task.coachId !== coachProfile.id) {
    throw new AppError('المهمة غير موجودة', 404, 'NOT_FOUND');
  }

  await prisma.coachTask.delete({ where: { id: task.id } });
  success(res, { id: task.id }, 'Task deleted');
});

module.exports = { listTasks, createTask, deleteTask };
