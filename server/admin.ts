/**
 * Кабинет администратора. Запросы идут от владельца базы (в обход RLS), поэтому
 * маршруты сначала проверяют права, а пароли и их хэши наружу не отдаются.
 */
import { randomBytes } from 'node:crypto';
import { percentOf } from '../shared/config';
import type { AdminUser, AdminUserDetail } from '../shared/types';
import { hashPassword } from './auth';
import type { Client, Db } from './db';
import { ApiError } from './errors';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function assertAdmin(db: Db, userId: string): Promise<void> {
  const { rows } = await db.pool.query<{ is_admin: boolean }>('select is_admin from users where id = $1', [userId]);
  if (!rows[0]?.is_admin) throw new ApiError('forbidden');
}

const SELECT = `
  select u.id, u.login, u.full_name, u.role, u.is_admin, u.must_change_password, u.created_at,
         (select count(*) from lesson_progress p where p.user_id = u.id and p.completed_at is not null)::int as lessons,
         (select count(*) from certificates c where c.user_id = u.id)::int as certificates,
         (select json_agg(json_build_array(a.correct, a.total)) from exam_attempts a
           where a.user_id = u.id and a.finished_at is not null) as results
    from users u`;

interface UserRow {
  id: string;
  login: string;
  full_name: string;
  role: AdminUser['role'];
  is_admin: boolean;
  must_change_password: boolean;
  created_at: Date;
  lessons: number;
  certificates: number;
  results: [number, number][] | null;
}

const toUser = (r: UserRow): AdminUser => ({
  id: r.id,
  login: r.login,
  fullName: r.full_name,
  role: r.role,
  isAdmin: r.is_admin,
  mustChangePassword: r.must_change_password,
  createdAt: r.created_at.toISOString(),
  lessons: r.lessons,
  certificateCount: r.certificates,
  best: r.results ? Math.max(...r.results.map(([correct, total]) => percentOf(correct, total))) : null,
});

async function findUser(c: Client, id: string): Promise<AdminUser> {
  if (!UUID.test(id)) throw new ApiError('not_found');
  const { rows } = await c.query<UserRow>(`${SELECT} where u.id = $1`, [id]);
  if (!rows[0]) throw new ApiError('not_found');
  return toUser(rows[0]);
}

export async function getUser(db: Db, id: string): Promise<AdminUserDetail> {
  return db.tx(async (c) => {
    const user = await findUser(c, id);
    const progress = await c.query(
      `select role, lesson_id, completed_at, best_correct, total, tries from lesson_progress
        where user_id = $1 order by role, completed_at nulls last`,
      [id],
    );
    const attempts = await c.query(
      `select id, role, started_at, finished_at, correct, total, passed from exam_attempts
        where user_id = $1 order by started_at desc`,
      [id],
    );
    const certificates = await c.query(
      'select number, role, full_name, correct, total, issued_at from certificates where user_id = $1 order by issued_at desc',
      [id],
    );
    return {
      ...user,
      progress: progress.rows.map((r) => ({
        role: r.role,
        lessonId: r.lesson_id,
        completed: r.completed_at !== null,
        bestCorrect: r.best_correct,
        total: r.total,
        tries: r.tries,
      })),
      attempts: attempts.rows.map((r) => ({
        id: r.id,
        role: r.role,
        startedAt: r.started_at.toISOString(),
        percent: r.finished_at ? percentOf(r.correct, r.total) : null,
        passed: r.passed,
      })),
      certificates: certificates.rows.map((r) => ({
        number: r.number,
        role: r.role,
        fullName: r.full_name,
        correct: r.correct,
        total: r.total,
        issuedAt: r.issued_at.toISOString(),
      })),
    };
  });
}

/** Выдаёт временный пароль и завершает все сеансы пользователя. */
export async function issueTemporaryPassword(c: Client, userId: string): Promise<string> {
  const password = randomBytes(9).toString('base64url');
  await c.query('update users set password_hash = $2, must_change_password = true where id = $1', [
    userId,
    await hashPassword(password),
  ]);
  await c.query('delete from sessions where user_id = $1', [userId]);
  return password;
}

export async function resetPassword(db: Db, adminId: string, userId: string): Promise<{ password: string }> {
  return db.tx(async (c) => {
    const user = await findUser(c, userId);
    // пароль администратора меняется только из консоли сервера: `npm run admin`
    if (user.isAdmin) throw new ApiError('forbidden');
    const password = await issueTemporaryPassword(c, userId);
    await c.query(`insert into admin_log (admin_id, user_id, action) values ($1, $2, 'reset_password')`, [adminId, userId]);
    return { password };
  });
}
