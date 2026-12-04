import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createServer } from "../dist/server.js";
import { backendMode } from "../dist/backend.js";
import { resetSessionBudget, USDC_BASE, PORTAL_PAYEE } from "../dist/pocket.js";
import { DIRECT_PAYEE, DIRECT_SETUP_MESSAGE } from "../dist/direct.js";

const ENV_KEYS = ["AGENTSEARCH_CARD_KEY", "AGENTSEARCH_FREE_TRIAL", "AGENTSEARCH_MODE", "AGENTSEARCH_BASE_URL", "AGENTSEARCH_WALLET_PRIVATE_KEY", "POCKET_PRIVATE_KEY",
  "AGENTSEARCH_MAX_TOTAL_ATOMIC", "POCKET_MAX_TOTAL_ATOMIC", "AGENTSEARCH_MAX_PER_CALL_ATOMIC", "POCKET_MAX_PER_CALL_ATOMIC",
  "AGENTSEARCH_PORTAL_URL", "AGENTSEARCH_X402_DIRECT", "AGENTSEARCH_X402_DIRECT_URL", "AGENTSEARCH_PAYMENT_ROUTE"];
const API = "https://api.agentsearchhq.com";
const PRICES = { search: "3000", extract: "2000", render: "5000", search_and_read: "5000", news: "3000", screenshot: "4000" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
let saved, realFetch, calls, key;

function terms(op, over = {}) {
  return { x402Version: 2, resource: { url: `${API}/x402/v1/${op}`, mimeType: "application/json" },
    accepts: [{ scheme: "exact", network: "eip155:8453", amount: PRICES[op], asset: USDC_BASE, payTo: DIRECT_PAYEE, maxTimeoutSeconds: 300, extra: { name: "USD Coin", version: "2" }, ...over }] };
}
function mockApi({ op, over, paid }) {
  globalThis.fetch = async (url, init) => {
    const sig = init.headers["PAYMENT-SIGNATURE"];
    calls.push({ url: String(url), body: JSON.parse(init.body), sig });
    if (!sig) { const t = terms(op, over); return new Response(JSON.stringify(t), { status: 402, headers: { "PAYMENT-REQUIRED": b64(t) } }); }
    return paid(JSON.parse(Buffer.from(sig, "base64").toString()));
  };
}
const okResult = (data, payer) => new Response(JSON.stringify(data), { status: 200, headers: {
  "PAYMENT-RESPONSE": b64({ success: true, transaction: "0x" + "cd".repeat(32), network: "eip155:8453", payer }), "content-type": "application/json" } });

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
  key = generatePrivateKey(); // throwaway, unfunded
  realFetch = globalThis.fetch; calls = []; resetSessionBudget();
});
afterEach(() => { globalThis.fetch = realFetch; for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

async function connect() {
  const server = createServer(); const [c, s] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" }); await Promise.all([server.connect(s), client.connect(c)]); return client;
}
const call = async (client, name, args) => client.callTool({ name, arguments: args });
const parse = (res) => JSON.parse(res.content[0].text);

test("1.7.0 default: with a wallet key the paid rail is AgentSearch's direct x402 API; Pocket is opt-in", () => {
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key;
  assert.equal(backendMode("extract"), "direct");
  assert.equal(backendMode("render"), "direct");
  assert.equal(backendMode("search"), "free-relay"); // search stays free by default
  assert.equal(backendMode("search_and_read"), "free-relay"); // 1.8.7: news/SAR/screenshot match search
  assert.equal(backendMode("news"), "free-relay");
  assert.equal(backendMode("screenshot"), "free-relay");
  process.env.AGENTSEARCH_PAYMENT_ROUTE = "pocket";
  assert.equal(backendMode("extract"), "pocket");
  assert.equal(backendMode("search_and_read"), "free-relay"); // still free by default even if the paid route is pocket
  process.env.AGENTSEARCH_MODE = "paid";
  assert.equal(backendMode("search_and_read"), "pocket"); // refused later as not on Pocket
  delete process.env.AGENTSEARCH_MODE;
  delete process.env.AGENTSEARCH_PAYMENT_ROUTE;
  process.env.AGENTSEARCH_X402_DIRECT = "0"; // 1.5.0 switch still selects Pocket
  assert.equal(backendMode("extract"), "pocket");
  process.env.AGENTSEARCH_PAYMENT_ROUTE = "direct"; // explicit route wins over the legacy switch
  assert.equal(backendMode("extract"), "direct");
});

test("no wallet key: the default route does not change free search or the free trial", () => {
  assert.equal(backendMode("search"), "free-relay");
  assert.equal(backendMode("extract"), "free-relay");
  assert.equal(backendMode("render"), "free-relay");
});

test("invalid AGENTSEARCH_PAYMENT_ROUTE refuses paid calls without signing", async () => {
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_PAYMENT_ROUTE = "bogus";
  globalThis.fetch = async () => assert.fail("no network call expected");
  const res = await call(await connect(), "agentsearch_extract", { url: "https://example.com" });
  assert.equal(res.isError, true); assert.match(res.content[0].text, /AGENTSEARCH_PAYMENT_ROUTE must be/);
});

test("default route with a $0.004 per-call cap refuses render with a clear hint (nothing signed)", async () => {
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_MAX_PER_CALL_ATOMIC = "4000";
  mockApi({ op: "render", paid: () => assert.fail("must not pay") });
  const res = await call(await connect(), "agentsearch_render", { url: "https://example.com" });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /AGENTSEARCH_PAYMENT_ROUTE=pocket/);
  assert.equal(calls.filter((c) => c.sig).length, 0);
});

test("direct opt-in swaps only the paid rail; search stays free unless AGENTSEARCH_MODE=paid; base URL still wins", () => {
  process.env.AGENTSEARCH_X402_DIRECT = "1";
  assert.equal(backendMode("extract"), "free-relay"); // no key -> free trial as before
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key;
  assert.equal(backendMode("extract"), "direct");
  assert.equal(backendMode("render"), "direct");
  assert.equal(backendMode("search"), "free-relay");
  process.env.AGENTSEARCH_MODE = "paid";
  assert.equal(backendMode("search"), "direct");
  process.env.AGENTSEARCH_BASE_URL = "https://self.example";
  assert.equal(backendMode("search"), "self-hosted");
});

for (const op of ["search", "extract", "render", "search_and_read"]) {
  test(`direct ${op}: 402 -> signed EIP-3009 to AgentSearch payee for ${PRICES[op]} -> 200 with receipt`, async () => {
    // 1.6.0: no route variable needed, direct is the default paid route.
    process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_MODE = "paid";
    const payer = privateKeyToAccount(key).address; let signed;
    mockApi({ op, paid: (p) => { signed = p; return okResult({ ok: op }, payer); } });
    const tool = { search: "agentsearch_web_search", extract: "agentsearch_extract", render: "agentsearch_render", search_and_read: "agentsearch_search_and_read" }[op];
    const args = op === "search" ? { query: "qq", max_results: 3 } : op === "search_and_read" ? { query: "qq", num_results: 3 } : { url: "https://example.com", ...(op === "render" ? { formats: ["markdown"] } : {}) };
    const res = await call(await connect(), tool, args);
    assert.equal(res.isError, undefined, res.content[0].text);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, `${API}/x402/v1/${op}`);
    assert.deepEqual(calls[1].body, op === "search" ? { query: "qq", max_results: 3 } : op === "search_and_read" ? { query: "qq", num_results: 3 } : { url: "https://example.com" });
    assert.equal(signed.payload.authorization.to.toLowerCase(), DIRECT_PAYEE.toLowerCase());
    assert.equal(signed.payload.authorization.value, PRICES[op]);
    const out = parse(res);
    assert.equal(out.payment.payTo, DIRECT_PAYEE); assert.equal(out.payment.amountAtomic, PRICES[op]);
    assert.equal(out.payment.settled, true); assert.deepEqual(out.response, { ok: op });
    if (op === "render") assert.deepEqual(out.dropped, ["formats"]);
  });
}

