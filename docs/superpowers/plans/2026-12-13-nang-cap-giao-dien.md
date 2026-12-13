# Nâng cấp giao diện ePay demo: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Làm lại giao diện nạp, rút, lịch sử theo hướng "Sàn quen thuộc", và cho mỗi lệnh một trang tiến trình tự cập nhật khi ePay gửi callback.

**Architecture:** Luật về tiền (hạn mức, callback, tiến trình) là hàm thuần trong `lib/`, kiểm tra bằng `node --test`. Route API chỉ đọc, gọi hàm, ghi. Trang là client component dùng chung khung ở `app/layout.tsx`, trang lệnh hỏi lại `/api/transactions/[transactionId]` mỗi 4 giây.

**Tech Stack:** Next.js 14.2.16 App Router, React 18, Tailwind 4, shadcn, Supabase Storage, Node 26 (chạy thẳng file `.ts`).

**Spec:** [docs/superpowers/specs/2026-12-13-nang-cap-giao-dien-design.md](../specs/2026-12-13-nang-cap-giao-dien-design.md). Bản mẫu đã duyệt: [nang-cap-giao-dien-mockup.html](../specs/2026-12-13-nang-cap-giao-dien-mockup.html), là chuẩn về bố cục, màu, cỡ chữ.

## Global Constraints

- Không thêm thư viện. Không sửa `D:\orca\epay-api`. Không đụng `components/ui` trừ `button.tsx` (Task 6).
- **Không gọi ePay thật, không ghi Supabase thật khi chạy thử.** Chỉ chạy app bằng `npm run dev:fake` hoặc `npm run build:fake`.
- Tỷ giá `23000`. Nạp VietQR `230.000` đến `253.000.000` VND. Rút ngân hàng `50` đến `50.000` USD. Rút crypto `20` đến `100.000` USD, số nguyên.
- Không lưu số tài khoản đầy đủ và tên chủ tài khoản. Chỉ lưu tên ngân hàng và bốn số cuối.
- Mọi câu chữ có cả `vi` và `en` trong `lib/translations.ts`. Kế hoạch ghi câu tiếng Việt, người làm viết câu tiếng Anh. Không viết hoa toàn bộ nhãn, không nối chữ bằng dấu chấm giữa.
- `lib/orders.ts`, `format.ts`, `callback.ts`, `timeline.ts`, `translations.ts` chạy được bằng Node trần: import nhau bằng đường dẫn tương đối có đuôi `.ts`, không dùng `@/`.
- File mới và file sửa không có lỗi `npx tsc --noEmit`. `next build` bỏ qua lỗi kiểu nên không thay được bước này.
- Commit kết thúc bằng hai dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` và `Claude-Session: https://claude.ai/code/session_01Dc9hoVHzw4nfaR4bLbx3KE`.

## Review Focus

1. **Khách chuyển khoản sau khi lệnh đã quá hạn.** ePay gửi `CANCELED`, rồi nhân viên khớp tay và gửi `SUCCEED`. Người dùng chờ tiền được cộng và lệnh thành "Hoàn thành", không bị bỏ qua vì "đã kết thúc". (Task 4)
2. **Rút crypto về địa chỉ của mạng khác** (chọn BSC, dán địa chỉ Tron). Phải báo lỗi trước khi gửi, vì gửi sai mạng là mất tiền. (Task 1, 3)
3. **ePay sập, treo, hoặc trả trang HTML.** Không trừ số dư, không lưu lệnh, nút bấm lại được, dữ liệu đã nhập còn nguyên. (Task 3, 8, 9)
4. **Gõ tìm kiếm nhanh, phản hồi cũ về sau.** Danh sách phải khớp với từ khóa đang hiện. (Task 10)
5. **Sửa một chữ số ở giữa số tiền đã có dấu phân cách.** Con trỏ giữ đúng chỗ, không nhảy về cuối. (Task 1, 8)

## File Structure

| File | Việc |
|---|---|
| `lib/orders.ts` (mới) | Kiểu `Order`, tỷ giá, hạn mức, mạng crypto, kiểm tra số tiền và địa chỉ |
| `lib/format.ts` (mới) | Định dạng tiền, giờ, ô nhập VND |
| `lib/callback.ts` (mới) | Áp một callback của ePay vào danh sách lệnh và số dư |
| `lib/timeline.ts` (mới) | Từ một lệnh ra tiêu đề và các bước |
| `lib/epay-api.ts`, `lib/supabase.ts`, `lib/api-service.ts` | Gọi ePay (chỉ server), đọc/ghi Storage, client gọi `/api` |
| `app/api/wallet-address`, `app/api/withdrawal-banks`, `app/api/transactions/[transactionId]` (mới) | Ba route mới |
| `hooks/use-poll.ts`, `hooks/use-balance.ts` (mới) | Hỏi lại định kỳ, số dư |
| `components/app-shell.tsx`, `components/order-form.tsx`, `components/timeline.tsx` (mới) | Khung trang, phần chung của form, tiến trình |
| `app/transactions/[transactionId]/page.tsx` (mới) | Trang lệnh |
| `tests/` (mới) | Test thuần, `dev-fake.mjs` (giả lập ePay và Supabase), `flow.mjs` (test qua HTTP) |

---

### Task 1: Luật về tiền và định dạng

