/**
 * GmailThread Resolver — autoload fallback for thread fields.
 *
 * Threads are populated by the co-derivation in root-resolver.ts.
 * This loader acts as a fallback for direct entity loads.
 */

import { Loader, Resolver, EntityInput, type LoaderName } from "@max/core";
import { GmailThread } from "../entities.js";
import { GmailContext } from "../context.js";

export const ThreadBasicLoader = Loader.entity({
  name: "gmail:thread:basic" as LoaderName,
  context: GmailContext,
  entity: GmailThread,
  strategy: "autoload",

  async load(ref, _ctx) {
    return EntityInput.create(ref, {});
  },
});

export const GmailThreadResolver = Resolver.for(GmailThread, {
  threadId: ThreadBasicLoader.field("threadId"),
  subject: ThreadBasicLoader.field("subject"),
  snippet: ThreadBasicLoader.field("snippet"),
  messageCount: ThreadBasicLoader.field("messageCount"),
  lastMessageDate: ThreadBasicLoader.field("lastMessageDate"),
});