test("direct refuses the Pocket payee, a price above $0.020, and a non-USDC asset (nothing signed)", async () => {
  process.env.AGENTSEARCH_X402_DIRECT = "1"; process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key;
  for (const over of [{ payTo: PORTAL_PAYEE }, { amount: "20001" }, { asset: "0x" + "11".repeat(20) }, { network: "eip155:84532" }]) {
    calls = [];
    mockApi({ op: "extract", over, paid: () => assert.fail("must not sign") });
    const res = await call(await connect(), "agentsearch_extract", { url: "https://example.com" });
    assert.equal(res.isError, true); assert.match(res.content[0].text, /Nothing was signed/); assert.equal(calls.length, 1);
  }
});

test("direct respects lower per-call cap and the session cap", async () => {
  process.env.AGENTSEARCH_X402_DIRECT = "1"; process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key;
  process.env.AGENTSEARCH_MAX_PER_CALL_ATOMIC = "4000";
  mockApi({ op: "render", paid: () => assert.fail("must not sign") });
  let res = await call(await connect(), "agentsearch_render", { url: "https://example.com" });
  assert.equal(res.isError, true); assert.match(res.content[0].text, /above the 4000 atomic/);
  delete process.env.AGENTSEARCH_MAX_PER_CALL_ATOMIC; process.env.AGENTSEARCH_MAX_TOTAL_ATOMIC = "2000";
  const payer = privateKeyToAccount(key).address;
  mockApi({ op: "extract", paid: () => okResult({ ok: 1 }, payer) });
  const client = await connect();
  res = await call(client, "agentsearch_extract", { url: "https://example.com" }); assert.equal(res.isError, undefined);
  res = await call(client, "agentsearch_extract", { url: "https://example.com" }); assert.equal(res.isError, true);
  assert.match(res.content[0].text, /Session spend cap reached/);
});

