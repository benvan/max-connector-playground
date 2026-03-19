/**
 * HfModel Resolver — Loads model details from the HuggingFace Hub API.
 *
 * Basic fields (name, downloads, likes, etc.) are populated eagerly by
 * RootModelsLoader during collection loading. This entity loader fetches
 * detailed metadata (parameterCount, architecture, gated, baseModel) from
 * the individual model endpoint.
 */

import {
  Loader,
  Resolver,
  EntityInput,
} from "@max/core";
import { HfModel, HfAuthor } from "../entities.js";
import { HfContext } from "../context.js";
import { GetModelDetail } from "../operations.js";
import type { HfModelDetail } from "../hf-client.js";

// ============================================================================
// Helpers
// ============================================================================

function extractLicense(model: HfModelDetail): string {
  if (model.cardData?.license) {
    const lic = model.cardData.license;
    return Array.isArray(lic) ? lic.join(", ") : lic;
  }
  const tag = model.tags?.find((t) => t.startsWith("license:"));
  return tag?.slice("license:".length) ?? "";
}

function extractArchitecture(model: HfModelDetail): string {
  return model.config?.architectures?.[0] ?? "";
}

function extractParameterCount(model: HfModelDetail): number {
  if (model.safetensors?.total) return model.safetensors.total;
  if (model.safetensors?.parameters) {
    return Object.values(model.safetensors.parameters).reduce(
      (sum, n) => sum + n,
      0,
    );
  }
  return 0;
}

function extractBaseModelId(model: HfModelDetail): string | undefined {
  // Check cardData first
  if (model.cardData?.base_model) {
    const bm = model.cardData.base_model;
    const id = Array.isArray(bm) ? bm[0] : bm;
    if (id && id.includes("/")) return id;
  }
  // Fallback: check tags for base_model entries
  for (const tag of model.tags ?? []) {
    if (tag.startsWith("base_model:")) {
      const value = tag.slice("base_model:".length);
      // Handle "base_model:finetune:org/model" format
      const parts = value.split(":");
      const modelId = parts[parts.length - 1];
      if (modelId.includes("/")) return modelId;
    }
  }
  return undefined;
}

// ============================================================================
// Loaders
// ============================================================================

export const ModelDetailLoader = Loader.entity({
  name: "hf:model:detail",
  context: HfContext,
  entity: HfModel,
  strategy: "autoload",

  async load(ref, env) {
    const model = await env.ops.execute(GetModelDetail, { id: ref.id });

    const [authorId, ...nameParts] = model.id.split("/");
    const name = nameParts.join("/") || model.id;
    const baseModelId = extractBaseModelId(model);

    return EntityInput.create(ref, {
      name,
      modelId: model.id,
      downloads: model.downloads,
      likes: model.likes,
      pipelineTag: model.pipeline_tag ?? "",
      libraryName: model.library_name ?? "",
      license: extractLicense(model),
      parameterCount: extractParameterCount(model),
      architecture: extractArchitecture(model),
      gated: model.gated === "manual" || model.gated === true,
      createdAt: model.createdAt ?? "",
      tags: model.tags?.join(", ") ?? "",
      author: authorId ? HfAuthor.ref(authorId) : undefined,
      baseModel: baseModelId ? HfModel.ref(baseModelId) : undefined,
    });
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const HfModelResolver = Resolver.for(HfModel, {
  name: ModelDetailLoader.field("name"),
  modelId: ModelDetailLoader.field("modelId"),
  downloads: ModelDetailLoader.field("downloads"),
  likes: ModelDetailLoader.field("likes"),
  pipelineTag: ModelDetailLoader.field("pipelineTag"),
  libraryName: ModelDetailLoader.field("libraryName"),
  license: ModelDetailLoader.field("license"),
  parameterCount: ModelDetailLoader.field("parameterCount"),
  architecture: ModelDetailLoader.field("architecture"),
  gated: ModelDetailLoader.field("gated"),
  createdAt: ModelDetailLoader.field("createdAt"),
  tags: ModelDetailLoader.field("tags"),
  author: ModelDetailLoader.field("author"),
  baseModel: ModelDetailLoader.field("baseModel"),
});
