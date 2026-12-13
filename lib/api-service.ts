import type {
  AccountData,
  Chain,
  Method,
  Order,
  OrderType,
} from "./orders.ts";
import type { TranslationKey } from "./translations.ts";

export interface PaymentMethod {
  id: string;
  name: string;
  type: "fiat" | "crypto";
  currency: string;
  icon: string;
  processingTime: string;
  fee: string;
  limits: {
    min: number;
    max: number;
  };
  available: boolean;
}

export interface ExchangeRate {
  from: string;
  to: string;
  rate: number;
  lastUpdated: string;
}

export interface TransactionPage {
  transactions: Order[];
  pagination: {
    total: number;
    totalPages: number;
    limit: number;
    offset: number;
  };
  stats: {
    totalDeposits: number;
    totalWithdrawals: number;
    netBalance: number;
  };
}

/** code là mã lỗi từ server, hoặc "network" khi không tới được server. */
export class ApiError extends Error {
  name = "ApiError";
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const ERROR_KEYS: Record<string, TranslationKey> = {
  notNumber: "errNotNumber",
  outOfRange: "errOutOfRange",
  notWhole: "errNotWhole",
  insufficient: "errInsufficient",
  missingFields: "errMissingFields",
  badAddress: "errBadAddress",
  gateway: "errGateway",
  network: "errNetwork",
};

/** Câu báo lỗi cho một mã lỗi. Mã lạ được coi là lỗi máy chủ. */
export const errorKey = (code: string): TranslationKey =>
  ERROR_KEYS[code] ?? "errServer";

async function request<T>(path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("network");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null)
    throw new ApiError((!response.ok && data?.code) || "server");
  return data;
}

export const apiService = {
  getAccount: () => request<AccountData>("/account"),

  getPaymentMethods: () => request<PaymentMethod[]>("/payment-methods"),

  /** amount tính bằng VND. */
  createDeposit: (data: { method: "vietqr"; amount: number }) =>
    request<Order>("/deposit", data),

  /** amount tính bằng USD. */
  createWithdraw: (data: {
    method: Method;
    amount: number;
    bankNameDest?: string;
    bankAccountNumberDest?: string;
    bankAccountNameDest?: string;
    walletAddress?: string;
    chainName?: Chain;
  }) => request<Order>("/withdraw", data),

  getWalletAddress: (chainName: Chain) =>
    request<{ address: string; qr: string }>("/wallet-address", { chainName }),

  getWithdrawalBanks: async () =>
    (await request<{ banks: string[] }>("/withdrawal-banks")).banks,

  getOrder: (transactionId: string) =>
    request<Order>(`/transactions/${encodeURIComponent(transactionId)}`),

  getTransactions: (params: {
    page: number;
    limit: number;
    type?: OrderType;
    method?: Method;
    search?: string;
  }) => {
    const query = new URLSearchParams({
      offset: String((params.page - 1) * params.limit),
      limit: String(params.limit),
    });
    if (params.type) query.set("type", params.type);
    if (params.method) query.set("method", params.method);
    if (params.search) query.set("search", params.search);
    return request<TransactionPage>(`/transactions?${query}`);
  },

  getExchangeRates: () => request<ExchangeRate[]>("/exchange-rates"),

  getExchangeRate: (from: string, to: string) =>
    request<ExchangeRate>(`/exchange-rates?from=${from}&to=${to}`),
};
