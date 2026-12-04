#!/usr/bin/env node
/**
 * AgentSearch MCP server — stdio transport.
 * Tools: agentsearch_web_search, agentsearch_extract, agentsearch_render, agentsearch_search_and_read, agentsearch_news_search, agentsearch_screenshot,
 *        agentsearch_review_lookup, agentsearch_review_submit
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { backendMode, searchMode } from "./backend.js";
import { hasWalletKey } from "./pocket.js";
import { paidRoute } from "./route.js";
import { loadReviewsConfig } from "./reviews-client.js";
import { createServer } from "./server.js";
import { cardKeyFingerprint, cardKeySource, readCardKey } from "./cardkey.js";

async function main(): Promise<void> {
  const server = createServer();

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // stdout is reserved for MCP JSON-RPC; log to stderr only
  // Never log the wallet key; only the mode.
  const search = backendMode("search");
  // 1.9.0: card-paid API key. Log only its source env var and a short hash, never the key.
  let keyNote = "";
  if (backendMode("extract") === "api-key") {
    try {
      const k = readCardKey();
      keyNote = k ? `card-paid API key from ${cardKeySource()} (${cardKeyFingerprint(k)}): calls go to https://api.agentsearchhq.com/v1/{tool} and pay from the key's balance${search === "api-key" ? "" : "; search, news, search_and_read and screenshot stay on the free tier (AGENTSEARCH_MODE=free)"}` : "";
    } catch {
      keyNote = "AGENTSEARCH_CARD_KEY/AGENTSEARCH_API_KEY is set but is not a valid AgentSearch API key (as_live_...): paid calls will return an error until it is fixed";
    }
  }
  const base = keyNote ? keyNote :
    search === "self-hosted"
      ? `base=${process.env.AGENTSEARCH_BASE_URL!.trim().replace(/\/+$/, "")}`
      : searchMode() === "invalid"
        ? "AGENTSEARCH_MODE is invalid (use free, paid or auto): search calls will return an error until it is fixed"
        : paidRoute() === "invalid"
          ? "AGENTSEARCH_PAYMENT_ROUTE is invalid (use direct or pocket): paid calls will return an error until it is fixed"
        : search === "direct" || (search === "free-relay" && backendMode("extract") === "direct" && hasWalletKey())
          ? `paid route: AgentSearch's own x402 API on Base (search $0.003 when AGENTSEARCH_MODE=paid, extract $0.002, render $0.005; AGENTSEARCH_PAYMENT_ROUTE=pocket for the Pocket portal)${search === "direct" ? "" : "; search stays on the free tier"}`
        : search === "pocket"
          ? "search: pay-per-call via Pocket portal (x402, USDC on Base, AGENTSEARCH_PAYMENT_ROUTE=pocket) because AGENTSEARCH_MODE opts in; extract/render pay per call too"
          : hasWalletKey()
            ? "search: AgentSearch free tier (25 free searches per IP in total, then pay per call, subject to shared daily capacity; set AGENTSEARCH_MODE=paid to pay for search); extract/render: pay-per-call via Pocket portal (x402, USDC on Base, AGENTSEARCH_PAYMENT_ROUTE=pocket)"
            : "no wallet key or AGENTSEARCH_BASE_URL: search uses the AgentSearch free tier (25 free searches per IP in total, then pay per call, subject to shared daily capacity); extract/render: free trial (5/3 calls per day per IP) unless AGENTSEARCH_FREE_TRIAL=0";
  console.error(
    `agentsearch-mcp listening on stdio (${base}; reviews=${loadReviewsConfig().baseUrl})`
  );
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`agentsearch-mcp failed to start: ${message}`);
  process.exit(1);
});
