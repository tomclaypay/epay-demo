import { NextResponse } from "next/server";
import { GatewayError } from "./epay-api";
import type { AmountError } from "./orders";

export type ErrorCode =
  | AmountError
  | "missingFields"
  | "badAddress"
  | "notFound"
  | "gateway"
  | "notSent"
  | "server";

const ERRORS: Record<ErrorCode, [status: number, message: string]> = {
  notNumber: [400, "Amount must be a number"],
  outOfRange: [400, "Amount is outside the allowed range"],
  notWhole: [400, "Amount must be a whole number"],
  insufficient: [400, "Insufficient balance"],
  missingFields: [400, "Missing or invalid fields"],
  badAddress: [400, "Wallet address does not match the network"],
  notFound: [404, "Order not found"],
  gateway: [502, "ePay did not accept the request"],
  notSent: [500, "The order was not sent to ePay"],
  server: [500, "Internal server error"],
};

export function errorResponse(code: ErrorCode) {
  const [status, error] = ERRORS[code];
  return NextResponse.json({ error, code }, { status });
}

export function exceptionResponse(error: unknown) {
  console.error(error);
  return errorResponse(error instanceof GatewayError ? "gateway" : "server");
}
