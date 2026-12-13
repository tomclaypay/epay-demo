"use client";

import { useCallback, useEffect, useState } from "react";
import { apiService, type TransactionPage } from "@/lib/api-service";
import type { OrderType } from "@/lib/orders";

/** Giữ trang cũ trong lúc tải trang mới. Phản hồi của lần gọi cũ bị bỏ qua. */
export function useTransactions({
  page,
  limit,
  type,
  search,
}: {
  page: number;
  limit: number;
  type?: OrderType;
  search?: string;
}) {
  const [data, setData] = useState<TransactionPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setLoading(true);
    setError(false);
    apiService
      .getTransactions({ page, limit, type, search })
      .then((next) => {
        if (!stale) setData(next);
      })
      .catch(() => {
        if (!stale) setError(true);
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [page, limit, type, search, attempt]);

  return {
    transactions: data?.transactions ?? [],
    pagination: data?.pagination ?? null,
    stats: data?.stats ?? null,
    loading,
    error,
    reload: useCallback(() => setAttempt((n) => n + 1), []),
  };
}
