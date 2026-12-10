import { afterEach, expect, it, vi } from "vitest";
import { observeReading } from "./readingActivity";

afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
});

it("приостанавливает запись в скрытой вкладке и повторяет тот же запрос после восстановления сети", async () => {
  vi.useFakeTimers();
  const focused = vi.spyOn(document, "hasFocus").mockReturnValue(true);
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  const send = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const stop = observeReading("learner", "material", "revision", send);
  try {
    expect(send).toHaveBeenCalledTimes(1);
    const start = send.mock.calls[0][0];
    expect(start.kind).toBe("START");
    online.mockReturnValue(false);
    visibility.mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(send.mock.calls[1][0]).toEqual(start);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(send.mock.calls.some(([event]) => event.kind === "HEARTBEAT" &&
      event.sessionId !== start.sessionId && event.durationSeconds <= 30)).toBe(true);
  } finally {
    stop();
    focused.mockRestore();
    visibility.mockRestore();
    online.mockRestore();
  }
});
