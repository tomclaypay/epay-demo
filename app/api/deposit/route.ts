import { NextResponse } from "next/server";
import { errorResponse, exceptionResponse } from "@/lib/api-error";
import { epayAPI } from "@/lib/epay-api";
import { exclusive } from "@/lib/exclusive";
import { checkAmount, newOrderId, vndToUsd, type Order } from "@/lib/orders";
import { loadTransactions, saveTransactions } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Chỉ nhận VietQR, số tiền tính bằng VND. Nạp crypto chỉ có lệnh khi callback về.
export async function POST(request: Request) {
  try {
    const { method, amount } = await request.json();
    if (method !== "vietqr") return errorResponse("missingFields");
    const invalid = checkAmount("deposit", "vietqr", amount);
    if (invalid) return errorResponse(invalid);

    const transactionId = newOrderId("DEP");
    const { code, hashId } = await epayAPI.createDeposit({
      amount,
      mt5Id: "123456",
      ref: transactionId,
    });

    const order: Order = {
      transactionId,
      method: "vietqr",
      type: "deposit",
      amount: vndToUsd(amount),
      amountVnd: amount,
      status: "pending",
      createdAt: new Date().toISOString(),
      ref: code,
      hashId,
    };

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
