import test from "node:test";
import assert from "node:assert/strict";
import { apiService, errorKey } from "../lib/api-service.ts";

const answer = (status: number, body: string) => {
  const urls: string[] = [];
  globalThis.fetch = (async (url: string) => (urls.push(url), new Response(body, { status }))) as typeof fetch;
  return urls;
};

test("trang 2 bắt đầu từ dòng thứ 11", async () => {
  const urls = answer(200, "{}");
  await apiService.getTransactions({ page: 2, limit: 10, type: "deposit", method: "crypto", search: "EP 1" });
  const q = new URL(urls[0], "http://x").searchParams;
  assert.deepEqual([q.get("offset"), q.get("limit"), q.get("type"), q.get("method"), q.get("search")], ["10", "10", "deposit", "crypto", "EP 1"]);
});
test("lỗi giữ nguyên mã của server", async () => {
  answer(400, JSON.stringify({ error: "Insufficient balance", code: "insufficient" }));
  await assert.rejects(apiService.getOrder("DEP_1"), { name: "ApiError", code: "insufficient" });
});
test("phản hồi không phải JSON là lỗi máy chủ", async () => {
  answer(502, "<html>");
  await assert.rejects(apiService.getOrder("DEP_1"), { code: "server" });
});
test("mất mạng có mã riêng", async () => {
  globalThis.fetch = async () => { throw new TypeError("Failed to fetch"); };
  await assert.rejects(apiService.getOrder("DEP_1"), { code: "network" });
});
test("mã lỗi ra câu dịch, mã lạ là lỗi máy chủ", () => {
  assert.deepEqual(["insufficient", "gateway", "network", "xyz"].map(errorKey), ["errInsufficient", "errGateway", "errNetwork", "errServer"]);
});
