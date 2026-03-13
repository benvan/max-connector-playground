/**
 * GmailRoot Resolver — Labels collection, messages source + thread co-derivation.
 *
 * Core architecture: a single PaginatedSource paginates through messages.list,
 * fetches full message content for each page, then two derivations extract:
 *   1. GmailMessage entities (primary)
 *   2. GmailThread entities (co-derivation — grouped by threadId, free)
 *
 * This avoids the m*n cost of a hierarchical threads→messages graph walk.
 * The sync plan only needs a step for "messages" — threads are automatic.
 */

import {
  Resolver,
  EntityInput,
  Loader,
  Page,
  SourcePage,
  type SourceName,
  type LoaderName,
} from "@max/core";
import {
  GmailRoot,
  GmailLabel,
  GmailMessage,
  GmailThread,
} from "../entities.js";
import { GmailContext } from "../context.js";
import { stableId } from "../id-utils.js";
import { extractBody, stripQuotedText, type GmailPayloadPart } from "../body-utils.js";

// ============================================================================
// Helpers
// ============================================================================

function extractHeaders(msg: Record<string, unknown>): {
  from: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  date: string;
} {
  const payload = msg.payload as {
    headers?: Array<{ name: string; value: string }>;
  } | undefined;
  const headers = payload?.headers ?? [];

  const get = (name: string): string => {
    const h = headers.find(
      (h) => h.name.toLowerCase() === name.toLowerCase(),
    );
    return h?.value ?? "";
  };

  return {
    from: get("From"),
    to: get("To"),
    cc: get("Cc"),
    bcc: get("Bcc"),
    subject: get("Subject"),
    date: get("Date"),
  };
}

// ============================================================================
// Source data shape
// ============================================================================

interface ParsedMessage {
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

interface MessagesPageData {
  messages: ParsedMessage[];
}

// ============================================================================
// Root basic loader (entity — autoload fallback for scalar fields)
// ============================================================================

export const RootBasicLoader = Loader.entity({
  name: "gmail:root:basic" as LoaderName,
  context: GmailContext,
  entity: GmailRoot,
  strategy: "autoload",

  async load(ref, ctx) {
    const profile = await ctx.api.getProfile();
    return EntityInput.create(ref, { email: profile.emailAddress ?? "" });
  },
});

// ============================================================================
// Labels collection loader (single page — Gmail typically has <100 labels)
// ============================================================================

export const LabelsLoader = Loader.collection({
  name: "gmail:root:labels" as LoaderName,
  context: GmailContext,
  entity: GmailRoot,
  target: GmailLabel,

  async load(_ref, _page, ctx) {
    try {
      const labels = await ctx.api.listLabels();

      const items = labels.map((label) => {
        const id = stableId("label", label.id);
        return EntityInput.create(GmailLabel.ref(id), {
          labelId: label.id,
          name: label.name,
          type: label.type,
        });
      });

      return Page.from(items, false, undefined);
    } catch {
      return Page.from([], false, undefined);
    }
  },
});

// ============================================================================
// Messages paginated source
//
// One source, one pagination pass through messages.list.
// Each page: list IDs → batch fetch full messages → parse.
// ============================================================================

const MessagesPageSource = Loader.paginatedSource({
  name: "gmail:root:messages-page" as SourceName,
  context: GmailContext,
  parent: GmailRoot,

  async fetch(_ref, page, ctx) {
    // 1. Get a page of message IDs
    const listResult = await ctx.api.listMessageIds(page.cursor);

    if (listResult.messages.length === 0) {
      return SourcePage.from<MessagesPageData>(
        { messages: [] },
        false,
        undefined,
      );
    }

    // 2. Fetch full content for each message in this page
    const fullMessages = await ctx.api.getMessagesBatch(
      listResult.messages.map((m) => m.id),
    );

    // 3. Parse each message
    const parsed: ParsedMessage[] = fullMessages.map((msg) => {
      const headers = extractHeaders(msg);
      const payload = msg.payload as GmailPayloadPart | undefined;
      const rawBody = payload ? extractBody(payload) : "";
      const body = stripQuotedText(rawBody);
      const labelIds = (msg.labelIds as string[] | undefined) ?? [];

      return {
        id: (msg.id as string) ?? "",
        threadId: (msg.threadId as string) ?? "",
        from: headers.from,
        to: headers.to,
        cc: headers.cc,
        bcc: headers.bcc,
        subject: headers.subject,
        snippet: (msg.snippet as string) ?? "",
        body,
        date: headers.date,
        labelIds: labelIds.join(","),
        internalDate: (msg.internalDate as string) ?? "",
      };
    });

    const hasMore = !!listResult.nextPageToken;
    return SourcePage.from<MessagesPageData>(
      { messages: parsed },
      hasMore,
      listResult.nextPageToken,
    );
  },
});

// ============================================================================
// Primary derivation: GmailMessage entities
// ============================================================================

export const MessagesLoader = Loader.deriveEntities(MessagesPageSource, {
  name: "gmail:root:messages" as LoaderName,
  target: GmailMessage,

  extract(data: MessagesPageData) {
    return data.messages.map((m) => {
      const id = stableId("message", m.id);
      const threadRef = GmailThread.ref(stableId("thread", m.threadId));

      return EntityInput.create(GmailMessage.ref(id), {
        thread: threadRef,
        messageId: m.id,
        threadId: m.threadId,
        from: m.from,
        to: m.to,
        cc: m.cc,
        bcc: m.bcc,
        subject: m.subject,
        snippet: m.snippet,
        body: m.body,
        date: m.date,
        labelIds: m.labelIds,
      });
    });
  },
});

// ============================================================================
// Co-derivation: GmailThread entities (derived for free from same source)
//
// Groups messages by threadId within each page. Cross-page dedup is handled
// by the engine's upsert semantics — later stores update existing records.
// ============================================================================

export const ThreadsLoader = Loader.deriveEntities(MessagesPageSource, {
  name: "gmail:root:threads" as LoaderName,
  target: GmailThread,

  extract(data: MessagesPageData) {
    const threadMap = new Map<
      string,
      {
        threadId: string;
        subject: string;
        snippet: string;
        messageCount: number;
        lastMessageDate: string;
        lastInternalDate: string;
      }
    >();

    for (const m of data.messages) {
      const existing = threadMap.get(m.threadId);
      if (!existing) {
        threadMap.set(m.threadId, {
          threadId: m.threadId,
          subject: m.subject,
          snippet: m.snippet,
          messageCount: 1,
          lastMessageDate: m.date,
          lastInternalDate: m.internalDate,
        });
      } else {
        existing.messageCount += 1;
        // Keep the most recent message's metadata
        if (m.internalDate > existing.lastInternalDate) {
          existing.snippet = m.snippet;
          existing.lastMessageDate = m.date;
          existing.lastInternalDate = m.internalDate;
        }
      }
    }

    return Array.from(threadMap.values()).map((t) => {
      const id = stableId("thread", t.threadId);
      return EntityInput.create(GmailThread.ref(id), {
        threadId: t.threadId,
        subject: t.subject,
        snippet: t.snippet,
        messageCount: t.messageCount,
        lastMessageDate: t.lastMessageDate,
      });
    });
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const GmailRootResolver = Resolver.for(GmailRoot, {
  email: RootBasicLoader.field("email"),
  labels: LabelsLoader.field(),
  messages: MessagesLoader.field(),
  threads: ThreadsLoader.field(),
});
