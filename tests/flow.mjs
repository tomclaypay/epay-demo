// Test qua HTTP. Cần `npm run dev:fake` đang chạy.
import test from "node:test";
import assert from "node:assert/strict";

const call = async (url, body) => {
  const res = await fetch(url, body && {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const api = (path, body) => call("http://127.0.0.1:3100" + path, body);
const fake = async (path, body) => (await call("http://127.0.0.1:4010" + path, body)).body;
const reset = (opts = {}) => fake("/__reset", opts);
const mode = (epay) => fake("/__mode", { epay });
const state = () => fake("/__state");

test("địa chỉ ví: đúng mạng, có QR, khóa chỉ đi từ server", async () => {
  await reset();
  const r = await api("/api/wallet-address", { chainName: "TRON" });
  assert.equal(r.status, 200);
  assert.match(r.body.address, /^T/);
  assert.match(r.body.qr, /^data:image\/png;base64,/);
  assert.equal((await state()).epayCalls.at(-1).apiKey, "FAKE_KEY_MUST_NOT_LEAK");
});
test("mạng lạ bị chặn, không gọi ePay", async () => {
  await reset();
  assert.equal((await api("/api/wallet-address", { chainName: "SOLANA" })).status, 400);
  assert.equal((await state()).epayCalls.length, 0);
});
test("danh sách ngân hàng", async () => {
  await reset();
  assert.deepEqual((await api("/api/withdrawal-banks")).body.banks, ["Vietcombank", "Techcombank", "MB Bank"]);
});
test("ePay trả HTML thì báo lỗi cổng", async () => {
  await reset(); await mode("html");
  const r = await api("/api/withdrawal-banks");
  assert.equal(r.status, 502);
  assert.equal(r.body.code, "gateway");
});
