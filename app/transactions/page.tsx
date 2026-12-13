"use client";

import { useState } from "react";
import Link from "next/link";
import { controlClass } from "@/components/order-form";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/contexts/language-context";
import { useTransactions } from "@/hooks/use-api";
import { formatDateTime, formatNumber, formatUsd } from "@/lib/format";
import type { Order, OrderStatus, OrderType } from "@/lib/orders";
import type { TranslationKey } from "@/lib/translations";
import { cn } from "@/lib/utils";

const FILTERS: { type?: OrderType; label: TranslationKey }[] = [
  { label: "filterAll" },
  { type: "deposit", label: "filterDeposit" },
  { type: "withdraw", label: "filterWithdraw" },
];

const PENDING = {
  label: "statusPending",
  className: "bg-waiting-bg text-waiting",
} as const;
const STATUS: Record<
  OrderStatus,
  { label: TranslationKey; className: string }
> = {
  pending: PENDING,
  verifying: { ...PENDING, label: "statusVerifying" },
  success: { label: "statusDone", className: "bg-done-bg text-done" },
  cancel: { label: "statusCanceled", className: "bg-cancel-bg text-cancel" },
};

const COLUMNS =
  "lg:grid-cols-[1.5fr_1fr_6.5rem_7.5rem_8.25rem] lg:gap-x-3.5 lg:px-2";

export default function HistoryPage() {
  const { language, t } = useLanguage();
  const [page, setPage] = useState(1);
  const [type, setType] = useState<OrderType>();
  const [search, setSearch] = useState("");
  const { transactions, pagination, stats, loading, error, reload } =
    useTransactions({ page, limit: 10, type, search: search.trim() });

  const sums = [
    ["sumDeposits", stats?.totalDeposits],
    ["sumWithdrawals", stats?.totalWithdrawals],
    ["difference", stats?.netBalance],
  ] as const;

  return (
    <div className="max-w-4xl">
      <h1 className="mb-5 text-2xl leading-tight font-semibold tracking-tight">
        {t("transactionHistory")}
      </h1>

      <dl className="mb-6 flex flex-wrap gap-x-6 gap-y-2.5 md:gap-x-11">
        {sums.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground md:text-[0.9375rem]">
              {t(label)}
            </dt>
            <dd className="font-semibold md:text-xl">
              {value === undefined ? "–" : formatUsd(value, language)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mb-2 flex flex-wrap gap-2.5">
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder={t("searchByCode")}
          aria-label={t("searchByCode")}
          autoComplete="off"
          spellCheck={false}
          className={cn(controlClass, "h-11 w-auto flex-[1_1_14rem]")}
        />
        <div
          role="group"
          aria-label={t("colOrder")}
          className="flex w-full overflow-hidden rounded-lg border border-input sm:w-auto"
        >
          {FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              aria-pressed={type === filter.type}
              onClick={() => {
                setType(filter.type);
                setPage(1);
              }}
              className="h-10.5 flex-1 border-input px-3.5 whitespace-nowrap not-first:border-l hover:bg-muted focus-visible:-outline-offset-2 aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-primary"
            >
              {t(filter.label)}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div role="alert" className="py-8">
          <p className="mb-4">{t("historyFailed")}</p>
          <Button variant="outline" className="h-11" onClick={reload}>
            {t("retry")}
          </Button>
        </div>
      ) : transactions.length > 0 ? (
        <div
          aria-busy={loading}
          className={cn("transition-opacity", loading && "opacity-50")}
        >
          <div
            aria-hidden
            className={cn(
              "hidden border-b py-2.5 text-sm text-muted-foreground lg:grid",
              COLUMNS
            )}
          >
            <span>{t("colOrder")}</span>
            <span>{t("colCode")}</span>
            <span>{t("colTime")}</span>
            <span className="text-right">USD</span>
            <span>{t("colStatus")}</span>
          </div>
          <ul>
            {transactions.map((order) => (
              <li key={order.transactionId}>
                <OrderRow order={order} />
              </li>
            ))}
          </ul>
          {pagination && pagination.totalPages > 1 && (
            <div className="mt-5 flex items-center justify-between gap-3">
              <Button
                variant="outline"
                className="h-11"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                {t("previous")}
              </Button>
              <p role="status" className="text-muted-foreground">
                {t("pageOf", {
                  page: String(page),
                  total: String(pagination.totalPages),
                })}
              </p>
              <Button
                variant="outline"
                className="h-11"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage(page + 1)}
              >
                {t("next")}
              </Button>
            </div>
          )}
        </div>
      ) : loading ? (
        <div aria-busy="true" className="space-y-3 pt-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : search.trim() || type ? (
        <p role="status" className="py-8">
          {t("emptySearch")}
        </p>
      ) : (
        <div className="py-8">
          <p className="mb-4">{t("emptyHistory")}</p>
          <Button asChild className="h-11">
            <Link href="/deposit">{t("createDeposit")}</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

function OrderRow({ order }: { order: Order }) {
  const { language, t } = useLanguage();
  const isDeposit = order.type === "deposit";
  const status = STATUS[order.status] ?? PENDING;

  return (
    <Link
      href={`/transactions/${encodeURIComponent(order.transactionId)}`}
      className={cn(
        "grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-b px-0.5 py-3.5 hover:bg-muted",
        COLUMNS
      )}
    >
      <span>
        <span className="block font-semibold">
          {t(isDeposit ? "deposit" : "withdraw")}
        </span>
        <span className="text-sm text-muted-foreground">
          {order.method === "vietqr" ? "VietQR" : "Crypto"}
        </span>
      </span>
      <span className="hidden min-w-0 wrap-anywhere lg:block">
        {order.ref || order.transactionId}
      </span>
      <time
        dateTime={order.createdAt}
        className="col-start-1 row-start-2 text-sm text-muted-foreground lg:col-start-auto lg:row-start-auto lg:text-[0.9375rem] lg:text-foreground"
      >
        {formatDateTime(order.createdAt, language)}
      </time>
      <span className="col-start-2 row-start-1 text-right font-semibold lg:col-start-auto lg:row-start-auto">
        {isDeposit ? "+" : "−"}
        {formatNumber(order.amount, language, 2)}
        <span className="lg:sr-only"> USD</span>
      </span>
      <span
        className={cn(
          "col-start-2 row-start-2 justify-self-end rounded-md px-2.25 py-0.75 text-sm font-medium whitespace-nowrap lg:col-start-auto lg:row-start-auto lg:justify-self-start",
          status.className
        )}
      >
        {t(status.label)}
      </span>
    </Link>
  );
}
