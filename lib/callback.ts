import { round2, vndToUsd, type AccountData, type Order } from "./orders.ts";

export interface EpayCallback {
  orderId: string;
  orderType: string;
  orderCode: string;
  orderStatus: string;
  /** VND thực nhận với lệnh VietQR. */
  orderAmount?: number;
  usdAmount?: number;
  isCrypto?: boolean;
}

const isAmount = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n > 0;

const IGNORED = { status: 200, changed: false } as const;
const CHANGED = { status: 200, changed: true } as const;

/**
 * Áp một callback vào danh sách lệnh và số dư, sửa trực tiếp hai đối tượng.
 * ePay gửi lại khi không nhận mã 2xx, nên callback không cần xử lý vẫn trả 200.
 */
export function applyCallback(
  orders: Order[],
  account: AccountData,
  cb: EpayCallback,
  now: string
): { status: 200 | 400 | 404; changed: boolean } {
  const balance = account.balances[0];
  const credit = (usd: number) => {
    balance.available = round2(balance.available + usd);
  };
  const type = cb.orderType === "DEPOSIT" ? "deposit" : "withdraw";
  const order = orders.find((o) => o.type === type && o.ref === cb.orderCode);

  // Nạp crypto không có lệnh trước, lệnh sinh ra từ chính callback này.
  if (cb.isCrypto && type === "deposit") {
    if (order || cb.orderStatus !== "SUCCEED") return IGNORED;
    if (!isAmount(cb.usdAmount)) return { status: 400, changed: false };
    const amount = round2(cb.usdAmount);
    orders.unshift({
      transactionId: `DEP_${cb.orderCode}`,
      method: "crypto",
      type,
      amount,
      status: "success",
      createdAt: now,
      ref: cb.orderCode,
    });
    credit(amount);
    return CHANGED;
  }

  if (!order) return { status: 404, changed: false };
  if (order.status === "success") return IGNORED;
  const wasCanceled = order.status === "cancel";

  switch (cb.orderStatus) {
    case "SUCCEED":
      if (type === "deposit") {
        // Cộng theo số khách thực chuyển, không theo số của lệnh.
        if (isAmount(cb.orderAmount)) {
          order.receivedVnd = cb.orderAmount;
          order.amount = vndToUsd(cb.orderAmount);
        }
        credit(order.amount);
      } else if (wasCanceled) {
        credit(-order.amount); // đã hoàn lúc hủy, nay ePay lại chuyển
      }
      order.status = "success";
      break;
    case "CANCELED":
    case "FAILED":
      if (wasCanceled) return IGNORED;
      if (type === "withdraw") credit(order.amount);
      order.status = "cancel";
      break;
    case "VERIFYING":
      if (wasCanceled || order.status === "verifying") return IGNORED;
      if (type === "deposit" && isAmount(cb.orderAmount))
        order.receivedVnd = cb.orderAmount;
      order.status = "verifying";
      break;
    default:
      return IGNORED;
  }
  order.updatedAt = now;
  return CHANGED;
}
