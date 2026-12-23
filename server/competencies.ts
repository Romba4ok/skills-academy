/**
 * Компетенции: каталог для студентов, страница и материалы эксперта, управление администратором.
 * Таблицы доступны только владельцу базы, поэтому каждая функция сама проверяет, кто что может видеть.
 * Телефон студента получают только закреплённые эксперты этой компетенции и администратор.
 */
import { FILE_LIMITS, FILE_TYPES, LIST_LIMITS, PHOTO_EXTENSIONS, TEXT_LIMITS, isFileKind, isSector } from '../shared/content/competencies';
import { lessonIdsOf } from '../shared/content/courses';
import type {
  AdminCompetency,
  AdminCompetencyStudent,
  Competency,
  CompetencyDetail,
  CompetencyEvent,
  CompetencyFile,
  CompetencyLink,
  ExpertCandidate,
  ExpertPanel,
  ExpertStudent,
  L,
  MyCompetency,
  PublicCompetency,
  PublicCompetencyDetail,
  UserState,
} from '../shared/types';
import type { Db } from './db';
import { ApiError } from './errors';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function uuid(value: string): string {
  if (!UUID.test(value)) throw new ApiError('not_found');
  return value;
}

// ───────────── проверка вводимого ─────────────

function text(value: unknown, max: number, required = false): string {
  const s = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
  if (CONTROL.test(s) || s.length > max || (required && s.length < 2)) throw new ApiError('bad_request');
  return s;
}

function pair(value: unknown, max: number, requiredRu = false): L {
  if (typeof value !== 'object' || value === null) throw new ApiError('bad_request');
  const v = value as Record<string, unknown>;
  return { ru: text(v.ru, max, requiredRu), kk: text(v.kk, max) };
}

export function normalizePhone(value: unknown): string {
  const phone = typeof value === 'string' ? value.replace(/[\s().-]/g, '') : '';
  if (!/^\+?\d{10,15}$/.test(phone)) throw new ApiError('phone_invalid');
  return phone;
}

// ───────────── чтение ─────────────

interface Row {
  id: string;
  sector: string;
  name_ru: string;
  name_kk: string;
  short_ru: string;
  short_kk: string;
  intro_ru: string;
  intro_kk: string;
  enrollment_open: boolean;
  archived: boolean;
  experts: { id: string; fullName: string }[];
  cover_id: string | null;
  mine: boolean;
  students?: number;
}

const SELECT = `
  select c.id, c.sector, c.name_ru, c.name_kk, c.short_ru, c.short_kk, c.intro_ru, c.intro_kk,
         c.enrollment_open, c.archived, c.sort,
         coalesce((select json_agg(json_build_object('id', u.id, 'fullName', u.full_name) order by u.full_name)
                     from competency_experts e join users u on u.id = e.user_id
                    where e.competency_id = c.id and u.role = 'expert' and not u.is_admin), '[]') as experts,
         (select f.id from competency_files f where f.competency_id = c.id and f.kind = 'photo'
           order by f.created_at, f.id limit 1) as cover_id,
         exists(select 1 from competency_members m where m.competency_id = c.id and m.user_id = $1::uuid) as mine,
         (select count(*) from competency_members m join users u on u.id = m.user_id
           where m.competency_id = c.id and u.role = 'competitor')::int as students
    from competencies c`;

const toCompetency = (r: Row): Competency => ({
  id: r.id,
  sector: r.sector,
  name: { ru: r.name_ru, kk: r.name_kk },
  short: { ru: r.short_ru, kk: r.short_kk },
  intro: { ru: r.intro_ru, kk: r.intro_kk },
  enrollmentOpen: r.enrollment_open,
  archived: r.archived,
  experts: r.experts,
  coverId: r.cover_id,
  mine: r.mine,
});

async function loadOne(db: Db, id: string, userId: string | null): Promise<Row> {
  const { rows } = await db.pool.query<Row>(`${SELECT} where c.id = $2`, [userId, uuid(id)]);
  if (!rows[0]) throw new ApiError('not_found');
  return rows[0];
}

const toFile = (r: { id: string; name: string; size: number; year: number | null; kind: string; description: string; created_at: Date }): CompetencyFile => ({
  id: r.id,
  kind: isFileKind(r.kind) ? r.kind : 'other',
  name: r.name,
  size: r.size,
  year: r.year,
  description: r.description,
  uploadedAt: r.created_at.toISOString(),
});

