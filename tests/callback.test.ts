import test from "node:test";
import assert from "node:assert/strict";
import { applyCallback } from "../lib/callback.ts";
import type { Order } from "../lib/orders.ts";

const NOW = "2026-12-13T04:00:00.000Z";
const dep = (o: Partial<Order> = {}): Order => ({ transactionId: "DEP_1", method: "vietqr", type: "deposit", amount: 100, amountVnd: 2_300_000, status: "pending", createdAt: "2026-12-13T03:00:00.000Z", ref: "EP1", ...o });
const wth = (o: Partial<Order> = {}): Order => dep({ transactionId: "WTH_1", type: "withdraw", amount: 50, ...o });
const run = (orders: Order[], cb: object) => {
  const account = { balances: [{ available: 1000 }] };
  const r = applyCallback(orders, account, { orderId: "x", orderType: "DEPOSIT", orderCode: "EP1", orderStatus: "SUCCEED", orderAmount: 2_300_000, usdAmount: 0, isCrypto: false, ...cb }, NOW);
  return { ...r, available: account.balances[0].available, order: orders[0], count: orders.length };
};
const W = { orderType: "WITHDRAWAL", orderAmount: 1_150_000 };

test("nạp thành công", () => {
  const r = run([dep()], {});
  assert.deepEqual([r.status, r.changed, r.available, r.order.status, r.order.updatedAt], [200, true, 1100, "success", NOW]);
});
test("nạp lệch số tiền: đối soát chưa cộng, xong thì cộng đúng số thực nhận", () => {
  const orders = [dep()];
  const a = run(orders, { orderStatus: "VERIFYING", orderAmount: 2_000_000 });
  assert.deepEqual([a.available, a.order.status, a.order.receivedVnd], [1000, "verifying", 2_000_000]);
  const b = run(orders, { orderAmount: 2_000_000 });
  assert.deepEqual([b.available, b.order.status, b.order.amount], [1086.96, "success", 86.96]);
});
test("SUCCEED không kèm số tiền thì cộng theo lệnh", () => {
  assert.equal(run([dep()], { orderAmount: undefined }).available, 1100);
});
test("nạp quá hạn: hủy, số dư không đổi, có giờ", () => {
  const r = run([dep()], { orderStatus: "CANCELED", orderAmount: undefined });
  assert.deepEqual([r.available, r.order.status, r.order.updatedAt], [1000, "cancel", NOW]);
});
test("SUCCEED đến sau khi đã hủy vẫn được tính", () => {
  assert.deepEqual([run([dep({ status: "cancel" })], {})].map((r) => [r.available, r.order.status]), [[1100, "success"]]);
  // lệnh rút đã hoàn tiền lúc hủy, nay ePay đã chuyển nên trừ lại
  const w = run([wth({ status: "cancel" })], W);
  assert.deepEqual([w.available, w.order.status], [950, "success"]);
});
test("rút: thành công không đổi số dư, hủy và thất bại thì hoàn tiền", () => {
  assert.deepEqual([run([wth()], W)].map((r) => [r.available, r.order.status]), [[1000, "success"]]);
  for (const orderStatus of ["CANCELED", "FAILED"]) {
    const r = run([wth()], { ...W, orderStatus });
    assert.deepEqual([r.available, r.order.status], [1050, "cancel"]);
  }
});
test("gửi lặp: không đổi gì, trả 200", () => {
  for (const [o, cb] of [[dep({ status: "success" }), {}], [dep({ status: "success" }), { orderStatus: "CANCELED" }],
    [wth({ status: "cancel" }), { ...W, orderStatus: "FAILED" }], [dep(), { orderStatus: "PENDING" }], [dep(), { orderStatus: "LA" }]] as [Order, object][]) {
    const r = run([o], cb);
    assert.deepEqual([r.status, r.changed, r.available], [200, false, 1000]);
  }
});
test("nạp crypto: tạo một lệnh, gửi lặp không cộng hai lần", () => {
  const orders: Order[] = [];
  const cb = { orderCode: "EP9", isCrypto: true, usdAmount: 500, orderAmount: 500 };
  const a = run(orders, cb);
  assert.deepEqual([a.available, a.count, a.order.ref, a.order.method, a.order.status, a.order.createdAt], [1500, 1, "EP9", "crypto", "success", NOW]);
  const b = run(orders, cb);
  assert.deepEqual([b.status, b.changed, b.available, b.count], [200, false, 1000, 1]);
});
test("crypto không phải nạp thành công thì không sinh lệnh nạp", () => {
  const c = run([], { isCrypto: true, usdAmount: 500, orderStatus: "CANCELED" });
  assert.deepEqual([c.status, c.changed, c.count], [200, false, 0]);
  const w = run([wth({ method: "crypto" })], { ...W, isCrypto: true, usdAmount: 50 });
  assert.deepEqual([w.count, w.order.status, w.available], [1, "success", 1000]);
  assert.equal(run([], { isCrypto: true, usdAmount: Number.NaN }).status, 400);
});
test("không khớp lệnh, hoặc trùng mã nhưng khác loại: 404", () => {
  assert.equal(run([], {}).status, 404);
  assert.equal(run([wth()], {}).status, 404);
});
