"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Wifi, WifiOff, RefreshCw, Clock, CheckCircle2, AlertCircle, Gauge } from "lucide-react";

type QueuedRequest = {
  id: string;
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
  createdAt: string;
  label: string;
  status: "queued" | "syncing" | "failed";
  error?: string;
};

type ConnectionQuality = "offline" | "bad" | "slow" | "good" | "checking";

const STORAGE_KEY = "ghms-offline-queue-v1";

function loadQueue(): QueuedRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedRequest[]) : [];
  } catch {
    return [];
  }
}

function saveQueue(queue: QueuedRequest[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // ignore storage errors
  }
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function actionLabel(url: string, method: string) {
  try {
    const u = new URL(url, window.location.origin);
    if (u.pathname.includes("/reservations")) return "Reservation action";
    if (u.pathname.includes("/payments")) return "Payment action";
    if (u.pathname.includes("/expenses")) return "Expense action";
    if (u.pathname.includes("/guests")) return "Guest action";
    if (u.pathname.includes("/rooms")) return "Room action";
    if (u.pathname.includes("/settings")) return "Settings action";
    if (u.pathname.includes("/users")) return "User action";
    return `${method} action`;
  } catch {
    return `${method} action`;
  }
}

function isQueueable(url: string, init?: RequestInit) {
  const method = (init?.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") return false;
  try {
    const u = new URL(url, window.location.origin);
    if (u.origin !== window.location.origin) return false;
    // Queue Next.js server actions and app API mutations.
    const headers = new Headers(init?.headers || {});
    const isServerAction = headers.has("Next-Action");
    const isApiMutation = u.pathname.startsWith("/api/");
    return isServerAction || isApiMutation;
  } catch {
    return false;
  }
}

async function readBody(init?: RequestInit): Promise<string | null> {
  const body = init?.body;
  if (!body) return "";
  if (typeof body === "string") return body;
  if (body instanceof URLSearchParams) return body.toString();
  if (body instanceof Blob) {
    // Server action payloads are usually text; blob is less common.
    try {
      return await body.text();
    } catch {
      return null;
    }
  }
  // FormData / streams are not safely replayable here.
  return null;
}

function headersToObject(init?: RequestInit): Record<string, string> {
  const h = new Headers(init?.headers || {});
  const obj: Record<string, string> = {};
  h.forEach((value, key) => {
    // Skip content-length; browser will set it.
    if (key.toLowerCase() === "content-length") return;
    obj[key] = value;
  });
  return obj;
}

function qualityLabel(q: ConnectionQuality) {
  if (q === "offline") return "No internet";
  if (q === "bad") return "Bad internet";
  if (q === "slow") return "Slow internet";
  if (q === "good") return "Good internet";
  return "Checking...";
}

function qualityTitle(q: ConnectionQuality, latencyMs: number | null) {
  if (q === "offline") return "No internet connection. Actions will be queued.";
  if (q === "bad") return `Connection is bad${latencyMs ? ` (${latencyMs}ms)` : ""}. Actions may be queued.`;
  if (q === "slow") return `Connection is slow${latencyMs ? ` (${latencyMs}ms)` : ""}.`;
  if (q === "good") return `Connection is good${latencyMs ? ` (${latencyMs}ms)` : ""}.`;
  return "Checking connection...";
}

export default function ConnectionStatus() {
  const [online, setOnline] = useState<boolean>(typeof navigator === "undefined" ? true : navigator.onLine);
  const [quality, setQuality] = useState<ConnectionQuality>(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "checking");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [queue, setQueue] = useState<QueuedRequest[]>([]);
  const [open, setOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string>("");
  const queueRef = useRef<QueuedRequest[]>([]);
  const syncingRef = useRef(false);
  const originalFetchRef = useRef<typeof fetch | null>(null);
  const checkInFlightRef = useRef(false);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    const initial = loadQueue();
    setQueue(initial);
    queueRef.current = initial;
  }, []);

  useEffect(() => {
    const measure = async () => {
      if (checkInFlightRef.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setOnline(false);
        setQuality("offline");
        setLatencyMs(null);
        return;
      }
      checkInFlightRef.current = true;
      const started = performance.now();
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);
        const original = originalFetchRef.current || window.fetch.bind(window);
        const res = await original(`/api/ping?t=${Date.now()}`, {
          method: "GET",
          cache: "no-store",
          headers: { "cache-control": "no-store" },
          signal: controller.signal,
        });
        clearTimeout(timeout);
        const ms = Math.round(performance.now() - started);
        setLatencyMs(ms);
        setOnline(true);
        if (!res.ok) {
          setQuality("bad");
          setNotice("Connection is unstable (server did not respond properly).");
        } else if (ms >= 2500) {
          setQuality("bad");
        } else if (ms >= 900) {
          setQuality("slow");
        } else {
          setQuality("good");
        }
      } catch {
        setLatencyMs(null);
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          setOnline(false);
          setQuality("offline");
        } else {
          // Browser can report online while network is unusable.
          setOnline(true);
          setQuality("bad");
          setNotice("Bad internet connection. Actions will be queued.");
        }
      } finally {
        checkInFlightRef.current = false;
      }
    };

    void measure();
    const id = window.setInterval(() => void measure(), 15000);
    const onFocus = () => void measure();
    const onVisible = () => { if (document.visibilityState === "visible") void measure(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      setQuality("checking");
      setNotice("Internet connection restored. Checking quality...");
    };
    const onOffline = () => {
      setOnline(false);
      setQuality("offline");
      setLatencyMs(null);
      setNotice("No internet. Actions will be queued.");
      setOpen(true);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Global fetch wrapper to queue offline actions.
  useEffect(() => {
    if (originalFetchRef.current) return;
    const original = window.fetch.bind(window);
    originalFetchRef.current = original;

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const mergedInit: RequestInit | undefined =
        typeof input === "string" || input instanceof URL
          ? init
          : {
              method: input.method,
              headers: headersToObject({ headers: input.headers }),
              body: init?.body,
              ...init,
            };

      const queueable = isQueueable(url, mergedInit);
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;

      if (queueable && offline) {
        const body = await readBody(mergedInit);
        if (body !== null) {
          const item: QueuedRequest = {
            id: uid(),
            url,
            method: (mergedInit?.method || "POST").toUpperCase(),
            headers: headersToObject(mergedInit),
            body,
            createdAt: new Date().toISOString(),
            label: actionLabel(url, mergedInit?.method || "POST"),
            status: "queued",
          };
          const next = [...queueRef.current, item];
          queueRef.current = next;
          setQueue(next);
          saveQueue(next);
          setNotice("No internet. Action saved to queue.");
          setOpen(true);
          // Return a synthetic response so callers don't crash hard; they may still show their own error.
          return new Response(
            JSON.stringify({ offlineQueued: true, message: "Action queued while offline." }),
            { status: 202, headers: { "Content-Type": "application/json" } }
          );
        }
      }

      try {
        return await original(input as RequestInfo, init);
      } catch (err) {
        // Network failure while considered queueable -> queue it.
        if (queueable) {
          const body = await readBody(mergedInit);
          if (body !== null) {
            const item: QueuedRequest = {
              id: uid(),
              url,
              method: (mergedInit?.method || "POST").toUpperCase(),
              headers: headersToObject(mergedInit),
              body,
              createdAt: new Date().toISOString(),
              label: actionLabel(url, mergedInit?.method || "POST"),
              status: "queued",
              error: err instanceof Error ? err.message : "Network error",
            };
            const next = [...queueRef.current, item];
            queueRef.current = next;
            setQueue(next);
            saveQueue(next);
            setNotice("Bad connection. Action saved to queue.");
            setOpen(true);
            return new Response(
              JSON.stringify({ offlineQueued: true, message: "Action queued due to bad connection." }),
              { status: 202, headers: { "Content-Type": "application/json" } }
            );
          }
        }
        throw err;
      }
    };

    return () => {
      window.fetch = original;
      originalFetchRef.current = null;
    };
  }, []);

  const pendingCount = useMemo(() => queue.filter((q) => q.status === "queued" || q.status === "failed").length, [queue]);

  async function syncQueue() {
    if (syncingRef.current) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setNotice("Still offline. Connect to the internet to sync.");
      return;
    }
    const original = originalFetchRef.current || window.fetch.bind(window);
    syncingRef.current = true;
    setSyncing(true);
    setNotice("Syncing queued actions...");

    let next = [...queueRef.current];
    let synced = 0;
    let failed = 0;

    for (const item of next) {
      if (item.status === "syncing") continue;
      next = next.map((q) => (q.id === item.id ? { ...q, status: "syncing" as const, error: undefined } : q));
      queueRef.current = next;
      setQueue(next);
      saveQueue(next);
      try {
        const res = await original(item.url, {
          method: item.method,
          headers: item.headers,
          body: item.body,
        });
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          failed++;
          next = next.map((q) =>
            q.id === item.id ? { ...q, status: "failed" as const, error: `Server error (${res.status}) ${text.slice(0, 80)}` } : q
          );
        } else {
          synced++;
          next = next.filter((q) => q.id !== item.id);
        }
      } catch (err) {
        failed++;
        next = next.map((q) =>
          q.id === item.id
            ? { ...q, status: "failed" as const, error: err instanceof Error ? err.message : "Network error" }
            : q
        );
      }
      queueRef.current = next;
      setQueue(next);
      saveQueue(next);
    }

    syncingRef.current = false;
    setSyncing(false);
    if (synced > 0 && failed === 0) setNotice(`Synced ${synced} queued action(s). Please refresh to see updates.`);
    else if (synced > 0 && failed > 0) setNotice(`Synced ${synced} action(s), ${failed} failed. Review failed items.`);
    else if (failed > 0) setNotice(`Could not sync ${failed} action(s). Check connection and retry.`);
    else setNotice("No queued actions to sync.");
  }

  // Auto-sync when back online.
  useEffect(() => {
    if (online && (quality === "good" || quality === "slow") && queueRef.current.some((q) => q.status === "queued" || q.status === "failed")) {
      void syncQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, quality]);

  function removeItem(id: string) {
    const next = queueRef.current.filter((q) => q.id !== id);
    queueRef.current = next;
    setQueue(next);
    saveQueue(next);
  }

  function clearSynced() {
    // keep only failed/queued (there are none synced in list, but just in case)
    const next = queueRef.current.filter((q) => q.status !== "queued");
    // actually clear all
    queueRef.current = [];
    setQueue([]);
    saveQueue([]);
    setNotice("Queue cleared.");
  }

  const qualityClass = quality === "good" ? "is-good" : quality === "slow" ? "is-slow" : quality === "bad" ? "is-bad" : quality === "offline" ? "is-offline" : "is-checking";

  return (
    <div className="connection-status-wrap">
      <button
        type="button"
        className={`connection-indicator ${qualityClass}`}
        onClick={() => setOpen((v) => !v)}
        aria-label={qualityLabel(quality)}
        title={qualityTitle(quality, latencyMs)}
      >
        {quality === "offline" ? <WifiOff size={18} /> : quality === "bad" ? <AlertCircle size={18} /> : quality === "slow" ? <Gauge size={18} /> : <Wifi size={18} />}
        <span className="connection-indicator-label">{qualityLabel(quality)}</span>
        {pendingCount > 0 && <span className="connection-badge">{pendingCount}</span>}
      </button>

      {open && (
        <div className="connection-panel" role="status" aria-live="polite">
          <div className="connection-panel-head">
            <strong>Connection status</strong>
            <button type="button" className="connection-panel-close" onClick={() => setOpen(false)} aria-label="Close">A-</button>
          </div>
          <p className={`connection-panel-note ${quality === "good" ? "ok" : quality === "slow" ? "warn" : "bad"}`}>
            {notice || qualityTitle(quality, latencyMs)}
          </p>
          <p className="connection-panel-note" style={{ marginTop: 6, fontSize: 12, opacity: 0.85 }}>
            Status: {qualityLabel(quality)}{latencyMs !== null ? ` - ${latencyMs}ms` : ""}
          </p>

          <div className="connection-panel-actions">
            <button type="button" className="connection-btn" onClick={() => void syncQueue()} disabled={syncing || pendingCount === 0}>
              <RefreshCw size={14} className={syncing ? "spin" : ""} />
              {syncing ? "Syncing..." : "Sync now"}
            </button>
            {queue.length > 0 && (
              <button type="button" className="connection-btn secondary" onClick={clearSynced}>
                Clear
              </button>
            )}
            <button type="button" className="connection-btn secondary" onClick={() => window.location.reload()}>
              Refresh page
            </button>
          </div>

          {queue.length > 0 ? (
            <ul className="connection-queue-list">
              {queue.map((item) => (
                <li key={item.id} className={`connection-queue-item ${item.status}`}>
                  <div className="connection-queue-main">
                    {item.status === "queued" && <Clock size={14} />}
                    {item.status === "syncing" && <RefreshCw size={14} className="spin" />}
                    {item.status === "failed" && <AlertCircle size={14} />}
                    <span className="connection-queue-label">{item.label}</span>
                  </div>
                  <div className="connection-queue-meta">
                    <span>{new Date(item.createdAt).toLocaleTimeString()}</span>
                    <span className="connection-queue-status">{item.status}</span>
                    {item.status !== "syncing" && (
                      <button type="button" className="connection-queue-remove" onClick={() => removeItem(item.id)}>Remove</button>
                    )}
                  </div>
                  {item.error && <p className="connection-queue-error">{item.error}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="connection-empty">
              <CheckCircle2 size={14} /> No queued actions.
            </p>
          )}

          <p className="connection-panel-hint">
            When offline or on bad connection, supported actions are queued and synced when internet returns.
          </p>
        </div>
      )}
    </div>
  );
}