async function filesOf(db: Db, competencyId: string): Promise<CompetencyFile[]> {
  const { rows } = await db.pool.query(
    `select id, name, size, year, kind, description, created_at from competency_files
      where competency_id = $1 order by year desc nulls last, created_at desc`,
    [competencyId],
  );
  return rows.map(toFile);
}

async function eventsOf(db: Db, competencyId: string): Promise<CompetencyEvent[]> {
  const { rows } = await db.pool.query<{ id: string; day: string | null; weekdays: number[] | null; time_from: string | null; time_to: string | null; title_ru: string; title_kk: string }>(
    `select id, to_char(day, 'YYYY-MM-DD') as day, weekdays, time_from, time_to, title_ru, title_kk from competency_events
      where competency_id = $1 order by day nulls first, weekdays[1], time_from nulls first, created_at`,
    [competencyId],
  );
  return rows.map((r) => ({
    id: r.id,
    day: r.day,
    weekdays: r.weekdays,
    time: r.time_from ? { from: r.time_from, to: r.time_to } : null,
    title: { ru: r.title_ru, kk: r.title_kk },
  }));
}

async function linksOf(db: Db, competencyId: string): Promise<CompetencyLink[]> {
  const { rows } = await db.pool.query<CompetencyLink>(
    'select id, title, url, description from competency_links where competency_id = $1 order by created_at, id',
    [competencyId],
  );
  return rows.map((r) => ({ id: r.id, title: r.title, url: r.url, description: r.description }));
}

type Access = 'admin' | 'expert' | 'member' | null;

/** Материалы видят администратор, закреплённые эксперты и записанные в эту компетенцию студенты. */
async function accessTo(db: Db, userId: string, competencyId: string): Promise<Access> {
  const { rows } = await db.pool.query<{ role: string | null; is_admin: boolean; expert: boolean; member: boolean }>(
    `select u.role, u.is_admin,
            exists(select 1 from competency_experts e where e.competency_id = $2 and e.user_id = u.id) as expert,
            exists(select 1 from competency_members m where m.competency_id = $2 and m.user_id = u.id) as member
       from users u where u.id = $1`,
    [userId, competencyId],
  );
  const u = rows[0];
  if (!u) throw new ApiError('unauthorized');
  if (u.is_admin) return 'admin';
  if (u.role === 'expert' && u.expert) return 'expert';
  if (u.role === 'competitor' && u.member) return 'member';
  return null;
}

/** Страницу компетенции правят закреплённые эксперты и администратор (он видит всё и может всё, что эксперт). */
async function assertCanEdit(db: Db, userId: string, competencyId: string): Promise<void> {
  const access = await accessTo(db, userId, uuid(competencyId));
  if (access !== 'expert' && access !== 'admin') throw new ApiError('forbidden');
}

export async function listCompetencies(db: Db, userId: string): Promise<Competency[]> {
  const { rows } = await db.pool.query<Row>(
    `select * from (${SELECT}) t where not t.archived or t.mine order by t.sort, t.name_ru`,
    [userId],
  );
  return rows.map(toCompetency);
}

/** Открытый каталог для гостей: только названия и описания, без экспертов. */
export async function listPublic(db: Db): Promise<PublicCompetency[]> {
  const { rows } = await db.pool.query<Row>(`select * from (${SELECT}) t where not t.archived order by t.sort, t.name_ru`, [null]);
  return rows.map(toPublic);
}

const toPublic = (r: Row): PublicCompetency => ({
  id: r.id,
  sector: r.sector,
  name: { ru: r.name_ru, kk: r.name_kk },
  short: { ru: r.short_ru, kk: r.short_kk },
  enrollmentOpen: r.enrollment_open,
  coverId: r.cover_id,
});

/** Страница для гостя: описание и фото. Эксперты, контакты и материалы — только после входа и записи. */
export async function getPublic(db: Db, id: string): Promise<PublicCompetencyDetail> {
  const row = await loadOne(db, id, null);
  if (row.archived) throw new ApiError('not_found');
  const photos = (await filesOf(db, row.id)).filter((f) => f.kind === 'photo');
  return { ...toPublic(row), intro: { ru: row.intro_ru, kk: row.intro_kk }, photos, events: await eventsOf(db, row.id) };
}

