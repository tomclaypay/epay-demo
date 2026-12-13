"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Timeline } from "@/components/timeline";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/contexts/language-context";
import { notifyBalanceChanged } from "@/hooks/use-balance";
import { usePoll } from "@/hooks/use-poll";
import { ApiError, apiService } from "@/lib/api-service";
import { formatUsd, formatVnd } from "@/lib/format";
import { CHAINS, isSettled, type Order } from "@/lib/orders";
import { buildTimeline, orderTitle } from "@/lib/timeline";

const METHOD_NAME = { vietqr: "VietQR", crypto: "Crypto" };

export default function OrderPage() {
  const { transactionId } = useParams<{ transactionId: string }>();
  const { t } = useLanguage();
  const [order, setOrder] = useState<Order | null>(null);
  const [missing, setMissing] = useState(false);
  const lastStatus = useRef<string>();

  const load = async () => {
    try {
      const next = await apiService.getOrder(decodeURIComponent(transactionId));
      // Tính cả lần tải đầu: lệnh có thể xong khi người dùng đang ở trang khác.
      if (isSettled(next.status) && next.status !== lastStatus.current)
        notifyBalanceChanged();
      lastStatus.current = next.status;
      setOrder(next);
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "notFound")) throw error;
      setMissing(true);
    }
  };
  // Lệnh đã hủy vẫn có thể thành công khi tiền về muộn, nên hỏi tiếp nhưng thưa.
  const { failures } = usePoll(
    load,
    !missing && order?.status !== "success",
    order?.status === "cancel" ? 15000 : 4000
  );

  return (
    <div className="max-w-xl">
      <Link
        href="/transactions"
        className="mb-1 inline-flex min-h-11 items-center font-medium text-primary hover:underline"
      >
        {t("backToHistory")}
      </Link>
      {order ? (
        <OrderDetail order={order} stale={failures >= 3} />
      ) : missing ? (
        <h1 className="text-2xl font-semibold">{t("orderNotFound")}</h1>
      ) : failures > 0 ? (
        <div role="alert">
          <p className="mb-4">{t("orderLoadFailed")}</p>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => load().catch(() => {})}
          >
            {t("retry")}
          </Button>
        </div>
      ) : (
        <div aria-busy="true">
          <Skeleton className="mb-5 h-8 w-64" />
          <Skeleton className="mb-6 h-24 rounded-xl" />
          <Skeleton className="h-52" />
        </div>
      )}
    </div>
  );
}

function OrderDetail({ order, stale }: { order: Order; stale: boolean }) {
  const { language, t } = useLanguage();
  const title = t(orderTitle(order));
  const usd = formatUsd(order.amount, language);
  const vnd = order.receivedVnd ?? order.amountVnd;
  const method = METHOD_NAME[order.method];

  let amount = usd;
  let detail = method;
  if (order.type === "deposit" && vnd) {
    amount = formatVnd(vnd, language);
    // Đang đối soát thì số USD chưa chốt, đã hủy thì không nhận gì.
    if (order.status !== "cancel" && order.status !== "verifying")
      detail = t("youReceive", { method, usd });
  } else if (order.destination && "bank" in order.destination) {
    detail = t("toBank", order.destination);
  } else if (order.destination) {
    const { chain, address } = order.destination;
    const label = CHAINS.find((c) => c.value === chain)?.label ?? chain;
    detail = t("toWallet", { chain: label, address });
  }

  return (
    <>
      <h1 className="mb-5 text-2xl leading-tight font-semibold tracking-tight">
        {title}
      </h1>
      <p role="status" className="sr-only">
        {title}
      </p>
      <section className="mb-6.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3.5 rounded-xl bg-muted px-5.5 py-5">
        <div className="min-w-0">
          <p className="text-[1.6875rem] leading-tight font-semibold">
            {amount}
          </p>
          <p className="wrap-anywhere text-muted-foreground">{detail}</p>
        </div>
        <OrderAction order={order} />
      </section>
      {stale && (
        <p
          role="alert"
          className="mb-5 rounded-lg bg-waiting-bg px-4 py-3 text-waiting"
        >
          {t("staleStatus")}
        </p>
      )}
      <Timeline steps={buildTimeline(order)} />
    </>
  );
}

function OrderAction({ order }: { order: Order }) {
  const { t } = useLanguage();
  const className = "h-12 w-full px-5 text-base font-semibold sm:w-auto";

  if (isSettled(order.status)) {
    const isDeposit = order.type === "deposit";
    return (
      <Button asChild className={className}>
        <Link href={isDeposit ? "/deposit" : "/withdraw"}>
          {t(isDeposit ? "newDeposit" : "newWithdraw")}
        </Link>
      </Button>
    );
  }
  if (order.hashId && order.status !== "verifying")
    return (
      <Button asChild className={className}>
        <a
          href={`${process.env.NEXT_PUBLIC_PAYMENT_URL}${order.hashId}`}
          target="_blank"
          rel="noreferrer"
        >
          {t("reopenPayment")}
        </a>
      </Button>
    );
  return null;
}
