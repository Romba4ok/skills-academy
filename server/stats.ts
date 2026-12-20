/**
 * Статистика для кабинета администратора. Только чтение; учётные записи
 * администраторов не учитываются. Наружу уходят только агрегаты.
 */
import { LESSON_PASS_RATIO, TIME_ZONE, percentOf } from '../shared/config';
import { lessonIdsOf } from '../shared/content/courses';
import type { ModuleStats, Person, Stats, StatsFilter, Totals } from '../shared/stats';
import { ROLES, isRole, type Certificate, type Role } from '../shared/types';
import type { Db } from './db';
import { ApiError } from './errors';

export interface StatsData {
  quizzes: { user: string; role: Role; lessonId: string; correct: number; total: number; at: Date }[];
  lessons: { user: string; role: Role; lessonId: string; completedAt: Date }[];
  attempts: {
    user: string;
    role: Role;
    startedAt: Date;
    finishedAt: Date | null;
    correct: number | null;
    total: number;
    passed: boolean | null;
  }[];
  certificates: { user: string; role: Role; issuedAt: Date; number?: string; fullName?: string; correct?: number; total?: number }[];
}

export interface Member {
  id: string;
  login: string;
  fullName: string;
  role: Role | null;
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayOf = (date: Date): string => dayFormat.format(date);

function parseDay(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00Z`);
  const valid = /^20\d\d-\d\d-\d\d$/.test(value) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  if (!valid) throw new ApiError('bad_request');
  return value;
}

export function parseFilter(query: { from?: string; to?: string; role?: string }): StatsFilter {
  const role = query.role || 'all';
  if (role !== 'all' && !isRole(role)) throw new ApiError('bad_request');
  const from = parseDay(query.from);
  const to = parseDay(query.to);
  if (from && to && from > to) throw new ApiError('bad_request');
  return { from, to, role };
}

/** Момент, когда участник (пользователь в конкретной роли) впервые достиг этапа. */
interface Event {
  user: string;
  role: Role;
  day: string;
}

const key = (e: { user: string; role: Role }) => `${e.user}:${e.role}`;
const users = (items: { user: string }[]) => new Set(items.map((i) => i.user)).size;

function firstByKey(items: (Event & { at: number })[]): Map<string, Event> {
  const map = new Map<string, Event>();
  for (const item of [...items].sort((a, b) => a.at - b.at)) if (!map.has(key(item))) map.set(key(item), item);
  return map;
}

const event = (user: string, role: Role, date: Date) => ({ user, role, day: dayOf(date), at: date.getTime() });

function milestones(data: StatsData) {
  const started = firstByKey([
    ...data.quizzes.map((q) => event(q.user, q.role, q.at)),
    ...data.attempts.map((a) => event(a.user, a.role, a.startedAt)),
  ]);

  // курс завершён, когда пройден каждый урок; дата — последнего из них
  const done = new Map<string, Map<string, Date>>();
  for (const l of data.lessons) {
    const own = done.get(key(l)) ?? new Map<string, Date>();
    done.set(key(l), own.set(l.lessonId, l.completedAt));
  }
  const completed = new Map<string, Event>();
  for (const [id, own] of done) {
    const [user, role] = id.split(':') as [string, Role];
    const dates = lessonIdsOf(role).map((lessonId) => own.get(lessonId));
    if (dates.every(Boolean)) completed.set(id, event(user, role, new Date(Math.max(...dates.map((d) => d!.getTime())))));
  }

  const passed = firstByKey(
    data.attempts.filter((a) => a.passed && a.finishedAt).map((a) => event(a.user, a.role, a.finishedAt!)),
  );
  const certified = firstByKey(data.certificates.map((c) => event(c.user, c.role, c.issuedAt)));
  return { started, completed, passed, certified };
}

const addDays = (day: string, n: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
};

function bucketOf(day: string, unit: Stats['unit']): string {
  if (unit === 'day') return day;
  if (unit === 'month') return `${day.slice(0, 7)}-01`;
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

export function buildStats(data: StatsData, filter: StatsFilter, today = dayOf(new Date())): Stats {
  const inPeriod = (day: string) => (!filter.from || day >= filter.from) && (!filter.to || day <= filter.to);
  const roles: readonly Role[] = filter.role === 'all' ? ROLES : [filter.role];
  const marks = milestones(data);
  const attempts = data.attempts.map((a) => ({ ...a, day: dayOf(a.startedAt) })).filter((a) => inPeriod(a.day));
  const happened = (map: Map<string, Event>, among: readonly Role[]) =>
    [...map.values()].filter((e) => among.includes(e.role) && inPeriod(e.day));

  const totals = (among: readonly Role[]): Totals => {
    const own = attempts.filter((a) => among.includes(a.role));
    const scores = own.filter((a) => a.finishedAt).map((a) => percentOf(a.correct ?? 0, a.total));
    return {
      started: users(happened(marks.started, among)),
      completed: users(happened(marks.completed, among)),
      passed: users(happened(marks.passed, among)),
      certificates: users(happened(marks.certified, among)),
      average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      attempts: own.length,
    };
  };

  // когорта воронки: кто начал в этот период, независимо от того, когда дошёл дальше
  const cohort = happened(marks.started, roles);
  const reached = (map: Map<string, Event>) => users(cohort.filter((e) => map.has(key(e))));

  const events = [marks.started, marks.completed, marks.passed, marks.certified].map((m) => happened(m, roles));
  const first = filter.from ?? events.flat().reduce((min, e) => (e.day < min ? e.day : min), filter.to ?? today);
  const last = filter.to ?? (first > today ? first : today);
  const span = (Date.parse(last) - Date.parse(first)) / 86_400_000 + 1;
  const unit: Stats['unit'] = span <= 14 ? 'day' : span <= 120 ? 'week' : 'month';
  const buckets = new Map<string, Set<string>[]>();
  for (let day = first; day <= last; day = addDays(day, 1)) {
    const bucket = bucketOf(day, unit);
    if (!buckets.has(bucket)) buckets.set(bucket, [new Set(), new Set(), new Set(), new Set()]);
  }
  events.forEach((list, i) => list.forEach((e) => buckets.get(bucketOf(e.day, unit))?.[i]!.add(e.user)));

  const quizzes = data.quizzes.filter((q) => inPeriod(dayOf(q.at)));
  const modules: ModuleStats[] = roles.flatMap((role) =>
    lessonIdsOf(role).map((lessonId) => {
      const own = quizzes.filter((q) => q.role === role && q.lessonId === lessonId);
      const scores = own.map((q) => percentOf(q.correct, q.total));
      return {
        role,
        lessonId,
        learners: users(own),
        passed: users(own.filter((q) => q.correct >= Math.ceil(q.total * LESSON_PASS_RATIO - 1e-9))),
        average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
        tries: own.length,
      };
    }),
  );

  return {
    totals: totals(roles),
    byRole: { competitor: totals(['competitor']), expert: totals(['expert']) },
    unit,
    series: [...buckets].map(([date, [a, b, c, d]]) => ({ date, started: a!.size, completed: b!.size, passed: c!.size, certificates: d!.size })),
    funnel: {
      started: users(cohort),
      completed: reached(marks.completed),
      passed: reached(marks.passed),
      certified: reached(marks.certified),
    },
    modules,
  };
}

/**
 * Списки участников. Отметки считаются так же, как карточки дашборда, поэтому
 * числа совпадают. Зарегистрированные без единого действия тоже попадают в список.
 */
export function buildPeople(data: StatsData, members: Member[], filter: StatsFilter): Person[] {
  const inPeriod = (day: string | undefined) =>
    day !== undefined && (!filter.from || day >= filter.from) && (!filter.to || day <= filter.to);
  const marks = milestones(data);
  const group = <T extends { user: string; role: Role }>(items: T[]) => {
    const map = new Map<string, T[]>();
    for (const item of items) map.set(key(item), [...(map.get(key(item)) ?? []), item]);
    return map;
  };
  const lessons = group(data.lessons);
  const attempts = group(data.attempts);
  const certificates = group(data.certificates);
  const timeOf = (role: Role, map: Map<string, Event>, id: string) => (role ? map.get(id)?.day ?? null : null);

  const row = (member: Member, role: Role | null): Person => {
    const id = `${member.id}:${role}`;
    const own = attempts.get(id) ?? [];
    const finished = own.filter((a) => a.finishedAt);
    const started = role ? timeOf(role, marks.started, id) : null;
    return {
      userId: member.id,
      login: member.login,
      fullName: member.fullName,
      role,
      startedAt: started,
      completedAt: role ? timeOf(role, marks.completed, id) : null,
      lessonsDone: lessons.get(id)?.length ?? 0,
      lessonsTotal: role ? lessonIdsOf(role).length : 0,
      attempts: own.length,
      best: finished.length ? Math.max(...finished.map((a) => percentOf(a.correct ?? 0, a.total))) : null,
      passed: marks.passed.has(id),
      exams: own
        .filter((a) => inPeriod(dayOf(a.startedAt)))
        .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
        .map((a) => ({
          startedAt: a.startedAt.toISOString(),
          finishedAt: a.finishedAt?.toISOString() ?? null,
          correct: a.correct,
          total: a.total,
          passed: Boolean(a.passed),
        })),
      certificates: (certificates.get(id) ?? [])
        .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())
        .map((c): Certificate => ({
          number: c.number ?? '',
          role: c.role,
          fullName: c.fullName ?? member.fullName,
          correct: c.correct ?? 0,
          total: c.total ?? 0,
          issuedAt: c.issuedAt.toISOString(),
        })),
      flags: {
        started: inPeriod(marks.started.get(id)?.day),
        completed: inPeriod(marks.completed.get(id)?.day),
        passed: inPeriod(marks.passed.get(id)?.day),
        failed: !marks.passed.has(id) && finished.some((a) => inPeriod(dayOf(a.startedAt))),
        notTaken: !own.length && inPeriod(marks.started.get(id)?.day),
        certified: inPeriod(marks.certified.get(id)?.day),
      },
    };
  };

  const roles: readonly Role[] = filter.role === 'all' ? ROLES : [filter.role];
  return members
    .flatMap((member) => {
      const active = ROLES.filter((r) => marks.started.has(`${member.id}:${r}`) || lessons.has(`${member.id}:${r}`));
      if (active.length) return active.filter((r) => roles.includes(r)).map((r) => row(member, r));
      return filter.role === 'all' || filter.role === member.role ? [row(member, member.role)] : [];
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ru'));
}

export async function loadPeople(db: Db, filter: StatsFilter): Promise<Person[]> {
  const [data, members] = await Promise.all([
    loadData(db),
    db.pool.query<Member>('select id, login, full_name as "fullName", role from users where not is_admin'),
  ]);
  return buildPeople(data, members.rows, filter);
}

export async function loadStats(db: Db, filter: StatsFilter): Promise<Stats> {
  return buildStats(await loadData(db), filter);
}

async function loadData(db: Db): Promise<StatsData> {
  const own = (table: string, columns: string, where = '') =>
    `select t.user_id as "user", t.role, ${columns} from ${table} t
       join users u on u.id = t.user_id and not u.is_admin ${where}`;
  const [quizzes, lessons, attempts, certificates] = await Promise.all([
    db.pool.query(own('quiz_results', 't.lesson_id as "lessonId", t.correct, t.total, t.created_at as at')),
    db.pool.query(own('lesson_progress', 't.lesson_id as "lessonId", t.completed_at as "completedAt"', 'where t.completed_at is not null')),
    db.pool.query(own('exam_attempts', 't.started_at as "startedAt", t.finished_at as "finishedAt", t.correct, t.total, t.passed')),
    db.pool.query(own('certificates', 't.issued_at as "issuedAt", t.number, t.full_name as "fullName", t.correct, t.total')),
  ]);
  return { quizzes: quizzes.rows, lessons: lessons.rows, attempts: attempts.rows, certificates: certificates.rows };
}