**Files:**
- Create: `lib/orders.ts`, `lib/format.ts`, `tests/orders.test.ts`, `tests/format.test.ts`
- Modify: `package.json` (script `"test": "node --test \"tests/**/*.test.ts\""`), `tsconfig.json` (`"allowImportingTsExtensions": true`)

**Interfaces, Produces:**

```ts
// lib/orders.ts
export type Method = "vietqr" | "crypto";
export type OrderType = "deposit" | "withdraw";
export type OrderStatus = "pending" | "verifying" | "success" | "cancel";
export type Chain = "TRON" | "BSC" | "ETHEREUM";
export interface Order {
  transactionId: string; method: Method; type: OrderType; status: OrderStatus;
  amount: number;        // USD
  amountVnd?: number;    // VND gốc của lệnh VietQR; lệnh cũ không có
  receivedVnd?: number;  // VND ePay báo thực nhận
  createdAt: string; updatedAt?: string;
  ref: string;           // mã ePay, lệnh cũ có thể rỗng
  hashId?: string;
  destination?: { bank: string; last4: string } | { chain: Chain; address: string };
}
export interface AccountData { balances: { available: number }[] }
export const USD_VND_RATE = 23000;
export const CHAINS: { value: Chain; label: string }[]; // TRON "Tron (TRC20)", BSC "BNB Smart Chain (BEP20)", ETHEREUM "Ethereum (ERC20)"
export type AmountError = "notNumber" | "outOfRange" | "notWhole" | "insufficient";
export function limitsFor(type: OrderType, method: Method): { min: number; max: number; unit: "VND" | "USD" };
export function checkAmount(type: OrderType, method: Method, amount: unknown, balance?: number): AmountError | null;
export function addressMatchesChain(chain: Chain, address: string): boolean;
export function round2(n: number): number;
export function vndToUsd(vnd: number): number; // làm tròn 2 số lẻ
export function usdToVnd(usd: number): number; // làm tròn số nguyên
export function isSettled(status: string): boolean; // chỉ success và cancel

// lib/format.ts  (Language lấy từ lib/translations.ts)
export function formatUsd(n: number, lang: Language): string;
export function formatVnd(n: number, lang: Language): string;
export function formatDateTime(iso: string, lang: Language): string;           // "13/12 10:42"
export function formatStepTime(iso: string, lang: Language, now?: Date): string; // cùng ngày "10:42:05", khác ngày "12/12 16:20:11"
export function parseVnd(text: string): number; // bỏ mọi ký tự không phải số, rỗng thành 0
export function caretAfterFormat(formatted: string, digitsBefore: number): number;
```

- [ ] **Step 1:** Chạy `npm ci` (nếu vướng peer dependency thì `npm ci --legacy-peer-deps`). Chạy `npx tsc --noEmit` và ghi lại danh sách file đang lỗi sẵn.
- [ ] **Step 2: Viết test**

```ts
// tests/orders.test.ts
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
```

```ts
// tests/format.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { caretAfterFormat, formatStepTime, formatUsd, formatVnd, parseVnd } from "../lib/format.ts";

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
```

- [ ] **Step 3:** `npm test`. Expected: FAIL, không tìm thấy `lib/orders.ts`.
- [ ] **Step 4:** Viết hai file theo phần Interfaces. Thứ tự kiểm tra: `notNumber`, `outOfRange`, `notWhole`, `insufficient`. `notWhole` áp cho VND và cho rút crypto. Địa chỉ Tron: `T` và 33 ký tự base58. EVM: `0x` và 40 ký tự hex. Ngày giờ ghép từ `padStart`, không dùng `toLocaleString` vì thứ tự khác nhau giữa trình duyệt.
- [ ] **Step 5:** `npm test`. Expected: PASS. `npx tsc --noEmit` không có lỗi ở file mới.
- [ ] **Step 6:** Commit kèm `docs/`: `feat: shared money rules and formatting`

### Task 2: Giả lập cục bộ, đưa khóa ePay về server

**Files:**
- Create: `tests/dev-fake.mjs`, `tests/flow.mjs`, `app/api/wallet-address/route.ts`, `app/api/withdrawal-banks/route.ts`
- Modify: `lib/epay-api.ts`, `lib/supabase.ts`, `app/api/account/route.ts`, `package.json`

**Interfaces:**
- Consumes: `CHAINS`, `Chain` từ Task 1.
- Produces:

```ts
// lib/epay-api.ts: giữ class EpayAPI, epayAPI và tên hàm hiện có
export class GatewayError extends Error {}
// createDeposit(...)          → { code: string; hashId: string }
// createWithdraw(...), createWithdrawalCrypto(...) → { code: string }
// getWalletAddress(...)       → { address: string }
// getWithdrawalBanks()        → { withdrawalBanks: string[] }

// POST /api/wallet-address { chainName } → 200 { address, qr }  (qr là data URL PNG) | 400 | 502
// GET  /api/withdrawal-banks             → 200 { banks: string[] } | 502
// Mọi route trả lỗi dạng { error: string, code: ErrorCode }
// ErrorCode = AmountError | "missingFields" | "badAddress" | "gateway" | "server" | "notFound"
```

`tests/dev-fake.mjs` nhận `dev` hoặc `build`: mở máy chủ giả ở `127.0.0.1:4010` rồi chạy `next dev -p 3100` hoặc `next build` với biến môi trường giả. Biến đặt trong `process.env` thắng `.env.local`, nên không chạm dịch vụ thật.