export async function getCompetency(db: Db, userId: string, id: string): Promise<CompetencyDetail> {
  const row = await loadOne(db, id, userId);
  const access = await accessTo(db, userId, row.id);
  if (row.archived && !access) throw new ApiError('not_found');
  const base = toCompetency(row);
  const all = await filesOf(db, row.id);
  const photos = all.filter((f) => f.kind === 'photo');
  const events = await eventsOf(db, row.id);
  if (!access) return { ...base, photos, files: null, links: null, events };
  // контакты экспертов видят только записанные студенты, сами эксперты и администратор
  // контакт эксперта — его телефон из профиля; у прежних аккаунтов без телефона — контакт, который он указывал сам
  const { rows: contacts } = await db.pool.query<{ user_id: string; contact: string }>(
    `select e.user_id, coalesce(u.phone, nullif(e.contact, ''), '') as contact
       from competency_experts e join users u on u.id = e.user_id where e.competency_id = $1`,
    [row.id],
  );
  const byUser = new Map(contacts.map((r) => [r.user_id, r.contact]));
  return {
    ...base,
    experts: base.experts.map((e) => ({ ...e, contact: byUser.get(e.id) ?? '' })),
    photos,
    files: all.filter((f) => f.kind !== 'photo'),
    links: await linksOf(db, row.id),
    events,
  };
}

/** Выбор компетенции и эксперт-панели для состояния пользователя (`/api/me`). */
export async function stateExtras(db: Db, userId: string): Promise<Pick<UserState, 'competency' | 'expertOf' | 'phone'>> {
  const own = await db.pool.query<{ phone: string | null }>('select phone from users where id = $1', [userId]);
  const member = await db.pool.query<{ competency_id: string; name_ru: string; name_kk: string; phone: string; joined_at: Date }>(
    `select m.competency_id, c.name_ru, c.name_kk, m.phone, m.joined_at from competency_members m
       join users u on u.id = m.user_id join competencies c on c.id = m.competency_id
      where m.user_id = $1 and u.role = 'competitor'`,
    [userId],
  );
  const experts = await db.pool.query<{ id: string; name_ru: string; name_kk: string }>(
    `select c.id, c.name_ru, c.name_kk from competency_experts e
       join competencies c on c.id = e.competency_id join users u on u.id = e.user_id
      where e.user_id = $1 and u.role = 'expert' and not u.is_admin order by c.sort, c.name_ru`,
    [userId],
  );
  const m = member.rows[0];
  const competency: MyCompetency | null = m
    ? { id: m.competency_id, name: { ru: m.name_ru, kk: m.name_kk }, phone: m.phone, joinedAt: m.joined_at.toISOString() }
    : null;
  return { competency, expertOf: experts.rows.map((r) => ({ id: r.id, name: { ru: r.name_ru, kk: r.name_kk } })), phone: own.rows[0]?.phone ?? null };
}

// ───────────── запись студента ─────────────

/** Запись, смена компетенции или смена телефона. Студент состоит только в одной компетенции. */
export async function joinCompetency(db: Db, userId: string, competencyId: string, phoneValue: unknown): Promise<void> {
  const id = uuid(competencyId);
  await db.tx(async (c) => {
    const user = await c.query<{ role: string | null; is_admin: boolean; phone: string | null }>('select role, is_admin, phone from users where id = $1 for update', [userId]);
    if (user.rows[0]?.role !== 'competitor' || user.rows[0].is_admin) throw new ApiError('forbidden');
    // телефон указан при регистрации; новый номер (если передан) заменяет его и в профиле
    const given = typeof phoneValue === 'string' && phoneValue.trim() ? phoneValue : null;
    const phone = normalizePhone(given ?? user.rows[0].phone);
    if (phone !== user.rows[0].phone) await c.query('update users set phone = $2 where id = $1', [userId, phone]);
    const target = await c.query<{ enrollment_open: boolean; archived: boolean }>(
      'select enrollment_open, archived from competencies where id = $1',
      [id],
    );
    if (!target.rows[0]) throw new ApiError('not_found');
    const current = await c.query<{ competency_id: string }>('select competency_id from competency_members where user_id = $1', [userId]);
    const from = current.rows[0]?.competency_id ?? null;
    const same = from === id;
    if (!same) {
      if (target.rows[0].archived) throw new ApiError('not_found');
      if (!target.rows[0].enrollment_open) throw new ApiError('enrollment_closed');
    }
    await c.query(
      `insert into competency_members (user_id, competency_id, phone) values ($1, $2, $3)
       on conflict (user_id) do update set
         competency_id = excluded.competency_id,
         phone = excluded.phone,
         joined_at = case when competency_members.competency_id = excluded.competency_id then competency_members.joined_at else now() end`,
      [userId, id, phone],
    );
    await c.query(
      'insert into competency_log (user_id, competency_id, from_id, action) values ($1, $2, $3, $4)',
      [userId, id, from, from === null ? 'join' : same ? 'phone' : 'change'],
    );
  });
}