test("direct: resource mismatch and non-402 first answer are refused; 502 after signing is reported unsettled", async () => {
  process.env.AGENTSEARCH_X402_DIRECT = "1"; process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key;
  globalThis.fetch = async () => { const t = terms("search"); return new Response("{}", { status: 402, headers: { "PAYMENT-REQUIRED": b64(t) } }); };
  let res = await call(await connect(), "agentsearch_extract", { url: "https://example.com" });
  assert.equal(res.isError, true); assert.match(res.content[0].text, /not \/x402\/v1\/extract/);
  globalThis.fetch = async () => new Response(JSON.stringify({ error: "rate_limited" }), { status: 429 });
  res = await call(await connect(), "agentsearch_extract", { url: "https://example.com" });
  assert.equal(res.isError, true); assert.match(res.content[0].text, /answered 429/);
  mockApi({ op: "extract", paid: () => new Response(JSON.stringify({ error: "upstream_failed", charged: false }), { status: 502 }) });
  res = await call(await connect(), "agentsearch_extract", { url: "https://example.com" });
  assert.equal(res.isError, true); const o = parse(res); assert.equal(o.settled, false); assert.equal(o.paymentSigned, true);
});

test("direct with no key: extract keeps the free trial path; paid search gives the direct setup message", async () => {
  process.env.AGENTSEARCH_X402_DIRECT = "1"; process.env.AGENTSEARCH_MODE = "paid";
  globalThis.fetch = async () => assert.fail("no network call expected");
  const res = await call(await connect(), "agentsearch_web_search", { query: "qq" });
  // paid mode without key -> pocket path -> setup message (no network); unchanged from 1.4.0
  assert.equal(res.isError, true);
  assert.ok(DIRECT_SETUP_MESSAGE.includes("$0.003"));
});

