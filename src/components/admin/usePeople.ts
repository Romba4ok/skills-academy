import { useEffect, useState } from 'react';
import type { Person, StatsRole } from '../../../shared/stats';
import type { ApiErrorCode } from '../../../shared/types';
import { api, errorCode } from '../../lib/api';

export function usePeople({ from, to, role }: { from: string; to: string; role: StatsRole }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let stale = false;
    setError(null);
    api.adminPeople({ from, to, role }).then(
      (list) => !stale && setPeople(list),
      (e) => !stale && setError(errorCode(e)),
    );
    return () => {
      stale = true;
    };
  }, [from, to, role, reload]);

  return { people, error, retry: () => setReload((n) => n + 1) };
}