/**
 * Администратор записывает конкурсанта в компетенцию или переводит в другую. Набор может быть закрыт:
 * решение организатора важнее. Телефон берётся прежний, если новый не указан.
 */
export async function adminSetMember(db: Db, adminId: string, userId: string, data: Record<string, unknown>): Promise<void> {
  const id = uuid(String(data.competencyId ?? ''));
  await db.tx(async (c) => {
    const user = await c.query<{ role: string | null; is_admin: boolean }>('select role, is_admin from users where id = $1 for update', [uuid(userId)]);
    if (!user.rows[0]) throw new ApiError('not_found');
    if (user.rows[0].role !== 'competitor' || user.rows[0].is_admin) throw new ApiError('bad_request');
    const target = await c.query<{ archived: boolean }>('select archived from competencies where id = $1', [id]);
    if (!target.rows[0] || target.rows[0].archived) throw new ApiError('not_found');
    const current = await c.query<{ competency_id: string; phone: string }>('select competency_id, phone from competency_members where user_id = $1', [userId]);
    const own = await c.query<{ phone: string | null }>('select phone from users where id = $1', [userId]);
    const given = typeof data.phone === 'string' && data.phone.trim() ? data.phone : null;
    const phone = normalizePhone(given ?? own.rows[0]?.phone ?? current.rows[0]?.phone);
    await c.query('update users set phone = $2 where id = $1', [userId, phone]);
    const from = current.rows[0]?.competency_id ?? null;
    await c.query(
      `insert into competency_members (user_id, competency_id, phone) values ($1, $2, $3)
       on conflict (user_id) do update set
         competency_id = excluded.competency_id,
         phone = excluded.phone,
         joined_at = case when competency_members.competency_id = excluded.competency_id then competency_members.joined_at else now() end`,
      [userId, id, phone],
    );
    await c.query('insert into competency_log (user_id, competency_id, from_id, action) values ($1, $2, $3, $4)', [userId, id, from, 'admin']);
    await c.query(`insert into admin_log (admin_id, user_id, action) values ($1, $2, 'set_competency')`, [adminId, userId]);
  });
}

/** Смена своего телефона: меняется и в записи на компетенцию, чтобы эксперты видели новый номер. */
export async function setPhone(db: Db, userId: string, value: unknown): Promise<void> {
  const phone = normalizePhone(value);
  await db.tx(async (c) => {
    const user = await c.query<{ role: string | null; is_admin: boolean }>('select role, is_admin from users where id = $1 for update', [userId]);
    if (!user.rows[0]?.role || user.rows[0].is_admin) throw new ApiError('forbidden');
    await c.query('update users set phone = $2 where id = $1', [userId, phone]);
    const { rowCount } = await c.query('update competency_members set phone = $2 where user_id = $1 and phone <> $2', [userId, phone]);
    if (rowCount) {
      const m = await c.query<{ competency_id: string }>('select competency_id from competency_members where user_id = $1', [userId]);
      await c.query('insert into competency_log (user_id, competency_id, from_id, action) values ($1, $2, $2, $3)', [userId, m.rows[0]!.competency_id, 'phone']);
    }
  });
}

// ───────────── материалы ─────────────

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

function safeName(value: string): string {
  const name = value.replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim();
  if (name.length <= 120) return name;
  const ext = extensionOf(name);
  return `${name.slice(0, 119 - ext.length)}.${ext}`;
}

/** Содержимое должно соответствовать расширению: переименованный исполняемый файл не пройдёт. */
export function sniff(ext: string, d: Buffer): boolean {
  const starts = (...bytes: number[]) => bytes.every((b, i) => d[i] === b);
  switch (ext) {
    case 'pdf': return d.subarray(0, 1024).includes('%PDF-');
    case 'png': return starts(0x89, 0x50, 0x4e, 0x47);
    case 'jpg':
    case 'jpeg': return starts(0xff, 0xd8, 0xff);
    case 'webp': return d.subarray(0, 4).toString('latin1') === 'RIFF' && d.subarray(8, 12).toString('latin1') === 'WEBP';
    case 'docx':
    case 'xlsx':
    case 'pptx':
    case 'odt':
    case 'ods': return starts(0x50, 0x4b, 0x03, 0x04);
    case 'doc':
    case 'xls':
    case 'ppt': return starts(0xd0, 0xcf, 0x11, 0xe0);
    case 'txt': return !d.includes(0);
    default: return false;
  }
}

