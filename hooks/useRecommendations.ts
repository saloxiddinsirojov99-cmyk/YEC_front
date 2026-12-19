'use client';

import { useEffect, useRef, useState } from 'react';

type Fetcher<T> = (id: string, signal: AbortSignal) => Promise<T>;

/**
 * Small per-section data hook. Every recommendation section owns its own
 * loading/error state, so one slow endpoint never blocks the rest of the page.
 */
export function useRecommendations<T>(
  id: string | undefined,
  fetcher: Fetcher<T>,
  initial: T,
) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(false);

    fetcherRef
      .current(id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
      })
      .catch((err: any) => {
        if (
          controller.signal.aborted ||
          err?.name === 'AbortError' ||
          err?.message === 'canceled'
        ) {
          return;
        }
        setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [id]);

  return { data, loading, error };
}
