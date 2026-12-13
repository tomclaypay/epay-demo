import "server-only";

/** ePay không trả lời, từ chối, hoặc trả dữ liệu thiếu. */
export class GatewayError extends Error {}

class EpayAPI {
  /** required: các trường phải có. ePay có thể trả 201 kèm nội dung lỗi. */
  private async request<T>(
    path: string,
    required: (keyof T)[],
    body?: object
  ): Promise<T> {
    let data: T;
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_EPAY_API_URL}${path}`,
        {
          method: body ? "POST" : "GET",
          headers: {
            "Content-Type": "application/json",
            // Tên cũ giữ lại để bản đang chạy không gãy khi chưa đổi biến.
            "X-API-KEY":
              process.env.EPAY_API_KEY ||
              process.env.NEXT_PUBLIC_EPAY_API_KEY ||
              "",
          },
          body: body && JSON.stringify(body),
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        }
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = await response.json();
    } catch (cause) {
      throw new GatewayError(`ePay ${path} failed`, { cause });
    }
    if (required.some((key) => !data?.[key]))
      throw new GatewayError(`ePay ${path} rejected the request`, {
        cause: data,
      });
    return data;
  }

  createDeposit(data: { mt5Id: string; amount: number; ref: string }) {
    return this.request<{ code: string; hashId: string }>(
      "/deposits",
      ["code", "hashId"],
      { ...data, callback: process.env.NEXT_PUBLIC_CALLBACK_URL }
    );
  }

  createWithdraw(data: {
    bankNameDest: string;
    bankAccountNumberDest: string;
    bankAccountNameDest: string;
    amount: number;
    ref: string;
    mt5Id: string;
  }) {
    return this.request<{ code: string }>("/withdrawals", ["code"], {
      ...data,
      callback: process.env.NEXT_PUBLIC_CALLBACK_URL,
    });
  }

  createWithdrawalCrypto(data: {
    customerId: string;
    chainName: string;
    mt5Id: string;
    ref: string;
    usdAmount: number;
    toAddress: string;
  }) {
    return this.request<{ code: string }>("/withdrawals/crypto", ["code"], {
      ...data,
      callback: process.env.NEXT_PUBLIC_CALLBACK_URL,
    });
  }

  getWalletAddress(data: {
    chainName: string;
    customerId: string;
    mt5Id: string;
  }) {
    return this.request<{ address: string }>("/wallets", ["address"], {
      ...data,
      callback: process.env.NEXT_PUBLIC_CALLBACK_URL,
    });
  }

  getWithdrawalBanks() {
    return this.request<{ withdrawalBanks: string[] }>("/withdrawal-banks", [
      "withdrawalBanks",
    ]);
  }
}

export const epayAPI = new EpayAPI();
