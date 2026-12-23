/** Интеграционный тест на настоящем PostgreSQL (отдельная база skills_academy_test). */
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { yearOf } from '../shared/config';
import { lessonIdsOf } from '../shared/content/courses';
import type { Person, Stats } from '../shared/stats';
import type { ExamAttempt, Question, QuizResult, Role, UserState } from '../shared/types';
import { createApp } from '../server/app';
import { createDb, type Db } from '../server/db';
import { EXAM_BANK, lessonQuestions, type BankQuestion } from '../server/questions';
// @ts-expect-error — JS-утилита без типов
import { startDb } from '../scripts/db.mjs';

let db: Db;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  let url = process.env.TEST_DATABASE_URL;
  if (!url) url = (await startDb('skills_academy_test')).url as string;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  // чистая схема на каждый прогон; только в тестовой базе
  const { rows } = await client.query('select current_database() as name');
  if (!String(rows[0].name).endsWith('_test')) throw new Error('Тесты запускаются только на базе *_test');
  await client.query('drop schema public cascade; create schema public');
  await client.end();
  db = await createDb(url);
  app = createApp(db, { publicUrl: 'https://academy.test' });
}, 120_000);

afterAll(async () => {
  await db?.close();
});

function session() {
  let cookie = '';
  return async <T = any>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> => {
    const res = await app.request(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0] as string;
    return { status: res.status, data: (await res.json()) as T };
  };
}

type Api = ReturnType<typeof session>;

/** Находит id вариантов по тексту: правильный (или заведомо неверный) для каждого вопроса. */
function answersFor(questions: Question[], bank: BankQuestion[], wrong = 0): Record<string, string> {
  return Object.fromEntries(
    questions.map((q, i) => {
      const source = bank.find((b) => b.id === q.id)!;
      const right = q.options.find((o) => o.text.ru === source.options[0]!.ru)!;
      const chosen = i < wrong ? q.options.find((o) => o.id !== right.id)! : right;
      return [q.id, chosen.id];
    }),
  );
}

async function register(login: string, role: Role = 'competitor') {
  const call = session();
  const res = await call<UserState>('POST', '/auth/register', {
    login,
    password: 'correct-horse-1',
    fullName: 'Асанов Нұрсұлтан Ерланұлы',
    role,
    // телефон указывается при регистрации
    phone: '+7 701 000 00 01',
  });
  expect(res.status).toBe(200);
  return { call, state: res.data };
}

async function finishLessons(call: Api, role: Role) {
  let state: UserState | undefined;
  for (const id of lessonIdsOf(role)) {
    const quiz = await call<Question[]>('GET', `/lessons/${role}/${id}/quiz`);
    expect(quiz.status).toBe(200);
    const res = await call<{ result: QuizResult; state: UserState }>('POST', `/lessons/${role}/${id}/quiz`, {
      answers: answersFor(quiz.data, lessonQuestions(id)),
    });
    expect(res.data.result.passed, id).toBe(true);
    state = res.data.state;
  }
  return state!;
}

describe('авторизация', () => {
  it('регистрирует, не дублирует логин и проверяет пароль', async () => {
    const { call } = await register('auth.user');
    expect((await call('GET', '/me')).status).toBe(200);
    const other = session();
    const dup = await other('POST', '/auth/register', { login: 'AUTH.USER', password: 'another-pass-1', fullName: 'Тест' });
    expect(dup.data.error).toBe('login_taken');
    expect((await other('POST', '/auth/login', { login: 'auth.user', password: 'wrong-pass' })).data.error).toBe('bad_credentials');
    expect((await other('POST', '/auth/login', { login: 'auth.user', password: 'correct-horse-1' })).status).toBe(200);
    expect((await other('POST', '/auth/logout')).status).toBe(200);
    expect((await other('GET', '/me')).status).toBe(401);
  });

  it('отклоняет слабые данные и запросы не в JSON', async () => {
    const call = session();
    expect((await call('POST', '/auth/register', { login: 'x.y.z', password: '123', fullName: 'Тест' })).data.error).toBe('weak_password');
    expect((await call('POST', '/auth/register', { login: 'x.y.z', password: '12345678', fullName: '<b>' })).data.error).toBe('name_required');
    const form = await app.request('/api/auth/logout', { method: 'POST', body: new URLSearchParams({ a: '1' }) });
    expect(form.status).toBe(400);
  });
});

