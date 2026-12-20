/**
 * Управление администраторами из консоли сервера.
 *   npm run admin -- <логин>              назначить администратором
 *   npm run admin -- <логин> --password   выдать временный пароль
 *   npm run admin -- <логин> --revoke     снять права
 */
import { issueTemporaryPassword } from '../server/admin';
import { createDb } from '../server/db';
// @ts-expect-error — JS-утилита без типов
import { startDb } from './db.mjs';

try {
  process.loadEnvFile('.env');
} catch {
  // .env не обязателен
}

const [login, flag] = process.argv.slice(2);
if (!login || (flag && flag !== '--password' && flag !== '--revoke')) {
  console.log('Использование: npm run admin -- <логин> [--password | --revoke]');
  process.exit(1);
}

const db = await createDb(process.env.DATABASE_URL ?? ((await startDb()).url as string));
try {
  const found = await db.pool.query<{ id: string }>('select id from users where login = $1', [login.trim().toLowerCase()]);
  const id = found.rows[0]?.id;
  if (!id) {
    console.log(`Пользователь «${login}» не найден. Сначала зарегистрируйте его на сайте.`);
    process.exitCode = 1;
  } else if (flag === '--password') {
    const password = await db.tx((c) => issueTemporaryPassword(c, id));
    console.log(`Временный пароль для ${login}: ${password}`);
  } else {
    await db.pool.query('update users set is_admin = $2 where id = $1', [id, flag !== '--revoke']);
    console.log(flag === '--revoke' ? `${login}: права администратора сняты` : `${login}: назначен администратором`);
  }
} finally {
  await db.close();
}
