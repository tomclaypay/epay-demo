// Luật về lệnh và tiền, dùng chung cho trang, route API và test.
export type Method = "vietqr" | "crypto";
export type OrderType = "deposit" | "withdraw";
export type OrderStatus = "pending" | "verifying" | "success" | "cancel";
export type Chain = "TRON" | "BSC" | "ETHEREUM";

export interface Order {
  transactionId: string;
  method: Method;
  type: OrderType;
  status: OrderStatus;
  /** USD */
  amount: number;
  /** Số VND gốc của lệnh VietQR. Lệnh cũ không có. */
  amountVnd?: number;
  /** Số VND ePay báo thực nhận. */
  receivedVnd?: number;
  createdAt: string;
  updatedAt?: string;
  /** Mã ePay. Lệnh cũ có thể rỗng. */
  ref: string;
  hashId?: string;
  destination?:
    | { bank: string; last4: string }
    | { chain: Chain; address: string };
}

export interface AccountData {
  balances: { available: number }[];
}

export const USD_VND_RATE = 23000;

export const CHAINS: { value: Chain; label: string }[] = [
  { value: "TRON", label: "Tron (TRC20)" },
  { value: "BSC", label: "BNB Smart Chain (BEP20)" },
  { value: "ETHEREUM", label: "Ethereum (ERC20)" },
];

export type AmountError =
  | "notNumber"
  | "outOfRange"
  | "notWhole"
  | "insufficient";

export function limitsFor(
  type: OrderType,
  method: Method
): { min: number; max: number; unit: "VND" | "USD" } {
  if (type === "deposit") return { min: 230_000, max: 253_000_000, unit: "VND" };
  return method === "vietqr"
    ? { min: 50, max: 50_000, unit: "USD" }
    : { min: 20, max: 100_000, unit: "USD" };
}

/** Nạp tính bằng VND, rút tính bằng USD. */
export function checkAmount(
  type: OrderType,
  method: Method,
  amount: unknown,
  balance?: number
): AmountError | null {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "notNumber";
  const { min, max } = limitsFor(type, method);
  if (amount < min || amount > max) return "outOfRange";
  // ePay làm tròn xuống số VND và số USD của lệnh rút crypto.
  if ((type === "deposit" || method === "crypto") && !Number.isInteger(amount))
    return "notWhole";
  if (balance !== undefined && amount > balance) return "insufficient";
  return null;
}

export function addressMatchesChain(chain: Chain, address: string): boolean {
  return chain === "TRON"
    ? /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)
    : /^0x[0-9a-fA-F]{40}$/.test(address);
}

/** Phần ngẫu nhiên tách hai lệnh tạo trong cùng một mili giây. */
export const newOrderId = (prefix: "DEP" | "WTH"): string =>
  `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

export const round2 = (n: number): number => Math.round(n * 100) / 100;
export const vndToUsd = (vnd: number): number => round2(vnd / USD_VND_RATE);
export const usdToVnd = (usd: number): number => Math.round(usd * USD_VND_RATE);

/** Trạng thái lạ được coi như đang chờ. */
export const isSettled = (status: string): boolean =>
  status === "success" || status === "cancel";
