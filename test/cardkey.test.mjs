// 1.9.0: card-paid prepaid API key (as_live_...). Precedence: self-hosted base URL > API key > wallet > free relay.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { generatePrivateKey } from "viem/accounts";
import { createServer } from "../dist/server.js";
import { backendMode } from "../dist/backend.js";
import { cardKeyErrorText, cardKeyFingerprint, hasCardKey, readCardKey, BUY_KEY_URL } from "../dist/cardkey.js";
import { FREE_RELAY_LIMIT_MESSAGE, freeLifeToolLimitMessage, paidOnlyMessage, freeTrialLimitMessage } from "../dist/relay.js";
import { BUY_KEY_URL_CAP } from "../dist/cardkey-text.js";
import { DIRECT_SETUP_MESSAGE } from "../dist/direct.js";

const ENV_KEYS = ["AGENTSEARCH_CARD_KEY", "AGENTSEARCH_API_KEY", "AGENTSEARCH_API_URL", "AGENTSEARCH_MODE", "AGENTSEARCH_BASE_URL",
  "AGENTSEARCH_WALLET_PRIVATE_KEY", "POCKET_PRIVATE_KEY", "AGENTSEARCH_PAYMENT_ROUTE", "AGENTSEARCH_X402_DIRECT", "AGENTSEARCH_FREE_TRIAL"];
const KEY = "as_live_TESTkey0123456789abcdefABCDEF";
let saved, realFetch, calls;

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
  realFetch = globalThis.fetch; calls = [];
});
afterEach(() => { globalThis.fetch = realFetch; for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

async function connect() {
  const server = createServer(); const [c, s] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" }); await Promise.all([server.connect(s), client.connect(c)]); return client;
}
const call = async (client, name, args) => client.callTool({ name, arguments: args });
const parse = (res) => JSON.parse(res.content[res.content.length - 1].text);
function mock(respond) {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, body: init.body ? JSON.parse(init.body) : undefined });
    return respond(String(url), init);
  };
}
const okJson = (data, headers = {}) => new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json", ...headers } });
const OPS = ["search", "extract", "render", "search_and_read", "news", "screenshot"];

test("no card key: backend modes are unchanged (free relay default, wallet -> direct for extract/render)", () => {
  for (const op of OPS) assert.equal(backendMode(op), "free-relay");
  assert.equal(hasCardKey(), false);
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = generatePrivateKey();
  assert.equal(backendMode("search"), "free-relay");
  assert.equal(backendMode("extract"), "direct");
  assert.equal(backendMode("render"), "direct");
  process.env.AGENTSEARCH_MODE = "paid";
  for (const op of OPS) assert.equal(backendMode(op), "direct");
});

test("AGENTSEARCH_CARD_KEY routes every tool to api-key, even with a wallet, AGENTSEARCH_MODE=paid or the pocket route", () => {
  process.env.AGENTSEARCH_CARD_KEY = KEY;
  for (const op of OPS) assert.equal(backendMode(op), "api-key");
  process.env.AGENTSEARCH_WALLET_PRIVATE_KEY = generatePrivateKey();
  process.env.AGENTSEARCH_MODE = "paid";
  process.env.AGENTSEARCH_PAYMENT_ROUTE = "pocket";
  for (const op of OPS) assert.equal(backendMode(op), "api-key");
});

test("explicit AGENTSEARCH_MODE=free keeps the free-allowance tools on the relay; extract/render still use the key", () => {
  process.env.AGENTSEARCH_CARD_KEY = KEY;
  process.env.AGENTSEARCH_MODE = "free";
  for (const op of ["search", "news", "search_and_read", "screenshot"]) assert.equal(backendMode(op), "free-relay");
  assert.equal(backendMode("extract"), "api-key");
  assert.equal(backendMode("render"), "api-key");
});

test("self-hosted AGENTSEARCH_BASE_URL still wins; AGENTSEARCH_API_KEY keeps its self-hosted meaning there", () => {
  process.env.AGENTSEARCH_BASE_URL = "https://self.example.com";
  process.env.AGENTSEARCH_API_KEY = KEY;
  assert.equal(hasCardKey(), false);
  assert.equal(readCardKey(), undefined);
  assert.equal(backendMode("search"), "self-hosted");
  process.env.AGENTSEARCH_CARD_KEY = KEY;
  assert.equal(backendMode("search"), "self-hosted");
});

