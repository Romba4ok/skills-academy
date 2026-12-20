import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ACHIEVEMENTS, type AchievementKey, type ApiErrorCode } from '../../shared/types';
import { api, errorCode, type State } from './api';

interface Store {
  state: State | null;
  loading: boolean;
  error: ApiErrorCode | null;
  apply: (state: State | null) => void;
  refresh: () => Promise<void>;
  /** Только что полученные достижения — для всплывающих уведомлений. */
  fresh: AchievementKey[];
  dismiss: (key: AchievementKey) => void;
}

const Context = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [fresh, setFresh] = useState<AchievementKey[]>([]);
  const previous = useRef<State | null>(null);

  const apply = useCallback((next: State | null) => {
    const prev = previous.current;
    if (prev && next && prev.user.id === next.user.id) {
      const added = ACHIEVEMENTS.filter((k) => next.achievements[k] && !prev.achievements[k]);
      if (added.length) setFresh((list) => [...list, ...added]);
    } else setFresh([]);
    previous.current = next;
    setState(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      apply(await api.me());
      setError(null);
    } catch (e) {
      const code = errorCode(e);
      if (code === 'unauthorized') {
        apply(null);
        setError(null);
      } else setError(code);
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void refresh();
    // другая вкладка могла изменить прогресс
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const dismiss = useCallback((key: AchievementKey) => setFresh((list) => list.filter((k) => k !== key)), []);

  const value = useMemo(
    () => ({ state, loading, error, apply, refresh, fresh, dismiss }),
    [state, loading, error, apply, refresh, fresh, dismiss],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useStore(): Store {
  const store = useContext(Context);
  if (!store) throw new Error('StoreProvider отсутствует');
  return store;
}
