import { NextResponse } from "next/server";
import { applyCallback } from "@/lib/callback";
import { exclusive } from "@/lib/exclusive";
import { loadTransactions, saveTransactions } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { secretKey, ...callback } = await request.json();
    const { orderId, orderType, orderCode, orderStatus } = callback;

    if (!orderId || !orderType || !orderCode || !orderStatus)
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    if (!process.env.SECRET_KEY || secretKey !== process.env.SECRET_KEY)
      return NextResponse.json({ error: "Invalid secret key" }, { status: 400 });

    const status = await exclusive(async () => {
      const data = await loadTransactions("epay", "transactions.json");
      const account = await loadTransactions("epay", "account.json");
      const result = applyCallback(
        data.transactions,
        account,
        callback,
        new Date().toISOString()
      );

      // ponytail: hai lần ghi không nguyên tử. Ghi lệnh trước để nếu lần sau
      // hỏng thì ePay gửi lại cũng không cộng tiền hai lần. Cần chắc hơn thì
      // chuyển sang bảng Supabase (cách 3 trong spec).
      if (result.changed) {
        await saveTransactions(data, "epay", "transactions.json");
        await saveTransactions(account, "epay", "account.json");
      }
      return result.status;
    });
    return NextResponse.json({ success: status === 200 }, { status });
  } catch (error) {
    console.error("Callback failed:", error);
    return NextResponse.json({ error: "Callback error" }, { status: 500 });
  }
}
