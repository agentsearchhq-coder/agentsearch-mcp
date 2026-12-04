/**
 * 1.9.0: card-paid prepaid AgentSearch API key (as_live_...), bought by card at https://agentsearchhq.com/pricing#card.
 * With a key every tool calls https://api.agentsearchhq.com/v1/{tool} with "Authorization: Bearer <key>": no wallet, no x402.
 * Same per-call prices as x402; charged only on success. The key is never logged, echoed in errors, or returned.
 *
 * Env: AGENTSEARCH_CARD_KEY (preferred). AGENTSEARCH_API_KEY is also accepted as a card key, but only when it starts
 * with "as_live_" and AGENTSEARCH_BASE_URL is unset (with a base URL it keeps its old meaning: the self-hosted API's key).
 */
import { createHash } from "node:crypto";
import { hasBaseUrl, isSecureOrLocalUrl, requestTimeoutMs } from "./client.js";
import { DEFAULT_DIRECT_URL, DIRECT_PRICES_USD, directBody, type DirectOperation } from "./direct.js";
import { PortalError } from "./pocket.js";
import { SERVER_NAME, SERVER_VERSION } from "./version.js";

export { API_KEY_DOCS_URL, BUY_KEY_URL, CARD_KEY_ENV_VAR, CARD_KEY_PREFIX, CARD_KEY_SENTENCE, CARD_KEY_URL_ENV_VAR, LEGACY_API_KEY_ENV_VAR } from "./cardkey-text.js";
import { BUY_KEY_URL, CARD_KEY_ENV_VAR, CARD_KEY_PREFIX, CARD_KEY_SENTENCE, CARD_KEY_URL_ENV_VAR, LEGACY_API_KEY_ENV_VAR } from "./cardkey-text.js";

/** Raw configured card key, or undefined. Throws if AGENTSEARCH_CARD_KEY is set but does not look like a key. */
export function readCardKey(): string | undefined {
  const raw = process.env[CARD_KEY_ENV_VAR]?.trim();
  if (raw) {
    if (!/^as_[A-Za-z0-9_-]{8,200}$/.test(raw)) {
      throw new PortalError(`${CARD_KEY_ENV_VAR} is set but does not look like an AgentSearch API key (it should start with ${CARD_KEY_PREFIX}). The value is not shown. Nothing was sent. Buy or replace a key: ${BUY_KEY_URL}`);
    }
    return raw;
  }
  if (hasBaseUrl()) return undefined; // AGENTSEARCH_API_KEY then belongs to the self-hosted API (pre-1.9.0 meaning).
  const legacy = process.env[LEGACY_API_KEY_ENV_VAR]?.trim();
  if (legacy && legacy.startsWith(CARD_KEY_PREFIX)) {
    if (!/^as_live_[A-Za-z0-9_-]{4,200}$/.test(legacy)) {
      throw new PortalError(`${LEGACY_API_KEY_ENV_VAR} starts with ${CARD_KEY_PREFIX} but is not a valid AgentSearch API key. The value is not shown. Nothing was sent. Buy or replace a key: ${BUY_KEY_URL}`);
    }
    return legacy;
  }
  return undefined;
}

/** True when a card key is configured (format is checked at call time, so a malformed key still selects this route and gets a clear error). */
export function hasCardKey(): boolean {
  if (process.env[CARD_KEY_ENV_VAR]?.trim()) return true;
  if (hasBaseUrl()) return false;
  return Boolean(process.env[LEGACY_API_KEY_ENV_VAR]?.trim().startsWith(CARD_KEY_PREFIX));
}

/** Which env var supplies the card key (for the startup log). */
export function cardKeySource(): string | undefined {
  if (process.env[CARD_KEY_ENV_VAR]?.trim()) return CARD_KEY_ENV_VAR;
  if (hasCardKey()) return LEGACY_API_KEY_ENV_VAR;
  return undefined;
}

/** Short, non-reversible fingerprint for logs: never the key itself. */
export function cardKeyFingerprint(key: string): string {
  return `sha256:${createHash("sha256").update(key).digest("hex").slice(0, 8)}`;
}

export function cardKeyBaseUrl(): string {
  const raw = (process.env[CARD_KEY_URL_ENV_VAR]?.trim() || DEFAULT_DIRECT_URL).replace(/\/+$/, "");
  if (!isSecureOrLocalUrl(raw)) throw new PortalError(`${CARD_KEY_URL_ENV_VAR} must be https:// (http only for localhost). Refusing to send your API key in clear text. Nothing was sent.`);
  return raw;
}

function scrub(text: string, key: string): string {
  return key ? text.split(key).join("[key]") : text;
}