| Biến | Giá trị |
|---|---|
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | `http://127.0.0.1:4010` / `fake` |
| `NEXT_PUBLIC_EPAY_API_URL` | `http://127.0.0.1:4010/epay` |
| `EPAY_API_KEY` / `NEXT_PUBLIC_EPAY_API_KEY` | rỗng / `FAKE_KEY_MUST_NOT_LEAK` (thử đúng cấu hình cũ) |
| `NEXT_PUBLIC_CALLBACK_URL` / `SECRET_KEY` | `http://127.0.0.1:3100/api/callback` / `fake-secret` |
| `NEXT_PUBLIC_PAYMENT_URL` | `http://127.0.0.1:4010/pay/` |

Máy chủ giả giữ dữ liệu trong bộ nhớ:

| Đường dẫn | Trả về |
|---|---|
| `GET/POST/PUT .../object/epay/<file>` | Đọc/ghi JSON. Thiếu file: mã 400, `{ "statusCode": "404", "error": "not_found", "message": "Object not found" }` |
| `POST /epay/deposits` | 201 `{ code, hashId }`, mã tăng dần `EP1001`, `EP1002`... |
| `POST /epay/withdrawals`, `/epay/withdrawals/crypto` | 201 `{ code }` |
| `POST /epay/wallets` | 201 `{ address }`. TRON trả ngay. BSC và ETHEREUM cùng một địa chỉ EVM, **ETHEREUM chậm 2 giây** |
| `GET /epay/withdrawal-banks` | `{ "withdrawalBanks": ["Vietcombank", "Techcombank", "MB Bank"] }` |
| `GET /pay/<hash>` | Trang chữ "Trang thanh toán giả" |
| `POST /__reset { available = 1250, transactions = [] }` | Đặt lại dữ liệu, xóa nhật ký, về chế độ `ok` |
| `POST /__mode { epay }` | `ok`, `reject` (201 `{ status: 400, response: "..." }`), `html` (502 kèm HTML), `hang` (không trả lời) |
| `GET /__state` | `{ transactions, available, epayCalls: [{ path, body, apiKey }] }` |

Scripts: `"dev:fake": "node tests/dev-fake.mjs dev"`, `"build:fake": "node tests/dev-fake.mjs build"`, `"test:flow": "node --test tests/flow.mjs"`.

- [ ] **Step 1:** Viết `tests/dev-fake.mjs` theo hai bảng trên, chỉ dùng `node:http` và `node:child_process`. Chạy nền `npm run dev:fake`. Expected: `http://localhost:3100/deposit` mở được.
- [ ] **Step 2: Viết test** vào `tests/flow.mjs`, kèm bốn hàm dùng lại ở các task sau: `reset(opts)`, `mode(epay)`, `state()`, và `api(path, body?)` trả `{ status, body }` (có `body` thì POST).

```js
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
```

- [ ] **Step 3:** `npm run test:flow`. Expected: FAIL, hai route trả 404.
- [ ] **Step 4:** Trong `lib/epay-api.ts`, gom năm lần gọi `fetch` vào một hàm `request(path, body?)`: khóa là `process.env.EPAY_API_KEY || process.env.NEXT_PUBLIC_EPAY_API_KEY`, `cache: "no-store"`, `signal: AbortSignal.timeout(15000)`. Lỗi mạng, hết giờ, mã ngoài 2xx, không phải JSON, hoặc **thiếu `code`/`hashId`/`address`** đều ném `GatewayError`. Xóa `getBankWithdrawal` (không ai gọi) và `console.log`.
- [ ] **Step 5:** Viết hai route, có `export const dynamic = "force-dynamic"`. Ví dùng `customerId: "1"`, `mt5Id: "1"`. QR tạo bằng `QRCode.toDataURL(address, { width: 344, margin: 1 })` để địa chỉ và QR luôn đi cùng nhau.
- [ ] **Step 6:** `lib/supabase.ts`: thêm `cacheControl: "0"` khi upload. `app/api/account/route.ts`: thêm `force-dynamic`.
- [ ] **Step 7:** `npm run test:flow`. Expected: PASS.
- [ ] **Step 8:** Commit: `feat: move ePay calls to server routes, add local fake backend`

### Task 3: Tạo lệnh nạp và rút

**Files:**
- Modify: `app/api/deposit/route.ts`, `app/api/withdraw/route.ts`
- Test: `tests/flow.mjs`

**Interfaces:**
- Consumes: Task 1 (`checkAmount`, `addressMatchesChain`, `vndToUsd`, `usdToVnd`, `round2`, `Order`), Task 2 (`epayAPI`, `GatewayError`, dạng lỗi).
- Produces: `POST /api/deposit { method: "vietqr", amount /* VND */ }` và `POST /api/withdraw { method, amount /* USD */, bankNameDest?, bankAccountNumberDest?, bankAccountNameDest?, chainName?, walletAddress? }`, cả hai trả về `Order`. Sai dữ liệu 400, lỗi cổng 502.

- [ ] **Step 1: Viết test**

```js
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
```

