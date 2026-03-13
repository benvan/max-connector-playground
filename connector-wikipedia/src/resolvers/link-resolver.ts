/**
 * WikiLink Resolver - maps link fields to loaders.
 *
 * Links are fully populated by the root links collection loader during sync.
 * This autoload resolver reconstructs source/target from the composite ID
 * as a fallback.
 */

import {
  Loader,
  Resolver,
  EntityInput,
} from "@max/core";
import { WikiLink, WikiPage } from "../entities.js";
import { WikiContext } from "../context.js";

// ============================================================================
// Loaders
// ============================================================================

export const LinkBasicLoader = Loader.entity({
  name: "wiki:link:basic",
  context: WikiContext,
  entity: WikiLink,
  strategy: "autoload",

  async load(ref, _ctx) {
    // Link IDs are "source|target" composites
    const separator = ref.id.indexOf("|");
    const source = ref.id.slice(0, separator);
    const target = ref.id.slice(separator + 1);

    return EntityInput.create(ref, {
      source: WikiPage.ref(source),
      target: WikiPage.ref(target),
    });
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const WikiLinkResolver = Resolver.for(WikiLink, {
  source: LinkBasicLoader.field("source"),
  target: LinkBasicLoader.field("target"),
});
