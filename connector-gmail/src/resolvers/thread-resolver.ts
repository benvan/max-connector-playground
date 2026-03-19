/**
 * GmailThread Resolver — Source + Derivation on threads.get(format=full).
 *
 * A SingleSource wraps threads.get, returning the full thread with all
 * message payloads. Two derivations extract from the same response:
 *   1. Thread fields (subject, snippet, messageCount, lastMessageDate)
 *   2. GmailMessage entities (fully hydrated — headers, body, everything)
 *
 * When Step.forAll(GmailThread).loadCollection("messages") fires:
 *   - The source calls threads.get once per thread (rate-limited)
 *   - The messages derivation creates all message entities
 *   - The thread fields derivation populates thread metadata as a co-derivation
 *
 * One API call per thread. Both entity types populated.
 */

import {
  Resolver,
  EntityInput,
  Loader,
  type SourceName,
  type LoaderName,
} from "@max/core";
import { GmailThread, GmailMessage } from "../entities.js";
import { GmailContext } from "../context.js";
import { GetThreadFull, type ThreadFullResponse } from "../operations.js";
import { parseMessageResponse } from "../body-utils.js";

// ============================================================================
// Source: threads.get(format=full)
// ============================================================================

const ThreadDataSource = Loader.singleSource({
  name: "gmail:thread:data" as SourceName,
  context: GmailContext,
  parent: GmailThread,

  async fetch(ref, env) {
    return env.ops.execute(GetThreadFull, { id: ref.id });
  },
});

// ============================================================================
// Derivation 1: Thread fields (co-derived when messages are loaded)
// ============================================================================

const ThreadFieldsLoader = Loader.deriveEntities(ThreadDataSource, {
  name: "gmail:thread:fields" as LoaderName,
  target: GmailThread,

  extract(data: ThreadFullResponse) {
    const messages = data.messages ?? [];
    const firstMsg = messages[0];
    const lastMsg = messages[messages.length - 1];

    // Subject from first message's headers
    const subjectHeader = firstMsg?.payload?.headers?.find(
      (h) => h.name.toLowerCase() === "subject",
    );
    const subject = subjectHeader?.value ?? "";

    // Last message date
    const lastMessageDate = lastMsg?.internalDate
      ? new Date(Number(lastMsg.internalDate)).toISOString()
      : "";

    return [
      EntityInput.create(GmailThread.ref(data.id), {
        threadId: data.id,
        subject,
        snippet: data.snippet ?? "",
        messageCount: messages.length,
        lastMessageDate,
      }),
    ];
  },
});

// ============================================================================
// Derivation 2: GmailMessage entities (fully hydrated from thread response)
// ============================================================================

const ThreadMessagesLoader = Loader.deriveEntities(ThreadDataSource, {
  name: "gmail:thread:messages" as LoaderName,
  target: GmailMessage,

  extract(data: ThreadFullResponse) {
    return (data.messages ?? []).map((msg) => {
      const parsed = parseMessageResponse(msg);

      return EntityInput.create(GmailMessage.ref(msg.id), {
        messageId: parsed.id,
        threadId: parsed.threadId,
        from: parsed.from,
        to: parsed.to,
        cc: parsed.cc,
        bcc: parsed.bcc,
        subject: parsed.subject,
        snippet: parsed.snippet,
        body: parsed.body,
        date: parsed.date,
        labelIds: parsed.labelIds,
      });
    });
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const GmailThreadResolver = Resolver.for(GmailThread, {
  threadId: ThreadFieldsLoader.field("threadId"),
  subject: ThreadFieldsLoader.field("subject"),
  snippet: ThreadFieldsLoader.field("snippet"),
  messageCount: ThreadFieldsLoader.field("messageCount"),
  lastMessageDate: ThreadFieldsLoader.field("lastMessageDate"),
  messages: ThreadMessagesLoader.field(),
});