test("AGENTSEARCH_API_KEY is accepted as a card key only when it starts with as_live_ and no base URL is set", () => {
  process.env.AGENTSEARCH_API_KEY = "some-other-key-123456";
  assert.equal(hasCardKey(), false);
  assert.equal(backendMode("search"), "free-relay");
  process.env.AGENTSEARCH_API_KEY = KEY;
  assert.equal(hasCardKey(), true);
  assert.equal(readCardKey(), KEY);
  assert.equal(backendMode("news"), "api-key");
});

test("search with a card key POSTs /v1/search with Bearer and returns billing from the headers", async () => {
  process.env.AGENTSEARCH_CARD_KEY = KEY;
  mock(() => okJson({ query: "x402", results: [{ title: "t", url: "https://e.com", content: "c" }], provider: "hidden" },
    { "X-AgentSearch-Charged-USD": "0.003", "X-AgentSearch-Balance-USD": "4.997", "X-AgentSearch-Low-Balance": "false" }));
  const r = await call(await connect(), "agentsearch_web_search", { query: "x402 protocol", max_results: 9 });
  assert.equal(r.isError, undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.agentsearchhq.com/v1/search");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.authorization, `Bearer ${KEY}`);
  assert.match(calls[0].init.headers["x-agent-client"], /^agentsearch-mcp\/1\.9\.1$/);
  assert.deepEqual(calls[0].body, { query: "x402 protocol", max_results: 5 });
  const d = parse(r);
  assert.equal(d.billing.route, "agentsearch-api-key");
  assert.equal(d.billing.charged_usd, "0.003");
  assert.equal(d.billing.balance_usd, "4.997");
  assert.equal(d.billing.low_balance, false);
  assert.equal(d.response.results.length, 1);
  assert.equal(d.response.provider, undefined);
  assert.ok(!r.content[0].text.includes(KEY), "key must never appear in output");
});

test("every tool hits its /v1/{tool} route with the key; extract/render bodies match the direct API", async () => {
  process.env.AGENTSEARCH_CARD_KEY = KEY;
  mock((url) => url.endsWith("/v1/screenshot")
    ? okJson({ url: "https://e.com/", screenshot: { base64: "iVBORw0KGgo=", format: "png", width: 1, height: 1 } })
    : okJson({ ok: true }));
  const client = await connect();
  await call(client, "agentsearch_extract", { url: "https://e.com/", formats: ["markdown"], max_chars: 90000, include_links: false });
  await call(client, "agentsearch_render", { url: "https://e.com/", formats: ["html"] });
  await call(client, "agentsearch_search_and_read", { query: "abc", num_results: 2 });
  await call(client, "agentsearch_news_search", { query: "abc", freshness: "week" });
  const shot = await call(client, "agentsearch_screenshot", { url: "https://e.com/" });
  assert.deepEqual(calls.map((c) => c.url.replace("https://api.agentsearchhq.com", "")), ["/v1/extract", "/v1/render", "/v1/search_and_read", "/v1/news", "/v1/screenshot"]);
  for (const c of calls) assert.equal(c.init.headers.authorization, `Bearer ${KEY}`);
  assert.deepEqual(calls[0].body, { url: "https://e.com/", max_chars: 50000, include_links: false });
  assert.deepEqual(calls[1].body, { url: "https://e.com/" });
  assert.deepEqual(calls[3].body, { query: "abc", freshness: "week" });
  assert.equal(shot.content[0].type, "image");
  assert.equal(shot.content[0].mimeType, "image/png");
  assert.equal(parse(shot).billing.route, "agentsearch-api-key");
});

test("401/402/403/429/400 errors are clear, non-retryable where needed, and never contain the key", async () => {
  process.env.AGENTSEARCH_CARD_KEY = KEY;
  const cases = [
    [401, { error: "invalid_api_key", message: "This API key is not valid. Get a key with a card: https://agentsearchhq.com/pricing#card" }, /rejected the API key.*invalid_api_key.*pricing#card.*Do not retry/],
    [402, { error: "insufficient_credit", message: "Top up", top_up: [{ buy_url: "https://buy.stripe.com/x" }] }, /out of credit.*https:\/\/buy\.stripe\.com\/x/],
    [403, { error: "key_suspended" }, /suspended.*AgentSearchhq@gmail\.com/],
    [429, { error: "daily_cap", message: `cap for ${KEY}` }, /rate limit.*daily_cap/],
    [400, { error: "QUERY_TOO_SHORT" }, /Fix the input/],
  ];
  for (const [status, body, re] of cases) {
    calls = [];
    mock(() => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
    const r = await call(await connect(), "agentsearch_web_search", { query: "abc" });
    assert.equal(r.isError, true, `status ${status}`);
    const t = r.content[0].text;
    assert.match(t, re);
    assert.ok(!t.includes(KEY), `key leaked in ${status}`);
  }
});

test("a malformed AGENTSEARCH_CARD_KEY is refused before any network call, without echoing it", async () => {
  process.env.AGENTSEARCH_CARD_KEY = "sk-not-agentsearch-secret";
  globalThis.fetch = async () => assert.fail("no network call expected");
  const r = await call(await connect(), "agentsearch_extract", { url: "https://e.com/" });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /does not look like an AgentSearch API key.*pricing#card/);
  assert.ok(!r.content[0].text.includes("sk-not-agentsearch-secret"));
});

test("AGENTSEARCH_API_URL must be https (key never sent in clear text)", async () => {
  process.env.AGENTSEARCH_CARD_KEY = KEY;
  process.env.AGENTSEARCH_API_URL = "http://evil.example.com";
  globalThis.fetch = async () => assert.fail("no network call expected");
  const r = await call(await connect(), "agentsearch_web_search", { query: "abc" });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /must be https/);
});

test("free-limit and setup messages mention the card option (pricing#card) alongside the wallet, and never 'per day' for search", () => {
  for (const m of [FREE_RELAY_LIMIT_MESSAGE, freeLifeToolLimitMessage("news"), paidOnlyMessage("agentsearch_extract"), DIRECT_SETUP_MESSAGE]) {
    assert.ok(m.includes(BUY_KEY_URL_CAP), m.slice(0, 80));
    assert.match(m, /AGENTSEARCH_CARD_KEY/);
    assert.match(m, /wallet/i);
  }
  assert.match(FREE_RELAY_LIMIT_MESSAGE, /25 free searches per IP in total/);
  assert.doesNotMatch(FREE_RELAY_LIMIT_MESSAGE, /searches? per day|\/day per IP/);
});

test("free relay 429 with a card key and AGENTSEARCH_MODE=free tells the user to drop the free mode", async () => {
  process.env.AGENTSEARCH_CARD_KEY = KEY;
  process.env.AGENTSEARCH_MODE = "free";
  mock(() => new Response(JSON.stringify({ error: "limit" }), { status: 429 }));
  const r = await call(await connect(), "agentsearch_web_search", { query: "abc" });
  assert.equal(r.isError, true);
  assert.equal(calls[0].url, "https://relay.agentsearchhq.com/v1/search");
  assert.equal(calls[0].init.headers.authorization, undefined, "key must not go to the relay");
  assert.match(r.content[0].text, /API key is configured.*AGENTSEARCH_MODE=free/);
});

test("tool descriptions mention the card key", async () => {
  const { tools } = await (await connect()).listTools();
  for (const name of ["agentsearch_web_search", "agentsearch_extract", "agentsearch_render", "agentsearch_search_and_read", "agentsearch_news_search", "agentsearch_screenshot"]) {
    const t = tools.find((x) => x.name === name);
    assert.ok(t.description.includes("AGENTSEARCH_CARD_KEY") && t.description.includes(BUY_KEY_URL), name);
  }
});

test("fingerprint is short and does not contain the key", () => {
  const f = cardKeyFingerprint(KEY);
  assert.match(f, /^sha256:[0-9a-f]{8}$/);
  assert.ok(!f.includes(KEY.slice(8, 16)));
});

test("cardKeyErrorText scrubs the key from server text", () => {
  const t = cardKeyErrorText("search", 401, { error: "invalid_api_key", message: `bad ${KEY}` }, KEY);
  assert.ok(!t.includes(KEY));
  assert.match(t, /\[key\]/);
});

test("1.9.1: the card key is the first upgrade option in every free-limit and setup message, wallet second, with a utm marker", () => {
  for (const [name, m] of [["search", FREE_RELAY_LIMIT_MESSAGE], ["news", freeLifeToolLimitMessage("news")], ["extract", paidOnlyMessage("agentsearch_extract")], ["direct setup", DIRECT_SETUP_MESSAGE], ["trial", freeTrialLimitMessage("agentsearch_extract")]]) {
    const card = m.indexOf("buy a prepaid AgentSearch API key by card");
    const wallet = m.search(/Already have a crypto wallet|Or, if you already|Or continue with a wallet|To add a wallet|Wallet setup/);
    assert.ok(card >= 0, name);
    assert.ok(card < wallet || wallet < 0, name + ": card first");
    assert.ok(m.includes("utm_source=agentsearch-mcp&utm_medium=limit-message&utm_campaign=cardkey-first#card"), name);
    assert.match(m, /no crypto wallet needed/, name);
  }
});
