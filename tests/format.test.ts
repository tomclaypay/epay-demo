import test from "node:test";
import assert from "node:assert/strict";
import { caretAfterFormat, formatNumber, formatStepTime, formatUsd, formatVnd, parseVnd } from "../lib/format.ts";

test("tiền theo ngôn ngữ", () => {
  assert.equal(formatUsd(1250, "vi"), "1.250,00 USD");
  assert.equal(formatUsd(1250, "en"), "1,250.00 USD");
  assert.equal(formatVnd(2_300_000, "vi"), "2.300.000 VND");
});
test("ô nhập VND", () => {
  assert.equal(parseVnd("2.300.000 VND"), 2_300_000);
  assert.equal(parseVnd(""), 0);
  // con trỏ đứng sau chữ số thứ n
  assert.deepEqual([0, 1, 2, 7].map((n) => caretAfterFormat("2.300.000", n)), [0, 1, 3, 9]);
});
test("giờ của bước: khác ngày thì kèm ngày", () => {
  const at = new Date(2026, 11, 13, 10, 42, 5);
  assert.equal(formatStepTime(at.toISOString(), "vi", new Date(2026, 11, 13, 23)), "10:42:05");
  assert.equal(formatStepTime(at.toISOString(), "vi", new Date(2026, 11, 14, 1)), "13/12 10:42:05");
});
test("số trong ô nhập theo ngôn ngữ", () => {
  assert.deepEqual([formatNumber(2_300_000, "vi"), formatNumber(2_300_000, "en")], ["2.300.000", "2,300,000"]);
});
