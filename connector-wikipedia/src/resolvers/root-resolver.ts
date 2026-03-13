/**
 * WikiRoot Resolver - loads seed page metadata, pages collection, and links collection.
 *
 * Both the pages and links collection loaders call ctx.api.crawl(), which
 * caches its result - the BFS crawl only happens once regardless of load order.
 */

import {
  Loader,
  Resolver,
  EntityInput,
  Page,
} from "@max/core";
import { WikiRoot, WikiPage, WikiLink } from "../entities.js";
import { WikiContext } from "../context.js";

// ============================================================================
// Loaders
// ============================================================================

export const RootBasicLoader = Loader.entity({
  name: "wiki:root:basic",
  context: WikiContext,
  entity: WikiRoot,
  strategy: "autoload",

  async load(ref, ctx) {
    return EntityInput.create(ref, {
      seedPage: ctx.api.seedPage,
    });
  },
});

export const RootPagesLoader = Loader.collection({
  name: "wiki:root:pages",
  context: WikiContext,
  entity: WikiRoot,
  target: WikiPage,

  async load(_ref, _page, ctx) {
    const crawl = await ctx.api.crawl();
    const items = crawl.pages.map((p) =>
      EntityInput.create(WikiPage.ref(p.title), {
        title: p.title,
        url: p.url,
        extract: p.extract,
        depth: p.depth,
      }),
    );
    return Page.from(items, false, undefined);
  },
});

export const RootLinksLoader = Loader.collection({
  name: "wiki:root:links",
  context: WikiContext,
  entity: WikiRoot,
  target: WikiLink,

  async load(_ref, _page, ctx) {
    const crawl = await ctx.api.crawl();
    const items = crawl.links.map((l) =>
      EntityInput.create(WikiLink.ref(`${l.source}|${l.target}`), {
        source: WikiPage.ref(l.source),
        target: WikiPage.ref(l.target),
      }),
    );
    return Page.from(items, false, undefined);
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const WikiRootResolver = Resolver.for(WikiRoot, {
  seedPage: RootBasicLoader.field("seedPage"),
  pages: RootPagesLoader.field(),
  links: RootLinksLoader.field(),
});