- [ ] **Step 2:** `npm run test:flow`. Expected: FAIL ở các test mới.
- [ ] **Step 3:** Sửa hai route. Thứ tự: kiểm tra trường, kiểm tra số tiền, gọi ePay, **rồi mới đọc** `transactions.json` và `account.json`, sửa, ghi. Đọc sau khi gọi để không ghi đè callback vừa về. Riêng rút cần đọc số dư thêm một lần trước đó để kiểm tra. `app/api/deposit/route.ts` bỏ bản sao hàm đọc/ghi, dùng `lib/supabase.ts`. Làm tròn số USD bằng `round2` trước khi dùng. Bỏ các trường không ai đọc (`mt5ID`, `currency`, `fee`, `estimatedCompletion`, `depositAddress`) khỏi lệnh mới lưu. Cả hai có `force-dynamic`.
- [ ] **Step 4:** `npm run test:flow`. Expected: PASS (chế độ `hang` mất khoảng 30 giây).
- [ ] **Step 5:** Commit: `feat: validate orders on the server and keep original VND`

### Task 4: Callback

**Files:**
- Create: `lib/callback.ts`, `tests/callback.test.ts`
- Modify: `app/api/callback/route.ts`
- Test: `tests/flow.mjs`

**Interfaces:**
- Consumes: Task 1 (`Order`, `AccountData`, `vndToUsd`, `round2`).
- Produces:

```ts
export interface EpayCallback {
  orderId: string; orderType: string; orderCode: string; orderStatus: string;
  orderAmount?: number; usdAmount?: number; isCrypto?: boolean;
}
/** Sửa trực tiếp orders và account. changed = true thì route mới ghi file. */
export function applyCallback(orders: Order[], account: AccountData, cb: EpayCallback, now: string):
  { status: 200 | 400 | 404; changed: boolean };
```

- [ ] **Step 1: Viết test**

```ts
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
```

- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Viết `applyCallback`. Tìm lệnh theo `type` và `ref === orderCode`. `success` là điểm cuối. `cancel` chỉ nhận thêm `SUCCEED`. Lệnh nạp crypto mới có `transactionId` là `DEP_${orderCode}` (duy nhất, không phụ thuộc đồng hồ) và nằm đầu danh sách. Mọi lần cộng trừ qua `round2`.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5: Thêm vào `tests/flow.mjs`**

```js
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
```

- [ ] **Step 6:** Sửa route: giữ kiểm tra trường bắt buộc, từ chối cả khi `SECRET_KEY` chưa được cấu hình (hiện thiếu cả hai bên thì lọt qua), gọi `applyCallback`, ghi `transactions.json` trước rồi `account.json`, chỉ ghi khi `changed`. Xóa import `calculateOverrideValues`.
- [ ] **Step 7:** `npm run test:flow`. Expected: PASS. Commit: `fix: make ePay callbacks idempotent and handle every status`

### Task 5: API đọc lệnh và phía client

**Files:**
- Create: `app/api/transactions/[transactionId]/route.ts`, `hooks/use-poll.ts`, `hooks/use-balance.ts`
- Modify: `app/api/transactions/route.ts`, `lib/api-service.ts`, `hooks/use-api.ts`
- Test: `tests/flow.mjs`

**Interfaces, Produces:**

```ts
// GET /api/transactions?type&method&search&limit&offset   offset là số dòng
//   → { transactions: Order[], pagination: { total, totalPages, limit, offset }, stats: { totalDeposits, totalWithdrawals, netBalance } }
// GET /api/transactions/[transactionId] → Order | 404 { code: "notFound" }

// lib/api-service.ts
export class ApiError extends Error { code: string }   // "network" khi không tới được server
apiService.getOrder(id: string): Promise<Order>
apiService.getTransactions({ page, limit, type?, method?, search? })  // offset = (page - 1) * limit
apiService.getWalletAddress(chainName: Chain): Promise<{ address: string; qr: string }>
apiService.getWithdrawalBanks(): Promise<string[]>
apiService.createDeposit(...), createWithdraw(...): Promise<Order>
apiService.getAccount(): Promise<AccountData>

// hooks
usePoll(fn: () => Promise<void>, active: boolean, ms = 4000): { failures: number }  // số lần lỗi liên tiếp
useBalance(): number | null
export function notifyBalanceChanged(): void   // window event "balance-changed"
useTransactions(params) → { transactions: Order[]; totalPages: number; stats; loading; error: boolean; reload: () => void }
```

- [ ] **Step 1: Viết test**

```js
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
```

- [ ] **Step 2:** `npm run test:flow`. Expected: FAIL.
- [ ] **Step 3:** Sửa và viết route (`force-dynamic`, `limit` trong 1 đến 100, tìm theo `transactionId` và `ref`, lệnh cũ có thể thiếu `ref`). Bỏ `console.log`.
- [ ] **Step 4:** Sửa `lib/api-service.ts`: mọi hàm đi qua một `request<T>()` ném `ApiError` với `code` từ server. Thay kiểu `Account`, `Transaction` sai thực tế bằng `AccountData`, `Order`. Giữ nguyên phần tỷ giá và phương thức thanh toán.
- [ ] **Step 5:** Viết `usePoll`: gọi ngay khi `active`, không chồng hai lần gọi, hẹn lần sau khi lần trước xong, ngừng khi `document.hidden`, gọi ngay khi hiện lại, dọn khi unmount. `useTransactions`: bỏ qua phản hồi của lần gọi cũ (cờ trong hàm dọn của effect), xóa lỗi khi gọi lại.
- [ ] **Step 6:** `npm run test:flow` PASS, `npx tsc --noEmit` sạch ở các file này. Commit: `feat: order lookup API, row-based paging, polling hooks`

### Task 6: Nền tảng giao diện và khung trang

