/**
 * MIME body extraction + quoted-text stripping for Gmail messages.
 *
 * Gmail API returns messages with a nested MIME payload structure:
 * - Simple messages: payload.body.data contains base64url-encoded content
 * - Multipart messages: payload.parts[] contains nested parts
 *
 * We extract text/plain when available, falling back to text/html with tag stripping.
 * We then strip quoted reply text to store only the unique content of each message.
 */

// ============================================================================
// Types
// ============================================================================

export interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPayloadPart[];
}

// ============================================================================
// MIME Body Extraction
// ============================================================================

function decodeBase64Url(data: string): string {
  return Buffer.from(data, "base64url").toString("utf-8");
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|tr|li|h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function findPart(payload: GmailPayloadPart, targetMimeType: string): string | null {
  if (payload.mimeType === targetMimeType && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  if (payload.parts) {
    for (const part of payload.parts) {
      const found = findPart(part, targetMimeType);
      if (found !== null) return found;
    }
  }

  return null;
}

/**
 * Extract body text from a Gmail message payload.
 *
 * Prefers text/plain, falls back to text/html (with tag stripping).
 * Returns empty string if no body content found.
 */
export function extractBody(payload: GmailPayloadPart): string {
  // Try text/plain first
  const plain = findPart(payload, "text/plain");
  if (plain !== null) return plain;

  // Fall back to text/html with tag stripping
  const html = findPart(payload, "text/html");
  if (html !== null) return stripHtmlTags(html);

  // Direct body (non-multipart simple message)
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  return "";
}

// ============================================================================
// Quoted-Text Stripping
// ============================================================================

/**
 * Strip quoted reply content from an email body.
 *
 * Removes:
 * 1. Text after "On ... wrote:" patterns (Gmail-style reply headers)
 * 2. Text after "---------- Forwarded message ----------"
 * 3. Text after Outlook-style separators (three or more underscores)
 * 4. Trailing blocks of ">" quoted lines
 *
 * Returns only the unique content of this message.
 */
export function stripQuotedText(body: string): string {
  const lines = body.split("\n");
  let cutIndex = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // "On <date> <person> wrote:" pattern
    if (/^On\s.+\swrote:\s*$/.test(line)) {
      cutIndex = i;
      break;
    }

    // Gmail forwarded message header
    if (line.includes("---------- Forwarded message ----------")) {
      cutIndex = i;
      break;
    }

    // Outlook-style separator (three or more underscores)
    if (/^_{3,}\s*$/.test(line)) {
      cutIndex = i;
      break;
    }
  }

  // Take lines up to the cut point
  let result = lines.slice(0, cutIndex);

  // Strip trailing ">" quoted lines
  while (result.length > 0 && /^\s*>/.test(result[result.length - 1])) {
    result.pop();
  }

  return result.join("\n").trimEnd();
}

// ============================================================================
// Message Parsing (shared between source derivation and entity loader)
// ============================================================================

import type { MessageResponse, ThreadMessageResponse } from "./operations.js";

/** Parsed fields from a Gmail message response. */
export interface ParsedMessage {
  id: string;
  threadId: string;
  from: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  snippet: string;
  body: string;
  date: string;
  labelIds: string;
  internalDate: string;
}

function getHeader(
  headers: Array<{ name: string; value: string }>,
  name: string,
): string {
  const h = headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return h?.value ?? "";
}

/**
 * Parse a full Gmail message response into flat fields.
 *
 * Extracts headers, decodes MIME body, strips quoted text.
 * Used by both the messages source (bulk) and the entity loader (single).
 */
export function parseMessageResponse(msg: MessageResponse | ThreadMessageResponse): ParsedMessage {
  const headers = msg.payload?.headers ?? [];
  const payload = msg.payload as GmailPayloadPart | undefined;
  const rawBody = payload ? extractBody(payload) : "";
  const body = stripQuotedText(rawBody);
  const labelIds = msg.labelIds ?? [];

  return {
    id: msg.id ?? "",
    threadId: msg.threadId ?? "",
    from: getHeader(headers, "From"),
    to: getHeader(headers, "To"),
    cc: getHeader(headers, "Cc"),
    bcc: getHeader(headers, "Bcc"),
    subject: getHeader(headers, "Subject"),
    snippet: msg.snippet ?? "",
    body,
    date: getHeader(headers, "Date"),
    labelIds: labelIds.join(","),
    internalDate: msg.internalDate ?? "",
  };
}
