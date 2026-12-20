/** `npm start`: собранный сайт и API одним процессом. */
import { startDb } from './db.mjs';

try {
  process.loadEnvFile('.env');
} catch {
  // .env не обязателен
}

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = (await startDb()).url;
  console.log('PostgreSQL (dev): порт 54329. Остановить: npm run db:stop');
}

const { register } = await import('tsx/esm/api');
register();
await import('../server/index.ts');
