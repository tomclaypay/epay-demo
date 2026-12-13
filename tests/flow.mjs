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

const bank = { method: "vietqr", amount: 50, bankNameDest: "Vietcombank", bankAccountNumberDest: "0071000123456", bankAccountNameDest: "NGUYEN VAN A" };
const evm = "0x" + "ab".repeat(20);

test("nạp VietQR giữ số VND gốc", async () => {
  await reset();
  const { status, body } = await api("/api/deposit", { method: "vietqr", amount: 500000 });
  assert.equal(status, 200);
  assert.equal(body.amountVnd, 500000);
  assert.equal(body.amount, 21.74);
  assert.equal(body.status, "pending");
  assert.match(body.ref, /^EP/);
  assert.equal((await state()).transactions.length, 1);
});
test("rút ngân hàng trừ số dư, chỉ lưu bốn số cuối", async () => {
  await reset();
  const { body } = await api("/api/withdraw", bank);
  assert.deepEqual(body.destination, { bank: "Vietcombank", last4: "3456" });
  assert.equal(body.amountVnd, 1150000);
  const s = await state();
  assert.equal(s.available, 1200);
  assert.doesNotMatch(JSON.stringify(s.transactions), /0071000123456|NGUYEN VAN A/);
});
for (const [name, path, body, code] of [
  ["nạp số âm", "/api/deposit", { method: "vietqr", amount: -500000 }, "outOfRange"],
  ["nạp chuỗi", "/api/deposit", { method: "vietqr", amount: "500000" }, "notNumber"],
  ["nạp crypto qua route này", "/api/deposit", { method: "crypto", amount: 500000 }, "missingFields"],
  ["rút số âm", "/api/withdraw", { ...bank, amount: -50 }, "outOfRange"],
  ["rút quá số dư", "/api/withdraw", { ...bank, amount: 1300 }, "insufficient"],
  ["rút thiếu ngân hàng", "/api/withdraw", { ...bank, bankNameDest: " " }, "missingFields"],
  ["rút crypto số lẻ", "/api/withdraw", { method: "crypto", amount: 20.5, chainName: "BSC", walletAddress: evm }, "notWhole"],
  ["rút crypto sai mạng", "/api/withdraw", { method: "crypto", amount: 20, chainName: "TRON", walletAddress: evm }, "badAddress"],
]) test(`${name} bị chặn, không gọi ePay`, async () => {
  await reset();
  const r = await api(path, body);
  assert.equal(r.status, 400);
  assert.equal(r.body.code, code);
  const s = await state();
  assert.deepEqual([s.available, s.transactions.length, s.epayCalls.length], [1250, 0, 0]);
});
for (const m of ["reject", "html", "hang"]) test(`ePay ${m}: không lưu lệnh, không trừ tiền`, async () => {
  for (const [path, body] of [["/api/deposit", { method: "vietqr", amount: 500000 }], ["/api/withdraw", bank]]) {
    await reset(); await mode(m);
    const r = await api(path, body);
    assert.equal(r.status, 502);
    assert.equal(r.body.code, "gateway");
    const s = await state();
    assert.deepEqual([s.available, s.transactions.length], [1250, 0]);
  }
});

const callback = (b) => api("/api/callback", { orderId: "x", orderType: "DEPOSIT", orderStatus: "SUCCEED", secretKey: "fake-secret", ...b });

test("callback thật qua HTTP, gửi hai lần chỉ cộng một lần", async () => {
  await reset();
  const { body: o } = await api("/api/deposit", { method: "vietqr", amount: 2300000 });
  for (let i = 0; i < 2; i++) assert.equal((await callback({ orderCode: o.ref, orderAmount: 2300000 })).status, 200);
  assert.equal((await state()).available, 1350);
});
test("sai hoặc thiếu khóa bí mật: 400, không đổi gì", async () => {
  await reset();
  for (const secretKey of ["sai", undefined]) assert.equal((await callback({ orderCode: "EP9", isCrypto: true, usdAmount: 5, secretKey })).status, 400);
  assert.equal((await state()).available, 1250);
});

const rows = Array.from({ length: 23 }, (_, i) => ({ transactionId: `DEP_${i}`, method: i % 2 ? "crypto" : "vietqr", type: "deposit", amount: 10, status: "success", createdAt: "2026-12-01T00:00:00.000Z", ref: `EP${i}` }));

test("phân trang theo số dòng", async () => {
  await reset({ transactions: rows });
  const p2 = (await api("/api/transactions?limit=10&offset=10")).body;
  assert.deepEqual([p2.transactions[0].transactionId, p2.transactions.length, p2.pagination.totalPages], ["DEP_10", 10, 3]);
});
test("tham số hỏng dùng mặc định", async () => {
  await reset({ transactions: rows });
  assert.equal((await api("/api/transactions?limit=abc&offset=-5")).body.transactions.length, 20);
});
test("tìm theo mã ePay, lọc phương thức", async () => {
  await reset({ transactions: rows });
  assert.deepEqual((await api("/api/transactions?search=ep22")).body.transactions.map((t) => t.ref), ["EP22"]);
  assert.equal((await api("/api/transactions?type=deposit&method=crypto&limit=1")).body.transactions[0].transactionId, "DEP_1");
});
test("một lệnh, và lệnh không tồn tại", async () => {
  await reset({ transactions: rows });
  assert.equal((await api("/api/transactions/DEP_3")).body.ref, "EP3");
  const r = await api("/api/transactions/KHONG_CO");
  assert.deepEqual([r.status, r.body.code], [404, "notFound"]);
});
