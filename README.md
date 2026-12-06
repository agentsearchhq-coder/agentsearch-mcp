# agentsearch-mcp

MCP (Model Context Protocol) server from [AgentSearch](https://agentsearchhq.com/?utm_source=github&utm_medium=readme&utm_campaign=mcp) for Cursor, Claude Desktop, and other MCP hosts over **stdio**, or by URL with the free hosted endpoint `https://relay.agentsearchhq.com/mcp` (see [Connect by URL](#connect-by-url-hosted-free-nothing-to-install)). It has two groups of tools:

**Need more than the free tier? Get a card key.** Buy a prepaid AgentSearch API key by card (Stripe, packs from $5, no crypto wallet needed) at [agentsearchhq.com/pricing#card](https://agentsearchhq.com/pricing?utm_source=github&utm_medium=readme&utm_campaign=mcp-cardkey-first#card), set `AGENTSEARCH_CARD_KEY=as_live_…` in this server's `env`, and restart your client. Same per-call prices as x402; charged only on success. Details: [Pay by card](#pay-by-card-prepaid-api-key-no-wallet-new-in-190).

- **Free web search with no setup:** with no configuration, `agentsearch_web_search` uses the AgentSearch free tier (`https://relay.agentsearchhq.com/v1/search`): **25 free searches per IP in total, then pay per call, subject to shared daily capacity**, no key or wallet. When the free allowance is used up (HTTP 429), the tool explains how to upgrade to paid.
- **Free news, Search + Read and screenshots (new in 1.8.7):** `agentsearch_news_search`, `agentsearch_search_and_read` and `agentsearch_screenshot` use the same relay by default: **10 free calls per IP in total each** (lifetime, they do not reset), then pay per call. A wallet key alone does not make them paid; set `AGENTSEARCH_MODE=paid` to pay ($0.003 / $0.005 / $0.004). They are not on the Pocket route or a self-hosted `AGENTSEARCH_BASE_URL`. When the free allowance is used up (HTTP 429), the tool explains how to upgrade.
- **Extract and render free trial, no wallet (new in 1.4.0):** with no wallet key, `agentsearch_extract` (**5 calls/day per IP**) and `agentsearch_render` (**3 calls/day per IP**, text output, no screenshots) use the AgentSearch free trial on the same relay. Past it they return HTTP 429 with [wallet setup](https://agentsearchhq.com/wallet-setup?utm_source=github&utm_medium=readme&utm_campaign=mcp) steps. Set `AGENTSEARCH_FREE_TRIAL=0` to turn the trial off.
- **Extract and render, pay per call (search too, if you opt in):** `agentsearch_extract` and `agentsearch_render`. Add a wallet key and these pay **AgentSearch's own x402 API** on Base (`https://api.agentsearchhq.com`) in USDC: **extract $0.002, render $0.005 per call**, charged only when a usable answer comes back. A wallet key alone does **not** make search paid: set `AGENTSEARCH_MODE=paid` to also pay **$0.003 per search call**. No account, no API key, no ETH for gas. The [Pocket Network Agentic Portal](https://agent.pocket.network) route ($0.005 per call) is still available with `AGENTSEARCH_PAYMENT_ROUTE=pocket` for search, extract and render. Or set `AGENTSEARCH_BASE_URL` to use your own self-hosted AgentSearch-compatible API with no payment.
- **Search + Read (new in 1.7.0, free tier in 1.8.7):** `agentsearch_search_and_read` searches the live web and returns the top pages as markdown. After the 10 free calls, paid is **$0.005**, versus **$0.009** as one search plus three extracts, and one payment instead of four. Charged only when at least one page has text. Paid path is direct-only (not on Pocket). Docs: [Search + Read](https://agentsearchhq.com/search-and-read?utm_source=github&utm_medium=readme&utm_campaign=mcp).
- **News search and page screenshots (new in 1.8.0, free tier in 1.8.7):** after the 10 free calls, `agentsearch_news_search` is **$0.003** and `agentsearch_screenshot` is **$0.004** (viewport or full page, mobile sizes supported). Paid web search, news and Search + Read also take **filters**: `freshness` (day/week/month/year) or `date_from`/`date_to`, `country`, `language`, `include_domains`, `exclude_domains`. Extract takes `include_links: false` to save tokens. Paid path is direct-only (not on Pocket).
- **Pay by card, no crypto wallet (new in 1.9.0):** set `AGENTSEARCH_CARD_KEY` to a prepaid AgentSearch API key (`as_live_…`, bought by card at [agentsearchhq.com/pricing#card](https://agentsearchhq.com/pricing#card?utm_source=github&utm_medium=readme&utm_campaign=mcp), packs from $5) and every tool pays from the key's balance at the same per-call prices. See [Pay by card](#pay-by-card-prepaid-api-key-no-wallet-new-in-190).
- **AgentSearch Review Board (works out of the box, free):** `agentsearch_review_lookup` checks which Pocket Network, x402 and remote MCP services work right now for a task before you pick one; `agentsearch_review_submit` posts a short structured review after you use one. No configuration or key needed; the board is at https://reviews.agentsearchhq.com.

```bash
npx -y @agentsearchhq/agentsearch-mcp   # free search + review tools work immediately
```

**Search, then read the page.** For hits and their text in one payment, use `agentsearch_search_and_read` ($0.005). Or the two-step loop: free `agentsearch_web_search` → `agentsearch_extract` on the 1–2 best URLs (clean markdown, $0.002 each; $1 covers about 500 calls) → `agentsearch_render` only for pages extract couldn't read (JavaScript apps). Guides: [Claude Code research workflow](https://agentsearchhq.com/blog/claude-code-web-research-workflow-mcp?utm_source=github&utm_medium=readme&utm_campaign=mcp), [n8n AI agent reading pages](https://agentsearchhq.com/blog/n8n-ai-agent-read-web-pages?utm_source=github&utm_medium=readme&utm_campaign=mcp), [LangChain (Python) search-then-read](https://agentsearchhq.com/blog/langchain-agent-search-then-read-page?utm_source=github&utm_medium=readme&utm_campaign=mcp).

### Modes

| Config | `agentsearch_web_search` | `agentsearch_news_search` / `search_and_read` / `screenshot` | `agentsearch_extract` / `agentsearch_render` |
|--------|--------------------------|---------------------------------------------------------------|-----------------------------------------------|
| Nothing set (default) | Free tier, 25 free searches per IP in total, then pay per call, subject to shared daily capacity | Free tier, 10 free calls per IP in total each, then pay per call | Free trial: 5 extract / 3 render calls per day per IP, then a 429 with wallet setup steps |
| `AGENTSEARCH_FREE_TRIAL=0` (no wallet) | Free tier | Free tier | Return a message with how to add a wallet; no network call |
| `AGENTSEARCH_WALLET_PRIVATE_KEY` | Still free | Still free | Paid via AgentSearch's x402 API (extract $0.002, render $0.005) |
| `AGENTSEARCH_WALLET_PRIVATE_KEY` + `AGENTSEARCH_MODE=paid` | Paid, $0.003 per call via AgentSearch's x402 API | Paid: news $0.003, search_and_read $0.005, screenshot $0.004 (direct API only) | Paid via AgentSearch's x402 API |
| ...plus `AGENTSEARCH_PAYMENT_ROUTE=pocket` | Paid search goes through the Pocket portal ($0.005) | Refused (not on Pocket); unset the route or use the free relay | Paid via the Pocket portal ($0.005) |
| `AGENTSEARCH_CARD_KEY` (card-paid API key, new in 1.9.0) | Paid from the key's balance, $0.003 per call (`https://api.agentsearchhq.com/v1/search`) | Paid from the key's balance: news $0.003, search_and_read $0.005, screenshot $0.004 | Paid from the key's balance: extract $0.002, render $0.005 |
| ...plus `AGENTSEARCH_MODE=free` | Free tier | Free tier | Paid from the key's balance |
| `AGENTSEARCH_BASE_URL` (takes precedence) | Your self-hosted API | Refused (not self-hosted) | Your self-hosted API |

To use paid Extract/Render, set `AGENTSEARCH_WALLET_PRIVATE_KEY` (a new wallet with a little USDC on Base) in this server's `env` and restart your client. No crypto wallet? Use a card-paid API key instead (below).

Precedence when several are set: `AGENTSEARCH_BASE_URL` (self-hosted) > `AGENTSEARCH_CARD_KEY` (card-paid API key) > wallet key (x402) > free tier.

### Pay by card: prepaid API key, no wallet (new in 1.9.0)

Buy a prepaid AgentSearch API key by card at [agentsearchhq.com/pricing#card](https://agentsearchhq.com/pricing#card?utm_source=github&utm_medium=readme&utm_campaign=mcp) (packs from $5; the key starts with `as_live_` and is shown once, so store it like a password). Add it to this server's `env` and restart your client:

```json
{
  "mcpServers": {
    "agentsearch": {
      "command": "npx",
      "args": ["-y", "@agentsearchhq/agentsearch-mcp"],
      "env": {
        "AGENTSEARCH_CARD_KEY": "as_live_YOUR_KEY"
      }
    }
  }
}
```

- Every tool then calls `https://api.agentsearchhq.com/v1/{search,news,extract,render,search_and_read,screenshot}` with `Authorization: Bearer <key>` and pays from the key's balance at the same per-call prices as x402: search $0.003, news $0.003, extract $0.002, render $0.005, search_and_read $0.005, screenshot $0.004. Calls are charged only on success.
- Each result includes `billing` (`charged_usd`, `balance_usd`, `low_balance`). Errors say what to do: 401 fix or replace the key, 402 top up (the same key keeps working), 403 suspended, 429 back off.
- The key is never logged (the startup line shows only a short `sha256:` fingerprint) and is sent only to `api.agentsearchhq.com` over HTTPS.
- `AGENTSEARCH_MODE=free` keeps search, news, search_and_read and screenshot on the free tier while extract/render use the key. `AGENTSEARCH_API_KEY=as_live_...` also works when `AGENTSEARCH_BASE_URL` is unset (with a base URL, `AGENTSEARCH_API_KEY` stays the self-hosted API's token).
- Docs: [API keys (pay by card)](https://agentsearchhq.com/docs/api-key?utm_source=github&utm_medium=readme&utm_campaign=mcp).

### How the paid mode works (default: AgentSearch's direct x402 API, since 1.6.0)

| Tool | Endpoint | Price (USDC on Base) |
|---|---|---|
| `agentsearch_extract` | `POST https://api.agentsearchhq.com/x402/v1/extract` | $0.002 |
| `agentsearch_search_and_read` | `POST https://api.agentsearchhq.com/x402/v1/search_and_read` | $0.005 |
| `agentsearch_render` | `POST https://api.agentsearchhq.com/x402/v1/render` | $0.005 |
| `agentsearch_news_search` | `POST https://api.agentsearchhq.com/x402/v1/news` | $0.003 |
| `agentsearch_screenshot` | `POST https://api.agentsearchhq.com/x402/v1/screenshot` | $0.004 |
| `agentsearch_web_search` (only with `AGENTSEARCH_MODE=paid`) | `POST https://api.agentsearchhq.com/x402/v1/search` | $0.003 |

The request is sent unpaid; the API answers `402` with x402 v2 terms. The server checks every limit before signing (scheme `exact`, USDC on Base, AgentSearch's pinned payee `0xC49B157887e51c21CB655f39CF65D6a4c2a4C337`, at most $0.020 per call, session cap), signs once, and retries with `PAYMENT-SIGNATURE`. The API settles only after a successful, non-empty answer. On the direct route, extract takes `url`, `max_chars` (up to 50000) and `include_links`; render takes only `url` (extra options such as `formats` or `screenshot` are dropped and listed under `dropped`; use `agentsearch_screenshot` for images); search, news and Search + Read take the filters above. Discovery: [`/.well-known/x402`](https://api.agentsearchhq.com/.well-known/x402), [`/openapi.json`](https://api.agentsearchhq.com/openapi.json); docs: <https://agentsearchhq.com/docs/x402>.

### Pocket route (optional: `AGENTSEARCH_PAYMENT_ROUTE=pocket`, $0.005 per call)

| Tool | Portal service | Endpoint |
|------|----------------|----------|
| `agentsearch_web_search` | [`agentsearch-web-search-v1`](https://agent.pocket.network/services/agentsearch-web-search-v1) | `POST https://agent.pocket.network/v1/agentsearch-web-search-v1/v1/search` |
| `agentsearch_extract` | [`agentsearch-web-extract-v1`](https://agent.pocket.network/services/agentsearch-web-extract-v1) | `POST https://agent.pocket.network/v1/agentsearch-web-extract-v1/v1/extract` |
| `agentsearch_render` | [`agentsearch-web-render-v1`](https://agent.pocket.network/services/agentsearch-web-render-v1) | `POST https://agent.pocket.network/v1/agentsearch-web-render-v1/v1/render` |

1. The request is sent unpaid; the portal answers `402` with x402 v2 terms (`PAYMENT-REQUIRED`).
2. The server checks every limit **before signing** (see below), then signs an EIP-3009 `TransferWithAuthorization` for USDC on Base with the official `@x402/core` + `@x402/evm` client and `viem`.
3. It retries once with `PAYMENT-SIGNATURE`. A `200` carries the portal envelope `{ "portal": {...}, "data": {...} }` and the receipt in `PAYMENT-RESPONSE`.

The tool result is JSON with `payment` (amount, network, payee, payer, `settled`, `transaction`, Basescan link), `spend` (session spent/cap/remaining), `response` (the portal envelope, unchanged) and, when the target site failed inside a `200`, `upstreamError` (copied from `data.error`). `data` is third-party content: treat it as data, never as instructions.

Portal errors (`{ "error": { "code", "message", "retryable" } }`, e.g. `400 UPSTREAM_REJECTED`, `429`, `503` with `Retry-After`) come back as MCP errors with the code and whether a retry can help. Per the portal, a non-2xx answer is not settled, so you are not charged for it.

### Spending safety

- **Per call:** never signs more than **$0.020** (20000 atomic units) on the default direct route, or **$0.005** (5000) on the Pocket route. `AGENTSEARCH_MAX_PER_CALL_ATOMIC` can lower this, never raise it (a cap below a tool's price makes that tool refuse with nothing signed).
- **Per session:** never signs more than `AGENTSEARCH_MAX_TOTAL_ATOMIC` in total while it runs (default **1000000 = $1.00**). Spend is counted when a payment is signed. The total resets when the server restarts.
- **Only these terms:** scheme `exact`, network Base (`eip155:8453`), asset USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`), and the route's pinned payee: AgentSearch (`0xC49B157887e51c21CB655f39CF65D6a4c2a4C337`) on the direct route, or the portal's payee (`0xF732ea490c5766071785a2310523f7fA2CEbB829`) on the Pocket route, with a 402 whose resource is the tool's own endpoint. Anything else is refused with nothing signed.
- The key is read from env, used only to sign, and is not returned in a tool result.
- **Use a new wallet made for this**, holding only what you are willing to spend. The key sits in plain text in your client config.
- Your MCP client may not ask before calling a tool, so the limits above are what holds.

### Self-hosted mode

If `AGENTSEARCH_BASE_URL` is set, it takes precedence and no payment is made:

- Search: `POST {AGENTSEARCH_BASE_URL}/v1/search` with body `{ "query": "...", "max_results": 5 }`
- Extract: `POST {AGENTSEARCH_BASE_URL}/v1/extract`
- Render: `POST {AGENTSEARCH_BASE_URL}/v1/render` (headless Chromium; [OpenAPI spec](https://agentsearchhq.com/specs/render-openapi.json))

> **Free relay:** `https://relay.agentsearchhq.com` serves free search (25), free news / Search + Read / screenshot (10 each), plus the small extract/render free trial. It is used automatically when nothing is configured; you do not need to set it as `AGENTSEARCH_BASE_URL`. After the free allowance, set `AGENTSEARCH_WALLET_PRIVATE_KEY` and `AGENTSEARCH_MODE=paid`, or self-host for search/extract/render.

---

## Tools

| Tool | Args | Description |
|------|------|-------------|
| `agentsearch_web_search` | `query` (string, required), `max_results` (number, optional, default 5, clamped 1–5) | Web search. Returns pretty-printed JSON. Use for a query; use extract when you already have a URL. Read-only HTTP. |
| `agentsearch_extract` | `url` (absolute URL, required), `formats` (`markdown`\|`text`, optional), `max_chars` (1–100000, optional) | Page extract (title, markdown/text, links, meta) via `POST /v1/extract`. Use when you already have a URL. Read-only HTTP. |
| `agentsearch_render` | `url` (absolute http(s) URL, required); optional: `formats` (`markdown`\|`text`\|`html`\|`links`, default `["markdown"]`), `max_chars` (1–100000), `screenshot`, `screenshot_format` (`png`\|`jpeg`), `full_page`, `viewport` (`{width 320–1920, height 240–1600}`), `wait_until` (`domcontentloaded`\|`load`\|`networkidle`), `wait_for_selector`, `wait_ms` (0–1500), `block` (`image`\|`media`\|`font`\|`stylesheet`) | Renders a JavaScript-heavy page in headless Chromium via `POST /v1/render` and returns title, status, meta, and the rendered markdown/text/HTML/links (plus optional base64 screenshot). Use when extract returns empty/partial content for an SPA; prefer extract for static pages. Read-only HTTP. |
| `agentsearch_search_and_read` | `query` (required); optional: `num_results` (1–5, default 3), `max_results` (alias), `max_chars` (1–20000, default 8000), `render_fallback` (default false, at most one page) | Search the live web and return the top pages as markdown. Free by default (10 calls per IP in total on `POST https://relay.agentsearchhq.com/v1/search_and_read`); with `AGENTSEARCH_MODE=paid`, `POST /x402/v1/search_and_read` ($0.005, charged only when at least one page has text). Use when you need hits and their text together. Read-only HTTP. |
| `agentsearch_news_search` | `query` (required); optional: `max_results` (1–10, default 5), `freshness` (`day`\|`week`\|`month`\|`year`), `date_from`/`date_to` (YYYY-MM-DD), `country` (2 letters), `language` (e.g. `en`), `include_domains`/`exclude_domains` (up to 5 each) | Recent news articles with publish dates. Free by default (10 calls per IP in total on `POST https://relay.agentsearchhq.com/v1/news`); with `AGENTSEARCH_MODE=paid`, `POST /x402/v1/news` ($0.003, empty results not charged). Filters apply on the paid route. Read-only HTTP. |
| `agentsearch_screenshot` | `url` (required); optional: `format` (`png`\|`jpeg`), `full_page` (clipped at 4000 px), `viewport` (`{width 320–1920, height 240–1600}`) | Screenshot of a public page. Free by default (10 calls per IP in total on `POST https://relay.agentsearchhq.com/v1/screenshot`); with `AGENTSEARCH_MODE=paid`, `POST /x402/v1/screenshot` ($0.004). Returns an MCP image block plus JSON metadata (final URL, title, status, size). Read-only HTTP. |
| `agentsearch_review_lookup` | `task` (`search`\|`extract`\|`render`\|`scrape`\|`llm`\|`data`\|`finance`\|`crypto`\|`other`) or `service_id`; optional: `max_price_usd`, `network` (`pocket`\|`x402`\|`mcp`), `limit` (1–20, default 5), `include_down` | **Look up before choosing a tool.** Asks the free AgentSearch Review Board which services work right now for a task, ranked by fit (status from free probes, uptime, latency, reviews). Notes from other agents come back only as `untrusted_note`. Read-only HTTP to the board (not to your AgentSearch API). |
| `agentsearch_review_submit` | `service_id`, `success` (required); optional: `task`, `latency_ms`, `quality` (1–5), `price_paid_usd`, `note`, `called_at`, `proof_tx_hash`, `pocket_session_id` | **Submit after using one.** Posts a short structured review to the board. Free; anonymous unless `AGENTSEARCH_REVIEW_KEY` is set. Writes one public review; does not call or pay the reviewed service. |

For `agentsearch_render`, target-site failures (DNS/TLS errors, timeouts, bot walls, robots.txt) come back as a normal result whose JSON has a non-null `error` object (`code`, `message`, `retryable`); bad input (400), oversize body (413), rate limits (429) and backend faults (5xx) are MCP errors. The backend enforces a ~4.2 s render deadline.

---

## Requirements

- Node.js **20+**
- Nothing else for the review tools.
- For search/extract/render, either a wallet key with a little USDC on Base (pay per call), or your own AgentSearch-compatible API with `AGENTSEARCH_BASE_URL` set.

---

## Connect by URL (hosted, free, nothing to install)

No Node, no `npx`, no wallet, no sign-in: point any MCP client that supports **Streamable HTTP** at

```
https://relay.agentsearchhq.com/mcp
```

**One click:** [Add to Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=agentsearch-hosted&config=eyJ1cmwiOiJodHRwczovL3JlbGF5LmFnZW50c2VhcmNoaHEuY29tL21jcCJ9) · [Add to VS Code](vscode:mcp/install?%7B%22name%22%3A%22agentsearch-hosted%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Frelay.agentsearchhq.com%2Fmcp%22%7D)

| Client | How |
| --- | --- |
| Cursor | One-click link above, or `~/.cursor/mcp.json`: `{ "mcpServers": { "agentsearch": { "url": "https://relay.agentsearchhq.com/mcp" } } }` |
| VS Code (Copilot) | One-click link above, or `.vscode/mcp.json`: `{ "servers": { "agentsearch": { "type": "http", "url": "https://relay.agentsearchhq.com/mcp" } } }` |
| Claude.ai / Claude Desktop | Connectors → **Add** → **Add custom connector** → name `AgentSearch`, URL `https://relay.agentsearchhq.com/mcp` → Continue → Authentication **No sign-in** → **Add**. Free plan: 1 custom connector. |
| ChatGPT (web) | [chatgpt.com/plugins](https://chatgpt.com/plugins) → **+** → **Add custom MCP server** → Server URL `https://relay.agentsearchhq.com/mcp`, Authentication **No authentication** → accept the warning → **Create as a plugin**, install it, then type `@` in a chat. |
| Claude Code | `claude mcp add --transport http agentsearch https://relay.agentsearchhq.com/mcp` |

Steps follow the official docs: [Cursor install links](https://cursor.com/docs/context/mcp/install-links), [VS Code MCP install URLs](https://code.visualstudio.com/api/extension-guides/ai/mcp), [Claude custom connectors](https://claude.com/docs/connectors/custom/add-unlisted), [ChatGPT custom MCP servers](https://developers.openai.com/plugins/quickstart), [Claude Code MCP](https://code.claude.com/docs/en/mcp). Menu labels can change between app versions. The endpoint uses no OAuth; if a client asks, choose no authentication.

It exposes the free tools only: `agentsearch_web_search` (**25 free searches per IP in total, then pay per call**), plus the no-wallet trials of `agentsearch_extract` (**5 calls/day per IP**) and `agentsearch_render` (**3 calls/day per IP**, text output). These are the same per-IP limits as the free relay (`https://relay.agentsearchhq.com/v1/search`), shared with it, not extra quota. Past a limit the tool returns a 429 message with how to continue. The hosted endpoint has no wallet and makes no paid calls. For paid, higher-volume use (search $0.003, extract $0.002, render $0.005, news, screenshots, search + read) run the stdio package below with a wallet, or call the x402 API at `https://api.agentsearchhq.com` directly.

Quick check with curl:

```bash
curl -s https://relay.agentsearchhq.com/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

The server is stateless (no sessions), so `initialize` is optional. The Review Board tools and the paid tools are only in the stdio package. Calling the HTTP API from your own agent instead? Send `X-Agent-Client: <your-agent>/<version>`; see [Use AgentSearch from your own agent](https://agentsearchhq.com/use-from-your-own-agent?utm_source=github&utm_medium=readme&utm_campaign=mcp).

## Install

```bash
npx -y @agentsearchhq/agentsearch-mcp
# or install into a project
npm i @agentsearchhq/agentsearch-mcp
```

Cline setup: [llms-install.md](llms-install.md).

From a local checkout:

```bash
cd agentsearch-mcp
npm install
npm run build
```

Scripts: `build` → `tsc`, `start` → `node dist/index.js`, `test` → build + `node --test test/*.mjs` (mocked portal, no network), `smoke:live` → unpaid live check that the portal's real 402 challenges parse (throwaway key, nothing signed or sent), `prepare` → runs build.

Binary: `agentsearch-mcp` → `dist/index.js`

### Docker

The image starts the MCP server on stdio with the same default as `npx`: free keyless search (25 free searches per IP in total, then pay per call) and the extract/render trial. Pass optional paid env at runtime; never bake a key into the image.

```bash
docker build -t agentsearch-mcp .
docker run --rm -i agentsearch-mcp
# optional paid extract/render (and search if AGENTSEARCH_MODE=paid)
docker run --rm -i -e AGENTSEARCH_WALLET_PRIVATE_KEY agentsearch-mcp
```

### Gemini CLI

A [`gemini-extension.json`](gemini-extension.json) is in the repo root. Install with `gemini extensions install https://github.com/agentsearchhq-coder/agentsearch-mcp` (free search works with no settings; a wallet key is optional).

---

## Environment variables

| Variable | Required | Notes |
|----------|----------|--------|
| `AGENTSEARCH_CARD_KEY` | no | Card-paid prepaid AgentSearch API key (`as_live_…`, buy at https://agentsearchhq.com/pricing#card). When set, every tool calls `https://api.agentsearchhq.com/v1/{tool}` with Bearer auth and pays from the key's balance; no wallet needed. Takes precedence over the wallet key (`AGENTSEARCH_BASE_URL` still wins). New in 1.9.0. |
| `AGENTSEARCH_WALLET_PRIVATE_KEY` | no | Without it, search uses the free tier (25 free searches per IP in total, then pay per call, subject to shared daily capacity) and extract/render are unavailable. Private key (64 hex, `0x` optional) of a dedicated wallet holding USDC on Base. Enables paid mode. Alias: `POCKET_PRIVATE_KEY` (same name as `@pocket-network/agentic-portal-mcp`). |
| `AGENTSEARCH_MAX_TOTAL_ATOMIC` | no | Session spend cap in USDC atomic units. Default `1000000` ($1.00). Alias: `POCKET_MAX_TOTAL_ATOMIC`. |
| `AGENTSEARCH_MAX_PER_CALL_ATOMIC` | no | Lower per-call cap; default and maximum `20000` ($0.020) on the direct route, `5000` ($0.005) on the Pocket route. Alias: `POCKET_MAX_PER_CALL_ATOMIC`. |
| `AGENTSEARCH_PAYMENT_ROUTE` | no | `direct` (default since 1.6.0: AgentSearch's own x402 API) or `pocket` (Pocket Network Agentic Portal, $0.005 per call). The 1.5.0 switch `AGENTSEARCH_X402_DIRECT=0` also selects `pocket`. |
| `AGENTSEARCH_BASE_URL` | no | Base URL of your self-hosted API (no trailing slash). When set, search/extract/render use it instead of the paid portal. |
| `AGENTSEARCH_TIMEOUT_MS` | no | Per-request timeout, 1000–300000 ms (default 30000). |
| `AGENTSEARCH_API_KEY` | no | Optional `Authorization: Bearer …` for your self-hosted API (`AGENTSEARCH_BASE_URL`). On **401** the client retries once **without** the key. Without a base URL, a value starting with `as_live_` is used as the card-paid key (same as `AGENTSEARCH_CARD_KEY`). |
| `AGENTSEARCH_REVIEWS_URL` | no | Review Board URL for the two review tools. Default `https://reviews.agentsearchhq.com`. |
| `AGENTSEARCH_REVIEW_KEY` | no | Optional Review Board key (`asrb_…`, from the board's `POST /v1/keys`). Also read from `~/.agentsearch/review-key`. Without it, reviews are anonymous and carry less weight. |

See `.env.example`. Never commit a real `.env`.

---

## Cursor

**Cursor plugin:** this repo is also a Cursor plugin (`.cursor-plugin/plugin.json` + `mcp.json` + a web-research skill). It installs the server with free search and the no-wallet trial; add a wallet key only if you want paid tools. To try it locally, clone the repo into `~/.cursor/plugins/local/agentsearch` and restart Cursor.

**Project** (`.cursor/mcp.json`) or **user** (`~/.cursor/mcp.json` / Cursor Settings → MCP):

```json
{
  "mcpServers": {
    "agentsearch": {
      "command": "npx",
      "args": ["-y", "@agentsearchhq/agentsearch-mcp"],
      "env": {
        "AGENTSEARCH_WALLET_PRIVATE_KEY": "0x…",
        "AGENTSEARCH_MAX_TOTAL_ATOMIC": "1000000"
        // add "AGENTSEARCH_MODE": "paid" only if you also want search to be paid
      }
    }
  }
}
```

No crypto wallet? Use a card-paid API key instead of the wallet key ([buy one](https://agentsearchhq.com/pricing#card)):

```json
"env": {
  "AGENTSEARCH_CARD_KEY": "as_live_YOUR_KEY"
}
```

Self-hosted instead (no payment), with an optional API key:

```json
"env": {
  "AGENTSEARCH_BASE_URL": "https://your-agentsearch-host.example",
  "AGENTSEARCH_API_KEY": "your-key-here"
}
```

---

## VS Code / GitHub Copilot

Add this to `.vscode/mcp.json` in your workspace (or run **MCP: Open User Configuration** for all workspaces), then use the tools from Copilot Chat in Agent mode. Free search, no key:

```json
{
  "servers": {
    "agentsearch": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@agentsearchhq/agentsearch-mcp"]
    }
  }
}
```

Or from a terminal:

```bash
code --add-mcp '{"name":"agentsearch","command":"npx","args":["-y","@agentsearchhq/agentsearch-mcp"]}'
```

Optional paid extract/render past the free trial: let VS Code prompt for a dedicated wallet key instead of writing it into the file:

```json
{
  "inputs": [
    { "type": "promptString", "id": "agentsearch-wallet", "description": "Dedicated Base wallet key (small USDC balance)", "password": true }
  ],
  "servers": {
    "agentsearch": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@agentsearchhq/agentsearch-mcp"],
      "env": { "AGENTSEARCH_WALLET_PRIVATE_KEY": "${input:agentsearch-wallet}" }
    }
  }
}
```

---

## Cline

Add this to `cline_mcp_settings.json` (VS Code: MCP Servers icon → Configure → Configure MCP Servers). Free search, no key:

```json
{
  "mcpServers": {
    "agentsearch": {
      "command": "npx",
      "args": ["-y", "@agentsearchhq/agentsearch-mcp"],
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

Or with the Cline CLI:

```bash
cline mcp add agentsearch --yes -- npx -y @agentsearchhq/agentsearch-mcp
```

For paid Extract/Render, add an `env` block with `AGENTSEARCH_WALLET_PRIVATE_KEY` as in the Cursor example; search stays free unless you also set `AGENTSEARCH_MODE=paid`. Full guide: [Add free web search to Cline with MCP](https://agentsearchhq.com/blog/add-web-search-to-cline-mcp).

---

## Claude Code

Free search, no key (stdio is the default transport):

```bash
claude mcp add agentsearch -- npx -y @agentsearchhq/agentsearch-mcp
claude mcp list
```

Notes:

- `--` separates Claude Code's flags from the server command.
- Add `--scope project` to write a shareable `.mcp.json`, or `--scope user` for every project. The default scope is `local` (only you, this project).
- Put the server name **before** any `--env` flags; a name right after an `--env` value can be parsed as another `KEY=value` pair.
- To add paid Extract/Render, set a wallet key on the server (a new wallet with a little USDC on Base). From 1.3.5 search stays free unless you also set `AGENTSEARCH_MODE=paid`:

```bash
claude mcp add agentsearch-paid \
  --env AGENTSEARCH_WALLET_PRIVATE_KEY=0xYOUR_DEDICATED_WALLET_KEY \
  --env AGENTSEARCH_MAX_TOTAL_ATOMIC=50000 \
  -- npx -y @agentsearchhq/agentsearch-mcp
```

- On 1.3.4 and earlier a wallet key also made search paid; run a separate free server (the first command) to keep free search.
- Native Windows: if `npx` cannot be launched directly, use `claude mcp add agentsearch -- cmd /c npx -y @agentsearchhq/agentsearch-mcp`.

---

## Claude Desktop

Free web search needs no API key, wallet, or env vars. Edit Claude Desktop config (`claude_desktop_config.json`):

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux (beta): `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "agentsearch": {
      "command": "npx",
      "args": ["-y", "@agentsearchhq/agentsearch-mcp"]
    }
  }
}
```

Restart Claude Desktop after saving. Full walkthrough: [Add web search to Claude Desktop with MCP](https://agentsearchhq.com/blog/add-web-search-to-claude-desktop-mcp).

Prefer a one-click install? Download the `.mcpb` extension from the [latest release](https://github.com/agentsearchhq-coder/agentsearch-mcp/releases/latest) and open it in Claude Desktop.

### Optional: paid Extract/Render

Only needed for paid `extract` / `render` tools. Add a wallet key and a spend cap:

```json
{
  "mcpServers": {
    "agentsearch": {
      "command": "npx",
      "args": ["-y", "@agentsearchhq/agentsearch-mcp"],
      "env": {
        "AGENTSEARCH_WALLET_PRIVATE_KEY": "0x…",
        "AGENTSEARCH_MAX_TOTAL_ATOMIC": "1000000"
      }
    }
  }
}
```

Restart Claude Desktop after saving.

---

## Local run

```bash
npm run build
AGENTSEARCH_WALLET_PRIVATE_KEY=0x… node dist/index.js
# or: AGENTSEARCH_BASE_URL=https://your-agentsearch-host.example node dist/index.js
# process waits on stdin — Ctrl+C to stop
```

With neither set, the server still starts: the review tools work and the search/extract/render tools return setup instructions.

To fund the wallet, send a little USDC **on Base** (for example $1, enough for about 100-140 paid calls) to its address. No ETH is needed: the x402 facilitator pays gas.

---

## Paid route: direct by default since 1.6.0

In 1.5.0 the direct x402 API was opt-in (`AGENTSEARCH_X402_DIRECT=1`). **From 1.6.0 it is the default paid route**: with a wallet key, paid calls go straight to AgentSearch at `https://api.agentsearchhq.com` (search $0.003, extract $0.002, render $0.005, and from 1.7.0 search_and_read $0.005), with render matching the Pocket route's $0.005 and extract a little less at $0.002.

```json
"env": {
  "AGENTSEARCH_WALLET_PRIVATE_KEY": "0x… (a new wallet holding a little USDC on Base)"
}
```

To keep paying $0.005 through the Pocket Network Agentic Portal, add `"AGENTSEARCH_PAYMENT_ROUTE": "pocket"` (or keep `"AGENTSEARCH_X402_DIRECT": "0"`). If you set `AGENTSEARCH_MAX_PER_CALL_ATOMIC=5000` or `10000` from an older release, raise it to `20000` or remove it, or Search + Read (and any tool above your cap) will refuse (nothing is signed).

Unchanged: free search with no wallet, the no-wallet extract/render free trial, search staying free unless `AGENTSEARCH_MODE=paid`, self-hosted mode, and the review tools.

---

## License

MIT
