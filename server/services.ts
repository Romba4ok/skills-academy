import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { EXAM, EXCELLENT_PERCENT, LESSON_PASS_RATIO, yearOf } from '../shared/config';
import { lessonIdsOf } from '../shared/content/courses';
import type {
  AchievementKey,
  AttemptSummary,
  Certificate,
  ExamAttempt,
  LessonProgress,
  Question,
  QuizResult,
  ReviewItem,
  Role,
  UserState,
} from '../shared/types';
import type { Client, Db } from './db';
import { ApiError } from './errors';
import { EXAM_BANK, lessonQuestions, type BankQuestion } from './questions';

/** Запас на сетевую задержку при сдаче на последней секунде. */
const GRACE_MS = 5000;

export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

// Идентификаторы вариантов непрозрачны: по ним нельзя угадать верный ответ.
const optionId = (db: Db, questionId: string, index: number) =>
  createHmac('sha256', db.secret).update(`${questionId}:${index}`).digest('base64url').slice(0, 10);

const publicQuestion = (db: Db, q: BankQuestion): Question => ({
  id: q.id,
  text: q.text,
  options: shuffle(q.options.map((text, i) => ({ id: optionId(db, q.id, i), text }))),
});

/** Ответы принимаются только объектом «id вопроса → id варианта». */
export function parseAnswers(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ApiError('bad_request');
  const entries = Object.entries(value);
  if (entries.length > 200 || entries.some(([k, v]) => typeof v !== 'string' || k.length > 80 || v.length > 40)) {
    throw new ApiError('bad_request');
  }
  return Object.fromEntries(entries) as Record<string, string>;
}

// ───────────── состояние пользователя ─────────────

interface AttemptRow {
  id: string;
  role: Role;
  questions: Question[];
  answer_key: ReviewItem[];
  answers: Record<string, string>;
  current_index: number;
  started_at: Date;
  deadline_at: Date;
  finished_at: Date | null;
  pass_percent: number;
  correct: number | null;
  total: number;
  passed: boolean | null;
}

const summary = (r: AttemptRow): AttemptSummary => ({
  id: r.id,
  role: r.role,
  startedAt: r.started_at.toISOString(),
  deadlineAt: r.deadline_at.toISOString(),
  finishedAt: r.finished_at?.toISOString() ?? null,
  correct: r.correct,
  total: r.total,
  passed: r.passed,
});

const toAttempt = (r: AttemptRow): ExamAttempt => ({
  ...summary(r),
  questions: r.questions,
  answers: r.answers,
  current: r.current_index,
  serverNow: new Date().toISOString(),
  ...(r.finished_at
    ? { review: r.answer_key.map((k) => ({ ...k, chosenId: r.answers[k.questionId] ?? null })) }
    : {}),
});

async function progressOf(c: Client, role: Role): Promise<Set<string>> {
  const { rows } = await c.query<{ lesson_id: string }>(
    'select lesson_id from lesson_progress where role = $1 and completed_at is not null',
    [role],
  );
  return new Set(rows.map((r) => r.lesson_id));
}

export async function loadState(c: Client, userId: string): Promise<UserState> {
  const user = await c.query('select id, login, full_name, role, is_admin, must_change_password from users where id = $1', [userId]);
  const u = user.rows[0];
  if (!u) throw new ApiError('unauthorized');

  const progress: UserState['progress'] = { competitor: {}, expert: {} };
  const lp = await c.query('select * from lesson_progress');
  for (const r of lp.rows) {
    const item: LessonProgress = {
      completedAt: r.completed_at?.toISOString() ?? null,
      bestCorrect: r.best_correct,
      total: r.total,
      tries: r.tries,
    };
    progress[r.role as Role][r.lesson_id] = item;
  }

  const attempts = await c.query<AttemptRow>('select * from exam_attempts order by started_at desc');
  const certs = await c.query('select * from certificates order by issued_at desc');
  const ach = await c.query('select key, unlocked_at from achievements');

  return {
    user: {
      id: u.id,
      login: u.login,
      fullName: u.full_name,
      role: u.role,
      isAdmin: u.is_admin,
      mustChangePassword: u.must_change_password,
    },
    competency: null,
    phone: null,
    expertOf: [],
    progress,
    attempts: attempts.rows.map(summary),
    certificates: certs.rows.map(
      (r): Certificate => ({
        number: r.number,
        role: r.role,
        fullName: r.full_name,
        correct: r.correct,
        total: r.total,
        issuedAt: r.issued_at.toISOString(),
      }),
    ),
    achievements: Object.fromEntries(ach.rows.map((r) => [r.key, r.unlocked_at.toISOString()])),
  };
}

