/**
 * Сквозной сценарий в настоящем браузере: выбор роли → уроки → экзамен → сертификат (PDF),
 * конкурсант на русском, эксперт на казахском. Нужен `npm run build` и установленный Chrome/Edge.
 * Скриншоты и PDF складываются в E2E_OUT (по умолчанию e2e-results/).
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';
import { chromium, type Page } from 'playwright-core';
import { lessonIdsOf } from '../shared/content/courses';
import { QUIZ } from '../shared/content/quiz';
import type { Lang, Role } from '../shared/types';
import { EXAM_BANK, lessonQuestions, type BankQuestion } from '../server/questions';
import { kk } from '../src/i18n/kk';
import { ru } from '../src/i18n/ru';
// @ts-expect-error — JS-утилита без типов
import { startDb } from './db.mjs';

const OUT = process.env.E2E_OUT ?? 'e2e-results';
const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const problems: string[] = [];

const check = (condition: unknown, message: string) => {
  if (!condition) {
    problems.push(message);
    console.log('  ✗', message);
  }
};

async function noOverflow(page: Page, name: string) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(extra <= 0, `горизонтальная прокрутка ${extra}px: ${name} @${page.viewportSize()!.width}`);
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main .card .btn')]
      .filter((b) => {
        const a = b.getBoundingClientRect();
        const c = b.closest('.card')!.getBoundingClientRect();
        return a.width > 0 && (a.right > c.right + 1 || a.left < c.left - 1);
      })
      .map((b) => b.innerText.trim()),
  );
  const key = (await page.locator('body').innerText()).match(/\b(nav|common|roles|landing|auth|course|lesson|exam|cert|verify|rules|profile|achievements|errors|stats|practice|admin|people)\.[a-z][A-Za-z_]+/);
  check(!key, `виден ключ перевода ${key?.[0]}: ${name}`);
  check(!clipped.length, `кнопка выходит за карточку: ${clipped.join(', ')}: ${name} @${page.viewportSize()!.width}`);
}

async function shot(page: Page, name: string, fullPage = true) {
  await page.waitForTimeout(900);
  await noOverflow(page, name);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage });
}

/** Проверяет адаптивность на телефоне и планшете, затем возвращает десктоп. */
async function responsive(page: Page, name: string) {
  for (const [width, height] of [[390, 844], [820, 1180], [1180, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(350);
    await noOverflow(page, name);
    if (width === 390) await page.screenshot({ path: join(OUT, `${name}-mobile.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

const find = (bank: BankQuestion[], text: string, lang: Lang) => {
  const q = bank.find((b) => b.text[lang] === text);
  if (!q) throw new Error(`Вопрос не найден в банке: ${text}`);
  return q;
};

async function answerQuiz(page: Page, lessonId: string, lang: Lang, wrong = 0) {
  const bank = lessonQuestions(lessonId);
  // кнопка проверки есть только у загруженного, ещё не проверенного теста
  await page.getByRole('button', { name: (lang === 'kk' ? kk : ru).lesson.check }).waitFor();
  const fieldsets = page.locator('fieldset');
  for (let i = 0; i < (await fieldsets.count()); i++) {
    const set = fieldsets.nth(i);
    const legend = (await set.locator('legend').innerText()).replace(/^\d+\.\s*/, '');
    const q = find(bank, legend, lang);
    const option = q.options[i < wrong ? 1 : 0]!;
    await set.locator('label').filter({ has: page.getByText(option[lang], { exact: true }) }).click();
  }
}

/** Конкурсант после регистрации обязан выбрать компетенцию: до этого открыты только каталог и профиль. */
async function chooseCompetency(page: Page, lang: Lang) {
  const d = lang === 'kk' ? kk : ru;
  await page.getByRole('heading', { name: d.competencies.startTitle }).waitFor();
  const links = await page.locator('nav[aria-label] a:visible').allInnerTexts();
  check(links.length === 2, `до выбора компетенции в меню ${links.length} пунктов, а не 2`);
  for (const path of ['/course', '/exam', '/certificate']) {
    await page.goto(`${BASE}${path}`);
    await page.waitForURL('**/competencies/all', { timeout: 5000 }).catch(() => check(false, `до выбора компетенции открылась ${path}`));
  }
  await page.getByRole('heading', { name: d.competencies.startTitle }).waitFor();
  check((await page.locator('main li h3').count()) === 12, 'в каталоге должно быть 12 компетенций');
  await shot(page, `${lang}-competencies-start`);
  await responsive(page, `${lang}-competencies-start`);

  // поиск
  const total = await page.locator('main li h3').count();
  const cards = (n: number) => page.waitForFunction((x) => document.querySelectorAll('main li h3').length === x, n, { timeout: 5000 }).then(() => true, () => false);
  await page.getByRole('searchbox').fill('безопасност');
  check(await cards(1), 'поиск по компетенциям не сработал');
  await page.getByRole('searchbox').fill('');
  check(await cards(total), 'после очистки поиска список неполный');
  // фильтр по категории
  const chips = page.getByRole('group', { name: d.competencies.filters }).getByRole('button');
  check((await chips.count()) >= 3, 'не видно категории для фильтра');
  await chips.nth(1).click();
  await page.waitForFunction((n) => document.querySelectorAll('main li h3').length < n, total);
  check((await page.getByRole('status').filter({ hasText: /\d/ }).count()) > 0, 'нет счётчика найденных компетенций');
  await chips.nth(0).click();
  await page.waitForFunction((n) => document.querySelectorAll('main li h3').length === n, total);

  await page.getByRole('button', { name: d.competencies.choose }).first().click();
  const dialog = page.getByRole('dialog');
  // телефон уже указан при регистрации: в окне записи его не спрашивают
  await dialog.locator('[data-known-phone]').getByText('+7 701 123 45 67').waitFor();
  check(!(await dialog.locator('input[name=phone]').count()), 'при записи снова спрашивают телефон');
  await shot(page, `${lang}-join-dialog`, false);
  await dialog.getByRole('button', { name: d.competencies.join.confirmJoin }).click();
  await page.getByRole('heading', { name: d.course.title }).waitFor();
  check((await page.locator('nav[aria-label] a:visible').count()) >= 5, 'после выбора компетенции меню не открылось полностью');
}

async function register(page: Page, login: string, name: string, lang: Lang, role: Role) {
  const d = lang === 'kk' ? kk : ru;
  await page.locator('input[name=fullName]').fill(name);
  await page.locator('input[name=login]').fill(login);
  await page.locator('input[name=password]').fill('correct-horse-1');
  if (role === 'competitor') {
    // телефон спрашивается при регистрации и только у конкурсанта; сначала неверный номер
    await page.locator('input[name=phone]').fill('12345');
    await page.getByRole('button', { name: d.auth.submitRegister }).click();
    await page.getByRole('alert').waitFor();
    await page.locator('input[name=phone]').fill('+7 701 123 45 67');
  } else {
    // эксперт тоже оставляет телефон: по нему с ним свяжутся записанные студенты
    await page.locator('input[name=phone]').fill('+7 700 900 80 70');
  }
  await page.getByRole('button', { name: d.auth.submitRegister }).click();
  if (role === 'competitor') await chooseCompetency(page, lang);
  await page.getByRole('heading', { name: d.course.title }).waitFor();
  // роль выбрана: на главной «Продолжить обучение» и без карточек выбора
  await page.goto(`${BASE}/`);
  await page.locator('#main').getByRole('link', { name: d.landing.resume }).waitFor();
  check(!(await page.getByRole('button', { name: d.landing.startCourse }).count()), 'на главной остался выбор роли');
  check(!(await page.getByRole('link', { name: d.nav.start }).count()), 'в шапке осталось «Начать обучение»');
  await shot(page, `${lang}-home-signed`);
  await responsive(page, `${lang}-home-signed`);
  await page.locator('#main').getByRole('link', { name: d.landing.resume }).click();
  await page.getByRole('heading', { name: d.course.title }).waitFor();
}

const matchShot = new Set<Lang>();

/** Проходит интерактив урока до конца. */
async function playInteractive(page: Page, lessonId: string, lang: Lang) {
  const d = lang === 'kk' ? kk : ru;
  const box = page.locator('[data-interactive]');
  await box.waitFor();
  const type = await box.getAttribute('data-interactive');
  if (type === 'cards') {
    for (let i = 0; i < 20 && !(await box.locator('[data-done]').count()); i++) {
      await box.getByRole('button', { name: d.practice.allowed, exact: true }).click();
      await box.getByRole('button', { name: d.practice.nextCard, exact: true }).click();
    }
  } else if (type === 'match') {
    const total = await box.locator('[data-left]').count();
    // одна заведомо неверная пара: она не должна засчитаться
    await box.locator('[data-left="0"]').click();
    await box.locator('[data-right-of="1"]').click();
    check(await box.locator('[data-left="0"]').isEnabled(), `неверная пара засчитана: ${lessonId}`);
    for (let i = 0; i < total; i++) {
      await box.locator(`[data-left="${i}"]`).click();
      await box.locator(`[data-right-of="${i}"]`).click();
    }
    // каждая стрелка начинается у своей левой карточки и заканчивается у своей правой
    check((await box.locator('[data-arrow]').count()) === total, `не у всех пар есть стрелка: ${lessonId}`);
    const astray = await box.evaluate((root) =>
      [...root.querySelectorAll('[data-arrow]')].filter((arrow) => {
        const pair = arrow.getAttribute('data-arrow');
        const a = root.querySelector(`[data-left="${pair}"]`)!.getBoundingClientRect();
        const b = root.querySelector(`[data-right-of="${pair}"]`)!.getBoundingClientRect();
        const dot = arrow.querySelector('circle')!.getBoundingClientRect();
        const head = arrow.querySelectorAll('path')[1]!.getBoundingClientRect();
        return Math.abs(dot.top + dot.height / 2 - a.top - a.height / 2) > 3 || Math.abs(head.top + head.height / 2 - b.top - b.height / 2) > 3 || Math.abs(head.right - b.left) > 3;
      }).length,
    );
    check(astray === 0, `стрелки не на своих карточках (${astray}): ${lessonId}`);
    if (!matchShot.has(lang)) {
      matchShot.add(lang);
      await page.waitForTimeout(700);
      await box.screenshot({ path: join(OUT, `${lang}-match.png`) });
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(400);
      await box.screenshot({ path: join(OUT, `${lang}-match-mobile.png`) });
      const spilled = await box.evaluate((root) => [...root.querySelectorAll('[data-left], [data-right-of]')].filter((b) => b.scrollWidth > b.clientWidth).length);
      check(spilled === 0, `текст вылезает из карточки пары на телефоне (${spilled}): ${lessonId}`);
      await page.setViewportSize(size);
    }
  } else {
    const total = await box.locator('[data-event]').count();
    for (let i = 0; i < total; i++) await box.locator(`[data-event="${i}"]`).click();
  }
  check(await box.locator('[data-done]').count(), `интерактив не завершается: ${lessonId}`);
}

async function lessons(page: Page, role: Role, lang: Lang) {
  const d = lang === 'kk' ? kk : ru;
  const ids = lessonIdsOf(role);
  await page.goto(`${BASE}/course/lesson/${ids[0]}`);
  for (const [n, id] of ids.entries()) {
    await page.waitForURL(`**/course/lesson/${id}`);
    const flow = page.locator('[data-lesson]');
    const next = flow.locator('[data-next]');
    const material = flow.locator('[data-material]');
    const counter = flow.locator('[data-step]');
    await flow.waitFor();
    if (n === 0) {
      await shot(page, `${lang}-lesson-intro`);
      await responsive(page, `${lang}-lesson-intro`);
      // пункт правил открывается в материале того же урока
      await flow.getByRole('link', { name: /1\.2/ }).first().click();
      check(page.url().endsWith(`/course/lesson/${id}`), `ссылка на пункт увела из урока: ${page.url()}`);
      await page.locator('#p-1\\.2').waitFor();
      await flow.locator('[data-tab="intro"]').click();
    }
    if (n === 0) {
      for (const tab of ['scenario', 'quiz']) check(await flow.locator(`[data-tab="${tab}"]`).isDisabled(), `вкладка ${tab} открыта без прохождения`);
    }
    await next.click();
    await material.waitFor();
    // проходим материал по шагам до ситуации
    for (let step = 1; await material.isVisible(); step++) {
      const text = await material.innerText();
      check(text.length > 300, `пустой шаг ${step} в уроке ${id}`);
      if (lang === 'kk') check(/[ӘәҒғҚқҢңӨөҰұҮү]/.test(text), `материал урока ${id} не переведён`);
      // вопрос после шага: в самом первом сначала ошибаемся
      const question = material.locator('[data-step-check]:visible');
      check((await question.count()) === 1, `на шаге должен быть один вопрос: ${id}, шаг ${step}`);
      if (n === 0 && step === 1) {
        check(await next.isDisabled(), 'можно идти дальше без ответа');
        await question.locator('button:not([data-right])').first().click();
        check(await next.isDisabled(), 'неверный ответ открывает следующий шаг');
        check((await question.innerText()).includes(d.practice.tryAgain), 'после ошибки нет подсказки «попробуй ещё»');
      }
      await question.locator('button[data-right]').click();
      check((await question.innerText()).includes(d.lesson.correct), `верный ответ не засчитан: ${id}, шаг ${step}`);
      if (n === 0 && step === 2) {
        // после перезагрузки открыт тот же шаг
        const before = await counter.innerText();
        await page.reload();
        check((await counter.innerText()) === before, 'после перезагрузки сбился шаг урока');
        await shot(page, `${lang}-lesson-steps`);
        await responsive(page, `${lang}-lesson-steps`);
      }
      await next.click();
    }
    const scenario = flow.locator('[data-scenario]');
    check(await next.isDisabled(), `ситуацию можно пропустить: ${id}`);
    await scenario.locator('button:not([data-right])').first().click();
    check(await next.isDisabled(), `неверное действие открывает задание: ${id}`);
    check((await scenario.innerText()).includes(d.practice.outcome), `нет последствий выбора: ${id}`);
    await scenario.locator('button[data-right]').click();
    check((await scenario.innerText()).includes(d.lesson.action), `нет разбора правильного действия: ${id}`);
    if (n === 0) await shot(page, `${lang}-lesson-scenario`);
    await next.click();
    check(await next.isDisabled(), `тест открыт без интерактива: ${id}`);
    check(await flow.locator('[data-tab="quiz"]').isDisabled(), `вкладка теста открыта без интерактива: ${id}`);
    await playInteractive(page, id, lang);
    if (n === 0) {
      await shot(page, `${lang}-lesson-practice`);
      await responsive(page, `${lang}-lesson-practice`);
    }
    await next.click();
    if (n === 0) {
      // сначала ошибаемся: урок не засчитывается, есть пояснения
      await answerQuiz(page, id, lang, 2);
      // ответы не теряются, если вернуться к материалу
      await flow.locator('[data-tab="material"]').click();
      await flow.locator('[data-tab="quiz"]').click();
      await flow.locator('fieldset input:checked').nth(2).waitFor({ timeout: 3000 }).catch(() => undefined);
      check((await flow.locator('fieldset input:checked').count()) === 3, 'после возврата к материалу пропали ответы теста');
      await page.getByRole('button', { name: d.lesson.check }).click();
      await page.getByText(d.lesson.failed.split(':')[0]!).waitFor();
      await shot(page, `${lang}-lesson-failed`);
      await page.getByRole('button', { name: d.lesson.again }).click();
      await page.getByRole('button', { name: d.lesson.check }).waitFor();
    }
    await answerQuiz(page, id, lang);
    await page.getByRole('button', { name: d.lesson.check }).click();
    await page.getByText(d.lesson.passed.split('!')[0]!).waitFor();
    if (n === 0) {
      await shot(page, `${lang}-lesson`);
      await responsive(page, `${lang}-lesson`);
      const marked = () => flow.locator('fieldset input:checked').evaluateAll((inputs) => inputs.map((i) => i.closest('label')!.textContent).join('|'));
      const before = await marked();
      await page.reload();
      await flow.locator('[data-tab="material"]').click();
      check((await material.locator('[data-step-check]:visible [aria-pressed="true"]').count()) === 1, 'не запомнен ответ в материале');
      await flow.locator('[data-tab="scenario"]').click();
      check((await flow.locator('[data-scenario] [aria-pressed="true"]').count()) === 1, 'не запомнен выбор в ситуации');
      await flow.locator('[data-tab="scenario"] + button').click();
      check((await flow.locator('[data-interactive] [data-done]').count()) === 1, 'не запомнен интерактив');
      await flow.locator('[data-tab="quiz"]').click();
      await page.getByText(d.lesson.passed.split('!')[0]!).waitFor();
      check((await marked()) === before && before.split('|').length === 3, 'не запомнены ответы теста');
    }
    if (n === 2) {
      await page.goto(`${BASE}/course`);
      await page.getByRole('heading', { name: d.course.title }).waitFor();
      await shot(page, `${lang}-course-progress`);
      await responsive(page, `${lang}-course-progress`);
      await page.goto(`${BASE}/course/lesson/${ids[n + 1]}`);
    } else if (n < ids.length - 1) {
      await page.getByRole('link', { name: d.lesson.nextLesson }).click();
    }
  }
  console.log(`  уроки ${role}: ${ids.length}/${ids.length}`);
}

async function exam(page: Page, role: Role, lang: Lang, wrong: number) {
  const d = lang === 'kk' ? kk : ru;
  const bank = EXAM_BANK[role];
  await page.goto(`${BASE}/exam`);
  await page.getByRole('button', { name: d.exam.start }).click();
  await page.getByRole('timer').waitFor();
  const total = await page.locator('aside ol li').count();
  const text = () => page.locator('fieldset legend > span').last().innerText();
  const chosen: string[] = [];

  for (let i = 0; i < total; i++) {
    await page.getByText(d.exam.question.replace('{{n}}', String(i + 1)).replace('{{total}}', String(total)), { exact: true }).waitFor();
    const q = find(bank, await text(), lang);
    const option = q.options[i < wrong ? 1 : 0]!;
    chosen.push(option[lang]);
    await page.locator('fieldset label').filter({ has: page.getByText(option[lang], { exact: true }) }).click();

    if (i === 2) {
      // смена языка не сбрасывает ни вопрос, ни ответ
      const other: Lang = lang === 'ru' ? 'kk' : 'ru';
      await page.getByRole('button', { name: other === 'kk' ? 'KZ' : 'RU', exact: true }).click();
      check((await text()) === q.text[other], 'после смены языка сменился вопрос');
      check((await page.locator('fieldset label:has(input:checked)').innerText()) === option[other], 'после смены языка потерян ответ');
      await page.getByRole('button', { name: lang === 'kk' ? 'KZ' : 'RU', exact: true }).click();
      // перезагрузка не теряет попытку
      await page.waitForTimeout(900);
      await page.reload();
      await page.getByRole('timer').waitFor();
      check((await text()) === q.text[lang], 'после перезагрузки другой вопрос');
      check((await page.locator('fieldset label:has(input:checked)').innerText()) === option[lang], 'после перезагрузки потерян ответ');
    }
    if (i === 4) {
      await shot(page, `${lang}-exam`);
      await responsive(page, `${lang}-exam`);
      check(!(await page.locator('main').innerText()).includes(d.exam.correctAnswer), 'во время экзамена виден правильный ответ');
    }
    if (i < total - 1) await page.getByRole('button', { name: d.exam.nextQ, exact: true }).click();
  }

  await page.getByRole('button', { name: d.exam.finish }).click();
  await page.getByRole('dialog').getByRole('button', { name: d.exam.confirm, exact: true }).click();
  await page.getByRole('heading', { name: d.exam.passedTitle }).waitFor();
  await shot(page, `${lang}-result`);
  await responsive(page, `${lang}-result`);
  console.log(`  экзамен ${role}: ${total - wrong}/${total}`);

  await page.getByRole('link', { name: d.exam.certificate }).click();
  await page.getByRole('button', { name: d.cert.download }).waitFor();
  await shot(page, `${lang}-certificate`);
  await responsive(page, `${lang}-certificate`);
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    page.getByRole('button', { name: d.cert.download }).click(),
  ]);
  const file = join(OUT, `${lang}-certificate.pdf`);
  await download.saveAs(file);
  const head = (await readFile(file)).subarray(0, 5).toString();
  check(head === '%PDF-', 'скачанный файл не PDF');
  console.log('  PDF:', download.suggestedFilename());

  await page.getByRole('link', { name: d.cert.verify }).click();
  await page.getByRole('heading', { name: d.verify.valid }).waitFor();
  await shot(page, `${lang}-verify`);
}

/** Цифры дашборда должны совпадать с тем, что прошли два участника сценария. */
async function dashboard(page: Page) {
  const value = (key: string) => page.locator(`[data-card="${key}"] [data-value]`).getAttribute('data-value');
  const expect = async (numbers: Record<string, string>, when: string) => {
    for (const [key, want] of Object.entries(numbers)) {
      await page.waitForFunction(([k, w]) => document.querySelector(`[data-card="${k}"] [data-value]`)?.getAttribute('data-value') === w, [key, want], { timeout: 5000 })
        .catch(async () => check(false, `${when}: ${key} = ${await value(key)}, ожидалось ${want}`));
    }
  };
  await page.locator('[data-card="started"]').waitFor();
  await expect({ started: '2', completed: '2', passed: '2', certificates: '2', attempts: '2', average: '96' }, 'все роли');
  check((await page.locator('.recharts-area-area').count()) === 2, 'не построены две линии динамики');
  check((await page.locator('.recharts-pie-sector').count()) === 2, 'в кольце должно быть две роли');
  check((await page.locator('[data-funnel]').allInnerTexts()).join() === '2,2,2,2', 'неверная воронка');
  await shot(page, 'dashboard');
  await responsive(page, 'dashboard');

  await page.locator('select[data-role]').selectOption('competitor');
  await expect({ started: '1', passed: '1', attempts: '1', average: '96' }, 'конкурсанты');
  check((await page.locator('[data-result]').count()) === 1, 'в таблице должна остаться одна роль');
  await page.locator('select[data-role]').selectOption('expert');
  await expect({ started: '1', average: '95' }, 'эксперты');
  await page.locator('select[data-role]').selectOption('all');

  await page.locator('select[data-period]').selectOption('custom');
  await page.locator('input[data-from]').fill('2001-01-01');
  await page.locator('input[data-to]').fill('2001-01-31');
  await expect({ started: '0', certificates: '0', attempts: '0', average: '' }, 'пустой период');
  await shot(page, 'dashboard-empty');
  await page.locator('select[data-period]').selectOption('7');
  await expect({ started: '2', attempts: '2' }, '7 дней');

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: ru.stats.export }).click()]);
  const path = join(OUT, 'statistics.csv');
  await file.saveAs(path);
  const csv = await readFile(path, 'utf8');
  check(csv.startsWith('\uFEFF'), 'в CSV нет BOM');
  check(csv.includes(`${ru.stats.started};2;1;1`), 'в CSV неверная строка «начали курс»');
  check(csv.includes(ru.stats.modules), 'в CSV нет статистики модулей');

  for (const section of ['learning', 'exams', 'certificates'] as const) {
    await page.getByRole('link', { name: ru.stats.nav[section], exact: true }).click();
    await page.getByRole('heading', { level: 1, name: ru.stats.titles[section] }).waitFor();
    await page.locator('[data-card="passed"], [data-card="started"]').first().waitFor();
    check(page.url().includes('period=7'), `фильтр не перенёсся в раздел ${section}`);
    if (section === 'learning') {
      await page.locator('[data-learner]').first().waitFor();
      check((await page.locator('[data-learner]').count()) === 2, 'в списке обучения должно быть двое');
    }
    if (section === 'exams') {
      await page.locator('[data-attempt]').first().waitFor();
      const attempts = (await page.locator('[data-attempt]').allInnerTexts()).join(' ');
      check((await page.locator('[data-attempt]').count()) === 2 && attempts.includes('96%') && attempts.includes('95%'), `неверный список попыток: ${attempts}`);
    }
    if (section === 'learning') check((await page.locator('[data-module]').count()) === 19, 'в статистике не все модули');
    await shot(page, `dashboard-${section}`);
    await responsive(page, `dashboard-${section}`);
  }
  await page.getByRole('link', { name: ru.stats.nav.overview, exact: true }).click();
  await page.getByRole('button', { name: 'KZ', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: kk.stats.titles.overview }).waitFor();
  await shot(page, 'dashboard-kk');
  await responsive(page, 'dashboard-kk');
  await page.getByRole('button', { name: 'RU', exact: true }).click();
  console.log('  дашборд: фильтры, графики, CSV');
}

/** Списки участников, отбор по статусам и просмотр сертификата. */
async function people(page: Page) {
  await page.locator('[data-card="passed"]').click();
  await page.waitForURL(/\/admin\/people.*status=passed/);
  await page.locator('[data-person="competitor.e2e"]').waitFor();
  const counts = async () => (await page.locator('[data-count]').allInnerTexts()).join();
  check((await counts()) === '2,2,2,2,0,0,2', `неверные счётчики списков: ${await counts()}`);
  await shot(page, 'people');
  await responsive(page, 'people');
  await page.locator('[data-status="failed"]').click();
  await page.locator('[data-person]').first().waitFor({ state: 'detached', timeout: 5000 }).catch(() => check(false, 'в «не сдали» не должно быть никого'));
  await page.locator('[data-status="all"]').click();
  await page.locator('[data-person="expert.e2e"]').waitFor();
  await page.getByRole('searchbox').fill('competitor');
  await page.locator('[data-person="expert.e2e"]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => check(false, 'поиск не отфильтровал список'));

  await page.locator('[data-person="competitor.e2e"] [data-view]').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[data-certificate]').waitFor();
  check((await dialog.innerText()).includes('Сериков Алихан'), 'в сертификате не то имя');
  await page.screenshot({ path: join(OUT, 'certificate-view.png') });
  const [pdf] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    dialog.getByRole('button', { name: ru.cert.download }).click(),
  ]);
  check(pdf.suggestedFilename().endsWith('.pdf'), 'сертификат не скачался');
  await dialog.getByRole('button', { name: ru.nav.close }).click();

  // обучение, экзамены и сертификаты — один пункт меню, сертификаты открываются вкладкой внутри него
  await page.getByRole('link', { name: ru.stats.nav.learning, exact: true }).click();
  await page.getByRole('link', { name: ru.stats.nav.certificates, exact: true }).click();
  await page.locator('[data-person] [data-view]').first().waitFor();
  check((await page.locator('[data-person] [data-view]').count()) === 2, 'в разделе «Сертификаты» должно быть два сертификата');
  // нажатие на участника во вкладке «Сертификаты» сразу показывает сертификат, а не карточку
  await page.locator('[data-person] [data-open]').first().click();
  await page.getByRole('dialog').getByRole('button', { name: ru.cert.download }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: ru.nav.close }).click();
  await shot(page, 'certificates-list');
  await page.getByRole('link', { name: ru.stats.nav.overview, exact: true }).click();
  console.log('  участники: списки и просмотр сертификата');
}

/** Администратор сбрасывает пароль, пользователь входит с временным и меняет его. */
async function adminFlow(browser: Awaited<ReturnType<typeof chromium.launch>>, url: string) {
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => problems.push(`исключение: ${e.message}`));
    return { context, page };
  };
  const signIn = async (page: Page, login: string, password: string) => {
    await page.goto(`${BASE}/auth?mode=login`);
    await page.locator('input[name=login]').fill(login);
    await page.locator('input[name=password]').fill(password);
    await page.getByRole('button', { name: ru.auth.submitLogin, exact: true }).click();
  };

  const boss = await open();
  const created = await boss.context.request.post(`${BASE}/api/auth/register`, {
    data: { login: 'admin.e2e', password: 'correct-horse-1', fullName: 'Админ Тестовый', role: 'expert', phone: '+7 700 000 00 01' },
  });
  check(created.ok(), 'не удалось зарегистрировать администратора');
  const cli = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/admin.ts', 'admin.e2e'], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: 'utf8',
  });
  check(cli.status === 0, `npm run admin завершился с ошибкой: ${cli.stderr}`);

  const page = boss.page;
  // администратор после входа попадает только в кабинет
  await page.context().clearCookies();
  await signIn(page, 'admin.e2e', 'correct-horse-1');
  await page.waitForURL('**/admin');
  for (const path of ['/', '/course', '/rules', '/profile', '/exam']) {
    await page.goto(`${BASE}${path}`);
    await page.waitForURL('**/admin', { timeout: 5000 }).catch(() => check(false, `администратору открылась страница сайта ${path}`));
  }
  await dashboard(page);
  await people(page);

  await page.getByRole('link', { name: ru.stats.nav.people, exact: true }).click();
  await page.locator('[data-person="competitor.e2e"] [data-open]').click();
  await page.getByRole('button', { name: ru.admin.reset, exact: true }).click();
  await page.getByRole('button', { name: ru.admin.resetYes, exact: true }).click();
  const temporary = await page.locator('[data-temporary]').innerText();
  await shot(page, 'admin-user');
  await responsive(page, 'admin-user');

  const student = await open();
  await signIn(student.page, 'competitor.e2e', temporary);
  await student.page.waitForURL('**/profile');
  await student.page.getByText(ru.profile.mustChange).waitFor();
  await shot(student.page, 'password-temporary');
  await student.page.goto(`${BASE}/course`);
  await student.page.waitForURL('**/profile');
  await student.page.locator('input[name=current]').fill(temporary);
  await student.page.locator('input[name=next]').fill('new-password-42');
  await student.page.getByRole('button', { name: ru.profile.changePassword, exact: true }).click();
  await student.page.getByText(ru.profile.mustChange).waitFor({ state: 'detached' });
  await student.page.goto(`${BASE}/course`);
  await student.page.getByRole('heading', { name: ru.course.title }).waitFor();
  check(!(await student.page.locator('a[href^="/admin"]').count()), 'обычный пользователь видит ссылку на кабинет');
  await student.page.goto(`${BASE}/admin`);
  await student.page.waitForURL('**/course');
  await boss.context.close();
  await student.context.close();
  console.log('  администратор: сброс и смена пароля');
}

/** Администратор заводит компетенцию и закрепляет эксперта, эксперт наполняет страницу, студент переходит в неё. */
async function competencyFlow(browser: Awaited<ReturnType<typeof chromium.launch>>) {
  const open = async (lang: 'ru' | 'kk') => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => problems.push(`исключение: ${e.message}`));
    if (lang === 'kk') await page.addInitScript(() => localStorage.setItem('sa_lang', 'kk'));
    return { context, page };
  };
  const signIn = async (page: Page, login: string, password: string, lang: Lang) => {
    await page.goto(`${BASE}/auth?mode=login`);
    await page.locator('input[name=login]').fill(login);
    await page.locator('input[name=password]').fill(password);
    await page.getByRole('button', { name: (lang === 'kk' ? kk : ru).auth.submitLogin, exact: true }).click();
  };
  const name = 'Тестовая компетенция Е2Е';

  // администратор
  const boss = await open('ru');
  await signIn(boss.page, 'admin.e2e', 'correct-horse-1', 'ru');
  await boss.page.waitForURL('**/admin');
  await boss.page.getByRole('link', { name: ru.stats.nav.competencies, exact: true }).click();
  await boss.page.getByRole('heading', { name: ru.competencies.admin.title }).waitFor();
  check((await boss.page.locator('main li button[role=switch]').count()) === 12, 'в кабинете должно быть 12 компетенций');
  await shot(boss.page, 'admin-competencies');
  await responsive(boss.page, 'admin-competencies');
  await boss.page.getByRole('link', { name: ru.competencies.admin.add }).click();
  // «Добавить» открывает ту же страницу, только пустую: название и описание печатаются прямо в баннере
  await boss.page.getByLabel(ru.competencies.admin.nameLabel).fill(name);
  await boss.page.getByLabel(ru.competencies.expert.short, { exact: true }).fill('Проверка закрепления эксперта.');
  await boss.page.getByRole('button', { name: ru.competencies.admin.create, exact: true }).click();
  // после создания открывается страница компетенции: эксперта выбирают кнопкой справа
  await boss.page.getByRole('button', { name: ru.competencies.admin.pickExpertBtn }).click();
  const dialog = boss.page.getByRole('dialog');
  await dialog.getByRole('heading', { name: ru.competencies.admin.expertsTitle }).first().waitFor();
  const candidate = dialog.locator('[data-candidate="expert.e2e"]');
  await candidate.waitFor();
  check(!(await dialog.locator('[data-candidate="competitor.e2e"]').count()), 'студент попал в список экспертов');
  await candidate.getByRole('button').click();
  await dialog.getByRole('button', { name: ru.competencies.admin.unassign.replace('{{name}}', 'Әбілқайыр Нұрғиса Қайратұлы') }).waitFor();
  await shot(boss.page, 'admin-competency-experts', false);
  await dialog.getByRole('button', { name: ru.nav.close }).click();
  // календарь подготовки и полезная ссылка сохраняются сразу
  await boss.page.locator('input[name=day]').fill('2099-03-15');
  await boss.page.locator('input[name=eventTitle]').fill('Отборочный этап');
  await boss.page.getByRole('button', { name: ru.competencies.calendar.addButton, exact: true }).click();
  await boss.page.locator('[data-event]', { hasText: 'Отборочный этап' }).waitFor();
  // регулярные занятия: каждый понедельник и среду
  await boss.page.getByRole('button', { name: ru.competencies.calendar.kindWeekly, exact: true }).click();
  await boss.page.locator('[data-weekday="1"]').click();
  await boss.page.locator('[data-weekday="3"]').click();
  await boss.page.locator('input[name=timeFrom]').fill('16:00');
  await boss.page.locator('input[name=timeTo]').fill('18:00');
  await boss.page.locator('input[name=eventTitle]').fill('Тренировка в мастерской');
  await boss.page.getByRole('button', { name: ru.competencies.calendar.addButton, exact: true }).click();
  // занятие видно в понедельник и среду, во вторник — нет
  await boss.page.locator('[data-day-tab="1"]').click();
  await boss.page.locator('[data-weekly]', { hasText: 'Тренировка в мастерской' }).waitFor();
  await boss.page.locator('[data-day-tab="2"]').click();
  await boss.page.locator('[data-day-panel]').getByText(ru.competencies.calendar.dayEmpty).waitFor();
  await boss.page.locator('input[name=url]').fill('https://developer.android.com/');
  await boss.page.locator('input[name=linkTitle]').fill('Документация Android');
  await boss.page.getByRole('button', { name: ru.competencies.links.addButton, exact: true }).click();
  await boss.page.locator('[data-link]', { hasText: 'Документация Android' }).waitFor();
  // администратор правит страницу так же, как эксперт, и видит студентов
  await boss.page.goto(`${BASE}/admin/competencies`);
  await boss.page.getByRole('link', { name: ru.competencies.admin.page, exact: true }).first().click();
  await boss.page.getByRole('button', { name: new RegExp(`^${ru.competencies.admin.tabs.students}`) }).waitFor();
  await boss.page.locator('textarea').first().waitFor();
  // набор открывается и закрывается прямо в баннере страницы
  const intake = boss.page.getByRole('switch', { name: ru.competencies.admin.enrollmentOpen });
  await intake.click();
  await boss.page.getByRole('switch', { name: ru.competencies.admin.enrollmentClosed }).waitFor();
  await boss.page.getByRole('switch', { name: ru.competencies.admin.enrollmentClosed }).click();
  await intake.waitFor();
  // название правится в баннере и сохраняется вместе со страницей
  const title = boss.page.getByLabel(ru.competencies.admin.nameLabel);
  const oldTitle = await title.inputValue();
  await title.fill(`${oldTitle} (правка)`);
  await boss.page.getByRole('button', { name: ru.common.save, exact: true }).click();
  await boss.page.getByText(ru.competencies.expert.saved).first().waitFor();
  await title.fill(oldTitle);
  await boss.page.getByRole('button', { name: ru.common.save, exact: true }).click();
  await boss.page.getByText(ru.competencies.expert.saved).first().waitFor();
  await shot(boss.page, 'admin-competency-page');
  await responsive(boss.page, 'admin-competency-page');
  // «Как видят студенты» открывает страницу внутри кабинета и возвращает обратно
  await boss.page.getByRole('link', { name: ru.competencies.expert.viewAsStudent }).click();
  await boss.page.waitForURL('**/preview');
  await boss.page.getByRole('heading', { level: 1 }).waitFor();
  check(boss.page.url().includes('/admin/'), 'просмотр как студент увёл администратора из кабинета');
  await boss.page.getByRole('link', { name: ru.common.back, exact: true }).click();
  await boss.page.waitForURL(/\/admin\/competencies\/[^/]+$/);
  await boss.context.close();
  console.log('  компетенции: администратор создал и закрепил эксперта, открыл страницу');

  // гость смотрит каталог без входа, но записаться не может
  const visitor = await open('ru');
  await visitor.page.goto(`${BASE}/`);
  await visitor.page.getByRole('navigation', { name: ru.nav.main }).getByRole('link', { name: ru.nav.competencies, exact: true }).click();
  await visitor.page.waitForURL('**/competencies/all');
  await visitor.page.getByRole('link', { name: ru.competencies.details }).first().waitFor();
  check((await visitor.page.getByRole('link', { name: ru.competencies.details }).count()) >= 12, 'гость не видит каталог компетенций');
  check(Boolean(await visitor.page.getByText(ru.competencies.guestHint).count()), 'гостю не показана подсказка о входе');
  await shot(visitor.page, 'guest-competencies');
  await responsive(visitor.page, 'guest-competencies');
  // «Узнай своё направление»: вопросы по одному, затем подходящие компетенции из текущего списка
  await visitor.page.getByRole('button', { name: ru.competencies.quiz.start }).click();
  const quiz = visitor.page.getByRole('dialog');
  for (const _ of QUIZ) {
    await quiz.locator('[data-quiz-option]').first().click();
  }
  await quiz.locator('[data-quiz-result]').first().waitFor();
  check((await quiz.locator('[data-quiz-result]').count()) >= 1, 'тест направления ничего не подобрал');
  await shot(visitor.page, 'guest-quiz-result', false);
  await quiz.getByRole('button', { name: ru.nav.close }).click();
  await visitor.page.getByRole('link', { name: ru.competencies.details }).first().click();
  await visitor.page.getByRole('link', { name: ru.competencies.guestJoin }).first().waitFor();
  await shot(visitor.page, 'guest-competency-page');
  await visitor.context.close();
  console.log('  компетенции: гость видит каталог и страницу без входа');

  // эксперт (интерфейс на казахском)
  const expert = await open('kk');
  const e = expert.page;
  await signIn(e, 'expert.e2e', 'correct-horse-1', 'kk');
  await e.getByRole('link', { name: kk.nav.expert, exact: true }).first().click();
  await e.getByRole('heading', { name: kk.competencies.expert.title }).waitFor();
  await shot(e, 'kk-expert-page');
  await responsive(e, 'kk-expert-page');
  check(!(await e.locator('input[name=contact]').count()), 'у эксперта осталось отдельное поле контакта');
  await e.locator('textarea').first().fill('Направления подготовки:\n1. Чертежи\n2. Расчёты');
  await e.getByRole('button', { name: kk.common.save, exact: true }).click();
  await e.getByText(kk.competencies.expert.saved).first().waitFor();
  await e.locator('input[type=file]').setInputFiles({ name: 'задания-2025.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n') });
  await e.locator('input[name=year]').fill('2025');
  await e.locator('input[name=description]').fill('Конкурсное задание');
  await e.getByRole('button', { name: kk.competencies.expert.upload, exact: true }).click();
  await e.getByText('задания-2025.pdf').waitFor();
  await shot(e, 'kk-expert-files');
  // неподходящий файл отклоняется
  await e.locator('input[type=file]').setInputFiles({ name: 'virus.pdf', mimeType: 'application/pdf', buffer: Buffer.from('MZ-не pdf') });
  await e.getByRole('button', { name: kk.competencies.expert.upload, exact: true }).click();
  await e.getByRole('alert').waitFor();
  check((await e.getByText('virus.pdf').count()) === 0, 'неверный файл попал в список');
  await expert.context.close().catch(() => undefined);

  // студент: переходит в новую компетенцию
  const student = await open('ru');
  const s = student.page;
  await signIn(s, 'competitor.e2e', 'new-password-42', 'ru');
  // записанному студенту вкладка сразу открывает страницу его компетенции, а не каталог
  await s.getByRole('link', { name: ru.nav.expert, exact: true }).first().click();
  await s.getByRole('heading', { level: 1 }).filter({ hasText: 'IT-решения для бизнеса' }).waitFor();
  await s.getByText(ru.competencies.joined).waitFor();
  await shot(s, 'competency-mine-page');
  await s.getByRole('link', { name: ru.competencies.browse }).click();
  await s.getByRole('heading', { name: ru.competencies.title, exact: true }).waitFor();
  check((await s.getByText(ru.competencies.mine, { exact: true }).count()) > 0, 'не видно «Моя компетенция»');
  await shot(s, 'competencies-mine');
  await s.getByRole('searchbox').fill('Е2Е');
  await s.getByRole('heading', { name }).waitFor();
  const card = s.locator('li', { has: s.getByRole('heading', { name }) });
  check((await card.getByText('Әбілқайыр Нұрғиса Қайратұлы').count()) > 0, 'в карточке не видно эксперта');
  await card.getByRole('button', { name: ru.competencies.switchTo }).click();
  const join = s.getByRole('dialog');
  check(Boolean(await join.locator('[data-known-phone]').count()), 'при смене не показан телефон из профиля');
  await join.getByText(/перестанут быть доступны/).waitFor();
  await shot(s, 'competencies-change-dialog', false);
  await join.getByRole('button', { name: ru.competencies.join.confirmChange }).click();
  await s.getByRole('heading', { name }).waitFor();
  await s.getByText(ru.competencies.joined).waitFor();
  await s.getByText(/Чертежи/).waitFor();
  // студент видит календарь со счётчиком дней и ссылку в материалах
  await s.locator('[data-event]', { hasText: 'Отборочный этап' }).waitFor();
  await s.locator('[data-day-tab="3"]').click();
  await s.locator('[data-weekly]', { hasText: '16:00–18:00' }).waitFor();
  const link = s.locator('[data-link] a', { hasText: 'Документация Android' });
  check((await link.getAttribute('href')) === 'https://developer.android.com/', 'ссылка в материалах ведёт не туда');
  check((await link.getAttribute('rel'))?.includes('noopener') === true, 'внешняя ссылка без noopener');
  const reach = s.getByRole('link', { name: ru.competencies.reach });
  check((await reach.getAttribute('href')) === 'tel:+77009008070', 'кнопка «Связаться с экспертом» не звонит на телефон эксперта');
  const [file] = await Promise.all([
    s.waitForEvent('download', { timeout: 20_000 }),
    s.getByRole('link', { name: ru.competencies.download }).click(),
  ]);
  check(file.suggestedFilename() === 'задания-2025.pdf', `имя скачанного файла: ${file.suggestedFilename()}`);
  await shot(s, 'competency-page');
  await responsive(s, 'competency-page');
  // в профиле видна компетенция, телефон меняется без смены компетенции
  await s.goto(`${BASE}/profile`);
  await s.getByText(name).first().waitFor();
  await s.locator('input[name=phone]').fill('+7 702 000 00 00');
  await s.locator('form', { has: s.locator('input[name=phone]') }).getByRole('button', { name: ru.common.save, exact: true }).click();
  await s.getByText(ru.common.saved).first().waitFor();
  await shot(s, 'profile-competency');
  await student.context.close();
  console.log('  компетенции: студент сменил компетенцию, видит страницу и материалы');

  // эксперт видит записавшегося студента
  const again = await open('kk');
  await signIn(again.page, 'expert.e2e', 'correct-horse-1', 'kk');
  await again.page.waitForURL((u) => !u.pathname.startsWith('/auth'));
  await again.page.goto(`${BASE}/expert`);
  await again.page.getByRole('button', { name: new RegExp(kk.competencies.expert.tabs.students) }).click();
  await again.page.getByText('+7 702 000 00 00').waitFor();
  await shot(again.page, 'kk-expert-students');
  await responsive(again.page, 'kk-expert-students');
  await again.context.close();
  console.log('  компетенции: эксперт видит студента с телефоном');
}

async function run() {
  await mkdir(OUT, { recursive: true });
  const url: string = process.env.TEST_DATABASE_URL ?? (await startDb('skills_academy_e2e_test')).url;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const { rows } = await client.query('select current_database() as name');
  if (!String(rows[0].name).endsWith('_test')) throw new Error('E2E запускается только на базе *_test');
  await client.query('drop schema public cascade; create schema public');
  await client.end();

  const server = spawn(process.execPath, ['scripts/start.mjs'], {
    env: { ...process.env, DATABASE_URL: url, PORT: String(PORT), PUBLIC_URL: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    server.stdout.on('data', (d) => String(d).includes('Skills Academy API') && resolve());
    server.on('exit', () => reject(new Error('сервер не запустился')));
  });

  const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch({ channel: 'msedge' }));
  let page: Page | undefined;
  try {
    for (const [lang, role, name, wrong] of [
      ['ru', 'competitor', 'Сериков Алихан Ерланович', 1],
      ['kk', 'expert', 'Әбілқайыр Нұрғиса Қайратұлы', 2],
    ] as const) {
      console.log(`${lang}: ${role}`);
      const d = lang === 'kk' ? kk : ru;
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
      page = await context.newPage();
      page.setDefaultTimeout(20_000);
      page.on('pageerror', (e) => problems.push(`исключение: ${e.message}`));
      page.on('console', (m) => {
        // 401 от /api/me у гостя — ожидаемый ответ
        if (m.type() === 'error' && !m.text().includes('401') && !m.text().includes('400')) problems.push(`консоль: ${m.text()}`);
      });

      await page.goto(BASE);
      if (lang === 'kk') await page.getByRole('button', { name: 'KZ', exact: true }).click();
      await page.getByRole('heading', { name: d.landing.choose }).waitFor();
      await shot(page, `${lang}-landing`);
      await responsive(page, `${lang}-landing`);

      await page.getByRole('button', { name: d.landing.startCourse }).nth(role === 'competitor' ? 0 : 1).click();
      await register(page, `${role}.e2e`, name, lang, role);
      await shot(page, `${lang}-course-start`);
      await responsive(page, `${lang}-course-start`);

      await lessons(page, role, lang);
      await exam(page, role, lang, wrong);

      await page.goto(`${BASE}/rules?p=6.1.2`);
      await page.locator('#p-6\\.1\\.2').waitFor();
      await shot(page, `${lang}-rules`, false);
      await page.getByRole('searchbox').fill('апелляц');
      await page.locator('mark').first().waitFor();
      await responsive(page, `${lang}-rules`);

      await page.goto(`${BASE}/profile`);
      await page.getByRole('heading', { name: d.profile.title }).waitFor();
      await shot(page, `${lang}-profile`);
      await responsive(page, `${lang}-profile`);

      // мобильное меню и выход
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: d.nav.menu }).click();
      await page.getByRole('dialog').getByRole('link', { name: d.nav.training }).click();
      await page.getByRole('heading', { name: d.course.title }).waitFor();
      check(!(await page.getByRole('dialog').isVisible()), 'мобильное меню не закрылось после перехода');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${BASE}/profile`);
      await page.getByRole('button', { name: d.profile.logout }).click();
      await page.getByRole('heading', { name: d.landing.choose }).waitFor({ timeout: 5000 }).catch(() => check(false, `после выхода открылась не главная: ${page!.url()}`));
      await context.close();
    }
    await adminFlow(browser, url);
    await competencyFlow(browser);
  } catch (e) {
    await page?.screenshot({ path: join(OUT, 'failure.png'), fullPage: true }).catch(() => undefined);
    console.log('URL:', page?.url(), '\n' + problems.join('\n'));
    throw e;
  } finally {
    await browser.close();
    server.kill();
  }

  const unique = [...new Set(problems)];
  console.log(unique.length ? `\nПроблемы (${unique.length}):\n${unique.join('\n')}` : '\nE2E: всё пройдено без замечаний');
  process.exitCode = unique.length ? 1 : 0;
}

await run();
