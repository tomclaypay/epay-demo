import test from "node:test";
import assert from "node:assert/strict";
import { translations } from "../lib/translations.ts";

const { vi, en } = translations as Record<"vi" | "en", Record<string, string>>;

test("hai ngôn ngữ có cùng khóa", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(vi).sort());
});
test("hai ngôn ngữ dùng cùng chỗ trống", () => {
  const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(vi)) assert.deepEqual(slots(en[key]), slots(vi[key]), key);
});
