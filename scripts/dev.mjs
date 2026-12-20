/** `npm run dev`: PostgreSQL (если не задан DATABASE_URL) + API + Vite. */
import { spawn } from 'node:child_process';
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

const children = [
  ['node_modules/tsx/dist/cli.mjs', 'watch', 'server/index.ts'],
  ['node_modules/vite/bin/vite.js'],
].map((args) => spawn(process.execPath, args, { stdio: 'inherit', env: process.env }));

const stop = () => children.forEach((c) => c.kill());
children.forEach((c) => c.on('exit', (code) => { stop(); process.exitCode = code ?? 0; }));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
