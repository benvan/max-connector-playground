/**
 * Gmail operations — typed API call tokens with rate limiting.
 *
 * Each operation wraps a single Gmail REST API call, giving the framework
 * visibility into every request (counting, rate limiting, replay, mocking).
 *
 * All operations share a concurrency limit of 25, keeping us well within
 * Gmail's 250 quota units/second (each call = 5 units → 125 units/s max).
 */

import { Operation, Limit } from "@max/core";
import { GmailContext } from "./context.js";

// ============================================================================
// Shared rate limit
// ============================================================================

const GmailApiLimit = Limit.concurrent("gmail:api", 25);

// ============================================================================
// Response types
// ============================================================================

export interface ProfileResponse {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId: string;
}

export interface LabelResponse {
  id: string;
  name: string;
  type: string;
}

export interface ThreadListResponse {
  threads: Array<{ id: string; snippet: string }>;
  nextPageToken?: string;
}

/** A single message within a threads.get(format=full) response. */
export interface ThreadMessageResponse {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    mimeType?: string;
    headers?: Array<{ name: string; value: string }>;
    body?: { data?: string; size?: number };
    parts?: Array<{
      mimeType?: string;
      body?: { data?: string; size?: number };
      parts?: Array<unknown>;
    }>;
  };
}

/** Full thread response from threads.get(format=full). */
export interface ThreadFullResponse {
  id: string;
  snippet: string;
  messages: ThreadMessageResponse[];
}

/** Single message response from messages.get(format=full). */
export interface MessageResponse {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    mimeType?: string;
    headers?: Array<{ name: string; value: string }>;
    body?: { data?: string; size?: number };
    parts?: Array<{
      mimeType?: string;
      body?: { data?: string; size?: number };
      parts?: Array<unknown>;
    }>;
  };
}

// ============================================================================
// Operations
// ============================================================================

export const GetProfile = Operation.define({
  name: "gmail:profile:get",
  context: GmailContext,
  limit: GmailApiLimit,
  async handle(_input: {}, env): Promise<ProfileResponse> {
    return env.ctx.api.getProfile();
  },
});

export const ListLabels = Operation.define({
  name: "gmail:labels:list",
  context: GmailContext,
  limit: GmailApiLimit,
  async handle(_input: {}, env): Promise<LabelResponse[]> {
    return env.ctx.api.listLabels();
  },
});

export const GetLabel = Operation.define({
  name: "gmail:label:get",
  context: GmailContext,
  limit: GmailApiLimit,
  async handle(input: { id: string }, env): Promise<LabelResponse> {
    return env.ctx.api.getLabel(input.id);
  },
});

export const ListThreadIds = Operation.define({
  name: "gmail:threads:list",
  context: GmailContext,
  limit: GmailApiLimit,
  async handle(input: { pageToken?: string }, env): Promise<ThreadListResponse> {
    return env.ctx.api.listThreadIds(input.pageToken);
  },
});

export const GetThreadFull = Operation.define({
  name: "gmail:thread:get-full",
  context: GmailContext,
  limit: GmailApiLimit,
  async handle(input: { id: string }, env): Promise<ThreadFullResponse> {
    const raw = await env.ctx.api.getThreadFull(input.id);
    return raw as unknown as ThreadFullResponse;
  },
});

export const GetMessage = Operation.define({
  name: "gmail:message:get",
  context: GmailContext,
  limit: GmailApiLimit,
  async handle(input: { id: string }, env): Promise<MessageResponse> {
    const msg = await env.ctx.api.getMessage(input.id);
    return msg as unknown as MessageResponse;
  },
});

// ============================================================================
// All operations (for ConnectorDef registration)
// ============================================================================

export const GmailOperations = [
  GetProfile,
  ListLabels,
  GetLabel,
  ListThreadIds,
  GetThreadFull,
  GetMessage,
] as const;