async function unlock(c: Client, userId: string, key: AchievementKey) {
  await c.query('insert into achievements (user_id, key) values ($1, $2) on conflict do nothing', [userId, key]);
}

async function syncAchievements(c: Client, userId: string) {
  const done = { competitor: await progressOf(c, 'competitor'), expert: await progressOf(c, 'expert') };
  if (done.competitor.size || done.expert.size) await unlock(c, userId, 'first_step');
  if (Object.entries(done).some(([role, set]) => lessonIdsOf(role as Role).every((id) => set.has(id)))) {
    await unlock(c, userId, 'rules_expert');
  }
  const { rows } = await c.query<{ passed: boolean; excellent: boolean }>(
    `select coalesce(bool_or(passed), false) as passed,
            coalesce(bool_or(passed and correct * 100 >= $1 * total), false) as excellent
       from exam_attempts`,
    [EXCELLENT_PERCENT],
  );
  if (rows[0]?.passed) await unlock(c, userId, 'professional');
  if (rows[0]?.excellent) await unlock(c, userId, 'excellent');
  const cert = await c.query('select 1 from certificates limit 1');
  if (cert.rowCount) await unlock(c, userId, 'summit');
}

// ───────────── уроки ─────────────

async function assertUnlocked(c: Client, role: Role, lessonId: string) {
  const ids = lessonIdsOf(role);
  const index = ids.indexOf(lessonId);
  if (index < 0) throw new ApiError('not_found');
  const done = await progressOf(c, role);
  if (!ids.slice(0, index).every((id) => done.has(id))) throw new ApiError('locked');
}

export async function getQuiz(db: Db, userId: string, role: Role, lessonId: string): Promise<Question[]> {
  await db.asUser(userId, (c) => assertUnlocked(c, role, lessonId));
  return lessonQuestions(lessonId).map((q) => publicQuestion(db, q));
}

export async function checkQuiz(
  db: Db,
  userId: string,
  role: Role,
  lessonId: string,
  answers: Record<string, string>,
): Promise<{ result: QuizResult; state: UserState }> {
  return db.asUser(userId, async (c) => {
    await assertUnlocked(c, role, lessonId);
    const questions = lessonQuestions(lessonId);
    const review: ReviewItem[] = questions.map((q) => {
      const chosenId = answers[q.id];
      // проверяем, что ответ дан на каждый вопрос и вариант существует
      if (!q.options.some((_, i) => optionId(db, q.id, i) === chosenId)) throw new ApiError('bad_request');
      return {
        questionId: q.id,
        chosenId: chosenId as string,
        correctId: optionId(db, q.id, 0),
        explanation: q.explanation,
        ref: q.ref,
        lessonId,
      };
    });
    const correct = review.filter((r) => r.chosenId === r.correctId).length;
    const total = review.length;
    const passed = correct >= Math.ceil(total * LESSON_PASS_RATIO - 1e-9);

    await c.query(
      `insert into quiz_results (user_id, role, lesson_id, correct, total, answers) values ($1,$2,$3,$4,$5,$6)`,
      [userId, role, lessonId, correct, total, JSON.stringify(answers)],
    );
    await c.query(
      `insert into lesson_progress as p (user_id, role, lesson_id, completed_at, best_correct, total, tries)
       values ($1,$2,$3, case when $4::bool then now() end, $5, $6, 1)
       on conflict (user_id, role, lesson_id) do update set
         completed_at = coalesce(p.completed_at, excluded.completed_at),
         best_correct = greatest(p.best_correct, excluded.best_correct),
         total = excluded.total,
         tries = p.tries + 1`,
      [userId, role, lessonId, passed, correct, total],
    );
    await syncAchievements(c, userId);
    return { result: { passed, correct, total, review }, state: await loadState(c, userId) };
  });
}

// ───────────── экзамен ─────────────

async function lockAttempt(c: Client, id: string): Promise<AttemptRow> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError('not_found');
  const { rows } = await c.query<AttemptRow>('select * from exam_attempts where id = $1 for update', [id]);
  if (!rows[0]) throw new ApiError('not_found');
  return rows[0];
}

const expired = (a: AttemptRow) => Date.now() > a.deadline_at.getTime() + GRACE_MS;

/** Оставляет только ответы на вопросы этой попытки с существующими вариантами. */
function accept(a: AttemptRow, answers: Record<string, string>): Record<string, string> {
  const merged = { ...a.answers };
  for (const q of a.questions) {
    const chosen = answers[q.id];
    if (chosen && q.options.some((o) => o.id === chosen)) merged[q.id] = chosen;
  }
  return merged;
}

