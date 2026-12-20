import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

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