**Files:**
- Create: `components/app-shell.tsx`, `tests/translations.test.ts`
- Modify: `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `components/ui/button.tsx`, `contexts/language-context.tsx`, `lib/translations.ts`, `app/deposit/page.tsx`, `app/withdraw/page.tsx`, `app/transactions/page.tsx`
- Delete: `components/header.tsx`, `components/sidebar.tsx`

**Interfaces:**
- Consumes: `useBalance` (Task 5), `formatUsd` (Task 1).
- Produces: `t(key, values?: Record<string, string>)` thay `{tên}` trong câu. Class Tailwind mới: `bg-primary-hover`, `text-waiting bg-waiting-bg`, `text-done bg-done-bg`, `text-cancel bg-cancel-bg`. `AppShell({ children })` bọc mọi trang, đã có `<main>` với lề, nên trang chỉ trả nội dung.

- [ ] **Step 1: Viết test** `tests/translations.test.ts`: `Object.keys(vi)` bằng `Object.keys(en)` sau khi sắp xếp, và với mỗi khóa, tập `{...}` trong hai câu bằng nhau. Chạy `npm test`.
- [ ] **Step 2:** `app/globals.css`, khối `:root`:

| Biến | Giá trị | Biến | Giá trị |
|---|---|---|---|
| `--background`, `--card`, `--popover` | `#ffffff` | `--foreground` và các `*-foreground` không ghi riêng | `#1d2b31` |
| `--primary`, `--ring` | `#007489` | `--primary-hover` | `#005f71` |
| `--secondary`, `--muted` | `#f3f7f8` | `--muted-foreground` | `#4d626b` |
| `--accent` | `#e3f2f5` | `--border` | `#dfe7ea` |
| `--input` | `#a9bcc3` | `--destructive`, `--cancel` | `#a32c24` |
| `--waiting` / `--waiting-bg` | `#6f4900` / `#fff3d9` | `--done` / `--done-bg` | `#0b5c45` / `#e0f1ec` |
| `--cancel-bg` | `#fbe9e7` | `--primary-foreground`, `--destructive-foreground` | `#ffffff` |

  Khai báo màu mới trong `@theme inline`, cùng `--font-sans: var(--font-be-vietnam), ui-sans-serif, system-ui, sans-serif`. `body` thêm `tabular-nums`.
- [ ] **Step 3:** `app/layout.tsx`: `Be_Vietnam_Pro` với `subsets: ["latin", "vietnamese"]`, `weight: ["400", "500", "600"]`, `variable: "--font-be-vietnam"`. Gỡ Playfair và Source Sans. `title` "ePay demo", `description` "Thử quy trình nạp và rút tiền qua cổng ePay", bỏ `generator`. Bọc `children` bằng `AppShell`. `app/page.tsx` còn một dòng `redirect("/deposit")`.
- [ ] **Step 4:** `components/app-shell.tsx` theo bản mẫu: đầu trang (tên, số dư, nút VI/EN), menu trái 216px, từ dưới 768px là thanh cạnh dưới cố định có chừa `env(safe-area-inset-bottom)`. Mục đang chọn có `aria-current="page"`, `/transactions/*` thuộc Lịch sử. Số dư chưa tải được thì hiện "…", không hiện 0. Mỗi mục cao tối thiểu 44px.
- [ ] **Step 5:** `button.tsx`: variant `default` đổi `hover:bg-primary/90` thành `hover:bg-primary-hover`. `language-context.tsx`: `t` nhận `values`, và đặt `document.documentElement.lang` theo ngôn ngữ.
- [ ] **Step 6:** Gỡ `Header`, `Sidebar` và khung bọc khỏi ba trang cũ để không lồng hai khung. Xóa hai component đó. Khóa dịch mới: `navHistory` "Lịch sử", `balanceLabel` "Số dư", `switchLanguage` "Đổi sang tiếng Anh".
- [ ] **Step 7:** Mở `/`, `/deposit`, `/withdraw`, `/transactions` ở 1440px và 375px. Expected: `/` sang thẳng `/deposit`, font Be Vietnam Pro có dấu đúng, không cuộn ngang (`document.documentElement.scrollWidth <= innerWidth`), không lỗi console.
- [ ] **Step 8:** Commit: `feat: new app shell, colors and Vietnamese font`

### Task 7: Tiến trình và trang lệnh

**Files:**
- Create: `lib/timeline.ts`, `tests/timeline.test.ts`, `components/timeline.tsx`, `app/transactions/[transactionId]/page.tsx`
- Modify: `lib/translations.ts`

**Interfaces:**
- Consumes: `Order`, `isSettled`, `usePoll`, `apiService.getOrder`, `notifyBalanceChanged`, `formatStepTime`, `t(key, values)`.
- Produces:

```ts
// lib/timeline.ts
export interface Step {
  label: TranslationKey; state: "done" | "now" | "todo" | "failed";
  time?: string; note?: TranslationKey; usd?: number; vnd?: number; ref?: string;
}
export function buildTimeline(order: Order): Step[];
export function orderTitle(order: Order): TranslationKey;
// components/timeline.tsx
export function Timeline({ steps }: { steps: Step[] }): JSX.Element; // thẻ <ol>, tự định dạng usd, vnd, ref, time
```

