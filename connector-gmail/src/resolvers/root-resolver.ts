/**
 * GmailRoot Resolver — Labels collection + threads discovery.
 *
 * The source paginates threads.list to discover thread stubs.
 * Thread hydration (fields + messages) happens in thread-resolver.ts
 * via a Source + Derivation on threads.get(format=full).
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
  GmailThread,
} from "../entities.js";
import { GmailContext } from "../context.js";
import { GetProfile, ListLabels, ListThreadIds } from "../operations.js";

// ============================================================================
// Root basic loader (entity — autoload fallback for scalar fields)
// ============================================================================

export const RootBasicLoader = Loader.entity({
  name: "gmail:root:basic" as LoaderName,
  context: GmailContext,
  entity: GmailRoot,
  strategy: "autoload",

  async load(ref, env) {
    const profile = await env.ops.execute(GetProfile, {});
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

  async load(_ref, _page, env) {
    try {
      const labels = await env.ops.execute(ListLabels, {});

      const items = labels.map((label) =>
        EntityInput.create(GmailLabel.ref(label.id), {
          labelId: label.id,
          name: label.name,
          type: label.type,
        }),
      );

      return Page.from(items, false, undefined);
    } catch {
      return Page.from([], false, undefined);
    }
  },
});

// ============================================================================
// Threads collection loader (paginated via threads.list)
//
// Creates thread stubs with just threadId. Full hydration (fields + messages)
// happens via the thread-level Source in thread-resolver.ts.
// ============================================================================

export const ThreadsLoader = Loader.collection({
  name: "gmail:root:threads" as LoaderName,
  context: GmailContext,
  entity: GmailRoot,
  target: GmailThread,

  async load(_ref, page, env) {
    const result = await env.ops.execute(ListThreadIds, {
      pageToken: page.cursor,
    });

    const items = result.threads.map((t) =>
      EntityInput.create(GmailThread.ref(t.id), {
        threadId: t.id,
        snippet: t.snippet,
      }),
    );

    const hasMore = !!result.nextPageToken;
    return Page.from(items, hasMore, result.nextPageToken);
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const GmailRootResolver = Resolver.for(GmailRoot, {
  email: RootBasicLoader.field("email"),
  labels: LabelsLoader.field(),
  threads: ThreadsLoader.field(),
});
