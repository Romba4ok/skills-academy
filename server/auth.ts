import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Db } from './db';
import { ApiError } from './errors';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const SESSION_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, salt = '', hash = ''] = stored.split('$');
  const expected = Buffer.from(hash, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length || 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export function normalizeLogin(value: unknown): string {
  const login = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[a-z0-9._@+-]{3,64}$/.test(login)) throw new ApiError('bad_login');
  return login;
}

export function normalizeName(value: unknown): string {
  const name = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().normalize('NFC') : '';
  if (!/^\p{L}[\p{L}\p{M} .'’-]{1,99}$/u.test(name)) throw new ApiError('name_required');
  return name;
}

export function checkPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) throw new ApiError('weak_password');
  return value;
}

export async function createSession(db: Db, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.pool.query(
    `insert into sessions (token_hash, user_id, expires_at)
     values ($1, $2, now() + make_interval(days => $3))`,
    [sha256(token), userId, SESSION_DAYS],
  );
  await db.pool.query('delete from sessions where expires_at < now()');
  return token;
}

export async function sessionUser(db: Db, token: string | undefined): Promise<string> {
  if (token) {
    const { rows } = await db.pool.query<{ user_id: string }>(
      'select user_id from sessions where token_hash = $1 and expires_at > now()',
      [sha256(token)],
    );
    if (rows[0]) return rows[0].user_id;
  }
  throw new ApiError('unauthorized');
}

export async function destroySession(db: Db, token: string): Promise<void> {
  await db.pool.query('delete from sessions where token_hash = $1', [sha256(token)]);
}

/** Простое ограничение частоты попыток входа в памяти процесса. */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; until: number }>();
  return (key: string) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
    const entry = hits.get(key);
    if (!entry || entry.until < now) hits.set(key, { count: 1, until: now + windowMs });
    else if (++entry.count > max) throw new ApiError('too_many_requests');
  };
}
