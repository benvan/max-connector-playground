/**
 * HuggingFace entity definitions.
 *
 * HfModel is defined first because HfRoot needs it for Field.collection().
 * HfModel uses Field.refThunk for the circular author and self-referential
 * baseModel relationships.
 */

import {
  EntityDef,
  Field,
  type ScalarField,
  type RefField,
  type CollectionField,
} from "@max/core";

// ============================================================================
// HfModel (uses refThunk for author + self-ref baseModel)
// ============================================================================

export interface HfModel extends EntityDef<{
  name: ScalarField<"string">;
  modelId: ScalarField<"string">;
  downloads: ScalarField<"number">;
  likes: ScalarField<"number">;
  pipelineTag: ScalarField<"string">;
  libraryName: ScalarField<"string">;
  license: ScalarField<"string">;
  parameterCount: ScalarField<"number">;
  architecture: ScalarField<"string">;
  gated: ScalarField<"boolean">;
  createdAt: ScalarField<"string">;
  tags: ScalarField<"string">;
  author: RefField<HfAuthor>;
  baseModel: RefField<HfModel>;
}> {}

export const HfModel: HfModel = EntityDef.create("HfModel", {
  name: Field.string(),
  modelId: Field.string(),
  downloads: Field.number(),
  likes: Field.number(),
  pipelineTag: Field.string(),
  libraryName: Field.string(),
  license: Field.string(),
  parameterCount: Field.number(),
  architecture: Field.string(),
  gated: Field.boolean(),
  createdAt: Field.string(),
  tags: Field.string(),
  author: Field.refThunk(() => HfAuthor),
  baseModel: Field.refThunk(() => HfModel),
});

// ============================================================================
// HfAuthor
// ============================================================================

export interface HfAuthor extends EntityDef<{
  name: ScalarField<"string">;
}> {}

export const HfAuthor: HfAuthor = EntityDef.create("HfAuthor", {
  name: Field.string(),
});

// ============================================================================
// HfRoot (root — collections of HfModel and HfAuthor)
// ============================================================================

export interface HfRoot extends EntityDef<{
  models: CollectionField<HfModel>;
  authors: CollectionField<HfAuthor>;
}> {}

export const HfRoot: HfRoot = EntityDef.create("HfRoot", {
  models: Field.collection(HfModel),
  authors: Field.collection(HfAuthor),
});
