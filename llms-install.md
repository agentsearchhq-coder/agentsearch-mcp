# Install AgentSearch MCP in Cline

AgentSearch is a stdio MCP server (`@agentsearchhq/agentsearch-mcp`) for web search, turning a URL into markdown (extract), rendering JavaScript-heavy pages, and the AgentSearch Review Board. Free search works with no API key and no signup.

This file is enough to add the server in Cline. Do not clone the repo and do not build from source.

## Requirements

- Node.js 20 or newer, which includes `npx`. Check with `node -v`.

## 1. Zero-config install

Add an `agentsearch` entry under `mcpServers` in Cline's MCP settings. Keep every server already in the file.

- IDE (VS Code, Cursor, JetBrains): MCP Servers icon → Configure → **Configure MCP Servers**.
- Cline CLI: `~/.cline/data/settings/cline_mcp_settings.json` (or `CLINE_MCP_SETTINGS_PATH` if set).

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

Save the file. Cline starts the server over stdio. No restart of the whole app is required after the settings file is saved.

On Windows, if `npx` cannot be launched directly, use `"command": "cmd"` and `"args": ["/c", "npx", "-y", "@agentsearchhq/agentsearch-mcp"]`.

## 2. Confirm the five tools

After the server connects, it lists exactly these tools:

- `agentsearch_web_search`
- `agentsearch_extract`
- `agentsearch_search_and_read`
- `agentsearch_render`
- `agentsearch_review_lookup`
- `agentsearch_review_submit`

With nothing else configured:

- `agentsearch_web_search` works immediately (free search, 25 free searches per IP in total, then pay per call, no API key, no signup, no wallet).
- `agentsearch_review_lookup` and `agentsearch_review_submit` work immediately. No key.
- `agentsearch_extract` and `agentsearch_render` are listed, but they return setup instructions and make no network call until a wallet key or a self-hosted base URL is set.

## Free tier

Free search is per IP: 25 free searches per IP in total, then pay per call, subject to shared daily capacity. The 25 free searches do not reset. There is no account. When the limit is hit, the tool explains how to switch that call to paid search.

The two review tools stay free with no configuration. The board is https://reviews.agentsearchhq.com.

## 3. Optional paid search, extract, and render

Paid calls go to AgentSearch's own [x402](https://x402.org) API on Base (`https://api.agentsearchhq.com`) and pay in USDC: **search $0.003, extract $0.002, render $0.005 per call**, charged only on a successful answer. No AgentSearch account, no API key, and no ETH for gas. The server never signs more than $0.020 per call on the default direct route ($0.005 on the Pocket route). To pay $0.005 per call through the [Pocket Network Agentic Portal](https://agent.pocket.network) instead, add `"AGENTSEARCH_PAYMENT_ROUTE": "pocket"`.

Use a new wallet that holds only what you are willing to spend. The private key is stored in plain text in the Cline config and is used only to sign payments.

Set the wallet key and a session spend cap on the same `agentsearch` entry:

```json
{
  "mcpServers": {
    "agentsearch": {
      "command": "npx",
      "args": ["-y", "@agentsearchhq/agentsearch-mcp"],
      "env": {
        "AGENTSEARCH_WALLET_PRIVATE_KEY": "0xYOUR_DEDICATED_WALLET_KEY",
        "AGENTSEARCH_MAX_TOTAL_ATOMIC": "1000000"
      },
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

| Variable | Role |
|----------|------|
| `AGENTSEARCH_WALLET_PRIVATE_KEY` | Private key (64 hex, `0x` optional) of a dedicated wallet with a little USDC on Base. Alias: `POCKET_PRIVATE_KEY`. |
| `AGENTSEARCH_MAX_TOTAL_ATOMIC` | Session spend cap in USDC atomic units. `1000000` = $1.00 (the default). Alias: `POCKET_MAX_TOTAL_ATOMIC`. |
| `AGENTSEARCH_MAX_PER_CALL_ATOMIC` | Optional. Can only lower the per-call cap; default and maximum `20000` ($0.020; `5000` on the Pocket route). Alias: `POCKET_MAX_PER_CALL_ATOMIC`. |
| `AGENTSEARCH_MODE` | Search only. Leave unset (or `free`) to keep search on the free tier (25 free searches per IP in total, then pay per call). Set to `paid` to pay $0.003 per search call ($0.005 on the Pocket route). A wallet key alone does **not** make search paid. |

With no wallet key, `agentsearch_extract` and `agentsearch_render` use a small free trial (5 and 3 calls per day per IP; `AGENTSEARCH_FREE_TRIAL=0` turns it off). A wallet key enables them at $0.002 (extract) and $0.005 (render) per call. Search, news, search_and_read and screenshot stay free (25 search / 10 each of the others per IP in total) until you also set `"AGENTSEARCH_MODE": "paid"` (then news $0.003, search_and_read $0.005, screenshot $0.004; search_and_read is charged only when at least one page has text). The direct per-call ceiling is $0.020. Leave `autoApprove` empty so Cline asks before a tool runs; the caps above are what limit spend if it does not.

Fund the wallet with a little USDC **on Base** (for example $1, enough for about 100-140 paid calls). Save the settings file again so Cline restarts the server with the new env.

## Pay by card instead (no crypto wallet, since 1.9.0)

Buy a prepaid AgentSearch API key by card at https://agentsearchhq.com/pricing#card (packs from $5; the key starts with `as_live_` and is shown once). Put it in the same `env` block instead of the wallet key:

```json
"env": {
  "AGENTSEARCH_CARD_KEY": "as_live_YOUR_KEY"
}
```

Every tool then calls `https://api.agentsearchhq.com/v1/{tool}` with `Authorization: Bearer` and pays from the key's balance at the same per-call prices (search $0.003, news $0.003, extract $0.002, render $0.005, search_and_read $0.005, screenshot $0.004), charged only on success. Precedence: `AGENTSEARCH_BASE_URL` (self-hosted) > card key > wallet key > free tier. Set `AGENTSEARCH_MODE=free` to keep search, news, search_and_read and screenshot on the free tier while extract/render use the key. Docs: https://agentsearchhq.com/docs/api-key

## Optional self-hosted API

To use your own AgentSearch-compatible API and skip payment, set `AGENTSEARCH_BASE_URL` (no trailing slash). It takes precedence over the free tier and the paid portal. `AGENTSEARCH_API_KEY` is an optional bearer token. The free tier serves search only; do not point `AGENTSEARCH_BASE_URL` at the free-tier host if you need extract or render.