| Khóa | Tiếng Việt |
|---|---|
| `stepCreated` / `stepWithdrawCreated` | Đã tạo lệnh / Đã tạo lệnh, trừ {usd} từ số dư |
| `stepWaitTransfer` / `stepTransferred` | Chờ khách chuyển khoản / Khách đã chuyển khoản |
| `stepReceivedDiff` | Đã nhận {vnd}, khác số tiền của lệnh |
| `stepReviewing` | ePay đang đối soát |
| `stepCoinSent` | Khách đã gửi coin |
| `stepEpaySending` / `stepEpaySent` | ePay chuyển tiền cho khách / ePay đã chuyển tiền cho khách |
| `stepCallback` / `stepCallbackReceived` / `stepCanceled` | ePay gửi callback / ePay đã gửi callback / ePay gửi callback: đã hủy |
| `stepCredit` / `stepCredited` | Cộng vào số dư / Đã cộng {usd} vào số dư |
| `stepRefunded` / `stepDone` | Đã hoàn {usd} vào số dư / Hoàn tất |
| `noteAutoUpdate` / `noteExpired` / `noteRef` | Trang này tự cập nhật / Quá hạn mà chưa nhận được tiền. Số dư không đổi. / Mã ePay: {ref} |
| `titleWaitTransfer` / `titleReviewing` | Chờ bạn chuyển khoản / ePay đang đối soát |
| `titleDepositDone` / `titleDepositCanceled` | Nạp tiền thành công / Lệnh nạp đã bị hủy |
| `titleWithdrawWaiting` / `titleWithdrawDone` / `titleWithdrawCanceled` | Chờ ePay chuyển tiền / Rút tiền thành công / Lệnh rút đã bị hủy |
| `reopenPayment` / `newDeposit` / `newWithdraw` | Mở lại trang thanh toán / Tạo lệnh nạp khác / Tạo lệnh rút khác |
| `toBank` / `toWallet` / `youReceive` | Về {bank}, •••{last4} / Về ví {chain}: {address} / {method}, nhận {usd} |
| `staleStatus` / `backToHistory` | Chưa cập nhật được trạng thái, đang thử lại / Về lịch sử |
| `orderNotFound` / `orderLoadFailed` / `retry` | Không tìm thấy lệnh này / Không tải được lệnh. Kiểm tra mạng rồi thử lại. / Thử lại |

- [ ] **Step 1: Viết test**

```ts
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
```

- [ ] **Step 2:** `npm test` FAIL. Viết `lib/timeline.ts`, thêm khóa dịch ở bảng trên, `npm test` PASS.
- [ ] **Step 3:** Viết `components/timeline.tsx` theo phần `ol/li` của bản mẫu. Chấm tròn có `transition-colors motion-reduce:transition-none`, là chuyển động duy nhất. Trạng thái của bước có chữ cho trình đọc màn hình, không chỉ dựa vào màu.
- [ ] **Step 4:** Viết trang lệnh:
  - `usePoll(load, !order || !isSettled(order.status))`. 404 thì dừng và hiện `orderNotFound` kèm link về Lịch sử. Lần tải đầu lỗi thì hiện `orderLoadFailed` và nút Thử lại. `failures >= 3` khi đã có dữ liệu thì hiện `staleStatus`, giữ nguyên nội dung.
  - Lệnh vừa chuyển sang kết thúc thì gọi `notifyBalanceChanged()`.
  - Khối số tiền: lệnh VietQR hiện `receivedVnd ?? amountVnd` (không có thì hiện USD), dòng phụ là `youReceive` với lệnh nạp, `toBank`/`toWallet` với lệnh rút có `destination`.
  - Nút: VietQR nạp `pending` có `hashId` là link tab mới tới `NEXT_PUBLIC_PAYMENT_URL + hashId`. Đã kết thúc là `newDeposit` hoặc `newWithdraw`. Còn lại không có nút.
  - Tiêu đề lặp lại trong một `<p role="status" className="sr-only">` để đổi trạng thái được đọc lên.
- [ ] **Step 5:** Thử trên trình duyệt với `dev:fake`: tạo lệnh nạp bằng `curl` vào `/api/deposit`, mở trang lệnh, gửi callback `VERIFYING` (2.000.000) rồi `SUCCEED`. Expected: trang tự đổi trong khoảng 4 giây sau mỗi callback, số dư trên đầu trang đổi, sau đó không còn yêu cầu mạng định kỳ. Tắt `dev:fake` khi lệnh đang chờ: sau ba lần lỗi hiện `staleStatus`, nội dung còn nguyên.
- [ ] **Step 6:** Commit: `feat: order page with live progress`

### Task 8: Trang nạp tiền

**Files:**
- Create: `components/order-form.tsx`
- Modify: `app/deposit/page.tsx` (viết lại), `lib/translations.ts`, `lib/api-service.ts`

**Interfaces:**
- Consumes: `apiService`, `usePoll`, `Timeline`, `checkAmount`, `limitsFor`, `parseVnd`, `caretAfterFormat`, `CHAINS`.
- Produces (Task 9 dùng lại):

```ts
export function MethodPicker(p: { value: Method; onChange: (m: Method) => void; vietqrNote: string; cryptoNote: string }): JSX.Element; // hai radio gốc trong fieldset
export function Field(p: { id: string; label: string; hint?: React.ReactNode; error?: string; children: React.ReactNode }): JSX.Element; // lỗi có id `${id}-error`
export const controlClass: string; // viền, cỡ chữ, focus cho input và select gốc
// lib/api-service.ts
export function errorKey(code: string): TranslationKey; // mã lạ → errServer
```

