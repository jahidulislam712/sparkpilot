import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useResendCooldown } from "../lib/use-resend-cooldown";

afterEach(() => {
  vi.useRealTimers();
});

describe("useResendCooldown", () => {
  it("counts down from the configured duration", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useResendCooldown(3));

    expect(result.current.isCoolingDown).toBe(false);

    act(() => {
      result.current.start();
    });

    expect(result.current.remaining).toBe(3);
    expect(result.current.isCoolingDown).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.remaining).toBe(2);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.remaining).toBe(1);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.remaining).toBe(0);
    expect(result.current.isCoolingDown).toBe(false);
  });
});
