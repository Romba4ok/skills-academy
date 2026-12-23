import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { percentOf } from '../shared/config';
import { FILE_LIMITS } from '../shared/content/competencies';
import { isRole, type Role, type UserState } from '../shared/types';
import * as admin from './admin';
import * as competencies from './competencies';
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
  const limitJson = bodyLimit({ maxSize: 64 * 1024 });
  const limitFile = bodyLimit({ maxSize: FILE_LIMITS.bytes + 4096, onError: () => { throw new ApiError('file_too_large'); } });
  const isUpload = (c: Context) => c.req.method === 'POST' && /^\/api\/expert\/competencies\/[^/]+\/files$/.test(c.req.path);
  app.use('/api/*', (c, next) => (isUpload(c) ? limitFile(c, next) : limitJson(c, next)));
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    // Только JSON или загрузка файла со своим заголовком: чужая HTML-форма не может отправить ни то, ни другое,
    // а свой заголовок кросс-доменный запрос без разрешения сервера отправить не вправе
    const json = c.req.header('content-type')?.startsWith('application/json');
    const upload = isUpload(c) && c.req.header('x-sa-upload') === '1';
    if (c.req.method !== 'GET' && !json && !upload) throw new ApiError('bad_request');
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
  // выбор компетенции хранится в таблицах без доступа роли skills_app, поэтому читается отдельно
  const withCompetencies = async (state: UserState): Promise<UserState> => ({
    ...state,
    ...(await competencies.stateExtras(db, state.user.id)),
  });
  const state = (userId: string) =>
    db.asUser(userId, async (c) => {
      await service.closeExpired(c, userId);
      return service.loadState(c, userId);
    }).then(async (s) => withPublicUrl(await withCompetencies(s)));
  const fullState = async (s: UserState) => withPublicUrl(await withCompetencies(s));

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
    const role = isRole(data.role) ? data.role : null;
    // телефон нужен для связи: конкурсанта — с экспертами его компетенции, эксперта — со студентами
    const phone = role ? competencies.normalizePhone(data.phone) : null;
    limitRegister(c.req.header('x-forwarded-for') ?? 'local');
    const { rows } = await db.pool.query<{ id: string }>(
      `insert into users (login, full_name, password_hash, role, phone) values ($1,$2,$3,$4,$5)
       on conflict (login) do nothing returning id`,
      [login, fullName, await hashPassword(password), role, phone],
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

  // Удаление своего аккаунта навсегда: подтверждается паролем. Администратор так удалиться не может,
  // иначе кабинет может остаться без хозяина.
  app.delete('/api/me', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    const { rows } = await db.pool.query<{ login: string; password_hash: string; is_admin: boolean }>(
      'select login, password_hash, is_admin from users where id = $1',
      [userId],
    );
    const me = rows[0];
    if (!me) throw new ApiError('unauthorized');
    if (me.is_admin) throw new ApiError('forbidden');
    limitLogin(me.login);
    const password = typeof data.password === 'string' ? data.password.slice(0, 128) : '';
    if (!(await verifyPassword(password, me.password_hash))) throw new ApiError('bad_credentials');
    await db.pool.query('delete from users where id = $1', [userId]);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  app.patch('/api/me', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    const fullName = data.fullName === undefined ? null : normalizeName(data.fullName);
    const nextRole = data.role === undefined ? null : data.role;
    if (nextRole !== null && !isRole(nextRole)) throw new ApiError('bad_request');
    await db.asUser(userId, (client) =>
      // роль задаётся один раз: выбранную уже не поменять, иначе студент обходил бы правила своей программы
      client.query('update users set full_name = coalesce($2, full_name), role = coalesce(role, $3) where id = $1', [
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

  app.delete('/api/admin/users/:id', async (c) => {
    const adminId = await adminUser(c);
    await admin.deleteUser(db, adminId, c.req.param('id'), await body(c));
    return c.json({ ok: true });
  });

  app.patch('/api/admin/users/:id/role', async (c) => {
    const adminId = await adminUser(c);
    await admin.changeRole(db, adminId, c.req.param('id'), await body(c));
    return c.json(await admin.getUser(db, c.req.param('id')));
  });

  app.put('/api/admin/users/:id/competency', async (c) => {
    const adminId = await adminUser(c);
    await competencies.adminSetMember(db, adminId, c.req.param('id'), await body(c));
    return c.json(await admin.getUser(db, c.req.param('id')));
  });

  app.post('/api/admin/users/:id/password', async (c) => {
    const adminId = await adminUser(c);
    return c.json(await admin.resetPassword(db, adminId, c.req.param('id')));
  });

  // ───────────── компетенции ─────────────

  app.get('/api/public/competencies', async (c) => c.json(await competencies.listPublic(db)));

  app.get('/api/public/competencies/:id', async (c) => c.json(await competencies.getPublic(db, c.req.param('id'))));

  app.get('/api/competencies', async (c) => c.json(await competencies.listCompetencies(db, await user(c))));

  app.get('/api/competencies/:id', async (c) => c.json(await competencies.getCompetency(db, await user(c), c.req.param('id'))));

  app.get('/api/competencies/:id/files/:fileId', async (c) => {
    // гость может открыть только фото страницы: остальное readFile отклонит
    const file = await competencies.readFile(db, await user(c).catch(() => null), c.req.param('id'), c.req.param('fileId'));
    // Скачивание: браузер не открывает и не исполняет присланное экспертом. Исключение — фото страницы:
    // это проверенное по содержимому растровое изображение, его можно показать на странице.
    const inline = file.photo && c.req.query('inline') === '1';
    return c.body(new Uint8Array(file.data), 200, {
      'Content-Type': file.type,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Content-Security-Policy': 'sandbox',
      'X-Content-Type-Options': 'nosniff',
    });
  });

  app.put('/api/me/phone', async (c) => {
    const userId = await user(c);
    await competencies.setPhone(db, userId, (await body(c)).phone);
    return c.json(await state(userId));
  });

  app.put('/api/me/competency', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    await competencies.joinCompetency(db, userId, String(data.competencyId ?? ''), data.phone);
    return c.json(await state(userId));
  });

  app.get('/api/expert/competencies/:id', async (c) =>
    c.json(await competencies.expertPanel(db, await user(c), c.req.param('id'))),
  );

  app.put('/api/expert/competencies/:id', async (c) => {
    const userId = await user(c);
    return c.json(await competencies.updateText(db, userId, c.req.param('id'), await body(c)));
  });

  app.post('/api/expert/competencies/:id/files', async (c) => {
    const userId = await user(c);
    const header = (name: string) => {
      try {
        return decodeURIComponent(c.req.header(name) ?? '');
      } catch {
        throw new ApiError('bad_request');
      }
    };
    const file = await competencies.addFile(db, userId, c.req.param('id'), {
      name: header('x-file-name'),
      year: header('x-file-year'),
      kind: header('x-file-kind'),
      description: header('x-file-description'),
      data: Buffer.from(await c.req.arrayBuffer()),
    });
    return c.json(file);
  });

  app.delete('/api/expert/competencies/:id/files/:fileId', async (c) => {
    await competencies.deleteFile(db, await user(c), c.req.param('id'), c.req.param('fileId'));
    return c.json({ ok: true });
  });

  app.post('/api/expert/competencies/:id/events', async (c) =>
    c.json(await competencies.addEvent(db, await user(c), c.req.param('id'), await body(c))),
  );

  app.delete('/api/expert/competencies/:id/events/:eventId', async (c) => {
    await competencies.deleteEvent(db, await user(c), c.req.param('id'), c.req.param('eventId'));
    return c.json({ ok: true });
  });

  app.post('/api/expert/competencies/:id/links', async (c) =>
    c.json(await competencies.addLink(db, await user(c), c.req.param('id'), await body(c))),
  );

  app.delete('/api/expert/competencies/:id/links/:linkId', async (c) => {
    await competencies.deleteLink(db, await user(c), c.req.param('id'), c.req.param('linkId'));
    return c.json({ ok: true });
  });

  app.get('/api/admin/competencies', async (c) => {
    await adminUser(c);
    return c.json(await competencies.adminList(db));
  });

  app.get('/api/admin/experts', async (c) => {
    await adminUser(c);
    return c.json(await competencies.expertCandidates(db));
  });

  app.post('/api/admin/competencies', async (c) => {
    await adminUser(c);
    return c.json(await competencies.adminCreate(db, await body(c)));
  });

  app.patch('/api/admin/competencies/:id', async (c) => {
    await adminUser(c);
    return c.json(await competencies.adminUpdate(db, c.req.param('id'), await body(c)));
  });

  app.delete('/api/admin/competencies/:id', async (c) => {
    const adminId = await adminUser(c);
    await competencies.adminDelete(db, adminId, c.req.param('id'), await body(c));
    return c.json({ ok: true });
  });

  app.get('/api/admin/competencies/:id/students', async (c) => {
    await adminUser(c);
    return c.json(await competencies.adminStudents(db, c.req.param('id')));
  });

  app.put('/api/admin/competencies/:id/experts/:userId', async (c) => {
    const adminId = await adminUser(c);
    return c.json(await competencies.adminAssign(db, adminId, c.req.param('id'), c.req.param('userId')));
  });

  app.delete('/api/admin/competencies/:id/experts/:userId', async (c) => {
    const adminId = await adminUser(c);
    return c.json(await competencies.adminUnassign(db, adminId, c.req.param('id'), c.req.param('userId')));
  });

  app.get('/api/lessons/:role/:lessonId/quiz', async (c) =>
    c.json(await service.getQuiz(db, await user(c), role(c), c.req.param('lessonId'))),
  );

  app.post('/api/lessons/:role/:lessonId/quiz', async (c) => {
    const userId = await user(c);
    const data = await body(c);
    const out = await service.checkQuiz(db, userId, role(c), c.req.param('lessonId'), service.parseAnswers(data.answers));
    return c.json({ result: out.result, state: await fullState(out.state) });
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
    return c.json({ attempt: out.attempt, state: await fullState(out.state) });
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
