import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { SEED_COMPETENCIES, defaultIntro } from '../shared/content/competencies';

export type Client = pg.PoolClient;

export interface Db {
  pool: pg.Pool;
  secret: string;
  tx<T>(fn: (c: Client) => Promise<T>): Promise<T>;
  /** Транзакция с ролью skills_app: RLS видит только строки этого пользователя. */
  asUser<T>(userId: string, fn: (c: Client) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export async function createDb(connectionString: string): Promise<Db> {
  const pool = new pg.Pool({ connectionString, max: 10 });
  pool.on('error', (e) => console.error('[db]', e.message));

  async function tx<T>(fn: (c: Client) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const result = await fn(client);
      await client.query('commit');
      return result;
    } catch (e) {
      await client.query('rollback').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const secret = await tx(async (c) => {
    await c.query('select pg_advisory_xact_lock(727001)');
    await c.query(schema);
    // Список компетенций набора. Один раз: добавляем недостающие, прежние из примерного списка убираем в архив
    // (удалять нельзя: на них могут ссылаться записи студентов), пустые страницы заполняем вводным текстом.
    // Дальше список ведёт администратор, а тексты экспертов не трогаются.
    const marked = await c.query(`select 1 from app_secrets where name = 'competency_list_2'`);
    if (!marked.rowCount) {
      for (const [i, seed] of SEED_COMPETENCIES.entries()) {
        const intro = defaultIntro(seed);
        const found = await c.query<{ id: string }>('select id from competencies where name_ru = $1', [seed.name.ru]);
        if (found.rows[0]) {
          await c.query(
            `update competencies set archived = false, sort = $2,
                    intro_ru = case when intro_ru = '' and intro_kk = '' then $3 else intro_ru end,
                    intro_kk = case when intro_ru = '' and intro_kk = '' then $4 else intro_kk end
              where id = $1`,
            [found.rows[0].id, i, intro.ru, intro.kk],
          );
        } else {
          await c.query(
            `insert into competencies (sector, name_ru, name_kk, short_ru, short_kk, intro_ru, intro_kk, sort)
             values ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [seed.sector, seed.name.ru, seed.name.kk, seed.short.ru, seed.short.kk, intro.ru, intro.kk, i],
          );
        }
      }
      await c.query('update competencies set archived = true where name_ru <> all($1::text[])', [SEED_COMPETENCIES.map((x) => x.name.ru)]);
      await c.query(`insert into app_secrets (name, value) values ('competency_list_2', '1')`);
    }
    // Карточка уже называется «О компетенции»: такой же первый заголовок в тексте повторял её. Один раз убираем повтор.
    const heading = await c.query(`select 1 from app_secrets where name = 'competency_intro_heading'`);
    if (!heading.rowCount) {
      await c.query(`update competencies set intro_ru = substr(intro_ru, length('## О компетенции') + 2) where intro_ru like '## О компетенции' || chr(10) || '%'`);
      await c.query(`update competencies set intro_kk = substr(intro_kk, length('## Құзыреттілік туралы') + 2) where intro_kk like '## Құзыреттілік туралы' || chr(10) || '%'`);
      await c.query(`insert into app_secrets (name, value) values ('competency_intro_heading', '1')`);
    }
    await c.query(
      `insert into app_secrets (name, value) values ('option_ids', $1) on conflict do nothing`,
      [randomBytes(32).toString('hex')],
    );
    const { rows } = await c.query<{ value: string }>(`select value from app_secrets where name = 'option_ids'`);
    return rows[0]!.value;
  });

  return {
    pool,
    secret,
    tx,
    asUser: (userId, fn) =>
      tx(async (c) => {
        await c.query('set local role skills_app');
        await c.query(`select set_config('app.user_id', $1, true)`, [userId]);
        return fn(c);
      }),
    close: () => pool.end(),
  };
}
