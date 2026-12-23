/** Компетенции на настоящем PostgreSQL (отдельная база skills_academy_comp_test). */
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEED_COMPETENCIES } from '../shared/content/competencies';
import type { AdminCompetency, Competency, CompetencyDetail, ExpertPanel, UserState } from '../shared/types';
import { createApp } from '../server/app';
import { createDb, type Db } from '../server/db';
// @ts-expect-error — JS-утилита без типов
import { startDb } from '../scripts/db.mjs';

let db: Db;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  let url = process.env.TEST_DATABASE_URL_COMP;
  if (!url) url = (await startDb('skills_academy_comp_test')).url as string;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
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

let ip = 1;
function session() {
  let cookie = '';
  const address = `10.7.0.${ip++}`;
  const send = async (method: string, path: string, init: { body?: BodyInit; headers?: Record<string, string> }) => {
    const res = await app.request(`/api${path}`, {
      method,
      headers: { 'x-forwarded-for': address, ...(cookie ? { Cookie: cookie } : {}), ...init.headers },
      body: method === 'GET' ? undefined : init.body,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0] as string;
    return res;
  };
  const call = async <T = any>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> => {
    const res = await send(method, path, { body: JSON.stringify(body ?? {}), headers: { 'Content-Type': 'application/json' } });
    return { status: res.status, data: (await res.json()) as T };
  };
  const upload = async (path: string, data: Uint8Array, meta: { name: string; year?: string; kind?: string; description?: string }, headers: Record<string, string> = { 'x-sa-upload': '1' }) => {
    const res = await send('POST', path, {
      body: data as unknown as BodyInit,
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-file-name': encodeURIComponent(meta.name),
        'x-file-year': meta.year ?? '',
        'x-file-kind': meta.kind ?? '',
        'x-file-description': encodeURIComponent(meta.description ?? ''),
        ...headers,
      },
    });
    return { status: res.status, data: (await res.json()) as any };
  };
  const raw = (path: string) => send('GET', path, {});
  return Object.assign(call, { upload, raw });
}
type Api = ReturnType<typeof session>;

async function signUp(login: string, role: 'competitor' | 'expert', name = 'Тест Тестов'): Promise<Api> {
  const api = session();
  const res = await api('POST', '/auth/register', { login, password: 'correct-horse-1', fullName: name, role });
  expect(res.status).toBe(200);
  return api;
}

async function makeAdmin(login: string): Promise<Api> {
  const api = await signUp(login, 'competitor', 'Администратор');
  await db.pool.query(`update users set is_admin = true, role = null where login = $1`, [login]);
  return api;
}

const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
const PHONE = '+7 701 123-45-67';

