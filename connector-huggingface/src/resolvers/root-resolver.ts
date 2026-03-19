/**
 * HfRoot Resolver — Discovers models and authors from the HuggingFace Hub API.
 *
 * Uses a paginated source to fetch models across multiple pipeline tags
 * (text-generation and text-to-image), stopping when downloads drop below 1000.
 * Two co-derivations extract HfModel and HfAuthor entities from each page.
 */

import {
  Resolver,
  EntityInput,
  Loader,
  SourcePage,
  type SourceName,
} from "@max/core";
import { HfRoot, HfModel, HfAuthor } from "../entities.js";
import { HfContext } from "../context.js";
import { ListModels } from "../operations.js";
import type { HfModelListItem } from "../hf-client.js";

// ============================================================================
// Constants
// ============================================================================

const PIPELINE_TAGS = ["text-generation", "text-to-image"];
const MIN_DOWNLOADS = 1000;

// ============================================================================
// Cursor
// ============================================================================

interface HfPageCursor {
  tagIndex: number;
  nextUrl?: string;
}

function parseCursor(raw?: string): HfPageCursor {
  if (!raw) return { tagIndex: 0 };
  return JSON.parse(raw) as HfPageCursor;
}

// ============================================================================
// Paginated source
// ============================================================================

interface ModelsPageData {
  models: HfModelListItem[];
}

const ModelsPageSource = Loader.paginatedSource({
  name: "hf:root:models-page" as SourceName,
  context: HfContext,
  parent: HfRoot,

  async fetch(_ref, page, env) {
    const cursor = parseCursor(page.cursor);
    const tag = PIPELINE_TAGS[cursor.tagIndex];

    const result = await env.ops.execute(ListModels, {
      pipelineTag: tag,
      nextUrl: cursor.nextUrl,
    });

    // Filter models below download threshold
    const validModels = result.models.filter(
      (m) => m.downloads >= MIN_DOWNLOADS,
    );
    const hitThreshold = result.models.some(
      (m) => m.downloads < MIN_DOWNLOADS,
    );

    const data: ModelsPageData = { models: validModels };

    // All models above threshold and there's a next page — continue
    if (!hitThreshold && result.nextUrl) {
      const next: HfPageCursor = {
        tagIndex: cursor.tagIndex,
        nextUrl: result.nextUrl,
      };
      return SourcePage.from(data, true, JSON.stringify(next));
    }

    // Current tag exhausted — try next tag
    if (cursor.tagIndex < PIPELINE_TAGS.length - 1) {
      const next: HfPageCursor = { tagIndex: cursor.tagIndex + 1 };
      return SourcePage.from(data, true, JSON.stringify(next));
    }

    // All tags exhausted
    return SourcePage.from(data, false, undefined);
  },
});

// ============================================================================
// Derivation: extract models
// ============================================================================

/** Extract license from tags (e.g. "license:apache-2.0"). */
function extractLicense(tags: string[]): string {
  const tag = tags.find((t) => t.startsWith("license:"));
  return tag?.slice("license:".length) ?? "";
}

export const RootModelsLoader = Loader.deriveEntities(ModelsPageSource, {
  name: "hf:root:models",
  target: HfModel,

  extract(data) {
    return data.models.map((m) => {
      const [authorId, ...nameParts] = m.id.split("/");
      const name = nameParts.join("/") || m.id;

      return EntityInput.create(HfModel.ref(m.id), {
        name,
        modelId: m.id,
        downloads: m.downloads,
        likes: m.likes,
        pipelineTag: m.pipeline_tag ?? "",
        libraryName: m.library_name ?? "",
        license: extractLicense(m.tags),
        createdAt: m.createdAt ?? "",
        tags: m.tags.join(", "),
        author: authorId ? HfAuthor.ref(authorId) : undefined,
      });
    });
  },
});

// ============================================================================
// Derivation: extract unique authors
// ============================================================================

export const RootAuthorsLoader = Loader.deriveEntities(ModelsPageSource, {
  name: "hf:root:authors",
  target: HfAuthor,

  extract(data) {
    const seen = new Set<string>();
    const authors: EntityInput<typeof HfAuthor>[] = [];

    for (const m of data.models) {
      const authorId = m.id.split("/")[0];
      if (authorId && !seen.has(authorId)) {
        seen.add(authorId);
        authors.push(
          EntityInput.create(HfAuthor.ref(authorId), {
            name: authorId,
          }),
        );
      }
    }

    return authors;
  },
});

// ============================================================================
// Resolver
// ============================================================================

export const HfRootResolver = Resolver.for(HfRoot, {
  models: RootModelsLoader.field(),
  authors: RootAuthorsLoader.field(),
});
