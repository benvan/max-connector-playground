/**
 * Wikipedia entity definitions.
 *
 * Ordered leaf-first to avoid forward references in const declarations.
 *
 * WikiPage (leaf-ish) → WikiLink (refs WikiPage) → WikiRoot (collections of both)
 */

import {
  EntityDef,
  Field,
  type ScalarField,
  type RefField,
  type CollectionField,
} from "@max/core";

// ============================================================================
// WikiPage (leaf — referenced by WikiLink)
// ============================================================================

export interface WikiPage extends EntityDef<{
  title: ScalarField<"string">;
  url: ScalarField<"string">;
  extract: ScalarField<"string">;
  depth: ScalarField<"number">;
}> {}

export const WikiPage: WikiPage = EntityDef.create("WikiPage", {
  title: Field.string(),
  url: Field.string(),
  extract: Field.string(),
  depth: Field.number(),
});

// ============================================================================
// WikiLink (refs WikiPage — already defined above)
// ============================================================================

export interface WikiLink extends EntityDef<{
  source: RefField<WikiPage>;
  target: RefField<WikiPage>;
}> {}

export const WikiLink: WikiLink = EntityDef.create("WikiLink", {
  source: Field.ref(WikiPage),
  target: Field.ref(WikiPage),
});

// ============================================================================
// WikiRoot (singleton — collections of WikiPage and WikiLink)
// ============================================================================

export interface WikiRoot extends EntityDef<{
  seedPage: ScalarField<"string">;
  pages: CollectionField<WikiPage>;
  links: CollectionField<WikiLink>;
}> {}

export const WikiRoot: WikiRoot = EntityDef.create("WikiRoot", {
  seedPage: Field.string(),
  pages: Field.collection(WikiPage),
  links: Field.collection(WikiLink),
});
