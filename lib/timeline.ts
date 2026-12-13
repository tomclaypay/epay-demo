import type { Order } from "./orders.ts";
import type { TranslationKey } from "./translations.ts";

export interface Step {
  label: TranslationKey;
  state: "done" | "now" | "todo" | "failed";
  time?: string;
  note?: TranslationKey;
  usd?: number;
  vnd?: number;
  ref?: string;
}

/** Trạng thái lạ xử lý như đang chờ. */
export function orderTitle({ type, status }: Order): TranslationKey {
  if (status === "verifying") return "titleReviewing";
  if (type === "deposit") {
    if (status === "success") return "titleDepositDone";
    if (status === "cancel") return "titleDepositCanceled";
    return "titleWaitTransfer";
  }
  if (status === "success") return "titleWithdrawDone";
  if (status === "cancel") return "titleWithdrawCanceled";
  return "titleWithdrawWaiting";
}

export function buildTimeline(order: Order): Step[] {
  return order.type === "deposit" ? deposit(order) : withdraw(order);
}

function deposit(order: Order): Step[] {
  const { status, amount, receivedVnd, amountVnd, updatedAt } = order;
  const ref = order.ref || undefined;
  const credited: Step = { label: "stepCredited", state: "done", usd: amount };

  // Lệnh nạp crypto chỉ có sau khi callback về, nên createdAt là giờ callback.
  if (order.method === "crypto" && status === "success")
    return [
      { label: "stepCoinSent", state: "done" },
      { label: "stepCallbackReceived", state: "done", time: order.createdAt, ref },
      credited,
    ];

  const created: Step = {
    label: "stepCreated",
    state: "done",
    time: order.createdAt,
    ref,
  };
  const transferred: Step =
    receivedVnd && amountVnd && receivedVnd !== amountVnd
      ? { label: "stepReceivedDiff", state: "done", vnd: receivedVnd }
      : { label: "stepTransferred", state: "done" };

  switch (status) {
    case "success":
      return [
        created,
        transferred,
        { label: "stepCallbackReceived", state: "done", time: updatedAt },
        credited,
      ];
    case "cancel":
      return [
        created,
        { label: "stepCanceled", state: "failed", time: updatedAt, note: "noteExpired" },
      ];
    case "verifying":
      return [
        created,
        { ...transferred, time: updatedAt },
        { label: "stepReviewing", state: "now", note: "noteAutoUpdate" },
        { label: "stepCredit", state: "todo" },
      ];
    default:
      return [
        created,
        { label: "stepWaitTransfer", state: "now", note: "noteAutoUpdate" },
        { label: "stepCallback", state: "todo" },
        { label: "stepCredit", state: "todo" },
      ];
  }
}

function withdraw(order: Order): Step[] {
  const { status, amount, updatedAt } = order;
  const created: Step = {
    label: "stepWithdrawCreated",
    state: "done",
    time: order.createdAt,
    ref: order.ref || undefined,
    usd: amount,
  };

  switch (status) {
    case "success":
      return [
        created,
        { label: "stepEpaySent", state: "done" },
        { label: "stepCallbackReceived", state: "done", time: updatedAt },
        { label: "stepDone", state: "done" },
      ];
    case "cancel":
      return [
        created,
        { label: "stepCanceled", state: "failed", time: updatedAt },
        { label: "stepRefunded", state: "done", usd: amount },
      ];
    default:
      return [
        created,
        {
          label: status === "verifying" ? "stepReviewing" : "stepEpaySending",
          state: "now",
          note: "noteAutoUpdate",
        },
        { label: "stepCallback", state: "todo" },
        { label: "stepDone", state: "todo" },
      ];
  }
}
