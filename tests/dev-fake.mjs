// Chạy app với ePay và Supabase giả lập cục bộ: node tests/dev-fake.mjs dev|build|start
// Biến đặt ở đây thắng .env.local nên không bao giờ chạm dịch vụ thật.
import { spawn } from "node:child_process";
import { createServer } from "node:http";

const FAKE = "http://127.0.0.1:4010";
const EVM = "0x" + "52908400098527886E0F7030069857D2E4169EE7";
const ADDRESS = { TRON: "TXk3mP9vQeLhRf7uYb2sNcWd8jGt5aZxMN", BSC: EVM, ETHEREUM: EVM };

let files, epayCalls, mode, nextCode;
const reset = ({ available = 1250, transactions = [] } = {}) => {
  files = {
    "transactions.json": { transactions },
    "account.json": { balances: [{ currency: "USD", available }] },
  };
  epayCalls = [];
  mode = "ok";
  nextCode = 1001;
};
reset();

async function epay(path, body, apiKey, json, res) {
  epayCalls.push({ path, body, apiKey });
  if (mode === "hang") return;
  if (mode === "html") {
    res.writeHead(502, { "Content-Type": "text/html" });
    return res.end("<html><body>502 Bad Gateway</body></html>");
  }
  // ePay thật trả 201 kèm nội dung lỗi khi từ chối lệnh nạp.
  if (mode === "reject") return json(201, { status: 400, response: "Deposit amount not valid." });

  if (path === "/withdrawal-banks")
    return json(200, { withdrawalBanks: ["Vietcombank", "Techcombank", "MB Bank"] });
  if (path === "/wallets") {
    if (body.chainName === "ETHEREUM") await new Promise((r) => setTimeout(r, 2000));
    return json(201, { address: ADDRESS[body.chainName] });
  }
  const code = `EP${nextCode++}`;
  if (path === "/deposits") return json(201, { code, hashId: `hash-${code}` });
  if (path === "/withdrawals" || path === "/withdrawals/crypto") return json(201, { code });
  json(404, { message: "Not found" });
}

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, FAKE);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString();
  const body = text ? JSON.parse(text) : undefined;
  const json = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  if (pathname === "/__reset") return reset(body), json(200, {});
  if (pathname === "/__mode") return (mode = body.epay), json(200, {});
  if (pathname === "/__state")
    return json(200, {
      transactions: files["transactions.json"].transactions,
      available: files["account.json"].balances[0].available,
      epayCalls,
    });
  if (pathname.startsWith("/epay/"))
    return epay(pathname.slice(5), body, req.headers["x-api-key"], json, res);
  if (pathname.startsWith("/pay/")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end("<h1>Trang thanh toán giả</h1>");
  }
  const file = pathname.match(/\/object\/epay\/(.+)$/)?.[1];
  if (file) {
    if (mode === "storage-down") return json(500, { message: "storage down" });
    if (req.method !== "GET") return (files[file] = body), json(200, { Id: "1", Key: `epay/${file}` });
    if (files[file]) return json(200, files[file]);
    return json(400, { statusCode: "404", error: "not_found", message: "Object not found" });
  }
  json(404, {});
});

server.listen(4010, "127.0.0.1", () => {
  const action = process.argv[2];
  const command = action === "build" ? ["build"] : [action, "-p", "3100"];
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", ...command], {
    stdio: "inherit",
    env: {
      ...process.env,
      SUPABASE_URL: FAKE,
      SUPABASE_SERVICE_ROLE_KEY: "fake",
      NEXT_PUBLIC_EPAY_API_URL: `${FAKE}/epay`,
      EPAY_API_KEY: "",
      NEXT_PUBLIC_EPAY_API_KEY: "FAKE_KEY_MUST_NOT_LEAK",
      NEXT_PUBLIC_CALLBACK_URL: "http://127.0.0.1:3100/api/callback",
      NEXT_PUBLIC_PAYMENT_URL: `${FAKE}/pay/`,
      SECRET_KEY: "fake-secret",
    },
  });
  next.on("exit", (code) => process.exit(code ?? 1));
});
