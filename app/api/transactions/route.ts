import { NextResponse } from "next/server";
import { exceptionResponse } from "@/lib/api-error";
import { round2, type Order, type OrderType } from "@/lib/orders";
import { loadTransactions } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const type = query.get("type");
    const method = query.get("method");
    const search = (query.get("search") ?? "").trim().toLowerCase();
    const limit = Math.min(Math.max(Number.parseInt(query.get("limit") ?? "") || 20, 1), 100);
    const offset = Math.max(Number.parseInt(query.get("offset") ?? "") || 0, 0);

    const { transactions }: { transactions: Order[] } = await loadTransactions(
      "epay",
      "transactions.json"
    );

    const sum = (wanted: OrderType) =>
      round2(
        transactions
          .filter((o) => o.type === wanted && o.status === "success")
          .reduce((total, o) => total + o.amount, 0)
      );
    const totalDeposits = sum("deposit");
    const totalWithdrawals = sum("withdraw");

    const matches = transactions.filter(
      (o) =>
        (!type || type === "all" || o.type === type) &&
        (!method || o.method === method) &&
        (!search ||
          o.transactionId.toLowerCase().includes(search) ||
          o.ref?.toLowerCase().includes(search))
    );

    return NextResponse.json({
      transactions: matches.slice(offset, offset + limit),
      pagination: {
        total: matches.length,
        totalPages: Math.ceil(matches.length / limit),
        limit,
        offset,
      },
      stats: {
        totalDeposits,
        totalWithdrawals,
        netBalance: round2(totalDeposits - totalWithdrawals),
      },
    });
  } catch (error) {
    return exceptionResponse(error);
  }
}