| Khóa | Tiếng Việt |
|---|---|
| `depositVietqrTime` / `depositCryptoTime` | Tức thời đến 15 phút / 5 đến 30 phút |
| `receiveUsd` / `rateFree` | Nhận {usd} / Tỷ giá {rate}, miễn phí |
| `createDeposit` / `creating` | Tạo lệnh nạp / Đang tạo lệnh |
| `errOutOfRange` | Số tiền phải từ {min} đến {max} {unit} |
| `errNotNumber` / `errNotWhole` / `errInsufficient` | Nhập số tiền hợp lệ / Chỉ nhập số nguyên, không có phần lẻ / Số dư không đủ |
| `errMissingFields` / `errBadAddress` | Điền đủ các ô còn trống / Địa chỉ không đúng với mạng đã chọn |
| `errGateway` / `errNetwork` / `errServer` | ePay chưa nhận lệnh. Thử lại sau ít phút. / Không kết nối được. Kiểm tra mạng rồi thử lại. / Có lỗi ở máy chủ. Thử lại sau ít phút. |
| `copyAddress` / `addressCopied` / `downloadQr` | Sao chép địa chỉ / Đã sao chép địa chỉ / Tải ảnh QR |
| `networkWarning` | Chỉ gửi qua mạng {chain}. Gửi sai mạng sẽ mất tiền. |
| `stepAddressReady` / `stepWaitCoin` | Đã cấp địa chỉ ví / Chờ khách gửi coin |
| `addressLoading` / `addressFailed` | Đang lấy địa chỉ ví / Không lấy được địa chỉ ví |

- [ ] **Step 1:** Viết `components/order-form.tsx` và `errorKey`. Ô nhập cao tối thiểu 44px, chữ từ 16px trên điện thoại để iOS không tự phóng to.
- [ ] **Step 2:** Viết nhánh VietQR: ô `type="text" inputMode="numeric"`, trống lúc đầu, tự thêm dấu phân cách, đặt lại con trỏ bằng `caretAfterFormat` trong `useLayoutEffect`. Ngoài hạn mức thì báo ngay dưới ô và khóa nút, ô trống chỉ khóa nút. Tạo xong thì `window.open(url, "_blank", "noreferrer")` rồi `router.push("/transactions/" + order.transactionId)`. Lỗi hiện ngay trên nút, số đã nhập giữ nguyên.
- [ ] **Step 3:** Viết nhánh crypto: vào nhánh hoặc đổi mạng thì **đặt địa chỉ về rỗng trước**, rồi gọi `getWalletAddress`. Hàm dọn của effect đánh dấu lần gọi cũ để bỏ phản hồi muộn. Lỗi thì hiện `addressFailed` và nút Thử lại. Địa chỉ, QR, cảnh báo, `Timeline` chỉ hiện khi địa chỉ thuộc mạng đang chọn.
- [ ] **Step 4:** Chờ tiền về: `usePoll` gọi `getTransactions({ page: 1, limit: 1, type: "deposit", method: "crypto" })` khi đang ở nhánh crypto. Lần thành công đầu tiên chỉ ghi nhớ mã mới nhất (hoặc `null`). Lần sau khác mã đã nhớ thì gọi `notifyBalanceChanged()` và chuyển tới lệnh đó.
- [ ] **Step 5:** Thử trên trình duyệt. Expected:
  - Gõ `100000`: báo `Số tiền phải từ 230.000 đến 253.000.000 VND`, số còn nguyên. Gõ `2300000`: hiện `2.300.000` và `Nhận 100,00 USD`.
  - Đặt con trỏ sau số `3` trong `2.300.000`, gõ `5`: ô thành `23.500.000`, con trỏ đứng ngay sau số `5`.
  - Chế độ `html`: bấm tạo lệnh báo `errGateway`, nút bấm lại được, số còn nguyên.
  - Chọn Ethereum rồi đổi ngay sang Tron: địa chỉ cũ biến mất tức thì, sau 3 giây vẫn là địa chỉ `T...`.
  - Đang có sẵn lệnh crypto cũ: trang không tự chuyển. Gửi callback nạp crypto: tự chuyển trong khoảng 4 giây.
- [ ] **Step 6:** Commit: `feat: rebuild deposit page`

### Task 9: Trang rút tiền

**Files:**
- Modify: `app/withdraw/page.tsx` (viết lại), `lib/translations.ts`, `lib/epay-api.ts`

**Interfaces:** Consumes `MethodPicker`, `Field`, `controlClass`, `errorKey` (Task 8), `useBalance`, `notifyBalanceChanged`, `checkAmount`, `addressMatchesChain`, `usdToVnd`.

Khóa mới: `withdrawVietqrTime` "1 đến 3 ngày làm việc", `withdrawCryptoTime` "10 đến 60 phút", `customerReceives` "Khách nhận {vnd}", `withdrawRange` "Từ {min} đến {max} USD, miễn phí", `createWithdraw` "Tạo lệnh rút", `banksFailed` "Không tải được danh sách ngân hàng".

