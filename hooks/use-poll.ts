"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Gọi fn ngay, rồi cứ ms một lần khi active. Lần sau chỉ hẹn khi lần trước xong.
 * Ngừng khi tab bị ẩn, gọi ngay khi tab hiện lại. Riêng lần đầu luôn gọi: trang
 * lệnh mở ra đúng lúc tab thanh toán vừa che nó. Trả về số lần lỗi liên tiếp.
 */
export function usePoll(
  fn: () => Promise<void>,
  active: boolean,
  ms = 4000
): { failures: number } {
  const [failures, setFailures] = useState(0);
  const latest = useRef(fn);
  latest.current = fn;

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let started = false;
    let running = false;
    let stopped = false;

    const run = async () => {
      clearTimeout(timer);
      if (running || stopped || (started && document.hidden)) return;
      started = true;
      running = true;
      try {
        await latest.current();
        if (!stopped) setFailures(0);
      } catch {
        if (!stopped) setFailures((n) => n + 1);
      }
      running = false;
      if (!stopped) timer = setTimeout(run, ms);
    };

    run();
    document.addEventListener("visibilitychange", run);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [active, ms]);

  return { failures };
}
