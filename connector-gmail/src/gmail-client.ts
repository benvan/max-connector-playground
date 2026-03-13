/**
 * GmailClient — REST wrapper for the Gmail API v1.
 *
 * Includes throttle-based rate limiting (25 req/s default, adaptive on 429/403),
 * in-client token refresh, and batch message fetching.
 *
 * Key difference from the calendar connector: clientSecret is a CredentialHandle,
 * not a plain string. It's read from the credential store at start() time.
 *
 * Lifecycle: start() resolves all credential handles before any API calls.
 */

import type { CredentialHandle } from "@max/connector";
import { ErrNotStarted, ErrApiError, ErrTokenRefreshFailed } from "./errors.js";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

// ============================================================================
// Throttle — timestamp-based rate limiting (no timers, no event loop)
//
// Gmail limits: 250 quota units/second/user. messages.list = 5, messages.get = 5.
// Default interval: 40ms (25 req/s = 125 units/s) — comfortable headroom.
// ============================================================================

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class Throttle {
  private lastCall = 0;
  private intervalMs: number;

  constructor(intervalMs: number = 40) {
    this.intervalMs = intervalMs;
  }

  setInterval(ms: number): void {
    this.intervalMs = ms;
  }

  async wait(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastCall;
    if (elapsed < this.intervalMs) {
      await sleep(this.intervalMs - elapsed);
    }
    this.lastCall = Date.now();
  }
}

// ============================================================================
// Client
// ============================================================================

export class GmailClient {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private clientSecret: string | null = null;
  private tokenExpiresAt: number = 0;
  private readonly throttle = new Throttle(40);

  constructor(
    private readonly accessTokenHandle: CredentialHandle<string>,
    private readonly refreshTokenHandle: CredentialHandle<string>,
    private readonly clientId: string,
    private readonly clientSecretHandle: CredentialHandle<string>,
  ) {}

  async start(): Promise<void> {
    this.accessToken = await this.accessTokenHandle.get();
    this.refreshToken = await this.refreshTokenHandle.get();
    this.clientSecret = await this.clientSecretHandle.get();
    // Assume token may be expired — first request will refresh if needed
    this.tokenExpiresAt = 0;
  }

  // --------------------------------------------------------------------------
  // Token refresh
  // --------------------------------------------------------------------------

  private async ensureValidToken(): Promise<void> {
    if (this.accessToken && Date.now() < this.tokenExpiresAt - 60_000) {
      return; // Still valid (with 60s margin)
    }
    await this.refreshAccessToken();
  }

  private async refreshAccessToken(): Promise<void> {
    if (!this.refreshToken) {
      throw ErrTokenRefreshFailed.create({ reason: "No refresh token available" });
    }
    if (!this.clientSecret) {
      throw ErrTokenRefreshFailed.create({ reason: "No client secret available" });
    }

    const body = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      refresh_token: this.refreshToken,
      grant_type: "refresh_token",
    });

    const response = await fetch(TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    if (!response.ok) {
      const text = await response.text();
      throw ErrTokenRefreshFailed.create({ reason: `${response.status}: ${text}` });
    }

    const data = (await response.json()) as {
      access_token: string;
      expires_in: number;
      refresh_token?: string;
    };

    this.accessToken = data.access_token;
    this.tokenExpiresAt = Date.now() + data.expires_in * 1000;

    // Google may rotate the refresh token
    if (data.refresh_token) {
      this.refreshToken = data.refresh_token;
    }
  }

  private get headers(): Record<string, string> {
    if (!this.accessToken) throw ErrNotStarted.create({});
    return {
      Authorization: `Bearer ${this.accessToken}`,
      Accept: "application/json",
    };
  }

  // --------------------------------------------------------------------------
  // REST requests with rate limiting and retry
  // --------------------------------------------------------------------------

  async request<T>(path: string): Promise<T> {
    await this.ensureValidToken();
    await this.throttle.wait();

    const url = `${GMAIL_API}${path}`;
    const response = await fetch(url, { headers: this.headers });

    // 429 — respect Retry-After
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("Retry-After") ?? "5");
      await sleep(retryAfter * 1000);
      return this.request(path);
    }

    // 403 — exponential backoff for rate limit errors
    if (response.status === 403) {
      const body = await response.json().catch(() => ({})) as Record<string, unknown>;
      const error = body.error as { errors?: Array<{ reason?: string }> } | undefined;
      const reason = error?.errors?.[0]?.reason ?? "";

      if (reason === "rateLimitExceeded" || reason === "userRateLimitExceeded") {
        return this.retryWithBackoff(path);
      }

      throw ErrApiError.create({
        status: response.status,
        statusText: response.statusText,
      });
    }

    if (!response.ok) {
      throw ErrApiError.create({
        status: response.status,
        statusText: response.statusText,
      });
    }

    return response.json() as Promise<T>;
  }

  private async retryWithBackoff<T>(path: string, attempt: number = 0): Promise<T> {
    const maxRetries = 5;
    if (attempt >= maxRetries) {
      throw ErrApiError.create({ status: 403, statusText: "Rate limit exceeded after retries" });
    }

    const delayMs = Math.min(1000 * Math.pow(2, attempt), 32000);
    await sleep(delayMs);
    return this.request(path);
  }

  // --------------------------------------------------------------------------
  // Gmail API methods
  // --------------------------------------------------------------------------

  async getProfile(): Promise<{
    emailAddress: string;
    messagesTotal: number;
    threadsTotal: number;
    historyId: string;
  }> {
    return this.request("/users/me/profile");
  }

  async listLabels(): Promise<Array<{ id: string; name: string; type: string }>> {
    const data = await this.request<{
      labels?: Array<{ id: string; name: string; type: string }>;
    }>("/users/me/labels");
    return data.labels ?? [];
  }

  async listMessageIds(pageToken?: string): Promise<{
    messages: Array<{ id: string; threadId: string }>;
    nextPageToken?: string;
  }> {
    const params = new URLSearchParams({ maxResults: "500" });
    if (pageToken) params.set("pageToken", pageToken);

    const data = await this.request<{
      messages?: Array<{ id: string; threadId: string }>;
      nextPageToken?: string;
    }>(`/users/me/messages?${params}`);

    return {
      messages: data.messages ?? [],
      nextPageToken: data.nextPageToken,
    };
  }

  async getMessage(messageId: string): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>(
      `/users/me/messages/${messageId}?format=full`,
    );
  }

  async getMessagesBatch(messageIds: string[]): Promise<Record<string, unknown>[]> {
    const results: Record<string, unknown>[] = [];
    const BATCH_SIZE = 10;

    for (let i = 0; i < messageIds.length; i += BATCH_SIZE) {
      const batch = messageIds.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map((id) => this.getMessage(id)),
      );
      results.push(...batchResults);
    }

    return results;
  }

  // --------------------------------------------------------------------------
  // Health
  // --------------------------------------------------------------------------

  async health(): Promise<{ ok: boolean; error?: string }> {
    try {
      await this.ensureValidToken();
      await this.request<unknown>("/users/me/profile");
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }
}
