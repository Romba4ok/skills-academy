import { useEffect, useState } from 'react';

/**
 * Состояние, которое переживает уход со страницы и перезагрузку (хранится в браузере).
 * `valid` отбрасывает сохранённое, если задания с тех пор изменились.
 */
export function useSaved<T>(key: string, initial: () => T, valid?: (value: T) => boolean) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw) as T;
        if (!valid || valid(saved)) return saved;
      }
    } catch {
      // повреждённая запись — начинаем заново
    }
    return initial();
  });
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue] as const;
}
