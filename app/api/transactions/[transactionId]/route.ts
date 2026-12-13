import { NextResponse } from "next/server";
import { errorResponse, exceptionResponse } from "@/lib/api-error";
import type { Order } from "@/lib/orders";
import { loadTransactions } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { transactionId: string } }
) {
  try {
    const { transactions }: { transactions: Order[] } = await loadTransactions(
      "epay",
      "transactions.json"
    );
    const order = transactions.find(
      (o) => o.transactionId === params.transactionId
    );
    return order ? NextResponse.json(order) : errorResponse("notFound");
  } catch (error) {
    return exceptionResponse(error);
  }
}
