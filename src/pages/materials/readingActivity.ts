import type { StudyActivityInput } from "../../api/generated";

const heartbeatMs = 20_000;
const requestGapMs = 6_000;
const queueLifetimeMs = 23 * 60 * 60 * 1000;
const queueLimit = 24;

// Данные относятся к одной вкладке и одному аккаунту, даже если сеть недоступна.
export function observeReading(actor: string, materialId: string, revisionId: string, send: (event: StudyActivityInput) => Promise<boolean>) {
  const key = `study-activity:${actor}`;
  let persist = true;
  let memory: StudyActivityInput[] = [];
  let sessionId: string | null = null;
  let previousTick = 0;
  let lastAttempt = Number.NEGATIVE_INFINITY;
  let sending = false;
  let closed = false;
  let retry: number | undefined;

  function queue() {
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (persist && Array.isArray(stored)) memory = stored;
    } catch { /* Очередь в памяти работает и при недоступном sessionStorage. */ }
    return memory.filter((event) => Date.now() - Date.parse(event.occurredAt) < queueLifetimeMs);
  }

  function save(events: StudyActivityInput[]) {
    memory = events;
    try {
      if (events.length) sessionStorage.setItem(key, JSON.stringify(events));
      else sessionStorage.removeItem(key);
    } catch { persist = false; }
  }

  function active() {
    return document.visibilityState === "visible" && document.hasFocus();
  }

  async function flush() {
    if (closed || sending || !active() || !navigator.onLine) return;
    const event = queue()[0];
    if (!event) return;
    const delay = requestGapMs - (Date.now() - lastAttempt);
    window.clearTimeout(retry);
    if (delay > 0) {
      retry = window.setTimeout(() => { void flush(); }, delay);
      return;
    }
    sending = true;
    lastAttempt = Date.now();
    try {
      if (await send(event)) save(queue().filter((queued) => queued.clientEventId !== event.clientEventId));
      else if (sessionId === event.sessionId) sessionId = null;
    } catch {
      if (sessionId === event.sessionId) sessionId = null;
    }
    finally {
      sending = false;
    }
    if (!closed) retry = window.setTimeout(() => { void flush(); }, requestGapMs);
  }

  function tick() {
    if (!active() || !navigator.onLine) {
      sessionId = null;
      return;
    }
    const now = Date.now();
    const starting = !sessionId || now - previousTick > 90_000;
    if (starting) sessionId = crypto.randomUUID();
    const durationSeconds = starting ? 0 : Math.min(30, Math.max(0, Math.floor((now - previousTick) / 1000)));
    if (!starting && durationSeconds < 5) return;
    previousTick = now;
    const event: StudyActivityInput = {
      clientEventId: crypto.randomUUID(), sessionId: sessionId ?? crypto.randomUUID(),
      resourceKind: "CONTENT", resourceId: materialId, resourceRevisionId: revisionId,
      kind: starting ? "START" : "HEARTBEAT",
      occurredAt: new Date(now).toISOString(), durationSeconds, visible: true, active: true,
    };
    save([...queue(), event].slice(-queueLimit));
    void flush();
  }

  function visibilityChanged() {
    if (!active() || !navigator.onLine) sessionId = null;
    else if (!sessionId) tick();
  }

  function connectivityChanged() {
    visibilityChanged();
    if (navigator.onLine) void flush();
  }

  document.addEventListener("visibilitychange", visibilityChanged);
  window.addEventListener("focus", visibilityChanged);
  const pause = () => { sessionId = null; };
  window.addEventListener("blur", pause);
  window.addEventListener("online", connectivityChanged);
  window.addEventListener("offline", connectivityChanged);
  const interval = window.setInterval(tick, heartbeatMs);
  tick();

  return () => {
    closed = true;
    window.clearInterval(interval);
    window.clearTimeout(retry);
    document.removeEventListener("visibilitychange", visibilityChanged);
    window.removeEventListener("focus", visibilityChanged);
    window.removeEventListener("blur", pause);
    window.removeEventListener("online", connectivityChanged);
    window.removeEventListener("offline", connectivityChanged);
  };
}