export interface FileUpload {
  name: string;
  year: unknown;
  kind?: unknown;
  description: unknown;
  data: Buffer;
}

export async function addFile(db: Db, userId: string, competencyId: string, upload: FileUpload): Promise<CompetencyFile> {
  await assertCanEdit(db, userId, competencyId);
  const name = safeName(upload.name);
  const ext = extensionOf(name);
  if (!name || !(ext in FILE_TYPES) || !upload.data.length) throw new ApiError('file_type');
  if (upload.data.length > FILE_LIMITS.bytes) throw new ApiError('file_too_large');
  if (!sniff(ext, upload.data)) throw new ApiError('file_type');
  const year = upload.year === undefined || upload.year === '' || upload.year === null ? null : Number(upload.year);
  if (year !== null && (!Number.isInteger(year) || year < 2000 || year > 2100)) throw new ApiError('bad_request');
  const kind = upload.kind === undefined || upload.kind === '' ? 'other' : upload.kind;
  if (!isFileKind(kind)) throw new ApiError('bad_request');
  if (kind === 'photo' && !(PHOTO_EXTENSIONS as readonly string[]).includes(ext)) throw new ApiError('file_type');
  const description = text(upload.description ?? '', TEXT_LIMITS.description);
  return db.tx(async (c) => {
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [competencyId]);
    const count = await c.query<{ n: number }>('select count(*)::int as n from competency_files where competency_id = $1', [competencyId]);
    if (count.rows[0]!.n >= FILE_LIMITS.perCompetency) throw new ApiError('too_many_files');
    const { rows } = await c.query(
      `insert into competency_files (competency_id, name, size, year, kind, description, data, uploaded_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id, name, size, year, kind, description, created_at`,
      [competencyId, name, upload.data.length, year, kind, description, upload.data, userId],
    );
    return toFile(rows[0]);
  });
}

export async function deleteFile(db: Db, userId: string, competencyId: string, fileId: string): Promise<void> {
  await assertCanEdit(db, userId, competencyId);
  const { rowCount } = await db.pool.query('delete from competency_files where id = $1 and competency_id = $2', [uuid(fileId), competencyId]);
  if (!rowCount) throw new ApiError('not_found');
}

export async function readFile(db: Db, userId: string | null, competencyId: string, fileId: string) {
  const id = uuid(competencyId);
  const access = userId ? await accessTo(db, userId, id) : null;
  const { rows } = await db.pool.query<{ name: string; kind: string; data: Buffer; archived: boolean }>(
    `select f.name, f.kind, f.data, c.archived from competency_files f join competencies c on c.id = f.competency_id
      where f.id = $1 and f.competency_id = $2`,
    [uuid(fileId), id],
  );
  if (!rows[0]) throw new ApiError('not_found');
  const photo = rows[0].kind === 'photo';
  // фото страницы видят все, как описание, остальные материалы — только с доступом
  if (!access && !(photo && !rows[0].archived)) throw new ApiError(userId ? 'forbidden' : 'unauthorized');
  return { name: rows[0].name, data: rows[0].data, photo, type: FILE_TYPES[extensionOf(rows[0].name)] ?? 'application/octet-stream' };
}

// ───────────── панель эксперта ─────────────

export async function expertPanel(db: Db, userId: string, competencyId: string): Promise<ExpertPanel> {
  await assertCanEdit(db, userId, competencyId);
  const row = await loadOne(db, competencyId, userId);
  const total = lessonIdsOf('competitor').length;
  const { rows } = await db.pool.query(
    `select u.id, u.full_name, u.login, m.phone, m.joined_at,
            (select count(*) from lesson_progress p
              where p.user_id = u.id and p.role = 'competitor' and p.completed_at is not null)::int as lessons,
            (select max(a.correct * 100 / a.total) from exam_attempts a
              where a.user_id = u.id and a.role = 'competitor' and a.finished_at is not null) as best,
            exists(select 1 from exam_attempts a where a.user_id = u.id and a.role = 'competitor' and a.passed) as passed,
            exists(select 1 from certificates k where k.user_id = u.id and k.role = 'competitor') as certified
       from competency_members m join users u on u.id = m.user_id
      where m.competency_id = $1 and u.role = 'competitor' and not u.is_admin
      order by m.joined_at, u.full_name`,
    [row.id],
  );
  const students: ExpertStudent[] = rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    login: r.login,
    phone: r.phone,
    joinedAt: r.joined_at.toISOString(),
    lessonsDone: r.lessons,
    lessonsTotal: total,
    best: r.best === null ? null : Math.floor(Number(r.best)),
    passed: r.passed,
    certified: r.certified,
  }));
  return {
    competency: toCompetency(row),
    files: await filesOf(db, row.id),
    links: await linksOf(db, row.id),
    events: await eventsOf(db, row.id),
    students,
  };
}

