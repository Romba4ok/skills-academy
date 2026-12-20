import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { percentOf } from '../shared/config';
import { isRole, type Role, type UserState } from '../shared/types';
import * as admin from './admin';
import {
  SESSION_DAYS,
  checkPassword,
  createLimiter,
  createSession,
  destroySession,
  hashPassword,
  normalizeLogin,
  normalizeName,
  sessionUser,
  verifyPassword,
} from './auth';
import type { Db } from './db';
import { ApiError } from './errors';
import * as service from './services';
import { loadPeople, loadStats, parseFilter } from './stats';

const COOKIE = 'sa_session';

export function createApp(db: Db, options: { publicUrl?: string } = {}) {
  const app = new Hono();
  const limitLogin = createLimiter(10, 60_000);
  const limitRegister = createLimiter(30, 10 * 60_000);
  const limitPassword = createLimiter(10, 60_000);
  const publicUrl = options.publicUrl?.replace(/\/$/, '') || null;

  app.use('*', secureHeaders());
  app.use('/api/*', bodyLimit({ maxSize: 64 * 1024 }));
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    // JSON-only защищает от CSRF: чужая HTML-форма такой запрос отправить не может
    if (c.req.method !== 'GET' && !c.req.header('content-type')?.startsWith('application/json')) {
      throw new ApiError('bad_request');
    }
    await next();
  });

  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json({ error: err.code }, err.status as 400);
    console.error(err);
    return c.json({ error: 'server_error' }, 500);
  });

  const body = async (c: Context): Promise<Record<string, unknown>> => {
    const value: unknown = await c.req.json().catch(() => null);
    if (typeof value !== 'object' || value === null) throw new ApiError('bad_request');
    return value as Record<string, unknown>;
  };
  const user = (c: Context) => sessionUser(db, getCookie(c, COOKIE));
  const adminUser = async (c: Context) => {
    const userId = await user(c);
    await admin.assertAdmin(db, userId);
    return userId;
  };
  const role = (c: Context): Role => {
    const value = c.req.param('role');
    if (!isRole(value)) throw new ApiError('not_found');
    return value;
  };
  const withPublicUrl = (state: UserState) => ({ ...state, publicUrl });
  const state = (userId: string) =>
    db.asUser(userId, async (c) => {
      await service.closeExpired(c, userId);
      return withPublicUrl(await service.loadState(c, userId));
    });

  async function signIn(c: Context, userId: string) {
    setCookie(c, COOKIE, await createSession(db, userId), {
      httpOnly: true,
      sameSite: 'Lax',
      secure: publicUrl?.startsWith('https://') ?? false,
      path: '/',
      maxAge: SESSION_DAYS * 86400,
    });
    return c.json(await state(userId));
  }

  app.post('/api/auth/register', async (c) => {
    const data = await body(c);
    const login = normalizeLogin(data.login);
    const password = checkPassword(data.password);
    const fullName = normalizeName(data.fullName);
    limitRegister(c.req.header('x-forwarded-for') ?? 'local');
    const { rows } = await db.pool.query<{ id: string }>(
      `insert into users (login, full_name, password_hash, role) values ($1,$2,$3,$4)
       on conflict (login) do nothing returning id`,
      [login, fullName, await hashPassword(password), isRole(data.role) ? data.role : null],
    );
    if (!rows[0]) throw new ApiError('login_taken');
    return signIn(c, rows[0].id);
  });

  app.post('/api/auth/login', async (c) => {
    const data = await body(c);
    const login = typeof data.login === 'string' ? data.login.trim().toLowerCase() : '';
    const password = typeof data.password === 'string' ? data.password.slice(0, 128) : '';
    limitLogin(login);
    const { rows } = await db.pool.query<{ id: string; password_hash: string }>(
      'select id, password_hash from users where login = $1',
      [login],
    );
    if (!rows[0] || !(await verifyPassword(password, rows[0].password_hash))) throw new ApiError('bad_credentials');
    return signIn(c, rows[0].id);
  });

  app.post('/api/auth/logout', async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await destroySession(db, token);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  app.get('/api/me', async (c) => c.json(await state(await user(c))));

  app.patch('/api/me', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    const fullName = data.fullName === undefined ? null : normalizeName(data.fullName);
    const nextRole = data.role === undefined ? null : data.role;
    if (nextRole !== null && !isRole(nextRole)) throw new ApiError('bad_request');
    await db.asUser(userId, (client) =>
      client.query('update users set full_name = coalesce($2, full_name), role = coalesce($3, role) where id = $1', [
        userId,
        fullName,
        nextRole,
      ]),
    );
    return c.json(await state(userId));
  });

  // Смена пароля: остальные сеансы завершаются.
  app.post('/api/me/password', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    limitPassword(userId);
    const current = typeof data.current === 'string' ? data.current.slice(0, 128) : '';
    const next = checkPassword(data.next);
    const { rows } = await db.pool.query<{ password_hash: string }>('select password_hash from users where id = $1', [userId]);
    if (!rows[0] || !(await verifyPassword(current, rows[0].password_hash))) throw new ApiError('wrong_password');
    if (current === next) throw new ApiError('same_password');
    await db.pool.query('update users set password_hash = $2, must_change_password = false where id = $1', [
      userId,
      await hashPassword(next),
    ]);
    await db.pool.query('delete from sessions where user_id = $1', [userId]);
    return signIn(c, userId);
  });

  app.get('/api/admin/stats', async (c) => {
    await adminUser(c);
    return c.json(await loadStats(db, parseFilter(c.req.query())));
  });

  app.get('/api/admin/people', async (c) => {
    await adminUser(c);
    return c.json(await loadPeople(db, parseFilter(c.req.query())));
  });

  app.get('/api/admin/users/:id', async (c) => {
    await adminUser(c);
    return c.json(await admin.getUser(db, c.req.param('id')));
  });

  app.post('/api/admin/users/:id/password', async (c) => {
    const adminId = await adminUser(c);
    return c.json(await admin.resetPassword(db, adminId, c.req.param('id')));
  });

  app.get('/api/lessons/:role/:lessonId/quiz', async (c) =>
    c.json(await service.getQuiz(db, await user(c), role(c), c.req.param('lessonId'))),
  );

  app.post('/api/lessons/:role/:lessonId/quiz', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    const out = await service.checkQuiz(db, userId, role(c), c.req.param('lessonId'), service.parseAnswers(data.answers));
    return c.json({ result: out.result, state: withPublicUrl(out.state) });
  });

  app.post('/api/exam/:role/start', async (c) => c.json(await service.startExam(db, await user(c), role(c))));

  app.get('/api/exam/attempts/:id', async (c) =>
    c.json(await service.getAttempt(db, await user(c), c.req.param('id'))),
  );

  app.patch('/api/exam/attempts/:id', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    return c.json(
      await service.saveAttempt(db, userId, c.req.param('id'), service.parseAnswers(data.answers), Number(data.current)),
    );
  });

  app.post('/api/exam/attempts/:id/submit', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    const out = await service.submitAttempt(db, userId, c.req.param('id'), service.parseAnswers(data.answers));
    return c.json({ attempt: out.attempt, state: withPublicUrl(out.state) });
  });

  // Публичная проверка сертификата по ссылке из QR-кода.
  app.get('/api/verify/:number', async (c) => {
    const { rows } = await db.pool.query(
      'select number, role, full_name, correct, total, issued_at from certificates where number = $1',
      [c.req.param('number').toUpperCase().slice(0, 40)],
    );
    const r = rows[0];
    if (!r) throw new ApiError('not_found');
    return c.json({
      number: r.number,
      role: r.role,
      fullName: r.full_name,
      percent: percentOf(r.correct, r.total),
      issuedAt: r.issued_at.toISOString(),
    });
  });

  app.all('/api/*', () => {
    throw new ApiError('not_found');
  });

  return app;
}
