/**
 * GmailMessage Resolver — entity loader fallback for direct message loads.
 *
 * Messages are normally populated by the thread-level co-derivation in
 * thread-resolver.ts (from threads.get). This entity loader is a fallback
 * for when the framework needs to load a single message directly by ref.
 */

import { Loader, Resolver, EntityInput, type LoaderName } from "@max/core";
import { GmailMessage } from "../entities.js";
import { GmailContext } from "../context.js";
import { GetMessage } from "../operations.js";
import { parseMessageResponse } from "../body-utils.js";

export const MessageContentLoader = Loader.entity({
  name: "gmail:message:content" as LoaderName,
  context: GmailContext,
  entity: GmailMessage,
  strategy: "autoload",

  async load(ref, env) {
    const msg = await env.ops.execute(GetMessage, { id: ref.id });
    const parsed = parseMessageResponse(msg);

    return EntityInput.create(ref, {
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
  },
});

export const GmailMessageResolver = Resolver.for(GmailMessage, {
  messageId: MessageContentLoader.field("messageId"),
  threadId: MessageContentLoader.field("threadId"),
  from: MessageContentLoader.field("from"),
  to: MessageContentLoader.field("to"),
  cc: MessageContentLoader.field("cc"),
  bcc: MessageContentLoader.field("bcc"),
  subject: MessageContentLoader.field("subject"),
  snippet: MessageContentLoader.field("snippet"),
  body: MessageContentLoader.field("body"),
  date: MessageContentLoader.field("date"),
  labelIds: MessageContentLoader.field("labelIds"),
});
