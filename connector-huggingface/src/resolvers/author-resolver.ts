/**
 * HfAuthor Resolver — Provides author data.
 *
 * Author entities are populated eagerly by RootAuthorsLoader during sync.
 * This loader serves as an autoload fallback — since the author name
 * equals the ref ID, no API call is needed.
 */

import {
  Loader,
  Resolver,
  EntityInput,
} from "@max/core";
import { HfAuthor } from "../entities.js";
import { HfContext } from "../context.js";

// ============================================================================
// Loaders
// ============================================================================

export const AuthorBasicLoader = Loader.entity({
  name: "hf:author:basic",
  context: HfContext,
  entity: HfAuthor,
  strategy: "autoload",

  async load(ref, _env) {
    return EntityInput.create(ref, {
      name: ref.id,
    });
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const HfAuthorResolver = Resolver.for(HfAuthor, {
  name: AuthorBasicLoader.field("name"),
});