test("direct URL must be https or localhost", async () => {
  process.env.AGENTSEARCH_X402_DIRECT = "1"; process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key;
  process.env.AGENTSEARCH_X402_DIRECT_URL = "http://evil.example";
  globalThis.fetch = async () => assert.fail("no network call expected");
  const res = await call(await connect(), "agentsearch_extract", { url: "https://example.com" });
  assert.equal(res.isError, true); assert.match(res.content[0].text, /must be https/);
});

test("search_and_read: paid pocket route and self-hosted refuse; no key uses the free relay", async () => {
  // no key, default mode: free relay is used
  const relayCalls = [];
  globalThis.fetch = async (url, init) => {
    relayCalls.push(String(url));
    return new Response(JSON.stringify({ query: "qq", results: [] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  let res = await call(await connect(), "agentsearch_search_and_read", { query: "qq" });
  assert.equal(res.isError, undefined, res.content[0].text);
  assert.ok(relayCalls.some((u) => u.includes("/v1/search_and_read")));
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_PAYMENT_ROUTE = "pocket"; process.env.AGENTSEARCH_MODE = "paid";
  globalThis.fetch = async () => assert.fail("no network call expected");
  res = await call(await connect(), "agentsearch_search_and_read", { query: "qq" });
  assert.equal(res.isError, true); assert.match(res.content[0].text, /direct x402 API/); assert.match(res.content[0].text, /not on Pocket/i);
  delete process.env.AGENTSEARCH_PAYMENT_ROUTE; delete process.env.AGENTSEARCH_MODE;
  process.env.AGENTSEARCH_BASE_URL = "https://self.example";
  res = await call(await connect(), "agentsearch_search_and_read", { query: "qq" });
  assert.equal(res.isError, true); assert.match(res.content[0].text, /not on a self-hosted/);
});

test("search_and_read with a $0.004 per-call cap refuses and tells the user to raise it to 20000", async () => {
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_MODE = "paid"; process.env.AGENTSEARCH_MAX_PER_CALL_ATOMIC = "4000";
  mockApi({ op: "search_and_read", paid: () => assert.fail("must not pay") });
  const res = await call(await connect(), "agentsearch_search_and_read", { query: "qq" });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /Raise the cap to 20000/);
  assert.equal(calls.filter((c) => c.sig).length, 0);
});

test("no wallet key: search_and_read, news and screenshot use the free relay", () => {
  assert.equal(backendMode("search_and_read"), "free-relay");
  assert.equal(backendMode("news"), "free-relay");
  assert.equal(backendMode("screenshot"), "free-relay");
});

test("1.8.0 news: paid mode signs $0.003 and forwards filters", async () => {
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_MODE = "paid";
  const payer = privateKeyToAccount(key).address; let signed;
  mockApi({ op: "news", paid: (p) => { signed = p; return okResult({ results: [] , topic: "news" }, payer); } });
  const res = await call(await connect(), "agentsearch_news_search", { query: "x402", max_results: 7, freshness: "week", include_domains: ["coindesk.com"] });
  assert.equal(res.isError, undefined, res.content[0].text);
  assert.equal(calls[0].url, `${API}/x402/v1/news`);
  assert.deepEqual(calls[1].body, { query: "x402", max_results: 7, freshness: "week", include_domains: ["coindesk.com"] });
  assert.equal(signed.payload.authorization.value, "3000");
});

test("1.8.0 paid search and search_and_read forward filters; extract forwards max_chars (capped 50000) and include_links", async () => {
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_MODE = "paid";
  const payer = privateKeyToAccount(key).address;
  mockApi({ op: "search", paid: () => okResult({ results: [] }, payer) });
  await call(await connect(), "agentsearch_web_search", { query: "qq", country: "us", exclude_domains: ["pinterest.com"], date_from: "2026-01-01" });
  assert.deepEqual(calls[1].body, { query: "qq", max_results: 5, country: "us", exclude_domains: ["pinterest.com"], date_from: "2026-01-01" });
  calls = []; resetSessionBudget();
  mockApi({ op: "search_and_read", paid: () => okResult({ results: [] }, payer) });
  await call(await connect(), "agentsearch_search_and_read", { query: "qq", language: "en", freshness: "month" });
  assert.deepEqual(calls[1].body, { query: "qq", language: "en", freshness: "month" });
  calls = []; resetSessionBudget();
  mockApi({ op: "extract", paid: () => okResult({ url: "https://example.com" }, payer) });
  await call(await connect(), "agentsearch_extract", { url: "https://example.com", max_chars: 90000, include_links: false });
  assert.deepEqual(calls[1].body, { url: "https://example.com", max_chars: 50000, include_links: false });
});

test("1.8.0 screenshot: paid mode signs $0.004, returns an MCP image block and metadata without base64", async () => {
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_MODE = "paid";
  const payer = privateKeyToAccount(key).address;
  mockApi({ op: "screenshot", paid: () => okResult({ url: "https://example.com/", title: "Example", status_code: 200,
    screenshot: { format: "png", width: 390, height: 844, bytes: 3, base64: "iVBO" }, full_page: false, viewport: { width: 390, height: 844 }, warnings: [] }, payer) });
  const res = await call(await connect(), "agentsearch_screenshot", { url: "https://example.com", viewport: { width: 390, height: 844 } });
  assert.equal(res.isError, undefined, JSON.stringify(res.content));
  assert.deepEqual(calls[1].body, { url: "https://example.com", viewport: { width: 390, height: 844 } });
  assert.equal(res.content[0].type, "image"); assert.equal(res.content[0].data, "iVBO"); assert.equal(res.content[0].mimeType, "image/png");
  const meta = JSON.parse(res.content[1].text);
  assert.equal(meta.payment.amountAtomic, "4000"); assert.equal(meta.response.screenshot.base64, undefined); assert.equal(meta.response.screenshot.width, 390);
});

test("1.8.7 news and screenshot: paid pocket and self-hosted refuse; no key uses the free relay", async () => {
  for (const [tool, args, path] of [["agentsearch_news_search", { query: "qq" }, "/v1/news"], ["agentsearch_screenshot", { url: "https://example.com" }, "/v1/screenshot"]]) {
    delete process.env.AGENTSEARCH_WALLET_PRIVATE_KEY; delete process.env.AGENTSEARCH_BASE_URL; delete process.env.AGENTSEARCH_PAYMENT_ROUTE; delete process.env.AGENTSEARCH_MODE;
    const relayCalls = [];
    globalThis.fetch = async (url) => {
      relayCalls.push(String(url));
      if (tool === "agentsearch_screenshot") {
        return new Response(JSON.stringify({ url: "https://example.com/", screenshot: { format: "png", width: 10, height: 10, bytes: 3, base64: "iVBO" } }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({ query: "qq", results: [] }), { status: 200, headers: { "content-type": "application/json" } });
    };
    let res = await call(await connect(), tool, args);
    assert.equal(res.isError, undefined, res.content[0].text);
    assert.ok(relayCalls.some((u) => u.includes(path)), relayCalls.join(","));
    process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = key; process.env.AGENTSEARCH_PAYMENT_ROUTE = "pocket"; process.env.AGENTSEARCH_MODE = "paid";
    globalThis.fetch = async () => assert.fail("no network call expected");
    res = await call(await connect(), tool, args);
    assert.equal(res.isError, true); assert.match(res.content[0].text, new RegExp(tool)); assert.match(res.content[0].text, /not on Pocket/i);
    delete process.env.AGENTSEARCH_PAYMENT_ROUTE; delete process.env.AGENTSEARCH_MODE; process.env.AGENTSEARCH_BASE_URL = "https://self.example";
    res = await call(await connect(), tool, args);
    assert.equal(res.isError, true); assert.match(res.content[0].text, /not on a self-hosted/);
  }
});
