import test from "node:test";
import assert from "node:assert/strict";
import { addressMatchesChain, checkAmount, isSettled, usdToVnd, vndToUsd } from "../lib/orders.ts";

test("nạp VietQR: biên và giá trị sai", () => {
  const c = (v: unknown) => checkAmount("deposit", "vietqr", v);
  assert.equal(c(230_000), null);
  assert.equal(c(253_000_000), null);
  assert.equal(c(229_999), "outOfRange");
  assert.equal(c(253_000_001), "outOfRange");
  assert.equal(c(-500_000), "outOfRange");
  assert.equal(c(230_000.5), "notWhole");
  for (const bad of [NaN, Infinity, "500000", null, undefined]) assert.equal(c(bad), "notNumber");
});

test("rút: hạn mức theo phương thức, số dư, số nguyên với crypto", () => {
  assert.equal(checkAmount("withdraw", "vietqr", 50, 1250), null);
  assert.equal(checkAmount("withdraw", "vietqr", 49.99, 1250), "outOfRange");
  assert.equal(checkAmount("withdraw", "vietqr", -50, 1250), "outOfRange");
  assert.equal(checkAmount("withdraw", "vietqr", 1250, 1250), null);
  assert.equal(checkAmount("withdraw", "vietqr", 1250.01, 1250), "insufficient");
  assert.equal(checkAmount("withdraw", "vietqr", 50_000.01, 90_000), "outOfRange");
  assert.equal(checkAmount("withdraw", "crypto", 20, 1250), null);
  assert.equal(checkAmount("withdraw", "crypto", 20.5, 1250), "notWhole");
  assert.equal(checkAmount("withdraw", "crypto", 100_001, 200_000), "outOfRange");
});

test("đổi tiền không lệch vì số thực", () => {
  assert.equal(vndToUsd(500_000), 21.74);
  assert.equal(usdToVnd(19.99), 459_770);
});

test("địa chỉ phải đúng mạng", () => {
  const tron = "TXk3mP9vQeLhRf7uYb2sNcWd8jGt5aZxMN", evm = "0x" + "aB".repeat(20);
  assert.equal(addressMatchesChain("TRON", tron), true);
  assert.equal(addressMatchesChain("BSC", evm), true);
  assert.equal(addressMatchesChain("ETHEREUM", evm), true);
  assert.equal(addressMatchesChain("BSC", tron), false);
  assert.equal(addressMatchesChain("TRON", evm), false);
  assert.equal(addressMatchesChain("TRON", ""), false);
});

test("trạng thái lạ chưa phải là kết thúc", () => {
  assert.deepEqual(["success", "cancel", "pending", "verifying", "xyz"].map(isSettled), [true, true, false, false, false]);
});
