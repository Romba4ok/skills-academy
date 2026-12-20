import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app';
import { createDb } from './db';

try {
  process.loadEnvFile('.env');
} catch {
  // .env не обязателен
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Не задан DATABASE_URL. Для разработки запустите `npm run dev`, для продакшена заполните .env.');
  process.exit(1);
}

const db = await createDb(url);
const app = createApp(db, { publicUrl: process.env.PUBLIC_URL });

// в продакшене тот же процесс отдаёт собранный сайт
if (existsSync('dist/index.html')) {
  app.use('*', serveStatic({ root: './dist' }));
  app.get('*', async (c) => c.html(await readFile('dist/index.html', 'utf8')));
}

const port = Number(process.env.PORT) || 3001;
serve({ fetch: app.fetch, port }, () => console.log(`Skills Academy API: http://localhost:${port}`));
