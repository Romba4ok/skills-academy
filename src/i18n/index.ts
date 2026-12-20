import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { useCallback } from 'react';
import { TIME_ZONE } from '../../shared/config';
import type { L, Lang } from '../../shared/types';
import { kk } from './kk';
import { ru } from './ru';

const KEY = 'sa_lang';

function storedLang(): Lang {
  try {
    return localStorage.getItem(KEY) === 'kk' ? 'kk' : 'ru';
  } catch {
    return 'ru';
  }
}

void i18n.use(initReactI18next).init({
  resources: { ru: { translation: ru }, kk: { translation: kk } },
  lng: storedLang(),
  fallbackLng: 'ru',
  interpolation: { escapeValue: false },
  initAsync: false,
});

document.documentElement.lang = i18n.language;

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // приватный режим: язык не запомнится
  }
  document.documentElement.lang = lang;
  void i18n.changeLanguage(lang);
}

/** Текущий язык и выбор нужной версии учебного контента. */
export function useLang() {
  const { i18n: instance } = useTranslation();
  const lang: Lang = instance.language === 'kk' ? 'kk' : 'ru';
  const pick = useCallback(<T,>(value: L<T>): T => value[lang], [lang]);
  return { lang, pick };
}

const MONTHS_KK = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

/** Дата без зависимости от того, есть ли в браузере казахская локаль. */
export function formatDate(iso: string, lang: Lang): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, day: 'numeric', month: 'numeric', year: 'numeric' })
    .formatToParts(new Date(iso));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  if (lang === 'kk') return `${get('year')} жылғы ${get('day')} ${MONTHS_KK[get('month') - 1]}`;
  return new Intl.DateTimeFormat('ru-RU', { timeZone: TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(iso))
    .replace(/\s*г\.$/, ' г.');
}

export default i18n;
