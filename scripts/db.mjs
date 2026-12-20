/**
 * Отдельный локальный кластер PostgreSQL для разработки (порт 54329).
 * Установленные службы и их базы не затрагиваются. `node scripts/db.mjs [stop]`
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const PORT = 54329;
const exe = process.platform === 'win32' ? '.exe' : '';
// путь без кириллицы: initdb на Windows плохо переносит не-ASCII каталоги
const HOME = join(process.env.LOCALAPPDATA ?? join(homedir(), '.local', 'share'), 'skills-academy');

function findBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const roots = ['D:/PostgreSQL', 'C:/Program Files/PostgreSQL', 'C:/PostgreSQL', '/usr/lib/postgresql'];
  const found = roots
    .filter(existsSync)
    .flatMap((root) => readdirSync(root).map((v) => ({ v: Number(v), bin: join(root, v, 'bin') })))
    .filter((x) => x.v && existsSync(join(x.bin, `initdb${exe}`)))
    .sort((a, b) => b.v - a.v);
  if (found[0]) return found[0].bin;
  throw new Error('PostgreSQL не найден. Укажите PG_BIN или DATABASE_URL.');
}

function run(bin, name, args, quiet = false) {
  return spawnSync(join(bin, name + exe), args, { stdio: quiet ? 'ignore' : 'inherit' }).status;
}

export async function startDb(database = 'skills_academy') {
  const bin = findBin();
  const version = spawnSync(join(bin, `postgres${exe}`), ['--version'], { encoding: 'utf8' }).stdout.match(/\d+/)?.[0];
  const data = join(HOME, `pgdata-${version}`);
  const pwFile = join(HOME, `password-${version}`);

  if (!existsSync(join(data, 'PG_VERSION'))) {
    mkdirSync(HOME, { recursive: true });
    writeFileSync(pwFile, randomBytes(18).toString('base64url'), { mode: 0o600 });
    const code = run(bin, 'initdb', ['-D', data, '-U', 'skills', '--pwfile', pwFile,
      '--auth=scram-sha-256', '-E', 'UTF8', '--locale=C'], true);
    if (code !== 0) throw new Error('initdb завершился с ошибкой');
  }
  if (run(bin, 'pg_ctl', ['status', '-D', data], true) !== 0) {
    const code = run(bin, 'pg_ctl', ['start', '-w', '-D', data, '-l', join(HOME, 'postgres.log'),
      '-o', `-p ${PORT} -c listen_addresses=127.0.0.1`], true);
    if (code !== 0) throw new Error(`PostgreSQL не запустился, см. ${join(HOME, 'postgres.log')}`);
  }

  const base = `postgres://skills:${readFileSync(pwFile, 'utf8').trim()}@127.0.0.1:${PORT}`;
  const admin = new pg.Client({ connectionString: `${base}/postgres` });
  await admin.connect();
  const exists = await admin.query('select 1 from pg_database where datname = $1', [database]);
  if (!exists.rowCount) await admin.query(`create database "${database}"`);
  await admin.end();
  return { url: `${base}/${database}`, admin: `${base}/postgres`, stop: () => run(bin, 'pg_ctl', ['stop', '-D', data, '-m', 'fast'], true) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = await startDb();
  if (process.argv[2] === 'stop') {
    db.stop();
    console.log('PostgreSQL (dev) остановлен');
  } else console.log(`PostgreSQL (dev) работает на порту ${PORT}, база skills_academy`);
}