describe('полный путь конкурсанта', () => {
  let call: Api;
  let attempt: ExamAttempt;

  it('уроки открываются по порядку, экзамен закрыт до конца курса', async () => {
    ({ call } = await register('competitor.one'));
    expect((await call('GET', '/lessons/competitor/c-safety/quiz')).data.error).toBe('locked');
    expect((await call('GET', '/lessons/competitor/e-cis/quiz')).data.error).toBe('not_found');
    expect((await call('POST', '/exam/competitor/start')).data.error).toBe('exam_locked');

    const quiz = await call<Question[]>('GET', '/lessons/competitor/basics/quiz');
    const failed = await call<{ result: QuizResult; state: UserState }>('POST', '/lessons/competitor/basics/quiz', {
      answers: answersFor(quiz.data, lessonQuestions('basics'), 2),
    });
    expect(failed.data.result).toMatchObject({ passed: false, correct: 1, total: 3 });
    expect(failed.data.state.achievements.first_step).toBeUndefined();

    const state = await finishLessons(call, 'competitor');
    expect(state.achievements.first_step).toBeTruthy();
    expect(state.achievements.rules_expert).toBeTruthy();
    expect(state.achievements.professional).toBeUndefined();
  });

  it('выдаёт 25 вопросов без ключа ответов и сохраняет черновик', async () => {
    const started = await call<ExamAttempt>('POST', '/exam/competitor/start');
    attempt = started.data;
    expect(attempt.questions).toHaveLength(25);
    expect(JSON.stringify(attempt)).not.toMatch(/correctId|answer_key|explanation/);
    const minutes = (Date.parse(attempt.deadlineAt) - Date.parse(attempt.startedAt)) / 60000;
    expect(Math.round(minutes)).toBe(30);

    const first = attempt.questions[0]!;
    await call('PATCH', `/exam/attempts/${attempt.id}`, {
      answers: { [first.id]: first.options[0]!.id, чужой: 'x' },
      current: 3,
    });
    const resumed = await call<ExamAttempt>('POST', '/exam/competitor/start');
    expect(resumed.data.id).toBe(attempt.id);
    expect(resumed.data.current).toBe(3);
    expect(resumed.data.answers).toEqual({ [first.id]: first.options[0]!.id });
  });

  it('чужая попытка недоступна', async () => {
    const stranger = await register('stranger.user');
    expect((await stranger.call('GET', `/exam/attempts/${attempt.id}`)).status).toBe(404);
    expect((await stranger.call('POST', `/exam/attempts/${attempt.id}/submit`, { answers: {} })).status).toBe(404);
  });

  it('засчитывает 80% и выдаёт сертификат с текущим годом', async () => {
    const res = await call<{ attempt: ExamAttempt; state: UserState }>('POST', `/exam/attempts/${attempt.id}/submit`, {
      answers: answersFor(attempt.questions, EXAM_BANK.competitor, 5),
    });
    expect(res.data.attempt).toMatchObject({ correct: 20, total: 25, passed: true });
    expect(res.data.attempt.review).toHaveLength(25);
    const [cert] = res.data.state.certificates;
    expect(cert!.number).toMatch(new RegExp(`^SA-${yearOf(new Date())}-[0-9A-F]{10}$`));
    expect(res.data.state.achievements.summit).toBeTruthy();
    expect(res.data.state.achievements.excellent).toBeUndefined();

    const check = await session()('GET', `/verify/${cert!.number}`);
    expect(check.data).toMatchObject({ fullName: 'Асанов Нұрсұлтан Ерланұлы', percent: 80, role: 'competitor' });
    expect((await session()('GET', '/verify/SA-0000-NOPE')).status).toBe(404);
  });

  it('повторная сдача завершённой попытки ничего не меняет', async () => {
    const again = await call<{ attempt: ExamAttempt; state: UserState }>('POST', `/exam/attempts/${attempt.id}/submit`, {
      answers: answersFor(attempt.questions, EXAM_BANK.competitor),
    });
    expect(again.data.attempt.correct).toBe(20);
    expect(again.data.state.certificates).toHaveLength(1);
  });

  it('после дедлайна новые ответы не принимаются', async () => {
    const started = await call<ExamAttempt>('POST', '/exam/competitor/start');
    expect(started.data.id).not.toBe(attempt.id);
    await db.pool.query(`update exam_attempts set deadline_at = now() - interval '1 minute' where id = $1`, [started.data.id]);
    const res = await call<{ attempt: ExamAttempt }>('POST', `/exam/attempts/${started.data.id}/submit`, {
      answers: answersFor(started.data.questions, EXAM_BANK.competitor),
    });
    expect(res.data.attempt).toMatchObject({ correct: 0, passed: false });
    expect((await call('PATCH', `/exam/attempts/${started.data.id}`, { answers: {}, current: 0 })).data.error).toBe('exam_finished');
  });
});

