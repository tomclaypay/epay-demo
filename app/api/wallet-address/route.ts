import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { errorResponse, exceptionResponse } from "@/lib/api-error";
import { epayAPI } from "@/lib/epay-api";
import { CHAINS } from "@/lib/orders";

export const dynamic = "force-dynamic";

// Địa chỉ và QR trả về cùng nhau để không bao giờ lệch mạng.
export async function POST(request: Request) {
  try {
    const { chainName } = await request.json();
    if (!CHAINS.some((chain) => chain.value === chainName))
      return errorResponse("missingFields");

    const { address } = await epayAPI.getWalletAddress({
      chainName,
      customerId: "1",
      mt5Id: "1",
    });
    const qr = await QRCode.toDataURL(address, { width: 344, margin: 1 });
    return NextResponse.json({ address, qr });
  } catch (error) {
    return exceptionResponse(error);
  }
}