describe('компетенции', () => {
  let admin: Api;
  let first: Competency;
  let second: Competency;

  it('в пустой базе появляется стартовый список, повторный запуск его не дублирует', async () => {
    admin = await makeAdmin('adm');
    const list = (await admin('GET', '/admin/competencies')).data as AdminCompetency[];
    expect(list).toHaveLength(SEED_COMPETENCIES.length);
    await createDb(process.env.TEST_DATABASE_URL_COMP ?? (db as any).pool.options.connectionString).then((d) => d.close());
    expect(((await admin('GET', '/admin/competencies')).data as unknown[]).length).toBe(SEED_COMPETENCIES.length);
    first = list[0]!;
    second = list[1]!;
    expect(first.experts).toEqual([]);
    // 12 компетенций набора, страницы заполнены вводным текстом на обоих языках
    expect(list.map((c) => c.name.ru)).toContain('Информационная безопасность');
    expect(list.every((c) => c.intro.ru.length > 100 && c.intro.kk.length > 100 && c.short.ru && c.short.kk)).toBe(true);
    // карточка уже называется «О компетенции», первым заголовком текста это не повторяется
    expect(list.some((c) => c.intro.ru.startsWith('## О компетенции') || c.intro.kk.startsWith('## Құзыреттілік туралы'))).toBe(false);
  });

  it('повторный заголовок в начале текста убирается при запуске один раз', async () => {
    const id = (await db.pool.query<{ id: string }>(`select id from competencies where name_ru = 'Разработка мобильных приложений'`)).rows[0]!.id;
    const before = (await db.pool.query<{ intro_ru: string }>('select intro_ru from competencies where id = $1', [id])).rows[0]!.intro_ru;
    await db.pool.query(`update competencies set intro_ru = '## О компетенции' || chr(10) || intro_ru where id = $1`, [id]);
    await db.pool.query(`delete from app_secrets where name = 'competency_intro_heading'`);
    await createDb((db as any).pool.options.connectionString).then((d) => d.close());
    const after = (await db.pool.query<{ intro_ru: string }>('select intro_ru from competencies where id = $1', [id])).rows[0]!.intro_ru;
    expect(after).toBe(before);
  });

  it('старый список не удаляется, а уходит в архив; тексты экспертов не затираются', async () => {
    const url = process.env.TEST_DATABASE_URL_COMP ?? (db as any).pool.options.connectionString;
    const old = (await admin('POST', '/admin/competencies', { sector: 'construction', name: { ru: 'Кирпичная кладка', kk: '' } })).data as AdminCompetency;
    const mine = (await admin('GET', '/admin/competencies')).data as AdminCompetency[];
    const edited = mine.find((c) => c.name.ru === 'Графический дизайн')!;
    await (db as any).pool.query(`update competencies set intro_ru = 'Текст эксперта' where id = $1`, [edited.id]);
    await (db as any).pool.query(`delete from app_secrets where name = 'competency_list_2'`);
    await createDb(url).then((d) => d.close());
    const after = (await admin('GET', '/admin/competencies')).data as AdminCompetency[];
    expect(after.find((c) => c.id === old.id)?.archived).toBe(true);
    expect(after.filter((c) => !c.archived)).toHaveLength(SEED_COMPETENCIES.length);
    expect(after.find((c) => c.id === edited.id)?.intro.ru).toBe('Текст эксперта');
  });

  it('состояние нового пользователя: без компетенции и без закреплений', async () => {
    const api = await signUp('stud0', 'competitor');
    const me = (await api('GET', '/me')).data as UserState;
    expect(me.competency).toBeNull();
    expect(me.expertOf).toEqual([]);
  });

  it('студент выбирает компетенцию только с верным телефоном, телефон нормализуется', async () => {
    const api = await signUp('stud1', 'competitor');
    expect((await api('PUT', '/me/competency', { competencyId: first.id })).data.error).toBe('phone_invalid');
    expect((await api('PUT', '/me/competency', { competencyId: first.id, phone: '12345' })).data.error).toBe('phone_invalid');
    expect((await api('PUT', '/me/competency', { competencyId: first.id, phone: '+7 (701) 12-ab-67' })).data.error).toBe('phone_invalid');
    expect((await api('PUT', '/me/competency', { competencyId: 'не-id', phone: PHONE })).status).toBe(404);
    const ok = await api('PUT', '/me/competency', { competencyId: first.id, phone: PHONE });
    expect(ok.status).toBe(200);
    expect(ok.data.competency).toMatchObject({ id: first.id, phone: '+77011234567' });
  });

  it('смену компетенции можно делать без ограничений, студент состоит только в одной', async () => {
    const api = await signUp('stud2', 'competitor');
    await api('PUT', '/me/competency', { competencyId: first.id, phone: PHONE });
    for (const target of [second, first, second]) {
      const res = await api('PUT', '/me/competency', { competencyId: target.id, phone: PHONE });
      expect(res.data.competency.id).toBe(target.id);
    }
    const { rows } = await db.pool.query(
      `select count(*)::int as n from competency_members m join users u on u.id = m.user_id where u.login = 'stud2'`,
    );
    expect(rows[0].n).toBe(1);
    const log = await db.pool.query(
      `select array_agg(action order by l.id) as a from competency_log l join users u on u.id = l.user_id where u.login = 'stud2'`,
    );
    expect(log.rows[0].a).toEqual(['join', 'change', 'change', 'change']);
  });

  it('эксперт и администратор не записываются', async () => {
    const expert = await signUp('exp0', 'expert');
    expect((await expert('PUT', '/me/competency', { competencyId: first.id, phone: PHONE })).status).toBe(403);
    expect((await admin('PUT', '/me/competency', { competencyId: first.id, phone: PHONE })).status).toBe(403);
  });

  it('набор можно закрыть: новые не записываются, уже записанные остаются; архивную выбрать нельзя', async () => {
    const closed = (await admin('POST', '/admin/competencies', { sector: 'ict', name: { ru: 'Закрытая', kk: '' } })).data as AdminCompetency;
    const inside = await signUp('stud3', 'competitor');
    await inside('PUT', '/me/competency', { competencyId: closed.id, phone: PHONE });
    const patched = await admin('PATCH', `/admin/competencies/${closed.id}`, { enrollmentOpen: false });
    expect(patched.data.enrollmentOpen).toBe(false);

    const outside = await signUp('stud4', 'competitor');
    expect((await outside('PUT', '/me/competency', { competencyId: closed.id, phone: PHONE })).data.error).toBe('enrollment_closed');
    // записанный может обновить телефон, место за ним сохраняется
    const again = await inside('PUT', '/me/competency', { competencyId: closed.id, phone: '+77770001122' });
    expect(again.data.competency.phone).toBe('+77770001122');

    await admin('PATCH', `/admin/competencies/${closed.id}`, { enrollmentOpen: true, archived: true });
    const catalog = (await outside('GET', '/competencies')).data as Competency[];
    expect(catalog.some((c) => c.id === closed.id)).toBe(false);
    expect((await outside('PUT', '/me/competency', { competencyId: closed.id, phone: PHONE })).status).toBe(404);
    // а записанному она по-прежнему видна
    const mine = (await inside('GET', '/competencies')).data as Competency[];
    expect(mine.find((c) => c.id === closed.id)?.mine).toBe(true);
  });

  it('только администратор создаёт, меняет и закрепляет; студент и эксперт получают отказ', async () => {
    const student = await signUp('stud5', 'competitor');
    const expert = await signUp('exp1', 'expert');
    for (const api of [student, expert]) {
      expect((await api('GET', '/admin/competencies')).status).toBe(403);
      expect((await api('POST', '/admin/competencies', { sector: 'ict', name: { ru: 'Новая', kk: '' } })).status).toBe(403);
      expect((await api('PATCH', `/admin/competencies/${first.id}`, { archived: true })).status).toBe(403);
    }
    expect((await admin('POST', '/admin/competencies', { sector: 'нет', name: { ru: 'Новая', kk: '' } })).status).toBe(400);
    expect((await admin('POST', '/admin/competencies', { sector: 'ict', name: { ru: '', kk: '' } })).status).toBe(400);
  });

  describe('эксперт', () => {
    let expert: Api;
    let other: Api;
    let student: Api;
    let outsider: Api;
    let expertId: string;
    const target = () => first.id;

    beforeAll(async () => {
      expert = await signUp('exp2', 'expert', 'Эксперт Первый');
      other = await signUp('exp3', 'expert', 'Эксперт Второй');
      student = await signUp('stud6', 'competitor', 'Студент Записанный');
      outsider = await signUp('stud7', 'competitor', 'Студент Посторонний');
      expertId = (await expert('GET', '/me')).data.user.id;
      await student('PUT', '/me/competency', { competencyId: target(), phone: PHONE });
    });

    it('без закрепления панели нет', async () => {
      expect((await expert('GET', `/expert/competencies/${target()}`)).status).toBe(403);
      expect(((await expert('GET', '/me')).data as UserState).expertOf).toEqual([]);
    });

    it('закрепить можно только эксперта, экспертов может быть несколько', async () => {
      const studentId = (await student('GET', '/me')).data.user.id;
      expect((await admin('PUT', `/admin/competencies/${target()}/experts/${studentId}`)).status).toBe(400);
      expect((await admin('PUT', `/admin/competencies/${target()}/experts/${expertId}`)).status).toBe(200);
      const otherId = (await other('GET', '/me')).data.user.id;
      const both = (await admin('PUT', `/admin/competencies/${target()}/experts/${otherId}`)).data as AdminCompetency;
      expect(both.experts.map((e) => e.fullName)).toEqual(['Эксперт Второй', 'Эксперт Первый']);
      const candidates = (await admin('GET', '/admin/experts')).data as { login: string }[];
      expect(candidates.map((c) => c.login)).toEqual(expect.arrayContaining(['exp2', 'exp3']));
      expect(candidates.every((c) => !c.login.startsWith('stud'))).toBe(true);
      const me = (await expert('GET', '/me')).data as UserState;
      expect(me.expertOf.map((e) => e.id)).toEqual([target()]);
    });

    it('видит записанных студентов с телефоном и прогрессом, чужих — нет', async () => {
      const panel = (await expert('GET', `/expert/competencies/${target()}`)).data as ExpertPanel;
      const row = panel.students.find((s) => s.login === 'stud6')!;
      expect(row).toMatchObject({ phone: '+77011234567', lessonsDone: 0, best: null, passed: false, certified: false });
      expect(panel.students.some((s) => s.login === 'stud7')).toBe(false);
      expect((await other('GET', `/expert/competencies/${second.id}`)).status).toBe(403);
    });

    it('правит описание компетенции; студент видит его до записи', async () => {
      const res = await expert('PUT', `/expert/competencies/${target()}`, {
        short: { ru: 'Коротко', kk: '' },
        intro: { ru: 'Направления подготовки:\n1. Чертежи', kk: 'Қазақша' },
      });
      expect(res.status).toBe(200);
      const detail = (await outsider('GET', `/competencies/${target()}`)).data as CompetencyDetail;
      expect(detail.intro.ru).toContain('Чертежи');
      expect(detail.experts.map((e) => e.fullName)).toContain('Эксперт Первый');
      expect(detail.files).toBeNull();
      expect((await outsider('PUT', `/expert/competencies/${target()}`, { short: { ru: 'x', kk: '' }, intro: { ru: 'x', kk: '' } })).status).toBe(403);
      expect((await expert('PUT', `/expert/competencies/${target()}`, { short: { ru: 'x'.repeat(201), kk: '' }, intro: { ru: '', kk: '' } })).status).toBe(400);
    });

    it('загрузка: только разрешённые типы с верным содержимым, только со своим заголовком', async () => {
      const path = `/expert/competencies/${target()}/files`;
      const bad = new TextEncoder().encode('MZ-исполняемый');
      expect((await expert.upload(path, pdf, { name: 'a.pdf' }, {})).status).toBe(400); // без заголовка загрузки
      expect((await expert.upload(path, bad, { name: 'virus.exe' })).status).toBe(415);
      expect((await expert.upload(path, bad, { name: 'fake.pdf' })).status).toBe(415);
      expect((await expert.upload(path, bad, { name: 'fake.png' })).status).toBe(415);
      expect((await expert.upload(path, new Uint8Array(), { name: 'empty.pdf' })).status).toBe(415);
      expect((await expert.upload(path, new Uint8Array(15 * 1024 * 1024 + 10), { name: 'big.pdf' })).status).toBe(413);
      expect((await expert.upload(path, pdf, { name: 'a.pdf', year: '1900' })).status).toBe(400);
      expect((await expert.upload(path, pdf, { name: 'a.pdf', kind: 'virus' })).status).toBe(400);
      expect((await student.upload(path, pdf, { name: 'a.pdf' })).status).toBe(403);
      expect((await outsider.upload(path, pdf, { name: 'a.pdf' })).status).toBe(403);
      expect((await other.upload(`/expert/competencies/${second.id}/files`, pdf, { name: 'a.pdf' })).status).toBe(403);

      const ok = await expert.upload(path, pdf, { name: '../задания/2025 финал.pdf', year: '2025', kind: 'tasks', description: 'Конкурсное задание' });
      expect(ok.status).toBe(200);
      expect(ok.data).toMatchObject({ year: 2025, kind: 'tasks', description: 'Конкурсное задание', size: pdf.length });
      expect(ok.data.name).not.toMatch(/[\\/]/);
    });

    it('администратор правит страницу и материалы так же, как эксперт, и видит студентов', async () => {
      const path = `/expert/competencies/${target()}`;
      const panel = (await admin('GET', path)).data as ExpertPanel;
      expect(panel.students.length).toBeGreaterThan(0);
      expect((await admin('PUT', path, { short: { ru: 'Правка админа', kk: '' }, intro: { ru: 'Текст админа', kk: '' } })).status).toBe(200);
      const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
      const added = await admin.upload(`${path}/files`, pdf, { name: 'админ.pdf', kind: 'plan' });
      expect(added.status).toBe(200);
      expect((await admin('DELETE', `${path}/files/${added.data.id}`)).status).toBe(200);
      // контакт у администратора не хранится: он не эксперт этой компетенции
      expect((await admin('PUT', `${path}/contact`, { contact: 'x' })).status).toBe(403);
      // вернём текст, на который опираются остальные проверки
      await expert('PUT', path, { short: { ru: panel.competency.short.ru, kk: panel.competency.short.kk }, intro: panel.competency.intro });
    });

    it('контакт эксперта видят только записанные студенты', async () => {
      const path = `/expert/competencies/${target()}`;
      expect((await outsider(`PUT`, `${path}/contact`, { contact: 'x' })).status).toBe(403);
      expect((await student(`PUT`, `${path}/contact`, { contact: 'x' })).status).toBe(403);
      expect((await expert(`PUT`, `${path}/contact`, { contact: '@expert_kz, +7 701 000 00 00' })).data.contact).toBe('@expert_kz, +7 701 000 00 00');
      expect((await expert(`PUT`, `${path}/contact`, { contact: 'a'.repeat(101) })).status).toBe(400);
      expect((await expert('GET', path)).data.myContact).toBe('@expert_kz, +7 701 000 00 00');
      const seen = (await student('GET', `/competencies/${target()}`)).data;
      expect(seen.experts.find((e: any) => e.fullName === 'Эксперт Первый').contact).toBe('@expert_kz, +7 701 000 00 00');
      const hidden = (await outsider('GET', `/competencies/${target()}`)).data;
      expect(hidden.experts.find((e: any) => e.fullName === 'Эксперт Первый').contact).toBeUndefined();
      expect(JSON.stringify((await outsider('GET', '/competencies')).data)).not.toContain('expert_kz');
    });

    it('фото страницы: только изображения, видят все вошедшие, остальные материалы — нет', async () => {
      const path = `/expert/competencies/${target()}/files`;
      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
      const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
      expect((await expert.upload(path, pdf, { name: 'doc.pdf', kind: 'photo' })).status).toBe(415);
      expect((await expert.upload(path, new TextEncoder().encode('<svg onload=alert(1)>'), { name: 'a.svg', kind: 'photo' })).status).toBe(415);
      const ok = await expert.upload(path, png, { name: 'стенд.png', kind: 'photo', description: 'Рабочее место' });
      expect(ok.status).toBe(200);
      expect(ok.data.kind).toBe('photo');
      const outside = (await outsider('GET', `/competencies/${target()}`)).data as CompetencyDetail;
      expect(outside.photos.map((p) => p.id)).toContain(ok.data.id);
      expect(outside.files).toBeNull();
      // фото отдаётся всем вошедшим и может показываться на странице
      const shown = await outsider.raw(`/competencies/${target()}/files/${ok.data.id}?inline=1`);
      expect(shown.status).toBe(200);
      expect(shown.headers.get('content-disposition')).toMatch(/^inline/);
      expect(shown.headers.get('x-content-type-options')).toBe('nosniff');
      expect((await outsider.raw(`/competencies/${target()}/files/${ok.data.id}`)).headers.get('content-disposition')).toMatch(/^attachment/);
      // студент с доступом не получает фото в списке материалов, анонимный и посторонний документ — отказ
      const mine = (await student('GET', `/competencies/${target()}`)).data as CompetencyDetail;
      expect(mine.files!.every((f) => f.kind !== 'photo')).toBe(true);
      const doc = await expert.upload(path, pdf, { name: 'план.pdf', kind: 'plan' });
      expect((await outsider.raw(`/competencies/${target()}/files/${doc.data.id}`)).status).toBe(403);
      // гость без входа видит описание и фото, но не экспертов, контакты и материалы
      const guest = session();
      const list = (await guest('GET', '/public/competencies')).data as Record<string, unknown>[];
      expect(list.length).toBeGreaterThan(0);
      expect(list.every((c) => !('experts' in c) && !('intro' in c))).toBe(true);
      const page = await guest('GET', `/public/competencies/${target()}`);
      expect(page.status).toBe(200);
      expect(page.data.photos.map((p: { id: string }) => p.id)).toContain(ok.data.id);
      expect(page.data.experts).toBeUndefined();
      expect(page.data.files).toBeUndefined();
      expect(JSON.stringify(page.data)).not.toContain('@');
      expect((await guest.raw(`/competencies/${target()}/files/${ok.data.id}?inline=1`)).status).toBe(200);
      expect((await guest.raw(`/competencies/${target()}/files/${doc.data.id}`)).status).toBe(401);
      expect((await guest('GET', `/competencies/${target()}`)).status).toBe(401);
      expect((await guest('GET', '/public/competencies/not-a-uuid')).status).toBe(404);
      expect((await expert('DELETE', `${path}/${ok.data.id}`)).status).toBe(200);
      expect((await expert('DELETE', `${path}/${doc.data.id}`)).status).toBe(200);
    });

    it('материалы видят записанные студенты и эксперты, остальные — нет', async () => {
      const files = ((await student('GET', `/competencies/${target()}`)).data as CompetencyDetail).files!;
      expect(files).toHaveLength(1);
      expect(((await outsider('GET', `/competencies/${target()}`)).data as CompetencyDetail).files).toBeNull();

      const fileUrl = `/competencies/${target()}/files/${files[0]!.id}`;
      const res = await student.raw(fileUrl);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/pdf');
      expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename\*=UTF-8''/);
      expect(res.headers.get('content-security-policy')).toBe('sandbox');
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(pdf);
      expect((await expert.raw(fileUrl)).status).toBe(200);
      expect((await outsider.raw(fileUrl)).status).toBe(403);
      expect((await session().raw(fileUrl)).status).toBe(401);
    });

    it('студент другой компетенции теряет доступ к материалам прежней', async () => {
      const mover = await signUp('stud8', 'competitor');
      await mover('PUT', '/me/competency', { competencyId: target(), phone: PHONE });
      const files = ((await mover('GET', `/competencies/${target()}`)).data as CompetencyDetail).files!;
      expect((await mover.raw(`/competencies/${target()}/files/${files[0]!.id}`)).status).toBe(200);
      await mover('PUT', '/me/competency', { competencyId: second.id, phone: PHONE });
      expect((await mover.raw(`/competencies/${target()}/files/${files[0]!.id}`)).status).toBe(403);
    });

    it('лимит числа файлов и удаление', async () => {
      const path = `/expert/competencies/${target()}/files`;
      for (let i = 0; i < 19; i++) expect((await expert.upload(path, pdf, { name: `f${i}.pdf` })).status).toBe(200);
      expect((await expert.upload(path, pdf, { name: 'лишний.pdf' })).data.error).toBe('too_many_files');
      const panel = (await expert('GET', `/expert/competencies/${target()}`)).data as ExpertPanel;
      expect(panel.files).toHaveLength(20);
      expect((await student('DELETE', `/expert/competencies/${target()}/files/${panel.files[0]!.id}`)).status).toBe(403);
      expect((await expert('DELETE', `/expert/competencies/${target()}/files/${panel.files[0]!.id}`)).status).toBe(200);
      expect((await expert('DELETE', `/expert/competencies/${target()}/files/${panel.files[0]!.id}`)).status).toBe(404);
    });

    it('администратор видит студентов компетенции с телефонами и снимает закрепление', async () => {
      const list = (await admin('GET', `/admin/competencies/${target()}/students`)).data as { login: string; phone: string }[];
      expect(list.find((s) => s.login === 'stud6')?.phone).toBe('+77011234567');
      expect((await student('GET', `/admin/competencies/${target()}/students`)).status).toBe(403);

      const otherId = (await other('GET', '/me')).data.user.id;
      const after = (await admin('DELETE', `/admin/competencies/${target()}/experts/${otherId}`)).data as AdminCompetency;
      expect(after.experts.map((e) => e.fullName)).toEqual(['Эксперт Первый']);
      expect((await other('GET', `/expert/competencies/${target()}`)).status).toBe(403);
      const log = await db.pool.query(`select array_agg(action order by id) as a from admin_log where action like '%assign_expert'`);
      expect(log.rows[0].a).toEqual(expect.arrayContaining(['assign_expert', 'unassign_expert']));
    });

    it('выбранную роль сменить нельзя: студент остаётся студентом своей компетенции', async () => {
      const api = await signUp('stud9', 'competitor');
      await api('PUT', '/me/competency', { competencyId: target(), phone: PHONE });
      expect((await api('PATCH', '/me', { role: 'expert' })).status).toBe(200);
      const me = (await api('GET', '/me')).data as UserState;
      expect(me.user.role).toBe('competitor');
      expect(me.competency?.id).toBe(target());
      expect(me.expertOf).toEqual([]);
      const panel = (await expert('GET', `/expert/competencies/${target()}`)).data as ExpertPanel;
      expect(panel.students.some((s) => s.login === 'stud9')).toBe(true);
    });
  });
});
