import { NextResponse } from "next/server";
import {
  errorResponse,
  exceptionResponse,
  type ErrorCode,
} from "@/lib/api-error";
import { epayAPI } from "@/lib/epay-api";
import { exclusive } from "@/lib/exclusive";
import {
  addressMatchesChain,
  CHAINS,
  checkAmount,
  newOrderId,
  round2,
  usdToVnd,
  type AccountData,
  type AmountError,
  type Order,
} from "@/lib/orders";
import { loadTransactions, saveTransactions } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

/** Trả về lỗi khi số tiền không hợp lệ hoặc vượt số dư, khi đó không trừ. */
const debit = (method: Order["method"], amount: unknown) =>
  exclusive(async (): Promise<AmountError | null> => {
    const account: AccountData = await loadTransactions("epay", "account.json");
    const balance = account.balances[0];
    const invalid = checkAmount("withdraw", method, amount, balance.available);
    if (invalid) return invalid;
    balance.available = round2(balance.available - round2(amount as number));
    await saveTransactions(account, "epay", "account.json");
    return null;
  });

const refund = (amount: number) =>
  exclusive(async () => {
    const account: AccountData = await loadTransactions("epay", "account.json");
    const balance = account.balances[0];
    balance.available = round2(balance.available + amount);
    await saveTransactions(account, "epay", "account.json");
  });

// Số tiền tính bằng USD.
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { method } = body;
    const bank = {
      bankNameDest: text(body.bankNameDest),
      bankAccountNumberDest: text(body.bankAccountNumberDest),
      bankAccountNameDest: text(body.bankAccountNameDest),
    };
    const chain = CHAINS.find((c) => c.value === body.chainName)?.value;
    const address = text(body.walletAddress);

    if (method === "vietqr") {
      if (Object.values(bank).includes("")) return errorResponse("missingFields");
    } else if (method !== "crypto" || !chain || !address) {
      return errorResponse("missingFields");
    }

    if (method === "crypto" && !addressMatchesChain(chain!, address))
      return errorResponse("badAddress");
    // Trừ trước khi gọi ePay, nếu không nhiều lệnh cùng lúc sẽ rút quá số dư.
    const invalid = await debit(method, body.amount).catch(
      (error): ErrorCode => {
        console.error(error);
        return "notSent";
      }
    );
    if (invalid) return errorResponse(invalid);

    const order: Order = {
      transactionId: newOrderId("WTH"),
      method,
      type: "withdraw",
      amount: round2(body.amount),
      status: "pending",
      createdAt: new Date().toISOString(),
      ref: "",
    };

    if (method === "vietqr") {
      order.amountVnd = usdToVnd(order.amount);
      // Lịch sử mở cho mọi người xem nên chỉ giữ bốn số cuối.
      order.destination = {
        bank: bank.bankNameDest,
        last4: bank.bankAccountNumberDest.slice(-4),
      };
    } else {
      order.destination = { chain: chain!, address };
    }

    try {
      const { code } =
        method === "vietqr"
          ? await epayAPI.createWithdraw({
              ...bank,
              amount: usdToVnd(order.amount),
              ref: order.transactionId,
              mt5Id: "123456",
            })
          : await epayAPI.createWithdrawalCrypto({
              chainName: chain!,
              customerId: "1",
              mt5Id: "1",
              usdAmount: order.amount,
              toAddress: address,
              ref: order.transactionId,
            });
      order.ref = code;
    } catch (error) {
      await refund(order.amount).catch(console.error);
      throw error;
    }

    await exclusive(async () => {
      const data = await loadTransactions("epay", "transactions.json");
      data.transactions.unshift(order);
      await saveTransactions(data, "epay", "transactions.json");
    });

    return NextResponse.json(order);
  } catch (error) {
    return exceptionResponse(error);
  }
}