async function finalize(c: Client, userId: string, a: AttemptRow): Promise<AttemptRow> {
  const correct = a.answer_key.filter((k) => a.answers[k.questionId] === k.correctId).length;
  const passed = correct * 100 >= a.pass_percent * a.total;
  const { rows } = await c.query<AttemptRow>(
    `update exam_attempts set answers = $2, correct = $3, passed = $4,
            finished_at = least(now(), deadline_at)
      where id = $1 returning *`,
    [a.id, JSON.stringify(a.answers), correct, passed],
  );
  if (passed) {
    const user = await c.query('select full_name from users where id = $1', [userId]);
    const number = `SA-${yearOf(new Date())}-${randomBytes(5).toString('hex').toUpperCase()}`;
    await c.query(
      `insert into certificates (number, user_id, attempt_id, role, full_name, correct, total)
       values ($1,$2,$3,$4,$5,$6,$7) on conflict (attempt_id) do nothing`,
      [number, userId, a.id, a.role, user.rows[0].full_name, correct, a.total],
    );
  }
  await syncAchievements(c, userId);
  return rows[0]!;
}

/** Закрывает попытки с истёкшим временем — учитываются сохранённые ответы. */
export async function closeExpired(c: Client, userId: string) {
  const { rows } = await c.query<AttemptRow>('select * from exam_attempts where finished_at is null for update');
  for (const a of rows) if (expired(a)) await finalize(c, userId, a);
}

export async function startExam(db: Db, userId: string, role: Role): Promise<ExamAttempt> {
  return db.asUser(userId, async (c) => {
    // сериализует параллельные запуски из двух вкладок
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`${userId}:${role}`]);
    await closeExpired(c, userId);
    const open = await c.query<AttemptRow>(
      'select * from exam_attempts where role = $1 and finished_at is null',
      [role],
    );
    if (open.rows[0]) return toAttempt(open.rows[0]);

    const done = await progressOf(c, role);
    if (!lessonIdsOf(role).every((id) => done.has(id))) throw new ApiError('exam_locked');

    const settings = EXAM[role];
    const picked = shuffle(EXAM_BANK[role]).slice(0, settings.questions);
    const questions = picked.map((q) => publicQuestion(db, q));
    const key: ReviewItem[] = picked.map((q) => ({
      questionId: q.id,
      chosenId: null,
      correctId: optionId(db, q.id, 0),
      explanation: q.explanation,
      ref: q.ref,
      lessonId: q.lessonId,
    }));
    const { rows } = await c.query<AttemptRow>(
      `insert into exam_attempts (user_id, role, questions, answer_key, deadline_at, pass_percent, total)
       values ($1,$2,$3,$4, now() + make_interval(mins => $5), $6, $7) returning *`,
      [userId, role, JSON.stringify(questions), JSON.stringify(key), settings.minutes, settings.passPercent, picked.length],
    );
    return toAttempt(rows[0]!);
  });
}

export async function getAttempt(db: Db, userId: string, id: string): Promise<ExamAttempt> {
  return db.asUser(userId, async (c) => {
    let a = await lockAttempt(c, id);
    if (!a.finished_at && expired(a)) a = await finalize(c, userId, a);
    return toAttempt(a);
  });
}

export async function saveAttempt(
  db: Db,
  userId: string,
  id: string,
  answers: Record<string, string>,
  current: number,
): Promise<ExamAttempt> {
  return db.asUser(userId, async (c) => {
    const a = await lockAttempt(c, id);
    if (a.finished_at) throw new ApiError('exam_finished');
    if (expired(a)) return toAttempt(await finalize(c, userId, a));
    const index = Number.isInteger(current) ? Math.min(Math.max(current, 0), a.total - 1) : a.current_index;
    const { rows } = await c.query<AttemptRow>(
      'update exam_attempts set answers = $2, current_index = $3 where id = $1 returning *',
      [id, JSON.stringify(accept(a, answers)), index],
    );
    return toAttempt(rows[0]!);
  });
}

export async function submitAttempt(
  db: Db,
  userId: string,
  id: string,
  answers: Record<string, string>,
): Promise<{ attempt: ExamAttempt; state: UserState }> {
  return db.asUser(userId, async (c) => {
    let a = await lockAttempt(c, id);
    if (!a.finished_at) {
      // после дедлайна новые ответы не принимаются
      if (!expired(a)) a = { ...a, answers: accept(a, answers) };
      a = await finalize(c, userId, a);
    }
    return { attempt: toAttempt(a), state: await loadState(c, userId) };
  });
}
