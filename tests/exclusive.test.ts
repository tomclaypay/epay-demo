import test from "node:test";
import assert from "node:assert/strict";
import { exclusive } from "../lib/exclusive.ts";

test("các việc chạy lần lượt, việc hỏng không chặn việc sau", async () => {
  let balance = 100;
  const take = (n: number) => exclusive(async () => {
    const before = balance;
    await new Promise((r) => setTimeout(r, 5));
    if (before < n) throw new Error("insufficient");
    balance = before - n;
    return balance;
  });
  const all = await Promise.allSettled([take(60), take(60), take(30)]);
  assert.deepEqual(all.map((r) => r.status === "fulfilled" ? r.value : r.reason.message), [40, "insufficient", 10]);
});
