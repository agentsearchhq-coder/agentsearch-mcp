/** Card-paid API key constants and wording (no imports, so any module can use them without cycles). */
export const CARD_KEY_ENV_VAR = "AGENTSEARCH_CARD_KEY";
export const LEGACY_API_KEY_ENV_VAR = "AGENTSEARCH_API_KEY";
export const CARD_KEY_PREFIX = "as_live_";
export const BUY_KEY_URL = "https://agentsearchhq.com/pricing#card";
/** Same page with a conversion marker; used only in the free-limit / setup messages (1.9.1). */
export const BUY_KEY_URL_CAP = "https://agentsearchhq.com/pricing?utm_source=agentsearch-mcp&utm_medium=limit-message&utm_campaign=cardkey-first#card";
export const API_KEY_DOCS_URL = "https://agentsearchhq.com/docs/api-key";
/** Optional override of the API host for the card key (https only, or localhost for tests). */
export const CARD_KEY_URL_ENV_VAR = "AGENTSEARCH_API_URL";

/** One sentence pointing at the card option, shared by tool descriptions and free-limit messages. */
export const CARD_KEY_SENTENCE = `Easiest way to keep going, no crypto wallet needed: buy a prepaid AgentSearch API key by card (${BUY_KEY_URL_CAP}, packs from $5; same per-call prices, charged only on success), set ${CARD_KEY_ENV_VAR}=as_live_... in the env block of this MCP server, then restart the client: every tool then uses your key's balance.`;


/** Free-relay limit hit while a card key is configured: only AGENTSEARCH_MODE=free keeps these tools on the free relay. */
export const MODE_FREE_WITH_CARD_KEY = `An AgentSearch API key is configured, but AGENTSEARCH_MODE=free keeps search, news, search_and_read and screenshot on the free tier. Remove AGENTSEARCH_MODE=free (or set it to paid) in the env block of this MCP server and restart the client to pay per call from your key's balance.`;

/** Tool-description sentence: what changes when a card key is set. */
export function cardKeyToolSentence(path: string, price: string): string {
  return `With a card-paid AgentSearch API key (${CARD_KEY_ENV_VAR}=as_live_..., bought by card at ${BUY_KEY_URL}; no wallet) it calls https://api.agentsearchhq.com/v1/${path} and pays ${price} per call from the key's prepaid balance instead (charged only on success; the result shows the charge and remaining balance).`;
}