describe('эксперт: граница 85%', () => {
  it('33 из 40 — не сдан, 34 из 40 — сдан', async () => {
    const { call } = await register('expert.one', 'expert');
    await finishLessons(call, 'expert');
    for (const [wrong, passed] of [[7, false], [6, true]] as const) {
      const started = await call<ExamAttempt>('POST', '/exam/expert/start');
      expect(started.data.questions).toHaveLength(40);
      const res = await call<{ attempt: ExamAttempt; state: UserState }>('POST', `/exam/attempts/${started.data.id}/submit`, {
        answers: answersFor(started.data.questions, EXAM_BANK.expert, wrong),
      });
      expect(res.data.attempt).toMatchObject({ correct: 40 - wrong, passed });
      expect(res.data.state.certificates).toHaveLength(passed ? 1 : 0);
    }
  });
});

describe('Row Level Security', () => {
  it('под ролью приложения видны только свои строки и не виден хеш пароля', async () => {
    const { state } = await register('rls.user');
    const rows = await db.asUser(state.user.id, async (c) => ({
      users: (await c.query('select id from users')).rowCount,
      certs: (await c.query('select * from certificates')).rowCount,
      progress: (await c.query('select * from lesson_progress')).rowCount,
    }));
    expect(rows).toEqual({ users: 1, certs: 0, progress: 0 });
    await expect(db.asUser(state.user.id, (c) => c.query('select password_hash from users'))).rejects.toThrow(/permission denied/);
    await expect(db.asUser(state.user.id, (c) => c.query('select * from sessions'))).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(state.user.id, (c) =>
        c.query(`insert into achievements (user_id, key) values (gen_random_uuid(), 'summit')`),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('администратор и пароли', () => {
  it('не пускает обычного пользователя и не даёт назначить себя администратором', async () => {
    const { call, state } = await register('plain.user');
    expect(state.user.isAdmin).toBe(false);
    for (const [method, path] of [
      ['GET', '/admin/people'],
      ['GET', `/admin/users/${state.user.id}`],
      ['POST', `/admin/users/${state.user.id}/password`],
    ] as const) {
      expect((await call(method, path)).data.error, path).toBe('forbidden');
    }
    expect((await session()('GET', '/admin/people')).status).toBe(401);
    await expect(
      db.asUser(state.user.id, (c) => c.query('update users set is_admin = true where id = $1', [state.user.id])),
    ).rejects.toThrow(/permission denied/);
  });

  it('выдаёт временный пароль, завершает сеансы и требует смены', async () => {
    const admin = await register('boss.user');
    await db.pool.query('update users set is_admin = true where id = $1', [admin.state.user.id]);
    const student = await register('forgetful.user');

    const list = await admin.call<{ login: string }[]>('GET', '/admin/people');
    expect(list.data.map((u) => u.login)).toContain('forgetful.user');
    expect(list.data.map((u) => u.login)).not.toContain('boss.user');
    expect(JSON.stringify(list.data)).not.toContain('scrypt');
    const detail = await admin.call('GET', `/admin/users/${student.state.user.id}`);
    expect(detail.status).toBe(200);
    expect(JSON.stringify(detail.data)).not.toContain('scrypt');
    expect((await admin.call('GET', '/admin/users/not-a-uuid')).status).toBe(404);
    expect((await admin.call('POST', `/admin/users/${admin.state.user.id}/password`)).data.error).toBe('forbidden');

    const reset = await admin.call<{ password: string }>('POST', `/admin/users/${student.state.user.id}/password`);
    expect(reset.data.password.length).toBeGreaterThanOrEqual(12);
    expect((await student.call('GET', '/me')).status).toBe(401);
    const again = session();
    expect((await again('POST', '/auth/login', { login: 'forgetful.user', password: 'correct-horse-1' })).status).toBe(401);
    const login = await again<UserState>('POST', '/auth/login', { login: 'forgetful.user', password: reset.data.password });
    expect(login.data.user.mustChangePassword).toBe(true);
    const { rows } = await db.pool.query('select action from admin_log where user_id = $1', [student.state.user.id]);
    expect(rows).toEqual([{ action: 'reset_password' }]);

    const change = (current: string, next: string) => again<any>('POST', '/me/password', { current, next });
    expect((await change('nope-nope-1', 'brand-new-pass')).data.error).toBe('wrong_password');
    expect((await change(reset.data.password, reset.data.password)).data.error).toBe('same_password');
    expect((await change(reset.data.password, '123')).data.error).toBe('weak_password');
    const other = session();
    await other('POST', '/auth/login', { login: 'forgetful.user', password: reset.data.password });
    const changed = await change(reset.data.password, 'brand-new-pass');
    expect(changed.data.user.mustChangePassword).toBe(false);
    expect((await again('GET', '/me')).status).toBe(200);
    expect((await other('GET', '/me')).status).toBe(401);
  });
});

describe('статистика для администратора', () => {
  it('отдаётся только администратору и совпадает с базой', async () => {
    const plain = await register('stats.plain');
    expect((await plain.call('GET', '/admin/stats')).data.error).toBe('forbidden');
    expect((await session()('GET', '/admin/stats')).status).toBe(401);

    const admin = await register('stats.admin');
    await db.pool.query('update users set is_admin = true where id = $1', [admin.state.user.id]);
    const all = await admin.call<Stats>('GET', '/admin/stats');
    expect(all.status).toBe(200);
    const { rows } = await db.pool.query(
      `select count(distinct c.user_id)::int as certified, (select count(*)::int from exam_attempts) as attempts
         from certificates c`,
    );
    expect(all.data.totals.certificates).toBe(rows[0].certified);
    expect(all.data.totals.attempts).toBe(rows[0].attempts);
    expect(all.data.totals.started).toBeGreaterThan(0);
    expect(JSON.stringify(all.data)).not.toContain('forgetful.user');

    // списки участников сходятся с карточками
    const people = (await admin.call<Person[]>('GET', '/admin/people')).data;
    const count = (flag: keyof Person['flags']) => new Set(people.filter((p) => p.flags[flag]).map((p) => p.userId)).size;
    expect(count('started')).toBe(all.data.totals.started);
    expect(count('completed')).toBe(all.data.totals.completed);
    expect(count('passed')).toBe(all.data.totals.passed);
    expect(count('certified')).toBe(all.data.totals.certificates);
    expect(people.filter((p) => p.flags.certified).every((p) => p.certificates[0]!.number.startsWith('SA-'))).toBe(true);
    expect(people.some((p) => p.flags.passed && p.flags.failed)).toBe(false);

    const empty = await admin.call<Stats>('GET', '/admin/stats?from=2001-01-01&to=2001-01-31');
    expect(empty.data.totals).toEqual({ started: 0, completed: 0, passed: 0, certificates: 0, average: null, attempts: 0 });
    for (const bad of ['from=2026-13-01', 'from=2026-02-30', 'from=2026-05-02&to=2026-05-01', 'role=admin']) {
      expect((await admin.call('GET', `/admin/stats?${bad}`)).status, bad).toBe(400);
    }
  });
});
