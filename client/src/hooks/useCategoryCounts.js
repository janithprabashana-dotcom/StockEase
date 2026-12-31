import { useCallback, useEffect, useState } from 'react';
import categoryService from '../services/categoryService';
import useLiveRefresh from './useLiveRefresh';

const EVENTS = ['category:changed'];

// Category counts for the dashboard. counts is null until the first load, and
// keeps the last good numbers if a later refresh fails.
function useCategoryCounts() {
  const [counts, setCounts] = useState(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const connected = useLiveRefresh(EVENTS, reload);

  useEffect(() => {
    let cancelled = false;

    // Only meta.total is used, so one item per page is enough
    Promise.all([
      categoryService.getCategories({ limit: 1 }),
      categoryService.getCategories({ limit: 1, includeInactive: true })
    ])
      .then(([active, all]) => {
        if (cancelled) return;
        setCounts({ active: active.meta.total, total: all.meta.total });
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { counts, failed, connected, reload };
}

export default useCategoryCounts;