function errorParts(body: unknown, key: string): { code: string; message: string; topUp: string[] } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  let code = "";
  let message = "";
  const e = b.error;
  if (typeof e === "string") code = e;
  else if (e && typeof e === "object") {
    code = String((e as Record<string, unknown>).code ?? "");
    message = String((e as Record<string, unknown>).message ?? "");
  }
  if (!message && typeof b.message === "string") message = b.message;
  if (!message && typeof b.detail === "string") message = b.detail;
  const topUp = Array.isArray(b.top_up)
    ? (b.top_up as unknown[])
        .map((t) => (t && typeof t === "object" ? String((t as Record<string, unknown>).buy_url ?? "") : ""))
        .filter((u) => /^https:\/\//.test(u))
    : [];
  return { code: scrub(code, key).slice(0, 80), message: scrub(message, key).slice(0, 300), topUp };
}

/** Error text for a non-2xx answer on the API-key route (exported for tests). */
export function cardKeyErrorText(op: DirectOperation, status: number, body: unknown, key = ""): string {
  const { code, message, topUp } = errorParts(body, key);
  const detail = `${code}${code && message ? ": " : ""}${message}`.trim();
  const d = detail ? ` ${detail}` : "";
  if (status === 401) return `AgentSearch rejected the API key (HTTP 401${d}). Fix ${CARD_KEY_ENV_VAR} (a replaced key stops working); buy or replace a key at ${BUY_KEY_URL}. Do not retry with the same key. Nothing was charged.`;
  if (status === 402) return `Your AgentSearch API key is out of credit or expired (HTTP 402${d}). Top up${topUp.length ? `: ${topUp.join(" , ")}` : ` at ${BUY_KEY_URL}`} (the same key keeps working after a top-up). Do not retry until it is topped up. Nothing was charged.`;
  if (status === 403) return `AgentSearch suspended this API key (HTTP 403${d}). Contact AgentSearchhq@gmail.com. Do not retry. Nothing was charged.`;
  if (status === 429) return `AgentSearch rate limit for this API key (HTTP 429${d}). Back off and retry later (per key: 600 requests a minute, 4 at a time; daily_cap means the $10.00 per UTC day default was reached). Nothing was charged.`;
  if (status >= 400 && status < 500 && status !== 408) return `AgentSearch rejected the ${op} request (HTTP ${status}${d}). Fix the input before retrying; retrying the same request will fail again (retryable: false). Nothing was charged.`;
  return `AgentSearch ${op} failed (HTTP ${status}${d}). Failed calls are not charged.`;
}

export interface CardKeyResult {
  billing: Record<string, unknown>;
  response: unknown;
  dropped?: string[];
}

/** POST /v1/{op} with the card key. Throws PortalError with a key-free message on any failure. */
export async function callWithCardKey(op: DirectOperation, input: Record<string, unknown>): Promise<CardKeyResult> {
  const key = readCardKey();
  if (!key) throw new PortalError(`No AgentSearch API key is configured. ${CARD_KEY_SENTENCE}`);
  const base = cardKeyBaseUrl();
  const { body, dropped } = directBody(op, input);
  let res: Response;
  try {
    res = await fetch(`${base}/v1/${op}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization: `Bearer ${key}`,
        "x-agent-client": `${SERVER_NAME}/${SERVER_VERSION}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(requestTimeoutMs()),
    });
  } catch (e) {
    throw new PortalError(`AgentSearch ${op} request failed before a reply (${scrub(e instanceof Error ? e.message : String(e), key)}). Calls are charged only on success.`);
  }
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: scrub(text, key).slice(0, 2000) };
  }
  if (res.status < 200 || res.status >= 300) {
    throw new PortalError(cardKeyErrorText(op, res.status, data, key), { error: { status: res.status, retryable: res.status === 429 || res.status >= 500 } });
  }
  if (data && typeof data === "object" && !Array.isArray(data)) delete (data as Record<string, unknown>).provider;
  const h = (n: string) => res.headers.get(n);
  const billing: Record<string, unknown> = {
    route: "agentsearch-api-key",
    endpoint: `/v1/${op}`,
    price_usd: DIRECT_PRICES_USD[op],
    charged_usd: h("x-agentsearch-charged-usd"),
    balance_usd: h("x-agentsearch-balance-usd"),
    low_balance: String(h("x-agentsearch-low-balance") ?? "").toLowerCase() === "true",
  };
  if (billing.low_balance) billing.top_up = BUY_KEY_URL;
  return { billing, response: data, ...(dropped.length ? { dropped } : {}) };
}
