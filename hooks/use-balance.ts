"use client";

import { useEffect, useState } from "react";
import { apiService } from "@/lib/api-service";

const EVENT = "balance-changed";

/** Báo cho mọi nơi đang hiện số dư tải lại. */
export const notifyBalanceChanged = () => {
  window.dispatchEvent(new Event(EVENT));
};

/** null khi chưa tải được. */
export function useBalance(): number | null {
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    let latest = 0;
    const load = async () => {
      const id = ++latest;
      try {
        const account = await apiService.getAccount();
        if (id === latest) setBalance(account.balances[0].available);
      } catch {
        // Giữ số dư đang hiện, lần báo sau sẽ tải lại.
      }
    };
    load();
    window.addEventListener(EVENT, load);
    return () => {
      latest = -1;
      window.removeEventListener(EVENT, load);
    };
  }, []);

  return balance;
}
