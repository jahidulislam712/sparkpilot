"use client";

import { useCallback, useEffect, useState } from "react";

export const RESEND_COOLDOWN_SECONDS = 60;

export function useResendCooldown(seconds = RESEND_COOLDOWN_SECONDS): {
  remaining: number;
  isCoolingDown: boolean;
  start: () => void;
} {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (remaining <= 0) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setRemaining((current) => Math.max(0, current - 1));
    }, 1000);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [remaining]);

  const start = useCallback(() => {
    setRemaining(seconds);
  }, [seconds]);

  return {
    remaining,
    isCoolingDown: remaining > 0,
    start,
  };
}
