import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

/** Loads data when the screen comes into view (so edits made elsewhere show up), with pull-to-refresh. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const first = useRef(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async (pull = false) => {
    if (pull) setRefreshing(true);
    try {
      setData(await load());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setRefreshing(false);
      first.current = false;
    }
  }, deps);
  useFocusEffect(useCallback(() => { run(); }, [run]));
  return { data, error, refreshing, refresh: () => run(true) };
}
