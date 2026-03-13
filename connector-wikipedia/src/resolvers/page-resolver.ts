/**
 * WikiPage Resolver - loads page fields on demand.
 *
 * Pages are populated with full data by the root pages collection loader
 * during sync. This autoload resolver serves as a fallback for individual
 * page lookups.
 */

import {
  Loader,
  Resolver,
  EntityInput,
} from "@max/core";
import { WikiPage } from "../entities.js";
import { WikiContext } from "../context.js";

// ============================================================================
// Loaders
// ============================================================================

export const PageBasicLoader = Loader.entity({
  name: "wiki:page:basic",
  context: WikiContext,
  entity: WikiPage,
  strategy: "autoload",

  async load(ref, ctx) {
    try {
      const summary = await ctx.api.getPageSummary(ref.id);
      return EntityInput.create(ref, {
        title: summary.title,
        url: summary.url,
        extract: summary.extract,
        depth: 0, // Unknown depth when loaded individually
      });
    } catch {
      // Page may not exist (red link) - return what we can
      const encoded = encodeURIComponent(ref.id.replace(/ /g, "_"));
      return EntityInput.create(ref, {
        title: ref.id,
        url: `https://en.wikipedia.org/wiki/${encoded}`,
        extract: "",
        depth: 0,
      });
    }
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const WikiPageResolver = Resolver.for(WikiPage, {
  title: PageBasicLoader.field("title"),
  url: PageBasicLoader.field("url"),
  extract: PageBasicLoader.field("extract"),
  depth: PageBasicLoader.field("depth"),
});
