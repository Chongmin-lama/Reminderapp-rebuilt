import { useCallback, useEffect, useState } from "react";

import { ApiClientError } from "@/services/api/client";

/**
 * One place for the load / error / retry / refresh cycle every data screen
 * needs.
 *
 * Written as a hook rather than repeated per screen because the brief requires
 * every major screen to support loading, empty, error and retry states. Doing
 * that by hand in sixty screens guarantees some of them will be missed.
 */

type ResourceState<T> = {
  data: T | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  setData: (value: T | null) => void;
};

export function useApiResource<T>(
  loader: () => Promise<T>,
  { enabled = true }: { enabled?: boolean } = {}
): ResourceState<T> {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (mode: "load" | "refresh") => {
      if (!enabled) {
        setIsLoading(false);
        return;
      }

      if (mode === "load") setIsLoading(true);
      else setIsRefreshing(true);
      setError(null);

      try {
        setData(await loader());
      } catch (caught) {
        // A refresh that fails keeps the data already on screen: losing a
        // populated dashboard because of one dropped request is worse than
        // showing slightly stale figures.
        if (mode === "load") setData(null);

        setError(
          caught instanceof ApiClientError
            ? caught.message
            : "Something went wrong. Please try again."
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [loader, enabled]
  );

  useEffect(() => {
    run("load");
  }, [run]);

  return {
    data,
    isLoading,
    isRefreshing,
    error,
    reload: () => run("load"),
    refresh: () => run("refresh"),
    setData,
  };
}