- [ ] **Step 1:** Viết trang: ô USD `type="number"`, `step="0.01"` cho ngân hàng và `step="1"` cho crypto. Lỗi số tiền hiện ngay, gồm cả `errInsufficient` khi đã biết số dư. Ngân hàng: `<select>` gốc lấy từ `getWithdrawalBanks()`, số tài khoản, tên chủ tài khoản. Tải danh sách lỗi thì hiện `banksFailed` và nút Thử lại. Crypto: `<select>` mạng và ô địa chỉ, dùng `addressMatchesChain` để báo `errBadAddress` khi rời ô. Tạo xong thì `notifyBalanceChanged()` và chuyển tới trang lệnh.
- [ ] **Step 2:** Thêm `import "server-only"` vào đầu `lib/epay-api.ts`. Từ đây client component nào import file này thì build hỏng.
- [ ] **Step 3:** Thử trên trình duyệt. Expected: `50` hiện `Khách nhận 1.150.000 VND`. `1300` báo số dư không đủ. Crypto `20.5` báo số nguyên. Dán địa chỉ Tron khi chọn BSC báo sai mạng. Tạo lệnh xong số dư trên đầu trang giảm, trang lệnh ghi `Về Vietcombank, •••3456`. Gửi `FAILED`: trang thành "Lệnh rút đã bị hủy", số dư trở lại như cũ. Chế độ `html`: báo lỗi, mọi ô còn nguyên.
- [ ] **Step 4:** Commit: `feat: rebuild withdraw page, lock ePay client to the server`

### Task 10: Lịch sử

**Files:** Modify `app/transactions/page.tsx` (viết lại), `lib/translations.ts`

**Interfaces:** Consumes `useTransactions` (Task 5), `formatUsd`, `formatDateTime`.

Khóa mới: `sumDeposits` "Đã nạp", `sumWithdrawals` "Đã rút", `searchByCode` "Tìm theo mã lệnh hoặc mã ePay", `filterAll` / `filterDeposit` / `filterWithdraw` "Tất cả / Nạp / Rút", `colOrder` / `colCode` / `colTime` / `colStatus` "Giao dịch / Mã ePay / Thời gian / Trạng thái", `statusPending` / `statusVerifying` / `statusDone` / `statusCanceled` "Đang xử lý / Đang đối soát / Hoàn thành / Đã hủy", `pageOf` "Trang {page} / {total}", `emptyHistory` "Chưa có giao dịch nào", `emptySearch` "Không có lệnh nào khớp", `historyFailed` "Không tải được lịch sử". Dùng lại `difference`, `previous`, `next`, `retry`, `newDeposit`.

- [ ] **Step 1:** Viết trang theo bản mẫu. Mỗi hàng là một `<Link>` tới `/transactions/<id>`. Lệnh không có `ref` thì cột mã hiện `transactionId`. Số tiền có `+` hoặc `−`, cùng màu chữ. Trạng thái lạ hiện như `statusPending`. Đổi bộ lọc hoặc từ khóa thì về trang 1. Đang tải trang khác thì giữ danh sách cũ và làm mờ, không nháy trắng. Có đủ bốn trạng thái: đang tải, trống (kèm link `/deposit`), không khớp, lỗi (kèm Thử lại).
- [ ] **Step 2:** Thử trên trình duyệt với 23 lệnh (`POST /__reset`), trong đó có một lệnh cũ thiếu `ref` và `updatedAt`. Expected: trang 2 bắt đầu từ lệnh thứ 11, "Trang 2 / 3". Gõ nhanh `EP22`: kết quả chỉ có `EP22`. Trong DevTools làm chậm yêu cầu `search=E` rồi gõ tiếp: danh sách không quay lại kết quả cũ.
- [ ] **Step 3:** Commit: `feat: rebuild history page`

### Task 11: Dọn dẹp và kiểm tra cuối

**Files:**
- Delete: `components/transaction-card.tsx`, `components/transaction-success.tsx`, `components/transaction-success-modal.tsx`, `styles/globals.css`, `public/images/exness-logo.png`, `app/api/qr/route.ts` (Task 2 đã thay thế)
- Modify: `lib/translations.ts` (xóa khóa không còn dùng)

- [ ] **Step 1:** Với từng file, `git grep` tên file để chắc không còn nơi dùng rồi mới xóa. Với từng khóa dịch, tìm trong `app components contexts hooks lib`. Khóa không xuất hiện thì xóa ở cả hai ngôn ngữ.
- [ ] **Step 2:** `npm test`, `npm run test:flow`, `npx tsc --noEmit`. Expected: hai bộ test PASS. `tsc` không có lỗi ở file mới hoặc file sửa.
- [ ] **Step 3:** Tắt `dev:fake`, chạy `npm run build:fake`, rồi `grep -rE "FAKE_KEY_MUST_NOT_LEAK|X-API-KEY" .next/static`. Expected: build xong, `grep` không ra dòng nào.
- [ ] **Step 4:** Chụp mọi màn (nạp VietQR, nạp crypto, rút ngân hàng, rút crypto, lịch sử có và không có lệnh, trang lệnh ở bốn trạng thái, không tìm thấy) ở 1440px và 375px, cả VI và EN. So với bản mẫu. Expected: không cuộn ngang, không chữ bị cắt, không lỗi console. Đi hết trang nạp và rút chỉ bằng bàn phím, viền focus luôn thấy.
- [ ] **Step 5:** Cập nhật spec nếu có chỗ làm khác. Commit: `chore: remove unused components and the Exness screenshot`
- [ ] **Step 6:** Báo chủ dự án ba việc ngoài code: đổi khóa ePay và đặt `EPAY_API_KEY`, tạo một lệnh thử sau khi triển khai để xác nhận cache Supabase, và chưa mở bản có trang rút ra ngoài khi chưa rõ máy chủ ePay là thật hay thử.