export async function updateText(db: Db, userId: string, competencyId: string, data: Record<string, unknown>): Promise<Competency> {
  await assertCanEdit(db, userId, competencyId);
  const short = pair(data.short, TEXT_LIMITS.short);
  const intro = pair(data.intro, TEXT_LIMITS.intro);
  await db.pool.query(
    'update competencies set short_ru = $2, short_kk = $3, intro_ru = $4, intro_kk = $5 where id = $1',
    [competencyId, short.ru, short.kk, intro.ru, intro.kk],
  );
  return toCompetency(await loadOne(db, competencyId, userId));
}

// ───────────── календарь и ссылки ─────────────

/** Количество строк компетенции под блокировкой: два одновременных добавления не превысят лимит. */
async function underLimit(c: { query: Db['pool']['query'] }, table: 'competency_events' | 'competency_links', competencyId: string, max: number) {
  await c.query('select pg_advisory_xact_lock(hashtext($1))', [`${table}:${competencyId}`]);
  const { rows } = await c.query<{ n: number }>(`select count(*)::int as n from ${table} where competency_id = $1`, [competencyId]);
  if (rows[0]!.n >= max) throw new ApiError('too_many_items');
}

function checkDay(value: unknown): string {
  const day = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
  const parsed = new Date(`${day}T00:00:00Z`);
  if (!day || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) throw new ApiError('bad_request');
  const year = parsed.getUTCFullYear();
  if (year < 2000 || year > 2100) throw new ApiError('bad_request');
  return day;
}

/** Дни недели 1–7 без повторов, по порядку. */
function checkWeekdays(value: unknown): number[] {
  if (!Array.isArray(value) || !value.length || value.length > 7) throw new ApiError('bad_request');
  if (!value.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)) throw new ApiError('bad_request');
  return [...new Set(value as number[])].sort((a, b) => a - b);
}

/** Время ЧЧ:ММ; «до» необязательно, но не раньше «с». */
function checkTime(value: unknown): { from: string; to: string | null } | null {
  if (value === undefined || value === null) return null;
  const v = value as { from?: unknown; to?: unknown };
  const hhmm = (x: unknown) => (typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? x : null);
  const from = hhmm(v.from);
  const to = v.to === undefined || v.to === null || v.to === '' ? null : hhmm(v.to);
  if (!from || (v.to && !to) || (to && to <= from)) throw new ApiError('bad_request');
  return { from, to };
}

