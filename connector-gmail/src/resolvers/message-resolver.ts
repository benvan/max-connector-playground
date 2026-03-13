/**
 * GmailMessage Resolver — autoload fallback for message fields.
 *
 * Messages are populated by the derivation in root-resolver.ts.
 * This loader acts as a fallback for direct entity loads.
 */

import { Loader, Resolver, EntityInput, type LoaderName } from "@max/core";
import { GmailMessage } from "../entities.js";
import { GmailContext } from "../context.js";

export const MessageBasicLoader = Loader.entity({
  name: "gmail:message:basic" as LoaderName,
  context: GmailContext,
  entity: GmailMessage,
  strategy: "autoload",

  async load(ref, _ctx) {
    return EntityInput.create(ref, {});
  },
});

export const GmailMessageResolver = Resolver.for(GmailMessage, {
  thread: MessageBasicLoader.field("thread"),
  messageId: MessageBasicLoader.field("messageId"),
  threadId: MessageBasicLoader.field("threadId"),
  from: MessageBasicLoader.field("from"),
  to: MessageBasicLoader.field("to"),
  cc: MessageBasicLoader.field("cc"),
  bcc: MessageBasicLoader.field("bcc"),
  subject: MessageBasicLoader.field("subject"),
  snippet: MessageBasicLoader.field("snippet"),
  body: MessageBasicLoader.field("body"),
  date: MessageBasicLoader.field("date"),
  labelIds: MessageBasicLoader.field("labelIds"),
});
