import test from "node:test";
import assert from "node:assert/strict";
import { buildTimeline, orderTitle } from "../lib/timeline.ts";
import type { Order } from "../lib/orders.ts";

const C = "2026-12-13T03:42:05.000Z", U = "2026-12-13T03:50:00.000Z";
const o = (x: object = {}) => ({ transactionId: "DEP_1", method: "vietqr", type: "deposit", amount: 100, amountVnd: 2_300_000, status: "pending", createdAt: C, ref: "EP1", ...x }) as Order;
const w = (x: object = {}) => o({ type: "withdraw", amount: 50, ...x });
const brief = (order: Order) => buildTimeline(order).map((s) => `${s.label}:${s.state}`);

const cases: [string, Order, string, string[]][] = [
  ["nạp chờ", o(), "titleWaitTransfer", ["stepCreated:done", "stepWaitTransfer:now", "stepCallback:todo", "stepCredit:todo"]],
  ["trạng thái lạ như đang chờ", o({ status: "xyz" }), "titleWaitTransfer", ["stepCreated:done", "stepWaitTransfer:now", "stepCallback:todo", "stepCredit:todo"]],
  ["nạp xong", o({ status: "success", updatedAt: U }), "titleDepositDone", ["stepCreated:done", "stepTransferred:done", "stepCallbackReceived:done", "stepCredited:done"]],
  ["nạp lệch, đang đối soát", o({ status: "verifying", receivedVnd: 2_000_000, updatedAt: U }), "titleReviewing", ["stepCreated:done", "stepReceivedDiff:done", "stepReviewing:now", "stepCredit:todo"]],
  ["nạp lệch, đã xong", o({ status: "success", receivedVnd: 2_000_000, amount: 86.96, updatedAt: U }), "titleDepositDone", ["stepCreated:done", "stepReceivedDiff:done", "stepCallbackReceived:done", "stepCredited:done"]],
  ["nạp hủy", o({ status: "cancel", updatedAt: U }), "titleDepositCanceled", ["stepCreated:done", "stepCanceled:failed"]],
  ["nạp crypto", o({ method: "crypto", status: "success" }), "titleDepositDone", ["stepCoinSent:done", "stepCallbackReceived:done", "stepCredited:done"]],
  ["rút chờ", w(), "titleWithdrawWaiting", ["stepWithdrawCreated:done", "stepEpaySending:now", "stepCallback:todo", "stepDone:todo"]],
  ["rút đối soát", w({ status: "verifying" }), "titleReviewing", ["stepWithdrawCreated:done", "stepReviewing:now", "stepCallback:todo", "stepDone:todo"]],
  ["rút xong", w({ status: "success", updatedAt: U }), "titleWithdrawDone", ["stepWithdrawCreated:done", "stepEpaySent:done", "stepCallbackReceived:done", "stepDone:done"]],
  ["rút hủy", w({ status: "cancel", updatedAt: U }), "titleWithdrawCanceled", ["stepWithdrawCreated:done", "stepCanceled:failed", "stepRefunded:done"]],
];
for (const [name, order, title, steps] of cases) test(name, () => {
  assert.equal(orderTitle(order), title);
  assert.deepEqual(brief(order), steps);
});

test("giờ và mã chỉ hiện khi có trong dữ liệu", () => {
  const [created, canceled] = buildTimeline(o({ status: "cancel", ref: "" }));
  assert.deepEqual([created.time, created.ref, canceled.time], [C, undefined, undefined]);
  assert.equal(buildTimeline(o({ method: "crypto", status: "success" }))[1].time, C);
  assert.equal(buildTimeline(o({ status: "success", updatedAt: U }))[2].time, U);
});
