import { NextResponse } from "next/server";
import { errorResponse, exceptionResponse } from "@/lib/api-error";
import { epayAPI } from "@/lib/epay-api";
import {
  addressMatchesChain,
  CHAINS,
  checkAmount,
  round2,
  usdToVnd,
  type AccountData,
  type Order,
} from "@/lib/orders";
import { loadTransactions, saveTransactions } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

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

    const before: AccountData = await loadTransactions("epay", "account.json");
    const invalid = checkAmount(
      "withdraw",
      method,
      body.amount,
      before.balances[0].available
    );
    if (invalid) return errorResponse(invalid);
    if (method === "crypto" && !addressMatchesChain(chain!, address))
      return errorResponse("badAddress");

    const order: Order = {
      transactionId: `WTH_${Date.now()}`,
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
      const { code } = await epayAPI.createWithdraw({
        ...bank,
        amount: order.amountVnd,
        ref: order.transactionId,
        mt5Id: "123456",
      });
      order.ref = code;
    } else {
      order.destination = { chain: chain!, address };
      const { code } = await epayAPI.createWithdrawalCrypto({
        chainName: chain!,
        customerId: "1",
        mt5Id: "1",
        usdAmount: order.amount,
        toAddress: address,
        ref: order.transactionId,
      });
      order.ref = code;
    }

    // Đọc lại sau khi gọi ePay để không ghi đè callback về trong lúc chờ.
    const account: AccountData = await loadTransactions("epay", "account.json");
    const balance = account.balances[0];
    balance.available = round2(balance.available - order.amount);
    await saveTransactions(account, "epay", "account.json");

    const data = await loadTransactions("epay", "transactions.json");
    data.transactions.unshift(order);
    await saveTransactions(data, "epay", "transactions.json");

    return NextResponse.json(order);
  } catch (error) {
    return exceptionResponse(error);
  }
}
