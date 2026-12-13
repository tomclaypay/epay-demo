import { NextResponse } from "next/server";
import { exceptionResponse } from "@/lib/api-error";
import { epayAPI } from "@/lib/epay-api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { withdrawalBanks } = await epayAPI.getWithdrawalBanks();
    return NextResponse.json({ banks: withdrawalBanks });
  } catch (error) {
    return exceptionResponse(error);
  }
}