export async function addEvent(db: Db, userId: string, competencyId: string, data: Record<string, unknown>): Promise<CompetencyEvent> {
  await assertCanEdit(db, userId, competencyId);
  // либо разовая дата, либо дни недели — не оба сразу
  const weekly = data.weekdays !== undefined && data.weekdays !== null;
  if (weekly === (data.day !== undefined && data.day !== null)) throw new ApiError('bad_request');
  const day = weekly ? null : checkDay(data.day);
  const weekdays = weekly ? checkWeekdays(data.weekdays) : null;
  const time = checkTime(data.time);
  const title = pair(data.title, TEXT_LIMITS.event, true);
  return db.tx(async (c) => {
    await underLimit(c, 'competency_events', competencyId, LIST_LIMITS.events);
    const { rows } = await c.query<{ id: string }>(
      `insert into competency_events (competency_id, day, weekdays, time_from, time_to, title_ru, title_kk, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [competencyId, day, weekdays, time?.from ?? null, time?.to ?? null, title.ru, title.kk, userId],
    );
    return { id: rows[0]!.id, day, weekdays, time, title };
  });
}

export async function deleteEvent(db: Db, userId: string, competencyId: string, eventId: string): Promise<void> {
  await assertCanEdit(db, userId, competencyId);
  const { rowCount } = await db.pool.query('delete from competency_events where id = $1 and competency_id = $2', [uuid(eventId), competencyId]);
  if (!rowCount) throw new ApiError('not_found');
}

/** Ссылка только на веб-страницу: без javascript:, data: и логина с паролем в адресе. */
export function checkUrl(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ApiError('bad_url');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || raw.length > TEXT_LIMITS.url || CONTROL.test(raw)) throw new ApiError('bad_url');
  return url.toString();
}

export async function addLink(db: Db, userId: string, competencyId: string, data: Record<string, unknown>): Promise<CompetencyLink> {
  await assertCanEdit(db, userId, competencyId);
  const url = checkUrl(data.url);
  const title = text(data.title, TEXT_LIMITS.link, true);
  const description = text(data.description ?? '', TEXT_LIMITS.description);
  return db.tx(async (c) => {
    await underLimit(c, 'competency_links', competencyId, LIST_LIMITS.links);
    const { rows } = await c.query<{ id: string }>(
      'insert into competency_links (competency_id, title, url, description, created_by) values ($1, $2, $3, $4, $5) returning id',
      [competencyId, title, url, description, userId],
    );
    return { id: rows[0]!.id, title, url, description };
  });
}

export async function deleteLink(db: Db, userId: string, competencyId: string, linkId: string): Promise<void> {
  await assertCanEdit(db, userId, competencyId);
  const { rowCount } = await db.pool.query('delete from competency_links where id = $1 and competency_id = $2', [uuid(linkId), competencyId]);
  if (!rowCount) throw new ApiError('not_found');
}

// ───────────── администратор ─────────────

const toAdmin = (r: Row & { learned?: number; passed?: number; certified?: number }): AdminCompetency => ({
  ...toCompetency(r),
  students: r.students ?? 0,
  progress: { learned: r.learned ?? 0, passed: r.passed ?? 0, certified: r.certified ?? 0 },
});

/** Итоги записанных студентов по каждой компетенции: только программа конкурсанта. */
const PROGRESS = `
  select m.competency_id,
         count(*) filter (where (select count(*) from lesson_progress p
                                  where p.user_id = u.id and p.role = 'competitor' and p.completed_at is not null) >= $1)::int as learned,
         count(*) filter (where exists(select 1 from exam_attempts a where a.user_id = u.id and a.role = 'competitor' and a.passed))::int as passed,
         count(*) filter (where exists(select 1 from certificates k where k.user_id = u.id and k.role = 'competitor'))::int as certified
    from competency_members m join users u on u.id = m.user_id
   where u.role = 'competitor' and not u.is_admin
   group by m.competency_id`;

export async function adminList(db: Db): Promise<AdminCompetency[]> {
  const { rows } = await db.pool.query<Row>(`select * from (${SELECT}) t order by t.archived, t.sort, t.name_ru`, [null]);
  const progress = await db.pool.query<{ competency_id: string; learned: number; passed: number; certified: number }>(PROGRESS, [lessonIdsOf('competitor').length]);
  const byId = new Map(progress.rows.map((p) => [p.competency_id, p]));
  return rows.map((r) => toAdmin({ ...r, ...byId.get(r.id) }));
}

export async function adminCreate(db: Db, data: Record<string, unknown>): Promise<AdminCompetency> {
  if (!isSector(data.sector)) throw new ApiError('bad_request');
  const name = pair(data.name, TEXT_LIMITS.name, true);
  const short = pair(data.short ?? { ru: '', kk: '' }, TEXT_LIMITS.short);
  const { rows } = await db.pool.query<{ id: string }>(
    `insert into competencies (sector, name_ru, name_kk, short_ru, short_kk, sort)
     values ($1, $2, $3, $4, $5, (select coalesce(max(sort), 0) + 1 from competencies)) returning id`,
    [data.sector, name.ru, name.kk, short.ru, short.kk],
  );
  return toAdmin(await loadOne(db, rows[0]!.id, null));
}

export async function adminUpdate(db: Db, id: string, data: Record<string, unknown>): Promise<AdminCompetency> {
  const row = await loadOne(db, id, null);
  const sector = data.sector === undefined ? row.sector : isSector(data.sector) ? data.sector : null;
  if (sector === null) throw new ApiError('bad_request');
  const name = data.name === undefined ? { ru: row.name_ru, kk: row.name_kk } : pair(data.name, TEXT_LIMITS.name, true);
  const short = data.short === undefined ? { ru: row.short_ru, kk: row.short_kk } : pair(data.short, TEXT_LIMITS.short);
  const flag = (v: unknown, current: boolean) => {
    if (v === undefined) return current;
    if (typeof v !== 'boolean') throw new ApiError('bad_request');
    return v;
  };
  await db.pool.query(
    `update competencies set sector = $2, name_ru = $3, name_kk = $4, short_ru = $5, short_kk = $6,
            enrollment_open = $7, archived = $8 where id = $1`,
    [row.id, sector, name.ru, name.kk, short.ru, short.kk, flag(data.enrollmentOpen, row.enrollment_open), flag(data.archived, row.archived)],
  );
  return toAdmin(await loadOne(db, row.id, null));
}

/**
 * Удаление навсегда: страница, материалы, ссылки, календарь и закрепления экспертов.
 * Пока в компетенции есть студенты, удалить нельзя: их сначала переводят в другую (или компетенцию убирают в архив).
 * Чтобы не удалить случайно, администратор вводит точное название.
 */
export async function adminDelete(db: Db, adminId: string, id: string, data: Record<string, unknown>): Promise<void> {
  const row = await loadOne(db, id, null);
  if (typeof data.confirm !== 'string' || data.confirm.trim() !== row.name_ru) throw new ApiError('confirm_mismatch');
  await db.tx(async (c) => {
    await c.query('select id from competencies where id = $1 for update', [row.id]);
    const members = await c.query('select 1 from competency_members where competency_id = $1 limit 1', [row.id]);
    if (members.rowCount) throw new ApiError('has_students');
    // журнал выбора ссылается на компетенцию: записи о ней уходят вместе с ней
    await c.query('update competency_log set from_id = null where from_id = $1', [row.id]);
    await c.query('delete from competency_log where competency_id = $1', [row.id]);
    await c.query('delete from competencies where id = $1', [row.id]);
    await c.query(`insert into admin_log (admin_id, user_id, action) values ($1, $1, $2)`, [adminId, `delete_competency:${row.name_ru}`]);
  });
}

export async function adminAssign(db: Db, adminId: string, id: string, userId: string): Promise<AdminCompetency> {
  const row = await loadOne(db, id, null);
  const user = await db.pool.query<{ role: string | null; is_admin: boolean }>('select role, is_admin from users where id = $1', [uuid(userId)]);
  if (!user.rows[0]) throw new ApiError('not_found');
  if (user.rows[0].role !== 'expert' || user.rows[0].is_admin) throw new ApiError('bad_request');
  await db.tx(async (c) => {
    const { rowCount } = await c.query(
      'insert into competency_experts (competency_id, user_id) values ($1, $2) on conflict do nothing',
      [row.id, userId],
    );
    if (rowCount) await c.query(`insert into admin_log (admin_id, user_id, action) values ($1, $2, 'assign_expert')`, [adminId, userId]);
  });
  return toAdmin(await loadOne(db, row.id, null));
}

export async function adminUnassign(db: Db, adminId: string, id: string, userId: string): Promise<AdminCompetency> {
  const row = await loadOne(db, id, null);
  await db.tx(async (c) => {
    const { rowCount } = await c.query('delete from competency_experts where competency_id = $1 and user_id = $2', [row.id, uuid(userId)]);
    if (rowCount) await c.query(`insert into admin_log (admin_id, user_id, action) values ($1, $2, 'unassign_expert')`, [adminId, userId]);
  });
  return toAdmin(await loadOne(db, row.id, null));
}

export async function adminStudents(db: Db, id: string): Promise<AdminCompetencyStudent[]> {
  const row = await loadOne(db, id, null);
  const { rows } = await db.pool.query(
    `select u.id, u.full_name, u.login, m.phone, m.joined_at from competency_members m
       join users u on u.id = m.user_id
      where m.competency_id = $1 and u.role = 'competitor' and not u.is_admin order by m.joined_at, u.full_name`,
    [row.id],
  );
  return rows.map((r) => ({ id: r.id, fullName: r.full_name, login: r.login, phone: r.phone, joinedAt: r.joined_at.toISOString() }));
}

export async function expertCandidates(db: Db): Promise<ExpertCandidate[]> {
  const { rows } = await db.pool.query(
    `select id, full_name, login from users where role = 'expert' and not is_admin order by full_name`,
  );
  return rows.map((r) => ({ id: r.id, fullName: r.full_name, login: r.login }));
}
