"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Insight, InsightScope } from "@/lib/ai/schema";

const POLL_MS = 2000;
/** Automatic runs wait for the writer to pause this long after a save. */
const AUTO_IDLE_MS = 45_000;

/**
 * Loads an AI insight, starts generation on request, and polls while it runs.
 * With `autoKey`, an automatic run is requested once on load and again after
 * the writer pauses following a change to the key (e.g. the note's saved
 * revision). The server decides whether an automatic run is allowed and due.
 */
export function useInsight<C>(scope: InsightScope, targetId: string, { autoKey }: { autoKey?: number } = {}) {
  const [insight, setInsight] = useState<Insight<C> | null>(null);
  const [stale, setStale] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const live = useRef(true);
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/ai/insights?scope=${scope}&targetId=${targetId}`, { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { insight: Insight<C> | null; stale: boolean };
      if (!live.current) return;
      setInsight(body.insight);
      setStale(body.stale);
      setLoaded(true);
      if (body.insight?.status === "running") poll.current = setTimeout(fetchState, POLL_MS);
    } catch {
      if (live.current) poll.current = setTimeout(fetchState, POLL_MS * 3);
    }
  }, [scope, targetId]);

  const start = useCallback(
    async (auto = false) => {
      if (!auto) {
        setError(null);
        setStarting(true);
      }
      try {
        const res = await fetch("/api/ai/insights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope, targetId, auto }),
        });
        const body = await res.json().catch(() => ({}));
        if (!live.current) return;
        if (!res.ok) {
          if (!auto) setError(body.error ?? "Couldn't start. Try again.");
          return;
        }
        if (body.insight) setInsight(body.insight);
        if (body.started || body.insight?.status === "running") {
          if (poll.current) clearTimeout(poll.current);
          poll.current = setTimeout(fetchState, POLL_MS);
        }
      } catch {
        if (!auto && live.current) setError("You're offline. Try again when you're connected.");
      } finally {
        if (!auto && live.current) setStarting(false);
      }
    },
    [scope, targetId, fetchState],
  );

  useEffect(() => {
    live.current = true;
    fetchState();
    return () => {
      live.current = false;
      if (poll.current) clearTimeout(poll.current);
    };
  }, [fetchState]);

  // Automatic runs: once shortly after opening, then after the writer pauses.
  const firstAuto = useRef(true);
  useEffect(() => {
    if (autoKey === undefined) return;
    const delay = firstAuto.current ? 1500 : AUTO_IDLE_MS;
    firstAuto.current = false;
    const t = setTimeout(() => start(true), delay);
    return () => clearTimeout(t);
  }, [autoKey, start]);

  const running = starting || insight?.status === "running";
  return { insight, setInsight, stale, loaded, running, error, generate: () => start(false), refresh: fetchState };
}
